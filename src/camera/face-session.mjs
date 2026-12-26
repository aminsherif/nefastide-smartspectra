// @ts-check
import { clearSessionStop, registerSessionStop } from "./active-session.mjs";
import { classifySdkError, faceMetricIds } from "../stability-gate.mjs";
import { describeCameraFailure } from "../tracking/failures.mjs";
import {
  GOOD_RATE,
  applyToCamera,
  modeConstraints,
  openCamera,
  readTrackMode,
  shortExposureConstraints,
  videoTrack,
} from "./camera-mode.mjs";
import { createSpeedMeter } from "./speed.mjs";

/**
 * Landmark scale. The SDK's own coordinates still need a check on a real face.
 *
 * The SDK package ships MediaPipe's face mesh model. The 15 indexes this app
 * uses were checked against that file on a still photo, outside the SDK.
 *
 * SDK docs describe a face as 478 landmark points in pixel locations.
 * The installed types (`js/messages/generated.d.ts`) still say
 * `metrics.face.landmarks[].value` is `Point2dFloat[]`, and Point2dFloat is
 * "a 2D point with floating-point coordinates. Used for precise positioning,
 * normalized coordinates, and sub-pixel accuracy." They do not state a
 * numeric range. Keep both readings:
 * - If every finite absolute coordinate is at most 1.5, treat the set as
 *   normalized and multiply by the frame size.
 * - Otherwise treat the values as pixels, which is what the docs describe.
 * A missing point stays null so later indexes do not move.
 */
const NORMALIZED_ABS_LIMIT = 1.5;

/** ProcessingStatus.kRunning. The key was accepted and frames are being read. */
export const SDK_RUNNING = 3;

/**
 * @typedef {{ x: number, y: number }} LandmarkPoint
 * @typedef {{
 *   tMs: number,
 *   points: (LandmarkPoint | null)[],
 *   stable: boolean,
 *   reset: boolean,
 *   talking: boolean,
 *   width: number,
 *   height: number,
 *   units?: "pixels" | "shares",
 * }} FaceFrame
 * @typedef {{
 *   getUserMedia?: (constraints: unknown) => Promise<unknown>,
 *   createSdk?: (options: { apiKey: string, requestedMetrics: number[], enableTelemetry: false }) => Promise<unknown> | unknown,
 *   decodeMetrics?: (buf: Uint8Array) => unknown,
 *   now?: () => number,
 *   onFrame?: (frame: FaceFrame) => void,
 *   onQuality?: (code: unknown, tMs?: number | null) => void,
 *   onError?: (info: { code: unknown, message: string, reconnect: false, cameraFps?: number | null, offeredFps?: number | null, takenFps?: number | null, phone?: boolean, answered?: boolean }) => void,
 *   onFps?: (fps: number) => void,
 *   onStatus?: (status: string) => void,
 *   onStream?: (stream: unknown) => void,
 *   onCamera?: (report: import("./camera-mode.mjs").CameraReport) => void,
 *   onProcessing?: (status: number) => void,
 *   onSent?: (tMs: number) => void,
 *   measureRate?: (stream: unknown) => Promise<number | null>,
 *   wait?: (ms: number) => Promise<unknown>,
 *   releaseMs?: number,
 *   openLimitMs?: number,
 *   talking?: boolean,
 *   computerLoad?: () => Promise<import("./speed.mjs").ComputerLoad | null | undefined> | undefined,
 * }} FaceSessionOptions
 * @typedef {{
 *   start: (opts: { apiKey?: string, deviceId?: string, largePicture?: boolean, adultConfirmed?: boolean, cameraConsent?: boolean, freshCamera?: boolean }) => Promise<{ ok: boolean, message?: string }>,
 *   stop: () => Promise<void>,
 *   status: () => string,
 *   cameraNow?: () => import("./camera-mode.mjs").TrackMode | null,
 *   speedNow?: () => import("./speed.mjs").Speed,
 *   speedReport?: () => unknown,
 * }} FaceSession
 */

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function finiteNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "bigint") {
    const asNumber = Number(value);
    return Number.isFinite(asNumber) ? asNumber : null;
  }
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim())) {
    const asNumber = Number(value.trim());
    return Number.isFinite(asNumber) ? asNumber : null;
  }
  if (value && typeof value === "object" && "toNumber" in value) {
    const toNumber = /** @type {{ toNumber?: unknown }} */ (value).toNumber;
    if (typeof toNumber === "function") {
      const asNumber = toNumber.call(value);
      return typeof asNumber === "number" && Number.isFinite(asNumber) ? asNumber : null;
    }
  }
  return null;
}

/**
 * @param {unknown} value
 * @returns {Record<string, unknown> | null}
 */
function asRecord(value) {
  if (!value || typeof value !== "object") return null;
  return /** @type {Record<string, unknown>} */ (value);
}

/**
 * What the SDK sent: camera pixels, or shares of the picture that have to be multiplied.
 * @param {unknown} points
 * @returns {"pixels" | "shares"}
 */
function landmarkUnits(points) {
  const list = Array.isArray(points) ? points : [];
  return list.every((point) => {
    const record = asRecord(point);
    const x = record ? finiteNumber(record.x) : null;
    const y = record ? finiteNumber(record.y) : null;
    return x == null || y == null || (Math.abs(x) <= NORMALIZED_ABS_LIMIT && Math.abs(y) <= NORMALIZED_ABS_LIMIT);
  })
    ? "shares"
    : "pixels";
}

/**
 * A missing or non-finite point stays at its index as null. Dropping it would
 * shift every later landmark number. Readers treat null as missing.
 * @param {unknown} points
 * @param {unknown} width
 * @param {unknown} height
 * @returns {(LandmarkPoint | null)[]}
 */
export function scaleLandmarkPoints(points, width, height) {
  const list = Array.isArray(points) ? points : [];
  /** @type {(LandmarkPoint | null)[]} */
  const slots = [];
  for (const point of list) {
    const record = asRecord(point);
    const x = record ? finiteNumber(record.x) : null;
    const y = record ? finiteNumber(record.y) : null;
    slots.push(x == null || y == null ? null : { x, y });
  }
  const finite = slots.filter((point) => point != null);
  if (finite.length === 0) return slots;
  const normalized = landmarkUnits(points) === "shares";
  const frameWidth = finiteNumber(width);
  const frameHeight = finiteNumber(height);
  const safeWidth = frameWidth != null && frameWidth > 0 ? frameWidth : 0;
  const safeHeight = frameHeight != null && frameHeight > 0 ? frameHeight : 0;
  if (!normalized) return slots;
  return slots.map((point) =>
    point == null ? null : { x: point.x * safeWidth, y: point.y * safeHeight },
  );
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function microsToMs(value) {
  const micros = finiteNumber(value);
  return micros == null ? null : micros / 1000;
}

/**
 * @param {(number | null)[]} raw
 * @param {number | null} lastEmitted
 */
function timesIncrease(raw, lastEmitted) {
  let prev = lastEmitted;
  for (const time of raw) {
    if (time == null || (prev != null && time <= prev)) return false;
    prev = time;
  }
  return raw.length > 0;
}

/**
 * Place one time per landmark entry. Usable timestamps stay.
 * Missing or repeated timestamps are spaced evenly from the previous packet
 * to this packet. The result never repeats a timestamp.
 * @param {(number | null)[]} raw
 * @param {number | null} packetMs
 * @param {number | null} lastPacket
 * @param {number | null} lastEmitted
 * @returns {number[]}
 */
export function landmarkEntryTimes(raw, packetMs, lastPacket, lastEmitted) {
  const count = raw.length;
  if (count === 0) return [];
  if (timesIncrease(raw, lastEmitted)) {
    return raw.map((time) => /** @type {number} */ (time));
  }
  let end = packetMs;
  for (const time of raw) {
    if (time != null && (end == null || time > end)) end = time;
  }
  const start =
    lastPacket != null
      ? lastPacket
      : lastEmitted != null
        ? lastEmitted
        : end != null
          ? end - count
          : 0;
  const finish = end != null && end > start ? end : start + count;
  const span = finish - start;
  /** @type {number[]} */
  const times = [];
  let prev = lastEmitted;
  for (let index = 0; index < count; index += 1) {
    let time = start + (span * (index + 1)) / count;
    if (prev != null && time <= prev) time = prev + 1;
    times.push(time);
    prev = time;
  }
  return times;
}

/**
 * One frame per landmark entry, in list order, with its own time.
 * A packet with no landmark entries still returns one frame and no face.
 * @param {unknown} metrics
 * @param {unknown} fallbackTimestampUs
 * @param {number} width
 * @param {number} height
 * @param {{ lastPacketMs?: number | null, lastEmittedMs?: number | null }} [cursor]
 * @returns {{ frames: FaceFrame[], lastPacketMs: number, lastEmittedMs: number }}
 */
export function decodeFaceFrames(metrics, fallbackTimestampUs, width, height, cursor = {}) {
  const root = asRecord(metrics);
  const face = asRecord(root?.face);
  const landmarks = Array.isArray(face?.landmarks) ? face.landmarks : [];
  const talkingList = Array.isArray(face?.talking) ? face.talking : [];
  const lastTalk = talkingList.length ? asRecord(talkingList[talkingList.length - 1]) : null;
  const talking = lastTalk?.detected === true;
  const lastEmitted = finiteNumber(cursor.lastEmittedMs);
  const lastPacket = finiteNumber(cursor.lastPacketMs);
  const packetMs = microsToMs(fallbackTimestampUs);

  if (landmarks.length === 0) {
    const tMs =
      packetMs != null && (lastEmitted == null || packetMs > lastEmitted)
        ? packetMs
        : (lastEmitted ?? packetMs ?? 0) + 1;
    return {
      frames: [
        {
          tMs,
          points: [],
          stable: false,
          reset: false,
          talking,
          width,
          height,
        },
      ],
      lastPacketMs: packetMs ?? tMs,
      lastEmittedMs: tMs,
    };
  }

  /** @type {{ points: (LandmarkPoint | null)[], stable: boolean, reset: boolean, rawMs: number | null, units: "pixels" | "shares" }[]} */
  const entries = landmarks.map((item) => {
    const record = asRecord(item);
    return {
      points: scaleLandmarkPoints(record?.value, width, height),
      stable: record?.stable === true,
      reset: record?.reset === true,
      rawMs: record ? microsToMs(record.timestamp) : null,
      units: landmarkUnits(record?.value),
    };
  });
  const times = landmarkEntryTimes(
    entries.map((entry) => entry.rawMs),
    packetMs,
    lastPacket,
    lastEmitted,
  );
  const frames = entries.map((entry, index) => ({
    tMs: times[index] ?? index,
    points: entry.points,
    stable: entry.stable,
    reset: entry.reset,
    talking,
    width,
    height,
    units: entry.units,
  }));
  const lastT = frames[frames.length - 1]?.tMs ?? 0;
  return { frames, lastPacketMs: packetMs ?? lastT, lastEmittedMs: lastT };
}

/**
 * Latest frame in a packet. Prefer decodeFaceFrames when a packet has several entries.
 * @param {unknown} metrics
 * @param {unknown} fallbackTimestampUs
 * @param {number} width
 * @param {number} height
 * @returns {FaceFrame}
 */
export function decodeFaceFrame(metrics, fallbackTimestampUs, width, height) {
  const batch = decodeFaceFrames(metrics, fallbackTimestampUs, width, height);
  return batch.frames[batch.frames.length - 1];
}

/**
 * Ideal 640×480 at 30 fps. An empty device id leaves the browser default.
 * @param {unknown} deviceId
 */
export function captureConstraints(deviceId) {
  return modeConstraints(deviceId);
}

/**
 * @param {number[]} stamps
 */
export function fpsFromStamps(stamps) {
  if (!Array.isArray(stamps) || stamps.length < 2) return 0;
  const span = stamps[stamps.length - 1] - stamps[0];
  if (!(span > 0)) return 0;
  return ((stamps.length - 1) * 1000) / span;
}

/**
 * @param {unknown} media
 */
function stopStreamTracks(media) {
  const record = asRecord(media);
  if (!record || typeof record.getTracks !== "function") return;
  const tracks = record.getTracks();
  if (!Array.isArray(tracks)) return;
  for (const track of tracks) {
    const item = asRecord(track);
    if (!item || typeof item.stop !== "function") continue;
    try {
      item.stop.call(item);
    } catch {
      /* already stopped */
    }
  }
}

/**
 * An unplugged camera ends its track. Read it before our own stop, which looks the same.
 * @param {unknown} media
 */
function trackEnded(media) {
  return videoTrack(media)?.readyState === "ended";
}

/**
 * @param {unknown} media
 */
function streamSize(media) {
  const record = asRecord(media);
  const read =
    record && typeof record.getVideoTracks === "function"
      ? record.getVideoTracks()
      : record && typeof record.getTracks === "function"
        ? record.getTracks()
        : [];
  const track = Array.isArray(read) ? asRecord(read[0]) : null;
  const settings =
    track && typeof track.getSettings === "function" ? asRecord(track.getSettings()) : null;
  const width = finiteNumber(settings?.width);
  const height = finiteNumber(settings?.height);
  return {
    width: width != null && width > 0 ? width : 640,
    height: height != null && height > 0 ? height : 480,
  };
}

/** The browser counts the camera's own pictures. Null where it cannot. @param {unknown} media */
function cameraFrames(media) {
  return finiteNumber(asRecord(asRecord(videoTrack(media))?.stats)?.totalFrames);
}

/** How busy the computer is. Only the desktop app can tell. */
function defaultLoad() {
  return /** @type {any} */ (globalThis).kindib?.computerLoad?.();
}

/** How often the page looks if it is late itself, and how many looks make a second. */
const LAG_MS = 100;
const LOOKS = 10;
/** Asking about the processor is work too, so it is asked every few seconds only. */
const LOAD_EVERY = 5;

/**
 * @param {unknown} code
 */
function publicLine(code) {
  if (code === "already-running") return "A camera session is already running.";
  if (code === "consent-required") return "Confirm the age and camera agreements first.";
  if (code === "decode") return "The face reading could not be read.";
  const described = describeCameraFailure({ code });
  if (described.id !== "stopped") return described.title;
  const kind = classifySdkError(code, "");
  if (kind === "configuration") return "The camera session was not configured.";
  if (kind === "credits") return "The API key has no remaining credit.";
  return described.title;
}

/**
 * @param {unknown} code
 * @param {string} message
 */
function coded(code, message) {
  const error = /** @type {Error & { code: unknown }} */ (new Error(message));
  error.code = code;
  return error;
}

/**
 * @param {unknown} error
 * @param {string} apiKey
 */
function toPublicError(error, apiKey) {
  const record = asRecord(error);
  const name = typeof record?.name === "string" ? record.name : "";
  let code = record && "code" in record ? record.code : "session-error";
  if (
    code == null ||
    code === "" ||
    name === "NotAllowedError" ||
    name === "NotFoundError" ||
    name === "NotReadableError" ||
    name === "AbortError" ||
    name === "OverconstrainedError"
  ) {
    if (name === "NotAllowedError") code = "permission-denied";
    else if (name === "NotFoundError") code = "camera-missing";
    else if (name === "NotReadableError" || name === "AbortError" || name === "OverconstrainedError") {
      code = "camera-busy";
    }
    else code = "camera-unavailable";
  }
  let message = publicLine(code);
  if (apiKey && message.includes(apiKey)) message = message.split(apiKey).join("[redacted]");
  return coded(code ?? "session-error", message);
}

const loadRenderer = () => import("@smartspectra/node-sdk/renderer");
const loadMessages = () => import("@smartspectra/node-sdk/messages");

/**
 * Load the SDK's code while a person reads the start screen, so Start does not
 * wait for it. Nothing runs: no camera, no key, no network. A failed load is
 * reported by Start, which tries again.
 */
export function preloadSdk() {
  void Promise.allSettled([loadRenderer(), loadMessages()]);
}

/**
 * The renderer SDK posts this object, including the API key, to main.
 * Telemetry stays on unless `enableTelemetry` is false. Omitting
 * `requestedMetrics` selects the SDK's default bundle, so the face ids are
 * always passed.
 * @param {{ apiKey: string, requestedMetrics: number[], enableTelemetry: false }} options
 */
async function defaultCreateSdk(options) {
  const sdkModule = await loadRenderer();
  return new sdkModule.SmartSpectraSDK({
    apiKey: options.apiKey,
    requestedMetrics: options.requestedMetrics,
    enableTelemetry: false,
  });
}

/**
 * @param {unknown} constraints
 */
function defaultGetUserMedia(constraints) {
  const mediaDevices = globalThis.navigator?.mediaDevices;
  const getUserMedia = mediaDevices?.getUserMedia;
  if (!mediaDevices || typeof getUserMedia !== "function") {
    return Promise.reject(coded("camera-unavailable", publicLine("camera-unavailable")));
  }
  return getUserMedia.call(mediaDevices, /** @type {MediaStreamConstraints} */ (constraints));
}

/** Windows can leave a camera request open for ever, for example behind a stuck driver. */
const OPEN_LIMIT_MS = 20_000;

/**
 * Windows can also block the camera without saying so, and then it looks busy or missing.
 * Asked only after a failure, so a wrong answer cannot stop a camera that works.
 */
async function cameraBlocked() {
  const bridge = /** @type {any} */ (globalThis).kindib;
  try {
    const access = await bridge?.cameraAccess?.();
    return access?.status === "denied" || access?.status === "restricted";
  } catch {
    return false;
  }
}

/** Longest wait for the SDK to stop. After that it is destroyed anyway. */
const RELEASE_MS = 4_000;

/**
 * Camera settings that worked, kept while the app is open so later starts are
 * quick. Error 14 clears them.
 * @type {{ deviceId: string, large: boolean, mode: string, shortExposure: boolean } | null}
 */
let workingMode = null;

function forgetCameraMode() {
  workingMode = null;
}

/**
 * Keeps the screen awake during a session. Only the desktop app has this.
 * @param {boolean} on
 */
function keepAwake(on) {
  const bridge = /** @type {any} */ (globalThis).kindib;
  try {
    void bridge?.cameraActive?.(on)?.catch?.(() => undefined);
  } catch {
    /* the web page has no bridge */
  }
}

/**
 * @param {unknown} instance
 * @param {number} limitMs
 */
async function releaseSdk(instance, limitMs = RELEASE_MS) {
  const record = asRecord(instance);
  if (!record) return;
  if (typeof record.stop === "function") {
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    try {
      await Promise.race([
        record.stop.call(record),
        new Promise((resolve) => {
          timer = setTimeout(resolve, limitMs);
        }),
      ]);
    } catch {
      /* still destroy */
    } finally {
      clearTimeout(timer);
    }
  }
  if (typeof record.destroy === "function") {
    try {
      record.destroy.call(record);
    } catch {
      /* already gone */
    }
  }
}

/**
 * One camera session. A second start is rejected until stop finishes.
 * Error 14 (`kSustainedLowFrameRate`) stops the session and does not reconnect.
 * @param {FaceSessionOptions} [options]
 * @returns {FaceSession}
 */
export function createFaceSession(options = {}) {
  const getUserMedia = options.getUserMedia ?? defaultGetUserMedia;
  const createSdk = options.createSdk ?? defaultCreateSdk;
  const now = options.now ?? (() => Date.now());
  const releaseMs = options.releaseMs ?? RELEASE_MS;
  const openLimitMs = options.openLimitMs ?? OPEN_LIMIT_MS;
  /** Ends the wait for a camera that has not opened yet. @type {(() => void) | null} */
  let giveUpOpening = null;
  let phase = "idle";
  let generation = 0;
  let pendingStart = false;
  /** @type {unknown} */
  let stream = null;
  /** @type {unknown} */
  let sdk = null;
  let chain = Promise.resolve();
  /** @type {number[]} */
  const arrivals = [];
  /** @type {number | null} */
  let lastPacketMs = null;
  /** @type {number | null} */
  let lastEmittedMs = null;
  let keyInUse = "";
  let meter = createSpeedMeter();
  let phone = false;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let meterTimer;
  /** @type {import("./speed.mjs").ComputerLoad | null} */
  let load = null;
  let worstLag = 0;
  /** @type {((buf: Uint8Array) => unknown) | null} */
  let decoder = typeof options.decodeMetrics === "function" ? options.decodeMetrics : null;

  async function ensureDecoder() {
    if (decoder) return decoder;
    const mod = await loadMessages();
    decoder = (buf) => mod.decodeMetrics(buf);
    return decoder;
  }

  /**
   * A camera that answers after the wait is over is turned off again.
   * @param {unknown} constraints
   */
  function openWithin(constraints) {
    return new Promise((resolve, reject) => {
      let waiting = true;
      /** @param {unknown} reason */
      const quit = (reason) => {
        if (!waiting) return;
        waiting = false;
        clearTimeout(timer);
        giveUpOpening = null;
        reject(reason);
      };
      const timer = setTimeout(() => quit(coded("camera-silent", publicLine("camera-silent"))), openLimitMs);
      giveUpOpening = () => quit(coded("stopped", publicLine("stopped")));
      Promise.resolve()
        .then(() => getUserMedia(constraints))
        .then((opened) => {
          if (!waiting) return stopStreamTracks(opened);
          waiting = false;
          clearTimeout(timer);
          giveUpOpening = null;
          resolve(opened);
        }, quit);
    });
  }

  function countSecond() {
    meter.tick({ atMs: now(), cameraFrames: cameraFrames(stream), lagMs: worstLag, load });
    load = null;
    worstLag = 0;
  }

  /** @param {number | null} startedFps */
  function startMeter(startedFps) {
    stopMeter();
    meter = createSpeedMeter(startedFps ?? undefined);
    countSecond();
    let looks = 0;
    let last = now();
    meterTimer = setInterval(() => {
      const at = now();
      worstLag = Math.max(worstLag, at - last - LAG_MS);
      last = at;
      looks += 1;
      if (looks % LOOKS !== 0) return;
      countSecond();
      if (looks % (LOOKS * LOAD_EVERY) !== 0) return;
      const asked = (options.computerLoad ?? defaultLoad)();
      void asked?.then?.(
        (/** @type {import("./speed.mjs").ComputerLoad | null | undefined} */ found) => {
          load = found ?? null;
        },
        () => undefined,
      );
    }, LAG_MS);
    /** @type {any} */ (meterTimer)?.unref?.();
  }

  function stopMeter() {
    clearInterval(meterTimer);
    meterTimer = undefined;
  }

  /** @param {unknown} code */
  function emitError(code) {
    if (meterTimer != null) countSecond();
    const { cameraFps, offeredFps, takenFps } = meter.now();
    options.onError?.({
      code,
      message: publicLine(code),
      reconnect: false,
      cameraFps,
      offeredFps,
      takenFps,
      phone,
      answered: arrivals.length > 0,
    });
  }

  /**
   * @param {unknown} decoded
   * @param {unknown} timestampUs
   * @param {{ width: number, height: number }} size
   */
  function emitFrame(decoded, timestampUs, size) {
    if (phase !== "running" && phase !== "starting") return;
    const batch = decodeFaceFrames(decoded, timestampUs, size.width, size.height, {
      lastPacketMs,
      lastEmittedMs,
    });
    lastPacketMs = batch.lastPacketMs;
    lastEmittedMs = batch.lastEmittedMs;
    arrivals.push(now());
    if (arrivals.length > 30) arrivals.splice(0, arrivals.length - 30);
    for (const frame of batch.frames) options.onFrame?.(frame);
    options.onFps?.(fpsFromStamps(arrivals));
  }

  /**
   * @param {unknown} instance
   * @param {{ width: number, height: number }} size
   * @param {boolean} [shortExposure]
   */
  function wire(instance, size, shortExposure = false) {
    const record = asRecord(instance);
    if (!record || typeof record.on !== "function") return;
    const listen = record.on;
    // Call on() with the SDK as `this`. A bare function drops `this` and start fails.
    /**
     * @param {string} event
     * @param {(...args: unknown[]) => void} cb
     */
    const onEvent = (event, cb) => {
      listen.call(record, event, cb);
    };
    onEvent("metrics", (/** @type {unknown} */ buf, /** @type {unknown} */ timestampUs) => {
      if (phase !== "running" && phase !== "starting") return;
      try {
        if (typeof decoder !== "function") {
          emitError("decode");
          void stop();
          return;
        }
        const decoded = decoder(/** @type {Uint8Array} */ (buf));
        emitFrame(decoded, timestampUs, size);
      } catch {
        emitError("decode");
        void stop();
      }
    });
    onEvent("validationStatus", (/** @type {unknown} */ code, /** @type {unknown} */ timestampUs) => {
      const micros =
        typeof timestampUs === "number"
          ? timestampUs
          : typeof timestampUs === "bigint"
            ? Number(timestampUs)
            : null;
      const tMs = micros == null || !Number.isFinite(micros) ? null : micros / 1000;
      options.onQuality?.(code, tMs);
    });
    onEvent("processingStatus", (/** @type {unknown} */ status) => {
      if (phase !== "running" && phase !== "starting") return;
      // The SDK has just switched exposure to manual. Put the shutter time
      // that kept the frame rate back, or it can fall to 15 for the session.
      if (status === SDK_RUNNING && shortExposure) {
        void applyToCamera(stream, shortExposureConstraints(stream));
      }
      options.onProcessing?.(Number(status));
    });
    onEvent("frameSentThrough", (/** @type {unknown} */ sent, /** @type {unknown} */ timestampUs) => {
      const tMs = microsToMs(timestampUs);
      meter.frame(sent === true);
      if (sent === true && tMs != null) options.onSent?.(tMs);
    });
    onEvent("error", (/** @type {unknown} */ code, /** @type {unknown} */ message) => {
      if (phase === "stopping" || phase === "idle") return;
      if (typeof message === "string" && keyInUse && message.includes(keyInUse)) {
        /* The SDK text can echo the key. The public line does not. */
      }
      if (Number(code) === 14) forgetCameraMode();
      emitError(code);
      void stop();
    });
  }

  /**
   * Unplugging the camera ends its track. Without this the picture freezes
   * and nothing is reported. Our own stop does not fire this event.
   * @param {unknown} media
   */
  function watchTrack(media) {
    const track = videoTrack(media);
    if (!track || typeof track.addEventListener !== "function") return;
    track.addEventListener("ended", () => {
      if (stream !== media || (phase !== "running" && phase !== "starting")) return;
      forgetCameraMode();
      emitError("camera-busy");
      void stop();
    });
  }

  /**
   * @param {number} seen
   */
  function cancelled(seen) {
    return seen !== generation;
  }

  /**
   * @param {{ apiKey?: string, deviceId?: string, largePicture?: boolean, adultConfirmed?: boolean, cameraConsent?: boolean, freshCamera?: boolean }} opts
   * @param {number} seen
   */
  async function startBody(opts, seen) {
    if (phase !== "idle" || cancelled(seen)) {
      if (phase !== "idle") throw coded("already-running", publicLine("already-running"));
      return { ok: false, message: "stopped" };
    }
    if (!opts || opts.adultConfirmed !== true || opts.cameraConsent !== true) {
      throw coded("consent-required", publicLine("consent-required"));
    }
    const apiKey = typeof opts.apiKey === "string" ? opts.apiKey.trim() : "";
    if (!apiKey) throw coded("key-missing", publicLine("key-missing"));
    phase = "starting";
    keyInUse = apiKey;
    lastPacketMs = null;
    lastEmittedMs = null;
    arrivals.length = 0;
    registerSessionStop(stop);
    /** @type {unknown} */
    let localStream = null;
    /** @type {unknown} */
    let localSdk = null;
    // While the camera is opened, slow modes are stopped on purpose. After that only an unplug ends the track.
    let cameraOpen = false;
    try {
      await ensureDecoder();
      if (cancelled(seen) || phase !== "starting") return { ok: false, message: "stopped" };
      keepAwake(true);
      const deviceId = typeof opts.deviceId === "string" ? opts.deviceId.trim() : "";
      const large = opts.largePicture === true;
      if (opts.freshCamera === true || workingMode?.deviceId !== deviceId || workingMode.large !== large) forgetCameraMode();
      const camera = await openCamera({
        getUserMedia: openWithin,
        stopStream: stopStreamTracks,
        deviceId,
        large,
        measure: options.measureRate,
        wait: options.wait,
        cancelled: () => cancelled(seen) || phase !== "starting",
        onOpen(opened) {
          localStream = opened;
          stream = opened;
        },
        remembered: workingMode,
      });
      localStream = camera.stream;
      if (cancelled(seen) || phase !== "starting") {
        stopStreamTracks(localStream);
        return { ok: false, message: "stopped" };
      }
      stream = localStream;
      cameraOpen = true;
      // Unplugged before anyone listened. "ended" does not fire again, so the picture would stay empty.
      if (trackEnded(localStream)) throw coded("camera-busy", publicLine("camera-busy"));
      const { report } = camera;
      if (report.measuredFps != null && report.measuredFps >= GOOD_RATE) {
        workingMode = { deviceId, large, mode: report.mode, shortExposure: report.shortExposure };
      }
      watchTrack(localStream);
      options.onCamera?.(report);
      options.onStream?.(localStream);
      const size = streamSize(localStream);
      localSdk = await createSdk({
        apiKey,
        requestedMetrics: faceMetricIds(options.talking === true),
        enableTelemetry: false,
      });
      if (cancelled(seen) || phase !== "starting") {
        await releaseSdk(localSdk, releaseMs);
        stopStreamTracks(localStream);
        if (stream === localStream) stream = null;
        options.onStream?.(null);
        return { ok: false, message: "stopped" };
      }
      const opened = asRecord(localSdk);
      if (
        !opened ||
        typeof opened.useMediaStream !== "function" ||
        typeof opened.start !== "function"
      ) {
        throw coded("configuration", publicLine("configuration"));
      }
      sdk = localSdk;
      wire(localSdk, size, report.shortExposure);
      phone = report.phone === true;
      startMeter(report.measuredFps);
      opened.useMediaStream(localStream);
      await opened.start();
      if (cancelled(seen) || phase !== "starting") {
        await releaseSdk(localSdk, releaseMs);
        stopStreamTracks(localStream);
        sdk = null;
        if (stream === localStream) stream = null;
        options.onStream?.(null);
        return { ok: false, message: "stopped" };
      }
      phase = "running";
      options.onStatus?.("running");
      return { ok: true };
    } catch (error) {
      const unplugged = cameraOpen && !cancelled(seen) && trackEnded(localStream);
      stopMeter();
      if (unplugged) forgetCameraMode();
      await releaseSdk(localSdk ?? sdk, releaseMs);
      stopStreamTracks(localStream ?? stream);
      if (stream === localStream) stream = null;
      if (sdk === localSdk) sdk = null;
      keepAwake(false);
      options.onStream?.(null);
      if (phase === "starting") phase = "idle";
      keyInUse = "";
      // The SDK only says that the track cannot be used. The person needs to know that the camera is gone.
      let wrapped = unplugged ? coded("camera-busy", publicLine("camera-busy")) : toPublicError(error, apiKey);
      if (!cancelled(seen) && /^camera-/.test(String(wrapped.code)) && (await cameraBlocked())) {
        wrapped = coded("permission-denied", publicLine("permission-denied"));
      }
      if (cancelled(seen)) return { ok: false, message: "stopped" };
      options.onError?.({
        code: wrapped.code,
        message: wrapped.message,
        reconnect: false,
      });
      throw wrapped;
    } finally {
      if (cancelled(seen) && phase === "starting") {
        phase = "idle";
        keyInUse = "";
      }
    }
  }

  async function stopBody() {
    const localSdk = sdk;
    const localStream = stream;
    sdk = null;
    stream = null;
    phase = "stopping";
    stopMeter();
    stopStreamTracks(localStream);
    await releaseSdk(localSdk, releaseMs);
    phase = "idle";
    keyInUse = "";
    arrivals.length = 0;
    keepAwake(false);
    clearSessionStop(stop);
    options.onStream?.(null);
    options.onStatus?.("idle");
  }

  /**
   * @param {{ apiKey?: string, deviceId?: string, largePicture?: boolean, adultConfirmed?: boolean, cameraConsent?: boolean, freshCamera?: boolean }} opts
   */
  function start(opts) {
    if (phase !== "idle" || pendingStart) {
      return Promise.reject(coded("already-running", publicLine("already-running")));
    }
    pendingStart = true;
    const seen = generation;
    const job = chain.then(async () => {
      try {
        return await startBody(opts, seen);
      } finally {
        pendingStart = false;
      }
    });
    chain = job.then(
      () => undefined,
      () => undefined,
    );
    return job;
  }

  function stop() {
    generation += 1;
    giveUpOpening?.();
    if (phase === "starting" || phase === "running") phase = "stopping";
    stopStreamTracks(stream);
    stream = null;
    options.onStream?.(null);
    const job = chain.then(() => stopBody());
    chain = job.then(
      () => undefined,
      () => undefined,
    );
    return job;
  }

  return {
    start,
    stop,
    status() {
      return phase;
    },
    cameraNow() {
      return stream ? readTrackMode(stream) : null;
    },
    /** The newest seconds of the camera and of SmartSpectra. */
    speedNow() {
      return meter.now();
    },
    /** Both speeds over the whole camera start, for a saved file. It stays after the stop. */
    speedReport() {
      return meter.report();
    },
  };
}

/**
 * Esc, leaving the page, and window close all release the session.
 * @param {FaceSession} session
 * @param {{ addEventListener: (type: string, fn: (event: { key?: string }) => void) => void, removeEventListener: (type: string, fn: (event: { key?: string }) => void) => void }} target
 */
export function bindPageRelease(session, target) {
  const stop = () => {
    void session.stop();
  };
  /** @param {{ key?: string }} event */
  const onKey = (event) => {
    if (event?.key === "Escape") stop();
  };
  target.addEventListener("keydown", onKey);
  target.addEventListener("pagehide", stop);
  target.addEventListener("beforeunload", stop);
  return () => {
    target.removeEventListener("keydown", onKey);
    target.removeEventListener("pagehide", stop);
    target.removeEventListener("beforeunload", stop);
  };
}
