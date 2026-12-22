// @ts-check

export const RECONNECT_CAP = 6;

/**
 * Both flags must be explicit booleans from the user action.
 * @param {{ adultConfirmed?: unknown, cameraConsent?: unknown } | null | undefined} opts
 */
export function consentAccepted(opts) {
  return Boolean(opts) && opts.adultConfirmed === true && opts.cameraConsent === true;
}

/**
 * A video file does not open the camera, so camera consent is not required.
 * Age confirmation still is.
 * @param {{ adultConfirmed?: unknown } | null | undefined} opts
 */
export function adultConfirmed(opts) {
  return Boolean(opts) && opts.adultConfirmed === true;
}

/** The only external document this app will open. */
export const PRIVACY_DOC_URL = "https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy";

/**
 * @param {unknown} url
 */
export function allowedDocUrl(url) {
  return url === PRIVACY_DOC_URL;
}

/**
 * @param {unknown} retryCount
 * @returns {{ action: "give-up", status: "session-error" } | { action: "retry", status: "reconnecting", delayMs: number }}
 */
export function reconnectPlan(retryCount) {
  const count = typeof retryCount === "number" ? retryCount : 0;
  if (count > RECONNECT_CAP) return { action: "give-up", status: "session-error" };
  return {
    action: "retry",
    status: "reconnecting",
    delayMs: Math.min(8000, 1500 * count),
  };
}

export function createGenerationLock() {
  let generation = 0;
  return {
    current() {
      return generation;
    },
    bump() {
      generation += 1;
      return generation;
    },
    isCurrent(ticket) {
      return ticket === generation;
    },
  };
}

/**
 * Missing decoder must fail loudly. An identity function would hide empty readings.
 * @param {unknown} decodeMetrics
 */
export function requireDecoder(decodeMetrics) {
  if (typeof decodeMetrics !== "function") {
    const error = new Error("sdk-decoder-missing");
    error.code = "sdk-decoder-missing";
    throw error;
  }
  return decodeMetrics;
}

/**
 * @param {unknown} error
 */
export function isDecoderMissing(error) {
  if (!error || typeof error !== "object") return false;
  const code = /** @type {{ code?: unknown, message?: unknown }} */ (error).code;
  const message = /** @type {{ message?: unknown }} */ (error).message;
  return code === "sdk-decoder-missing" || message === "sdk-decoder-missing";
}

/**
 * Configuration failure may retry once with breathing signals only.
 * @param {{ status: string, breathingOnly: boolean, alreadyUsed: boolean }} input
 */
export function breathingFallback(input) {
  return input.status === "configuration" && input.breathingOnly !== true && input.alreadyUsed !== true;
}

/**
 * Drop talking first, then pulse, then stop. Never invent a replacement signal.
 * @param {{ status?: unknown, includeTalking?: unknown, breathingOnly?: unknown }} input
 * @returns {{ action: "drop-talking" | "breathing-only" | "stop" }}
 */
export function metricAttemptPlan(input) {
  if (!input || input.status !== "configuration") return { action: "stop" };
  if (input.includeTalking === true) return { action: "drop-talking" };
  if (input.breathingOnly !== true) return { action: "breathing-only" };
  return { action: "stop" };
}

/**
 * Breathing-only mode does not request talking. Say so. Do not pretend the guard is on.
 * @param {{ breathingOnly?: unknown, includeTalking?: unknown }} input
 * @returns {"" | "talking-guard-off"}
 */
export function talkingGuardStatus(input) {
  if (input?.breathingOnly === true && input?.includeTalking !== true) return "talking-guard-off";
  return "";
}

const FATAL = new Set(["configuration", "camera-unavailable", "key-rejected", "credits", "session-error"]);

/**
 * Map one SDK error onto the public status path.
 * Error 14 (session ended) must not schedule a reconnect, even when retryable is true.
 * A false retryable flag must not schedule a reconnect for any other code either.
 * @param {unknown} code
 * @param {unknown} message
 * @param {{ classify: (code: unknown, message: unknown) => string, onStatus: (status: string) => void, onStop: () => void, onReconnect: () => void }} handlers
 * @param {unknown} [retryable]
 */
export function handleSdkError(code, message, handlers, retryable) {
  const status = handlers.classify(code, message);
  if (status === "session-ended") {
    handlers.onStatus("session-ended");
    handlers.onStop();
    return status;
  }
  if (status === "reconnecting") {
    if (retryable === false) {
      handlers.onStatus("session-error");
      handlers.onStop();
      return "session-error";
    }
    handlers.onReconnect();
    return status;
  }
  handlers.onStatus(status);
  if (FATAL.has(status)) handlers.onStop();
  return status;
}

/**
 * Processing status is not an error code. 5 here is kError, not kNetworkError.
 * kError ends the session. The host must release the camera. It must not reconnect.
 * @param {unknown} status
 * @param {{ running?: number, idle?: number, starting?: number, error?: number }} [codes]
 * @returns {"running" | "sdk-starting" | "idle" | "session-error" | "ignore"}
 */
export function processingReaction(status, codes = {}) {
  const running = codes.running ?? 3;
  const idle = codes.idle ?? 1;
  const starting = codes.starting ?? 2;
  const errored = codes.error ?? 5;
  if (status === running) return "running";
  if (status === starting) return "sdk-starting";
  if (status === errored) return "session-error";
  if (status === idle) return "idle";
  return "ignore";
}

/**
 * Idle after a file has been running means playback finished.
 * The host should tell the window and release the SDK. It must not reconnect.
 * Camera idle is not the same event.
 * @param {unknown} reaction
 * @param {unknown} sawRunning
 * @param {unknown} kind
 * @returns {"end-file" | "ignore"}
 */
export function fileIdleAction(reaction, sawRunning, kind) {
  if (reaction === "idle" && sawRunning === true && kind === "file") return "end-file";
  return "ignore";
}

/**
 * @param {{ on: (name: string, fn: (...args: any[]) => void) => void }} emitter
 * @param {{ classify: (code: unknown, message: unknown) => string, onStatus: (status: string) => void, onStop: () => void, onReconnect: () => void }} handlers
 */
export function bindSdkErrors(emitter, handlers) {
  emitter.on("error", (code, message, retryable) => {
    handleSdkError(code, message, handlers, retryable);
  });
}

/**
 * Downscale a camera buffer to a small RGBA preview. No BMP and no base64.
 * Returns null when the frame cannot be drawn or would be too large.
 * @param {Uint8Array | Buffer} buf
 * @param {number} width
 * @param {number} height
 * @param {number} stride
 * @param {number} pixelFormat
 */
export function frameToRgba(buf, width, height, stride, pixelFormat) {
  const format = Number(pixelFormat);
  const channels = format === 2 || format === 3 ? 4 : format === 0 || format === 1 ? 3 : 0;
  if (!channels || width < 2 || height < 2 || stride < channels) return null;
  const bytes = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const scale = Math.max(1, Math.ceil(width / 96));
  const outW = Math.max(1, Math.floor(width / scale));
  const outH = Math.max(1, Math.floor(height / scale));
  if (outW * outH * 4 > 80_000) return null;
  const rgba = new Uint8Array(outW * outH * 4);
  const bgr = format === 1 || format === 3;
  for (let y = 0; y < outH; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      const src = y * scale * stride + x * scale * channels;
      const di = (y * outW + x) * 4;
      if (src + 2 >= bytes.length) continue;
      if (bgr) {
        rgba[di] = bytes[src + 2] ?? 0;
        rgba[di + 1] = bytes[src + 1] ?? 0;
        rgba[di + 2] = bytes[src] ?? 0;
      } else {
        rgba[di] = bytes[src] ?? 0;
        rgba[di + 1] = bytes[src + 1] ?? 0;
        rgba[di + 2] = bytes[src + 2] ?? 0;
      }
      rgba[di + 3] = 255;
    }
  }
  return { width: outW, height: outH, rgba };
}
