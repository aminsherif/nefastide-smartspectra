// @ts-check
/**
 * Tracking guard. Time comes from the caller.
 *
 * Code names and numbers are the installed SDK ValidationCode values.
 * Light and camera tuning come only from kTooDark, kTooBright, and
 * kCameraTuning. This module does not read preview pixels.
 *
 * kExcessiveMotion and kFaceNotForward are real head movement, so they
 * block only after they last 500 ms. A missing face uses the same wait.
 */

/** How long a gap or a motion code must last before it blocks. */
export const TRACK_GAP_MS = 500;

/** SDK ValidationCode names used by this app. */
export const VALIDATION = Object.freeze({
  kOk: 0,
  kNoFaceFound: 1,
  kMultipleFacesFound: 2,
  kFaceNotCentered: 3,
  kFaceSizeOutOfRange: 4,
  kTooDark: 5,
  kTooBright: 6,
  kCameraTuning: 10,
  kFrameRateTooLow: 11,
  kExcessiveMotion: 12,
  kFaceTooClose: 13,
  kFaceTooFar: 14,
  kFaceTooHigh: 15,
  kFaceTooLow: 16,
  kFaceNotForward: 17,
});

const DELAYED = new Set(["kExcessiveMotion", "kFaceNotForward"]);

/** @type {Record<string, string>} */
const IMMEDIATE = {
  kMultipleFacesFound: "I can only follow one face. Ask the other person to step out of view.",
  kFaceNotCentered: "Move to the centre of the camera.",
  kFaceTooHigh: "Move down a little so your face is in the centre.",
  kFaceTooLow: "Move up a little so your face is in the centre.",
  kFaceTooClose: "Move back. You are too close.",
  kFaceTooFar: "Move closer. You are too far.",
  kFaceSizeOutOfRange: "Move so your face is not too close or too far.",
  kTooDark: "The light is too dim. Add light in front of you.",
  kTooBright: "The light is too bright. Soften the light.",
  kCameraTuning: "The camera is still tuning. Hold still for a moment.",
  kFrameRateTooLow: "SmartSpectra gets too few pictures. Close other apps.",
};

/** @type {Record<string, string>} */
const DELAYED_TEXT = {
  kExcessiveMotion: "There is too much movement. Pause, then try again.",
  kFaceNotForward: "Turn your face toward the camera.",
};

const LOST_FACE = "I lost the face. Look at the camera.";

/** @type {Record<number, string>} */
const NAME_BY_NUMBER = {};
for (const [name, value] of Object.entries(VALIDATION)) {
  NAME_BY_NUMBER[value] = name;
}

/**
 * @typedef {{
 *   blocked: boolean,
 *   reason: string,
 *   codeName: string,
 *   missingSince: number | null,
 *   motionSince: number | null,
 *   motionName: string,
 *   recoverSince: number | null,
 * }} GuardState
 */

/**
 * @typedef {{
 *   state: GuardState,
 *   status: "ok" | "blocked",
 *   reason: string,
 *   codeName: string,
 * }} GuardStep
 */

/**
 * @returns {GuardState}
 */
export function createGuardState() {
  return {
    blocked: false,
    reason: "",
    codeName: "",
    missingSince: null,
    motionSince: null,
    motionName: "",
    recoverSince: null,
  };
}

/**
 * @param {unknown} points
 * @param {unknown} reset
 */
export function landmarksUsable(points, reset) {
  if (reset === true) return false;
  if (!Array.isArray(points) || points.length === 0) return false;
  return points.some((point) => {
    if (!point || typeof point !== "object") return false;
    const x = /** @type {{ x?: unknown }} */ (point).x;
    const y = /** @type {{ y?: unknown }} */ (point).y;
    return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y);
  });
}

/**
 * @param {unknown} code
 */
export function validationName(code) {
  if (typeof code === "string" && Object.prototype.hasOwnProperty.call(VALIDATION, code)) return code;
  const numeric =
    typeof code === "number"
      ? code
      : typeof code === "string" && /^-?\d+$/.test(code)
        ? Number(code)
        : null;
  if (numeric == null) return "";
  return NAME_BY_NUMBER[numeric] ?? "";
}

/**
 * @param {GuardState} state
 * @param {string} codeName
 * @param {string} reason
 * @returns {GuardStep}
 */
function blocked(state, codeName, reason) {
  const next = {
    ...state,
    blocked: true,
    reason,
    codeName,
    recoverSince: null,
  };
  return { state: next, status: "blocked", reason, codeName };
}

/**
 * @param {GuardState} state
 * @param {{ tMs?: unknown, usable?: unknown, code?: unknown }} input
 * @returns {GuardStep}
 */
export function stepGuard(state, input) {
  const tMs = typeof input?.tMs === "number" && Number.isFinite(input.tMs) ? input.tMs : 0;
  const codeName = validationName(input?.code);
  const usable = input?.usable === true && codeName !== "kNoFaceFound";
  /** @type {GuardState} */
  const next = { ...state };

  // Few pictures are not a lost face. While points still arrive they can be read, and the screen warns about the speed.
  const onlySlow = codeName === "kFrameRateTooLow" && usable;
  if (codeName && IMMEDIATE[codeName] && !onlySlow) {
    next.missingSince = null;
    next.motionSince = null;
    next.motionName = "";
    return blocked(next, codeName, IMMEDIATE[codeName]);
  }

  if (codeName && DELAYED.has(codeName)) {
    const since =
      next.motionName === codeName && next.motionSince != null && tMs >= next.motionSince
        ? next.motionSince
        : tMs;
    next.motionSince = since;
    next.motionName = codeName;
    next.missingSince = null;
    next.recoverSince = null;
    if (tMs - since >= TRACK_GAP_MS) return blocked(next, codeName, DELAYED_TEXT[codeName] ?? LOST_FACE);
    if (next.blocked) return { state: next, status: "blocked", reason: next.reason, codeName: next.codeName };
    return { state: next, status: "ok", reason: "", codeName };
  }

  next.motionSince = null;
  next.motionName = "";

  if (!usable) {
    const since = next.missingSince != null && tMs >= next.missingSince ? next.missingSince : tMs;
    next.missingSince = since;
    next.recoverSince = null;
    if (tMs - since >= TRACK_GAP_MS) return blocked(next, codeName || "kNoFaceFound", LOST_FACE);
    if (next.blocked) return { state: next, status: "blocked", reason: next.reason, codeName: next.codeName };
    return { state: next, status: "ok", reason: "", codeName: "" };
  }

  next.missingSince = null;
  if (!next.blocked) {
    next.recoverSince = null;
    next.reason = "";
    next.codeName = "";
    return { state: next, status: "ok", reason: "", codeName: "kOk" };
  }
  const since = next.recoverSince != null && tMs >= next.recoverSince ? next.recoverSince : tMs;
  next.recoverSince = since;
  if (tMs - since >= TRACK_GAP_MS) {
    next.blocked = false;
    next.reason = "";
    next.codeName = "";
    next.recoverSince = null;
    return { state: next, status: "ok", reason: "", codeName: "kOk" };
  }
  return { state: next, status: "blocked", reason: next.reason, codeName: next.codeName };
}

/**
 * @param {{ code: string, reason: string }[]} log
 * @param {string} previousStatus
 * @param {GuardStep} result
 * @returns {{ status: "ok" | "blocked", log: { code: string, reason: string }[], opened: boolean }}
 */
export function trackBlocks(log, previousStatus, result) {
  const list = Array.isArray(log) ? log.slice() : [];
  if (result.status === "blocked" && previousStatus !== "blocked") {
    list.push({ code: result.codeName, reason: result.reason });
    return { status: "blocked", log: list, opened: true };
  }
  return { status: result.status === "blocked" ? "blocked" : "ok", log: list, opened: false };
}

/**
 * @typedef {{ notScored: boolean, reason: string }} CardScore
 */

/**
 * @returns {CardScore}
 */
export function freshCardScore() {
  return { notScored: false, reason: "" };
}

/**
 * The first block sticks. A later recovery cannot make the card scored.
 * @param {CardScore} score
 * @param {string} reason
 * @returns {CardScore}
 */
export function noteTrackingBlock(score, reason) {
  if (score.notScored) return score;
  return { notScored: true, reason };
}

/**
 * A blocked card is never right and never wrong.
 * @param {CardScore} score
 */
export function practiceOutcome(score) {
  if (score?.notScored) {
    return { counted: "not scored", right: false, wrong: false, reason: score.reason };
  }
  return { counted: "open", right: false, wrong: false, reason: "" };
}

/**
 * @param {string} previous
 * @param {string} message
 */
export function problemAnnouncement(previous, message) {
  const text = typeof message === "string" ? message.trim() : "";
  if (!text) return { previous: previous ?? "", speak: false, text: "" };
  if (previous === text) return { previous, speak: false, text };
  return { previous: text, speak: true, text };
}

/**
 * @typedef {{ origin: number, paused: number, pauseBegan: number | null }} RoundClock
 */

/**
 * @param {number} now
 * @returns {RoundClock}
 */
export function startRoundClock(now) {
  return { origin: now, paused: 0, pauseBegan: null };
}

/**
 * @param {RoundClock} clock
 * @param {number} now
 * @param {boolean} blocked
 * @returns {RoundClock}
 */
export function stepRoundClock(clock, now, blocked) {
  if (blocked) {
    if (clock.pauseBegan == null) return { origin: clock.origin, paused: clock.paused, pauseBegan: now };
    return clock;
  }
  if (clock.pauseBegan != null) {
    return {
      origin: clock.origin,
      paused: clock.paused + Math.max(0, now - clock.pauseBegan),
      pauseBegan: null,
    };
  }
  return clock;
}

/**
 * @param {RoundClock} clock
 * @param {number} now
 */
export function roundElapsed(clock, now) {
  const held = clock.pauseBegan == null ? 0 : Math.max(0, now - clock.pauseBegan);
  return Math.max(0, now - clock.origin - clock.paused - held);
}
