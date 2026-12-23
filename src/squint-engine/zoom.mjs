// @ts-check
/**
 * Text-size steps for SquintLens.
 * Time comes from the caller. No clock, DOM, or SDK.
 *
 * Scale moves in 15 point steps from 100% to 175%.
 * A step waits 1.2 s so the size does not jitter.
 * After 4 s of comfortable neutral reading, the size eases back one step at a time.
 * Lock size keeps the current size. Tracking loss freezes it.
 */

/** Smallest text scale, as a percent. */
export const SCALE_MIN = 100;

/** Largest text scale, as a percent. */
export const SCALE_MAX = 175;

/** One smooth step, in percent points. */
export const SCALE_STEP = 15;

/** Wait between automatic steps. */
export const STEP_COOLDOWN_MS = 1200;

/** Neutral reading must last this long before the size eases back. */
export const NEUTRAL_EASE_MS = 4000;

/** Squint alone aims here. Lean closer aims higher. Both aim at the top. */
export const SQUINT_TARGET = 130;
export const LEAN_TARGET = 160;
export const BOTH_TARGET = 175;

/**
 * @typedef {"Squinting" | "Leaning closer" | "Neutral" | "Locked" | "Paused"} ZoomReason
 * @typedef {"increase" | "decrease" | "reset" | "lock" | "unlock"} ZoomCommand
 * @typedef {{
 *   scale: number,
 *   percent: number,
 *   reason: ZoomReason,
 *   locked: boolean,
 *   trackingOk: boolean,
 *   squinting: boolean,
 *   leaning: boolean,
 * }} ZoomView
 */

/**
 * @param {boolean} squinting
 * @param {boolean} leaning
 */
export function zoomTarget(squinting, leaning) {
  if (squinting && leaning) return BOTH_TARGET;
  if (leaning) return LEAN_TARGET;
  if (squinting) return SQUINT_TARGET;
  return SCALE_MIN;
}

/**
 * @param {number} percent
 */
function clampPercent(percent) {
  const snapped = Math.round(percent);
  if (snapped < SCALE_MIN) return SCALE_MIN;
  if (snapped > SCALE_MAX) return SCALE_MAX;
  return snapped;
}

/**
 * @returns {{
 *   push: (input: { tMs: number, squinting?: boolean, leaning?: boolean, trackingOk?: boolean }) => ZoomView,
 *   command: (input: { tMs: number, type: ZoomCommand }) => ZoomView,
 * }}
 */
export function createZoomController() {
  let percent = SCALE_MIN;
  let locked = false;
  /** @type {number | null} */
  let lastStepMs = null;
  /** @type {number | null} */
  let neutralSince = null;
  let trackingOk = true;
  let squinting = false;
  let leaning = false;

  /**
   * @returns {ZoomReason}
   */
  function reasonNow() {
    if (locked) return "Locked";
    if (!trackingOk) return "Paused";
    if (leaning) return "Leaning closer";
    if (squinting) return "Squinting";
    return "Neutral";
  }

  /**
   * @returns {ZoomView}
   */
  function view() {
    return {
      scale: percent / 100,
      percent,
      reason: reasonNow(),
      locked,
      trackingOk,
      squinting,
      leaning,
    };
  }

  /**
   * Move one step toward `target` when the cooldown allows.
   * A gap smaller than half a step is left alone so the size does not twitch.
   * @param {number} target
   * @param {number} tMs
   */
  function toward(target, tMs) {
    if (locked || !trackingOk) return;
    const delta = target - percent;
    if (Math.abs(delta) < SCALE_STEP / 2) return;
    if (lastStepMs != null && tMs - lastStepMs < STEP_COOLDOWN_MS) return;
    const dir = delta > 0 ? 1 : -1;
    percent = clampPercent(percent + dir * SCALE_STEP);
    lastStepMs = tMs;
  }

  /**
   * @param {{ tMs: number, squinting?: boolean, leaning?: boolean, trackingOk?: boolean }} input
   */
  function push(input) {
    const tMs = typeof input?.tMs === "number" && Number.isFinite(input.tMs) ? input.tMs : 0;
    squinting = input?.squinting === true;
    leaning = input?.leaning === true;
    const nextTracking = input?.trackingOk !== false;
    if (!nextTracking) {
      trackingOk = false;
      return view();
    }
    trackingOk = true;
    if (locked) return view();
    const active = squinting || leaning;
    if (active) {
      neutralSince = null;
      toward(zoomTarget(squinting, leaning), tMs);
    } else if (neutralSince == null) {
      neutralSince = tMs;
    } else if (tMs - neutralSince >= NEUTRAL_EASE_MS) {
      toward(SCALE_MIN, tMs);
    }
    return view();
  }

  /**
   * @param {{ tMs: number, type: ZoomCommand }} input
   */
  function command(input) {
    const tMs = typeof input?.tMs === "number" && Number.isFinite(input.tMs) ? input.tMs : 0;
    const type = input?.type;
    if (type === "lock") {
      locked = true;
      return view();
    }
    if (type === "unlock") {
      locked = false;
      lastStepMs = tMs;
      neutralSince = tMs;
      return view();
    }
    if (type === "reset") {
      percent = SCALE_MIN;
      lastStepMs = tMs;
      neutralSince = tMs;
      return view();
    }
    if (type === "increase" || type === "decrease") {
      const dir = type === "increase" ? 1 : -1;
      percent = clampPercent(percent + dir * SCALE_STEP);
      lastStepMs = tMs;
      return view();
    }
    return view();
  }

  return { push, command };
}
