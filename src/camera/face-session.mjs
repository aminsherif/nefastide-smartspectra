// @ts-check
import { clearSessionStop, registerSessionStop } from "./active-session.mjs";
import { classifySdkError, faceMetricIds } from "../stability-gate.mjs";

/**
 * Landmark scale. check on a real face.
 *
 * Installed SDK types (`js/messages/generated.d.ts`):
 * - `metrics.face.landmarks[].value` is `Point2dFloat[]` (`x` and `y` floats).
 * - `Point2dFloat` is "a 2D point with floating-point coordinates. Used for
 *   precise positioning, normalized coordinates, and sub-pixel accuracy."
 * - `Point2dInt32` is "a 2D point with integer coordinates. Used for
 *   pixel-based coordinate systems and discrete positioning." Landmarks do
 *   not use that type.
 * The types do not state a numeric range or a point count. Do not assume
 * 478 points, and do not assume the values are pixels or 0 to 1.
 *
 * If every finite absolute coordinate in the set is at most 1.5, treat the
 * set as normalized and multiply by the frame size. Otherwise treat the
 * values as pixels.
 */
export const NORMALIZED_ABS_LIMIT = 1.5;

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
 * }} FaceFrame
 * @typedef {{
 *   getUserMedia?: (constraints: unknown) => Promise<unknown>,
 *   createSdk?: (options: { apiKey: string, requestedMetrics: number[], enableTelemetry: false }) => Promise<unknown> | unknown,
 *   decodeMetrics?: (buf: Uint8Array) => unknown,
 *   now?: () => number,
 *   onFrame?: (frame: FaceFrame) => void,
 *   onQuality?: (code: unknown) => void,
 *   onError?: (info: { code: unknown, message: string, reconnect: false }) => void,
 *   onFps?: (fps: number) => void,
 *   onStatus?: (status: string) => void,
 *   onStream?: (stream: unknown) => void,
 * }} FaceSessionOptions
 * @typedef {{
 *   start: (opts: { apiKey?: string, deviceId?: string, adultConfirmed?: boolean, cameraConsent?: boolean }) => Promise<{ ok: boolean, message?: string }>,
 *   stop: () => Promise<void>,
 *   status: () => string,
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
  const normalized = finite.every(
    (point) =>
      Math.abs(point.x) <= NORMALIZED_ABS_LIMIT && Math.abs(point.y) <= NORMALIZED_ABS_LIMIT,
  );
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

  /** @type {{ points: (LandmarkPoint | null)[], stable: boolean, reset: boolean, rawMs: number | null }[]} */
  const entries = landmarks.map((item) => {
    const record = asRecord(item);
    return {
      points: scaleLandmarkPoints(record?.value, width, height),
      stable: record?.stable === true,
      reset: record?.reset === true,
      rawMs: record ? microsToMs(record.timestamp) : null,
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
  /** @type {Record<string, unknown>} */
  const video = {
    width: { ideal: 640 },
    height: { ideal: 480 },
    frameRate: { ideal: 30 },
  };
  if (typeof deviceId === "string" && deviceId.trim()) {
    video.deviceId = { exact: deviceId.trim() };
  }
  return { audio: false, video };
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
export function stopStreamTracks(media) {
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

/**
 * @param {unknown} code
 */
function publicLine(code) {
  if (code === "already-running") return "A camera session is already running.";
  if (code === "consent-required") return "Confirm the age and camera agreements first.";
  if (code === "key-missing") return "Add an API key before starting the camera.";
  if (code === "camera-unavailable") return "The camera could not be opened.";
  if (code === "decode") return "The face reading could not be read.";
  const kind = classifySdkError(code, "");
  if (kind === "session-ended") return "The camera stopped because frames stayed too slow.";
  if (kind === "key-rejected") return "The API key was rejected.";
  if (kind === "camera-unavailable") return "The camera could not be opened.";
  if (kind === "configuration") return "The camera session was not configured.";
  if (kind === "credits") return "The API key has no remaining credit.";
  if (kind === "reconnecting" || kind === "low-fps") {
    return "The camera session stopped. It will not reconnect by itself.";
  }
  return "The camera session stopped.";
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
    name === "NotReadableError"
  ) {
    if (name === "NotAllowedError" || name === "NotFoundError" || name === "NotReadableError") {
      code = "camera-unavailable";
    }
  }
  let message = publicLine(code);
  if (apiKey && message.includes(apiKey)) message = message.split(apiKey).join("[redacted]");
  return coded(code ?? "session-error", message);
}

/**
 * The renderer SDK posts this object, including the API key, to main.
 * Telemetry stays on unless `enableTelemetry` is false. Omitting
 * `requestedMetrics` selects the SDK's default bundle, so the two face ids
 * are always passed.
 * @param {{ apiKey: string, requestedMetrics: number[], enableTelemetry: false }} options
 */
async function defaultCreateSdk(options) {
  const sdkModule = await import("@smartspectra/node-sdk/renderer");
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

/**
 * @param {unknown} instance
 */
async function releaseSdk(instance) {
  const record = asRecord(instance);
  if (!record) return;
  if (typeof record.stop === "function") {
    try {
      await record.stop.call(record);
    } catch {
      /* still destroy */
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
  /** @type {((buf: Uint8Array) => unknown) | null} */
  let decoder = typeof options.decodeMetrics === "function" ? options.decodeMetrics : null;

  async function ensureDecoder() {
    if (decoder) return decoder;
    const mod = await import("@smartspectra/node-sdk/messages");
    decoder = (buf) => mod.decodeMetrics(buf);
    return decoder;
  }

  /** @param {unknown} code */
  function emitError(code) {
    options.onError?.({
      code,
      message: publicLine(code),
      reconnect: false,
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
   */
  function wire(instance, size) {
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
    onEvent("validationStatus", (/** @type {unknown} */ code) => {
      options.onQuality?.(code);
    });
    onEvent("error", (/** @type {unknown} */ code, /** @type {unknown} */ message) => {
      if (phase === "stopping" || phase === "idle") return;
      if (typeof message === "string" && keyInUse && message.includes(keyInUse)) {
        /* The SDK text can echo the key. The public line does not. */
      }
      emitError(code);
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
   * @param {{ apiKey?: string, deviceId?: string, adultConfirmed?: boolean, cameraConsent?: boolean }} opts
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
    try {
      await ensureDecoder();
      if (cancelled(seen) || phase !== "starting") return { ok: false, message: "stopped" };
      localStream = await getUserMedia(captureConstraints(opts.deviceId));
      if (cancelled(seen) || phase !== "starting") {
        stopStreamTracks(localStream);
        return { ok: false, message: "stopped" };
      }
      stream = localStream;
      options.onStream?.(localStream);
      const size = streamSize(localStream);
      localSdk = await createSdk({
        apiKey,
        requestedMetrics: faceMetricIds(),
        enableTelemetry: false,
      });
      if (cancelled(seen) || phase !== "starting") {
        await releaseSdk(localSdk);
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
      wire(localSdk, size);
      opened.useMediaStream(localStream);
      await opened.start();
      if (cancelled(seen) || phase !== "starting") {
        await releaseSdk(localSdk);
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
      await releaseSdk(localSdk ?? sdk);
      stopStreamTracks(localStream ?? stream);
      if (stream === localStream) stream = null;
      if (sdk === localSdk) sdk = null;
      options.onStream?.(null);
      if (phase === "starting") phase = "idle";
      keyInUse = "";
      const wrapped = toPublicError(error, apiKey);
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
    stopStreamTracks(localStream);
    await releaseSdk(localSdk);
    phase = "idle";
    keyInUse = "";
    arrivals.length = 0;
    clearSessionStop(stop);
    options.onStream?.(null);
    options.onStatus?.("idle");
  }

  /**
   * @param {{ apiKey?: string, deviceId?: string, adultConfirmed?: boolean, cameraConsent?: boolean }} opts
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
