// @ts-check
/**
 * Honest labels for where a number came from, and when it must stay hidden.
 */

export const SCRIPTED_ORIGIN = "scripted";

/**
 * @param {unknown} frame
 * @returns {"scripted" | ""}
 */
export function frameOrigin(frame) {
  if (!frame || typeof frame !== "object") return "";
  return /** @type {{ origin?: unknown }} */ (frame).origin === SCRIPTED_ORIGIN ? "scripted" : "";
}

/**
 * Scripted replay accepts only scripted frames.
 * A live or file session never accepts a scripted frame.
 * @param {boolean} replayOn
 * @param {unknown} frame
 * @returns {boolean}
 */
export function frameOriginAllowed(replayOn, frame) {
  const scripted = frameOrigin(frame) === "scripted";
  return replayOn === true ? scripted : !scripted;
}

/**
 * The mode label stays first. Locked and source are added beside it, never instead of it.
 * A stale line replaces the rest, because the number is no longer fresh.
 * @param {{ stale?: string, mode?: string, locked?: string, source?: string, warm?: string }} input
 * @returns {string}
 */
export function pillDetailText(input) {
  if (!input || typeof input !== "object") return "";
  if (input.stale) return input.stale;
  /** @type {string[]} */
  const parts = [];
  if (input.mode) parts.push(input.mode);
  if (input.locked) parts.push(input.locked);
  if (input.source && input.source !== input.locked && input.source !== input.mode) parts.push(input.source);
  if (parts.length === 0 && input.warm) parts.push(input.warm);
  return parts.join(" · ");
}

/**
 * Ready must not survive a stopped session.
 * @param {{ run?: unknown, readiness?: unknown }} input
 * @returns {"statusOff" | "statusReady" | "statusLimited" | "statusBlocked" | "statusUnclear" | "settling"}
 */
export function cameraValueKey(input) {
  if (input?.run === "idle") return "statusOff";
  if (input?.readiness === "Ready") return "statusReady";
  if (input?.readiness === "Limited") return "statusLimited";
  if (input?.readiness === "Blocked") return "statusBlocked";
  if (input?.readiness === "Inconclusive") return "statusUnclear";
  return "settling";
}

/**
 * The sticky pin follows the session that is actually running.
 * @param {{ replayOn?: boolean, fileOn?: boolean, ended?: boolean, run?: string }} input
 * @returns {"samplePin" | "filePin" | "livePin" | "endedPin" | "fileEndedPin"}
 */
export function livePinKey(input) {
  if (input?.replayOn === true) return "samplePin";
  const stopped = input?.ended === true || input?.run === "idle";
  if (stopped && input?.fileOn === true) return "fileEndedPin";
  if (stopped) return "endedPin";
  if (input?.fileOn === true) return "filePin";
  return "livePin";
}

/**
 * These endings must drop the last readiness verdict so the screen cannot keep saying Ready.
 * They also stop the pacer tone. The camera is already gone, so the drone must not continue.
 * @param {unknown} status
 * @returns {{ clearReadiness: boolean, ended: boolean, stopAudio: boolean }}
 */
export function sessionEndEffects(status) {
  if (status === "session-ended" || status === "session-error" || status === "file-ended") {
    return { clearReadiness: true, ended: true, stopAudio: true };
  }
  return { clearReadiness: false, ended: false, stopAudio: false };
}

/**
 * Hide numbers while the picture is too slow. A later ready cue or a recovered frame rate shows them again.
 * Metrics that arrive during the hold are not accepted.
 * @param {{ held?: boolean, kind?: string, cue?: string }} input
 * @returns {{ held: boolean, hideNumbers: boolean, acceptMetrics: boolean }}
 */
export function lowFpsGate(input) {
  const kind = input?.kind ?? "";
  const cue = input?.cue ?? "";
  if (kind === "low-fps" || cue === "lowFps") {
    return { held: true, hideNumbers: true, acceptMetrics: false };
  }
  if (kind === "fps-ok" || cue === "ready") {
    return { held: false, hideNumbers: false, acceptMetrics: true };
  }
  if (input?.held === true) {
    return { held: true, hideNumbers: true, acceptMetrics: false };
  }
  return { held: false, hideNumbers: false, acceptMetrics: true };
}
