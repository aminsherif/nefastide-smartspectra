// @ts-check
/**
 * Open the webcam, read what it really delivers, and try another mode when it
 * is slow. Nothing here changes a frame-rate number. It only looks for camera
 * settings that deliver more frames.
 *
 * Two webcam habits matter on Windows laptops:
 * - In dim light automatic exposure keeps the shutter open longer than one
 *   frame, so a "30 fps" camera delivers 15.
 * - The SDK sets exposure to manual once it is running, which keeps whatever
 *   shutter time automatic exposure had reached, slow or not.
 */

/** The camera test needs 25. Leave a margin before calling a mode good. */
export const GOOD_RATE = 27;

/** Automatic exposure and white balance need about a second to settle. */
const SETTLE_RATE_MS = 1_200;
const MEASURE_RATE_MS = 1_000;
/** A phone over Wi-Fi can need several seconds for its first picture. */
const FIRST_PICTURE_MS = 8_000;

/** Exposure time is in units of 100 microseconds. 312 is about 1/32 second. */
export const FRAME_SAFE_EXPOSURE = 312;

/** Waits between tries when another app still holds the camera. */
const BUSY_WAITS_MS = Object.freeze([500, 1_500]);

/**
 * @typedef {{ id: string, width: number, height: number, minFrameRate?: number }} CameraMode
 * @typedef {{
 *   width: number | null,
 *   height: number | null,
 *   frameRate: number | null,
 *   exposureMode: string,
 *   exposureTime: number | null,
 * }} TrackMode
 * @typedef {{ mode: string, shortExposure: boolean, fps: number | null, given: TrackMode }} ModeAttempt
 * @typedef {{
 *   requested: { width: number, height: number, frameRate: number },
 *   mode: string,
 *   given: TrackMode,
 *   measuredFps: number | null,
 *   shortExposure: boolean,
 *   usedDefaultCamera: boolean,
 *   phone: boolean,
 *   busyRetries: number,
 *   attempts: ModeAttempt[],
 * }} CameraReport
 */

/** @type {readonly CameraMode[]} */
export const CAMERA_MODES = Object.freeze([
  { id: "640x480", width: 640, height: 480 },
  { id: "640x360", width: 640, height: 360, minFrameRate: 25 },
  { id: "1280x720", width: 1280, height: 720, minFrameRate: 25 },
]);

/** When the person asked for the larger picture. A camera that is slow or cannot do it falls back to the usual ones. */
const LARGE_FIRST = Object.freeze([CAMERA_MODES[2], CAMERA_MODES[0], CAMERA_MODES[1]]);

/**
 * @param {unknown} value
 * @returns {Record<string, unknown> | null}
 */
function asRecord(value) {
  return value && typeof value === "object" ? /** @type {Record<string, unknown>} */ (value) : null;
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function positive(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * @param {unknown} deviceId
 * @param {CameraMode} [mode]
 */
export function modeConstraints(deviceId, mode = CAMERA_MODES[0]) {
  /** @type {Record<string, unknown>} */
  const video = {
    width: { ideal: mode.width },
    height: { ideal: mode.height },
    frameRate: mode.minFrameRate ? { ideal: 30, min: mode.minFrameRate } : { ideal: 30 },
  };
  if (typeof deviceId === "string" && deviceId.trim()) {
    video.deviceId = { exact: deviceId.trim() };
  }
  return { audio: false, video };
}

/**
 * @param {unknown} stream
 * @returns {Record<string, unknown> | null}
 */
export function videoTrack(stream) {
  const record = asRecord(stream);
  const read =
    record && typeof record.getVideoTracks === "function" ? record.getVideoTracks() : [];
  return Array.isArray(read) ? asRecord(read[0]) : null;
}

/**
 * The settings the camera really gave, not the ones that were asked for.
 * The device name is left out.
 * @param {unknown} stream
 * @returns {TrackMode}
 */
export function readTrackMode(stream) {
  const track = videoTrack(stream);
  const settings =
    track && typeof track.getSettings === "function" ? asRecord(track.getSettings()) : null;
  return {
    width: positive(settings?.width),
    height: positive(settings?.height),
    frameRate: positive(settings?.frameRate),
    exposureMode: typeof settings?.exposureMode === "string" ? settings.exposureMode : "",
    exposureTime: positive(settings?.exposureTime),
  };
}

/** @param {unknown} stream */
function capabilitiesOf(stream) {
  const track = videoTrack(stream);
  try {
    return track && typeof track.getCapabilities === "function"
      ? asRecord(track.getCapabilities())
      : null;
  } catch {
    return null;
  }
}

/**
 * Constraints that keep the shutter shorter than one frame, or null when the
 * camera does not offer manual exposure time.
 * @param {unknown} stream
 */
export function shortExposureConstraints(stream) {
  const caps = capabilitiesOf(stream);
  const modes = caps?.exposureMode;
  const range = asRecord(caps?.exposureTime);
  const min = positive(range?.min);
  const max = positive(range?.max);
  if (!Array.isArray(modes) || !modes.includes("manual") || min == null || max == null) return null;
  if (min > FRAME_SAFE_EXPOSURE) return null;
  const step = positive(range?.step) ?? 0;
  let time = Math.min(max, FRAME_SAFE_EXPOSURE);
  if (step > 0) time = min + Math.floor((time - min) / step) * step;
  return { advanced: [{ exposureMode: "manual", exposureTime: time }] };
}

/**
 * @param {unknown} stream
 * @param {unknown} constraints
 * @returns {Promise<boolean>}
 */
export async function applyToCamera(stream, constraints) {
  const track = videoTrack(stream);
  if (!constraints || !track || typeof track.applyConstraints !== "function") return false;
  try {
    await track.applyConstraints(constraints);
    return true;
  } catch {
    return false;
  }
}

/**
 * A webcam can still be in manual exposure from an earlier session or another
 * app. Put it back to automatic so it can adjust to the light in the room.
 * @param {unknown} stream
 */
export async function releaseStuckExposure(stream) {
  const modes = capabilitiesOf(stream)?.exposureMode;
  if (readTrackMode(stream).exposureMode !== "manual") return false;
  if (!Array.isArray(modes) || !modes.includes("continuous")) return false;
  return applyToCamera(stream, { advanced: [{ exposureMode: "continuous" }] });
}

/**
 * Frames per second the camera delivers, counted before any drawing.
 * Null when this page cannot count them.
 * @param {unknown} stream
 * @param {{ settleMs?: number, spanMs?: number, firstMs?: number }} [options]
 * @returns {Promise<number | null>}
 */
export async function measureStreamRate(stream, options = {}) {
  const settleMs = options.settleMs ?? SETTLE_RATE_MS;
  const spanMs = options.spanMs ?? MEASURE_RATE_MS;
  const Processor = /** @type {any} */ (globalThis).MediaStreamTrackProcessor;
  const track = videoTrack(stream);
  if (typeof Processor !== "function" || !track || typeof track.clone !== "function") return null;
  const copy = /** @type {any} */ (track.clone());
  let first = 0;
  let last = 0;
  let opened = 0;
  let count = 0;
  /** @type {any} */
  let reader = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  try {
    reader = new Processor({ track: copy }).readable.getReader();
    // A camera that opens but never sends a frame must not hang the start.
    const limit = (/** @type {number} */ ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void reader.cancel().catch(() => undefined);
      }, ms);
    };
    limit(options.firstMs ?? FIRST_PICTURE_MS);
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      next.value?.close?.();
      const at = performance.now();
      if (opened === 0) {
        // The camera settles from its first picture on, not from the moment it was opened.
        opened = at;
        limit(settleMs + spanMs + 1_500);
      }
      if (at - opened < settleMs) continue;
      if (count === 0) first = at;
      last = at;
      count += 1;
      if (at - first >= spanMs) break;
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    try {
      void reader?.cancel().catch(() => undefined);
    } catch {
      /* already closed */
    }
    copy.stop?.();
  }
  if (count < 2 || !(last > first)) return 0;
  return ((count - 1) * 1000) / (last - first);
}

/**
 * Windows shows a phone over Wi-Fi as a virtual camera, and says so in the name.
 * Only this yes or no is kept. The name itself can hold a person's name.
 * @param {unknown} stream
 */
export function looksLikePhone(stream) {
  const label = videoTrack(stream)?.label;
  return typeof label === "string" && /virtual camera/i.test(label);
}

/** @param {unknown} error */
function errorName(error) {
  const name = asRecord(error)?.name;
  return typeof name === "string" ? name : "";
}

/** @param {number} ms */
function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Open the camera. When it is slow, try a shorter exposure and then the other
 * modes, and keep whichever delivered the most frames.
 * @param {{
 *   getUserMedia: (constraints: unknown) => Promise<unknown>,
 *   stopStream: (stream: unknown) => void,
 *   deviceId?: string,
 *   large?: boolean,
 *   measure?: (stream: unknown) => Promise<number | null>,
 *   wait?: (ms: number) => Promise<unknown>,
 *   cancelled?: () => boolean,
 *   onOpen?: (stream: unknown) => void,
 *   remembered?: { mode: string, shortExposure: boolean } | null,
 * }} options
 * @returns {Promise<{ stream: unknown, report: CameraReport }>}
 */
export async function openCamera(options) {
  const { getUserMedia, stopStream } = options;
  const measure = options.measure ?? measureStreamRate;
  const wait = options.wait ?? pause;
  const cancelled = options.cancelled ?? (() => false);
  const modes = options.large === true ? LARGE_FIRST : CAMERA_MODES;
  /** Every camera can do this one, so an error here is the camera itself. */
  const plain = CAMERA_MODES[0];
  let deviceId = typeof options.deviceId === "string" ? options.deviceId.trim() : "";
  let usedDefaultCamera = false;
  let busyRetries = 0;

  /** @param {CameraMode} mode */
  async function open(mode) {
    for (let tries = 0; ; ) {
      try {
        const stream = await getUserMedia(modeConstraints(deviceId, mode));
        if (cancelled()) stopStream(stream);
        else options.onOpen?.(stream);
        return stream;
      } catch (error) {
        const name = errorName(error);
        if (cancelled()) throw error;
        // The chosen camera is gone. Use the one the computer has.
        const missing =
          name === "NotFoundError" || (name === "OverconstrainedError" && !mode.minFrameRate);
        if (deviceId && missing) {
          deviceId = "";
          usedDefaultCamera = true;
          continue;
        }
        const busy = name === "NotReadableError" || name === "AbortError";
        if (!busy || tries >= BUSY_WAITS_MS.length) throw error;
        await wait(BUSY_WAITS_MS[tries]);
        // The person left while the app waited. Do not open the camera for nobody.
        if (cancelled()) throw error;
        tries += 1;
        busyRetries += 1;
      }
    }
  }

  /** @type {ModeAttempt[]} */
  const attempts = [];
  /**
   * @param {unknown} stream
   * @param {CameraMode} mode
   * @param {boolean} shortExposure
   */
  async function rate(stream, mode, shortExposure) {
    const fps = await measure(stream);
    const attempt = { mode: mode.id, shortExposure, fps, given: readTrackMode(stream) };
    attempts.push(attempt);
    return attempt;
  }

  /**
   * @param {unknown} stream
   * @param {string} mode
   * @param {boolean} shortExposure
   * @param {number | null} fps
   */
  function done(stream, mode, shortExposure, fps) {
    return {
      stream,
      report: {
        requested: { width: modes[0].width, height: modes[0].height, frameRate: 30 },
        mode,
        given: readTrackMode(stream),
        measuredFps: fps,
        shortExposure,
        usedDefaultCamera,
        phone: looksLikePhone(stream),
        busyRetries,
        attempts,
      },
    };
  }

  const known = options.remembered
    ? CAMERA_MODES.find((mode) => mode.id === options.remembered?.mode)
    : undefined;
  if (known) {
    try {
      const stream = await open(known);
      const short =
        options.remembered?.shortExposure === true &&
        (await applyToCamera(stream, shortExposureConstraints(stream)));
      return done(stream, known.id, short, null);
    } catch (error) {
      if (cancelled() || errorName(error) !== "OverconstrainedError") throw error;
    }
  }

  /** @type {ModeAttempt | null} */
  let best = null;
  /** @type {unknown} */
  let current = null;
  /** @type {ModeAttempt | null} */
  let live = null;
  for (const mode of modes) {
    if (current) stopStream(current);
    try {
      current = await open(mode);
    } catch (error) {
      if (mode === plain || cancelled()) throw error;
      current = null;
      live = null;
      continue;
    }
    if (cancelled()) return done(current, mode.id, false, null);
    await releaseStuckExposure(current);
    live = await rate(current, mode, false);
    if (live.fps == null || cancelled()) return done(current, mode.id, false, live.fps);
    if (best == null || live.fps > (best.fps ?? 0)) best = live;
    if (live.fps >= GOOD_RATE) break;
    // Another size does not make the Wi-Fi faster, and each new start can lose the phone.
    if (looksLikePhone(current) && mode === plain) break;
    if (await applyToCamera(current, shortExposureConstraints(current))) {
      live = await rate(current, mode, true);
      if (live.fps == null || cancelled()) return done(current, mode.id, true, live.fps);
      if (live.fps > (best.fps ?? 0)) best = live;
      if (live.fps >= GOOD_RATE) break;
    }
  }

  const winner = /** @type {ModeAttempt} */ (best);
  if (current && live === winner) {
    return done(current, winner.mode, winner.shortExposure, winner.fps);
  }
  if (current) stopStream(current);
  const mode = CAMERA_MODES.find((item) => item.id === winner.mode) ?? CAMERA_MODES[0];
  let stream;
  try {
    stream = await open(mode);
  } catch (error) {
    // A camera that gave a slow picture a moment ago is still worth more than none.
    if (cancelled() || mode === plain) throw error;
    return done(await open(plain), plain.id, false, attempts.find((attempt) => attempt.mode === plain.id)?.fps ?? null);
  }
  if (winner.shortExposure) await applyToCamera(stream, shortExposureConstraints(stream));
  else await releaseStuckExposure(stream);
  return done(stream, winner.mode, winner.shortExposure, winner.fps);
}
