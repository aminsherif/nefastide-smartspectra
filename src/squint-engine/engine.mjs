// @ts-check
/**
 * SquintLens signals. Time comes from each frame.
 * No SDK, DOM, or clock calls live in this file.
 * Eye measurements come from geometry.mjs.
 */

import { measureEyeOpen } from "../face-engine/geometry.mjs";

/** A squint or a lean must hold this long before it counts. Blinks under 350 ms do not. */
export const HOLD_MS = 400;

/** Normal blinks are shorter than this. The hold above is longer, so they do not count. */
export const BLINK_MS = 350;

/** An opening below this fraction of the neutral opening is a fully closed eye, not a squint. */
export const CLOSED_FRAC = 0.25;

/** Fully closed eyes are ignored for this long so a blink cannot start a zoom. */
export const CLOSED_IGNORE_MS = 400;

/** Personal setup has to cover this much time. */
export const CALIBRATION_MS = 10_000;

/** Samples required in each pose. */
export const MIN_PHASE_SAMPLES = 5;

/** Enter a pose this far from neutral toward the calibrated pose. */
export const ENTER_FRAC = 0.6;

/** Leave a pose only after it falls back to this fraction. */
export const EXIT_FRAC = 0.35;

/**
 * Smallest pose gap that counts as separate from noise.
 * Also used as a floor when the samples themselves are perfectly still.
 */
export const MIN_SEPARATION = 0.02;

/** A calibrated lean-closer pose must be at least this much larger than neutral. */
export const LEAN_GAIN = 0.15;

/**
 * @typedef {"neutral" | "squint" | "lean"} CalPhase
 * @typedef {{ tMs: number, openingRatio: number, outerEye: number }} CalSample
 * @typedef {{
 *   neutralOpening: number,
 *   squintOpening: number,
 *   neutralOuter: number,
 *   leanOuter: number,
 * }} CalMedians
 * @typedef {{
 *   squintEnter: number,
 *   squintExit: number,
 *   leanEnter: number,
 *   leanExit: number,
 *   closedLimit: number,
 * }} CalThresholds
 * @typedef {{
 *   ok: true,
 *   reason: "",
 *   medians: CalMedians,
 *   noise: { opening: number, outer: number },
 *   thresholds: CalThresholds,
 * } | { ok: false, reason: string }} CalResult
 * @typedef {"neutral" | "squint" | "lean" | "both" | "unknown"} SquintState
 * @typedef {{
 *   state: SquintState,
 *   reason: string,
 *   squinting: boolean,
 *   leaning: boolean,
 *   blinking: boolean,
 *   eyesClosed: boolean,
 *   openingRatio: number | null,
 *   outerEye: number | null,
 *   faceScale: number | null,
 *   meters: { squint: number, lean: number },
 *   steady: boolean,
 * }} SquintOutput
 */

/**
 * @param {number[]} values
 * @returns {number | null}
 */
function median(values) {
  if (values.length === 0) return null;
  const nums = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(nums.length / 2);
  if (nums.length % 2 === 1) return nums[mid];
  return (nums[mid - 1] + nums[mid]) / 2;
}

/**
 * @param {number[]} values
 * @param {number} med
 */
function mad(values, med) {
  return median(values.map((value) => Math.abs(value - med))) ?? 0;
}

/**
 * @param {number} value
 */
function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * @param {CalSample[]} samples
 * @param {(sample: CalSample) => number} pick
 */
function center(samples, pick) {
  const values = samples.map(pick);
  const med = median(values);
  if (med == null) return null;
  return { median: med, mad: mad(values, med) };
}

/**
 * @param {number} pose
 * @param {number} neutral
 * @param {number} poseMad
 * @param {number} neutralMad
 * @param {boolean} expectLower
 */
function separated(pose, neutral, poseMad, neutralMad, expectLower) {
  const gap = expectLower ? neutral - pose : pose - neutral;
  const need = Math.max(Math.max(poseMad, neutralMad) * 2, MIN_SEPARATION);
  return gap >= need;
}

/**
 * @param {number} neutral
 * @param {number} pose
 * @param {number} frac
 */
function between(neutral, pose, frac) {
  return neutral + (pose - neutral) * frac;
}

/**
 * Which pose the 10 second setup is asking for.
 * Thirds: neutral, then squint, then lean closer.
 * @param {number} elapsedMs
 * @returns {{ phase: CalPhase, text: string, leftMs: number } | null}
 */
export function calibrationCue(elapsedMs) {
  if (typeof elapsedMs !== "number" || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  if (elapsedMs > CALIBRATION_MS) return null;
  const third = CALIBRATION_MS / 3;
  const leftMs = Math.max(0, CALIBRATION_MS - elapsedMs);
  if (elapsedMs < third) {
    return {
      phase: "neutral",
      text: "Sit back and look at the text. Hold still.",
      leftMs,
    };
  }
  if (elapsedMs < third * 2) {
    return {
      phase: "squint",
      text: "Squint a little, as if the text is small. Do not close your eyes.",
      leftMs,
    };
  }
  return {
    phase: "lean",
    text: "Lean closer to the screen and hold.",
    leftMs,
  };
}

/**
 * @param {unknown} frame
 */
function readFrame(frame) {
  if (!frame || typeof frame !== "object") return null;
  const src =
    /** @type {{ tMs?: unknown, points?: unknown, stable?: unknown, reset?: unknown }} */ (frame);
  if (typeof src.tMs !== "number" || !Number.isFinite(src.tMs)) return null;
  return {
    tMs: src.tMs,
    points: src.points,
    stable: src.stable === true,
    reset: src.reset === true,
  };
}

/**
 * @param {string} reason
 * @returns {SquintOutput}
 */
function blank(reason) {
  return {
    state: "unknown",
    reason,
    squinting: false,
    leaning: false,
    blinking: false,
    eyesClosed: false,
    openingRatio: null,
    outerEye: null,
    faceScale: null,
    meters: { squint: 0, lean: 0 },
    steady: false,
  };
}

/**
 * @returns {{
 *   calibrate: (frame: unknown, phase: CalPhase) => boolean,
 *   finishCalibration: () => CalResult,
 *   push: (frame: unknown) => SquintOutput,
 *   reset: () => void,
 * }}
 */
export function createSquintEngine() {
  /** @type {{ neutral: CalSample[], squint: CalSample[], lean: CalSample[] }} */
  let samples = { neutral: [], squint: [], lean: [] };
  let collecting = false;
  /** @type {null | { medians: CalMedians, noise: { opening: number, outer: number }, thresholds: CalThresholds }} */
  let profile = null;
  /** @type {number | null} */
  let lastT = null;
  /** @type {number | null} */
  let heldOpen = null;
  /** @type {number | null} */
  let closedSince = null;
  /** @type {{ on: boolean, since: number, confirmed: boolean }} */
  let squint = { on: false, since: 0, confirmed: false };
  /** @type {{ on: boolean, since: number, confirmed: boolean }} */
  let lean = { on: false, since: 0, confirmed: false };

  function clearSamples() {
    samples = { neutral: [], squint: [], lean: [] };
    collecting = false;
  }

  function clearLive() {
    lastT = null;
    heldOpen = null;
    closedSince = null;
    squint = { on: false, since: 0, confirmed: false };
    lean = { on: false, since: 0, confirmed: false };
  }

  function reset() {
    clearLive();
  }

  /**
   * @param {unknown} frame
   * @param {CalPhase} phase
   */
  function calibrate(frame, phase) {
    if (phase !== "neutral" && phase !== "squint" && phase !== "lean") return false;
    const read = readFrame(frame);
    if (!read || read.reset) return false;
    const eye = measureEyeOpen(read.points);
    if (!eye) return false;
    if (!collecting) {
      clearSamples();
      profile = null;
      collecting = true;
      reset();
    }
    samples[phase].push({
      tMs: read.tMs,
      openingRatio: eye.openingRatio,
      outerEye: eye.outerEye,
    });
    return true;
  }

  /**
   * @returns {CalResult}
   */
  function finishCalibration() {
    const neutral = samples.neutral;
    const squinted = samples.squint;
    const leaned = samples.lean;
    const fail = (/** @type {string} */ reason) => {
      clearSamples();
      profile = null;
      reset();
      return /** @type {CalResult} */ ({ ok: false, reason });
    };
    if (neutral.length < MIN_PHASE_SAMPLES) return fail("Not enough neutral samples. Try again.");
    if (squinted.length < MIN_PHASE_SAMPLES) return fail("Not enough squint samples. Try again.");
    if (leaned.length < MIN_PHASE_SAMPLES)
      return fail("Not enough lean-closer samples. Try again.");
    const times = [...neutral, ...squinted, ...leaned].map((sample) => sample.tMs);
    const span = Math.max(...times) - Math.min(...times);
    if (!(span >= CALIBRATION_MS)) {
      return fail("Calibration was shorter than 10 seconds. Try again.");
    }
    const neutralOpen = center(neutral, (sample) => sample.openingRatio);
    const squintOpen = center(squinted, (sample) => sample.openingRatio);
    const neutralOuter = center(neutral, (sample) => sample.outerEye);
    const leanOuter = center(leaned, (sample) => sample.outerEye);
    if (!neutralOpen || !squintOpen || !neutralOuter || !leanOuter) {
      return fail("Not enough steady face samples. Try again.");
    }
    if (!separated(squintOpen.median, neutralOpen.median, squintOpen.mad, neutralOpen.mad, true)) {
      return fail("Squint did not separate from neutral noise. Try again.");
    }
    if (!(neutralOuter.median > 0)) {
      return fail("Lean closer did not separate from neutral noise. Try again.");
    }
    const gain = (leanOuter.median - neutralOuter.median) / neutralOuter.median;
    if (!(gain >= LEAN_GAIN)) {
      return fail("Lean closer was not at least 15% larger than neutral. Try again.");
    }
    if (!separated(leanOuter.median, neutralOuter.median, leanOuter.mad, neutralOuter.mad, false)) {
      return fail("Lean closer did not separate from neutral noise. Try again.");
    }
    /** @type {CalMedians} */
    const medians = {
      neutralOpening: neutralOpen.median,
      squintOpening: squintOpen.median,
      neutralOuter: neutralOuter.median,
      leanOuter: leanOuter.median,
    };
    /** @type {CalThresholds} */
    const thresholds = {
      squintEnter: between(medians.neutralOpening, medians.squintOpening, ENTER_FRAC),
      squintExit: between(medians.neutralOpening, medians.squintOpening, EXIT_FRAC),
      leanEnter: between(medians.neutralOuter, medians.leanOuter, ENTER_FRAC),
      leanExit: between(medians.neutralOuter, medians.leanOuter, EXIT_FRAC),
      closedLimit: medians.neutralOpening * CLOSED_FRAC,
    };
    const noise = {
      opening: Math.max(neutralOpen.mad, squintOpen.mad),
      outer: Math.max(neutralOuter.mad, leanOuter.mad),
    };
    profile = { medians, noise, thresholds };
    clearSamples();
    reset();
    return { ok: true, reason: "", medians, noise, thresholds };
  }

  /**
   * @param {boolean} active
   * @param {{ on: boolean, since: number, confirmed: boolean }} slot
   * @param {number} tMs
   */
  function hold(active, slot, tMs) {
    if (!active) return { on: false, since: 0, confirmed: false };
    if (!slot.on) return { on: true, since: tMs, confirmed: false };
    if (!slot.confirmed && tMs - slot.since >= HOLD_MS) {
      return { on: true, since: slot.since, confirmed: true };
    }
    return slot;
  }

  /**
   * @param {unknown} frame
   * @returns {SquintOutput}
   */
  function push(frame) {
    const read = readFrame(frame);
    if (!read) return blank("missing-landmarks");
    if (read.reset) {
      clearLive();
      return blank("reset");
    }
    if (lastT != null && read.tMs < lastT) {
      clearLive();
      return blank("time-reversed");
    }
    const eye = measureEyeOpen(read.points);
    if (!eye) {
      clearLive();
      return blank("missing-landmarks");
    }
    if (!profile) {
      lastT = read.tMs;
      return {
        state: "unknown",
        reason: "not-calibrated",
        squinting: false,
        leaning: false,
        blinking: false,
        eyesClosed: false,
        openingRatio: eye.openingRatio,
        outerEye: eye.outerEye,
        faceScale: null,
        meters: { squint: 0, lean: 0 },
        steady: read.stable,
      };
    }

    const { medians, thresholds } = profile;
    const fullyClosed = eye.openingRatio < thresholds.closedLimit;
    let blinking = false;
    let eyesClosed = false;
    /** @type {number} */
    let opening;
    if (!fullyClosed) {
      heldOpen = eye.openingRatio;
      closedSince = null;
      opening = eye.openingRatio;
    } else {
      if (closedSince == null) closedSince = read.tMs;
      const closedFor = read.tMs - closedSince;
      if (closedFor <= CLOSED_IGNORE_MS) {
        opening = heldOpen ?? medians.neutralOpening;
        blinking = true;
      } else {
        opening = eye.openingRatio;
        eyesClosed = true;
      }
    }

    const squintRaw =
      !eyesClosed &&
      opening <= (squint.confirmed ? thresholds.squintExit : thresholds.squintEnter) &&
      opening >= thresholds.closedLimit;
    if (blinking && !squint.confirmed) {
      squint = { on: false, since: 0, confirmed: false };
    } else if (!blinking) {
      squint = hold(squintRaw, squint, read.tMs);
    }
    const leanRaw = eye.outerEye >= (lean.confirmed ? thresholds.leanExit : thresholds.leanEnter);
    lean = hold(leanRaw, lean, read.tMs);
    lastT = read.tMs;

    const squinting = squint.confirmed;
    const leaning = lean.confirmed;
    /** @type {SquintState} */
    let state = "neutral";
    if (squinting && leaning) state = "both";
    else if (leaning) state = "lean";
    else if (squinting) state = "squint";

    const squintSpan = medians.neutralOpening - medians.squintOpening;
    const leanSpan = medians.leanOuter - medians.neutralOuter;
    return {
      state,
      reason: eyesClosed ? "eyes-closed" : "",
      squinting,
      leaning,
      blinking,
      eyesClosed,
      openingRatio: opening,
      outerEye: eye.outerEye,
      faceScale: medians.neutralOuter > 0 ? eye.outerEye / medians.neutralOuter : null,
      meters: {
        squint: squintSpan > 0 ? clamp01((medians.neutralOpening - opening) / squintSpan) : 0,
        lean: leanSpan > 0 ? clamp01((eye.outerEye - medians.neutralOuter) / leanSpan) : 0,
      },
      steady: read.stable,
    };
  }

  return { calibrate, finishCalibration, push, reset };
}
