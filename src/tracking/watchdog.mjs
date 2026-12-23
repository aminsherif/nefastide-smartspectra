// @ts-check
/**
 * Wall-clock watchdog for a quiet camera.
 *
 * The guard inside this watch stores wall-clock milliseconds only.
 * SDK frame times stay with the face engine. Do not put both in this state.
 * Callers pass performance.now() (or a test clock), never frame.tMs.
 *
 * If no usable reading arrives for TRACK_GAP_MS, tickWatch feeds the guard
 * an unusable step so a stalled stream still blocks.
 */

import {
  TRACK_GAP_MS,
  createGuardState,
  noteTrackingBlock,
  startRoundClock,
  stepGuard,
  stepRoundClock,
} from "./guard.mjs";

/**
 * @typedef {import("./guard.mjs").GuardState} GuardState
 * @typedef {import("./guard.mjs").GuardStep} GuardStep
 * @typedef {import("./guard.mjs").CardScore} CardScore
 * @typedef {import("./guard.mjs").RoundClock} RoundClock
 */

/**
 * @typedef {{
 *   guard: GuardState,
 *   armedAt: number | null,
 *   lastUsableWall: number | null,
 *   status: "ok" | "blocked",
 *   reason: string,
 *   codeName: string,
 * }} ReadingWatch
 */

/**
 * @typedef {{
 *   watch: ReadingWatch,
 *   stepped: GuardStep | null,
 *   fed: boolean,
 * }} WatchResult
 */

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function wallOf(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * @returns {ReadingWatch}
 */
export function createReadingWatch() {
  return {
    guard: createGuardState(),
    armedAt: null,
    lastUsableWall: null,
    status: "ok",
    reason: "",
    codeName: "",
  };
}

/**
 * Start the silence clock. Guard time is this wall time, not an SDK timestamp.
 * @param {number} wallMs
 * @returns {ReadingWatch}
 */
export function armWatch(wallMs) {
  const wall = wallOf(wallMs) ?? 0;
  return { ...createReadingWatch(), armedAt: wall };
}

/**
 * @param {ReadingWatch} watch
 * @param {GuardStep} stepped
 * @param {number} wallMs
 * @param {boolean} usable
 * @returns {ReadingWatch}
 */
function storeStep(watch, stepped, wallMs, usable) {
  return {
    guard: stepped.state,
    armedAt: watch.armedAt ?? wallMs,
    lastUsableWall: usable ? wallMs : watch.lastUsableWall,
    status: stepped.status,
    reason: stepped.reason,
    codeName: stepped.codeName,
  };
}

/**
 * One camera reading, already converted to wall time.
 * @param {ReadingWatch} watch
 * @param {number} wallMs
 * @param {{ usable?: boolean, code?: unknown }} reading
 * @returns {WatchResult}
 */
export function observeReading(watch, wallMs, reading) {
  const wall = wallOf(wallMs);
  if (!watch || wall == null) return { watch, stepped: null, fed: false };
  const usable = reading?.usable === true;
  const stepped = stepGuard(watch.guard, { tMs: wall, usable, code: reading?.code });
  return { watch: storeStep(watch, stepped, wall, usable), stepped, fed: true };
}

/**
 * @param {ReadingWatch} watch
 */
function silenceAnchor(watch) {
  if (watch.lastUsableWall != null) return watch.lastUsableWall;
  return watch.armedAt;
}

/**
 * Feed an unusable step once the wall clock has been quiet for TRACK_GAP_MS.
 * @param {ReadingWatch} watch
 * @param {number} wallMs
 * @returns {WatchResult}
 */
export function tickWatch(watch, wallMs) {
  const wall = wallOf(wallMs);
  if (!watch || wall == null) return { watch, stepped: null, fed: false };
  const anchor = silenceAnchor(watch);
  if (anchor == null || wall < anchor || wall - anchor < TRACK_GAP_MS) {
    return { watch, stepped: null, fed: false };
  }
  let current = watch;
  if (current.guard.missingSince == null || current.guard.missingSince > anchor) {
    const opened = observeReading(current, anchor, { usable: false, code: null });
    if (opened.watch) current = opened.watch;
  }
  return observeReading(current, wall, { usable: false, code: null });
}

/**
 * Milliseconds until the next useful tick. Zero means the silence is due.
 * @param {ReadingWatch} watch
 * @param {number} wallMs
 * @param {number} [idleMs]
 */
export function nextSilenceDelay(watch, wallMs, idleMs = 200) {
  const wall = wallOf(wallMs);
  if (!watch || wall == null) return idleMs;
  const anchor = silenceAnchor(watch);
  if (anchor == null) return idleMs;
  const due = anchor + TRACK_GAP_MS - wall;
  if (due > 0) return due;
  if (watch.status === "blocked") return idleMs;
  return 0;
}

/**
 * Countdown blocks freeze the card and stay scorable.
 * A block during the sign window is not scored.
 * Recovery during the countdown restarts it.
 * @param {string} phase
 * @param {CardScore} score
 * @param {{ status?: string, reason?: string }} stepped
 * @param {boolean} wasBlocked
 */
export function applyRoundTracking(phase, score, stepped, wasBlocked) {
  const blocked = stepped?.status === "blocked";
  const reason = typeof stepped?.reason === "string" ? stepped.reason : "";
  if (!blocked) {
    return {
      score,
      blocked: false,
      restartCountdown: phase === "count" && wasBlocked === true,
    };
  }
  if (phase === "sign") {
    return {
      score: noteTrackingBlock(score, reason),
      blocked: true,
      restartCountdown: false,
    };
  }
  return { score, blocked: true, restartCountdown: false };
}

/**
 * @param {RoundClock} clock
 * @param {number} now
 * @param {boolean} blocked
 * @param {boolean} restartCountdown
 * @returns {RoundClock}
 */
export function nextRoundClock(clock, now, blocked, restartCountdown) {
  if (restartCountdown) return startRoundClock(now);
  return stepRoundClock(clock, now, blocked);
}
