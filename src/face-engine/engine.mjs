// @ts-check
/**
 * Deterministic face signals. Time comes from each frame. No clock, DOM, or SDK.
 * Brow ratios come from geometry.mjs, the same copy the camera test uses.
 */

import { measurePose, raiseWithoutLid } from "./geometry.mjs";
import { NODS_NEEDED, NOD_SPAN, SHAKE_PER_NOD, createNodCounter } from "./nod.mjs";
import { FINE_EYES, createInnerTrail, eyeSteps, eyesNarrow, steadyMiddle } from "./steady.mjs";

/** Brow signals must stay past the threshold this long before they count. */
export const HOLD_MS = 250;

/** Head reversals are counted only inside this window. */
export const MOTION_WINDOW_MS = 1600;

/** Movement below this fraction of the face axis is jitter, not a reversal. */
export const MIN_REVERSAL = 0.035;

/** When shake and nod both match, one must exceed the other by this factor. */
const CLEAR_MOTION_RATIO = 1.35;

/** Personal setup has to cover this much time: 2.5 seconds for each of the three poses. */
export const CALIBRATION_MS = 7_500;

/** Three Cups needs no frown, so it has two poses of the same length. */
export const CUPS_CALIBRATION_MS = (CALIBRATION_MS / 3) * 2;

/**
 * Reading the prompt and moving the face takes a moment, so the first readings
 * of each pose are left out of the baseline. With them out, the median still
 * holds for a person who moves 1.67 seconds late, the same as with three
 * 3.33 second poses that kept every reading.
 */
export const POSE_LEAD_MS = 850;

/** Samples required in each pose, after the lead. */
export const MIN_PHASE_SAMPLES = 10;

/** Enter a brow state this far from neutral toward the pose. */
export const ENTER_FRAC = 0.6;

/** Leave a brow state only after it falls back to this fraction. */
const EXIT_FRAC = 0.35;

/** A shake or nod ends after this long with no new movement. */
export const HEAD_QUIET_MS = 500;

/** A closed eye may hold the previous brow value only this long. */
export const EYE_HOLD_MS = 400;

/**
 * Smallest pose gap that counts as separate from noise.
 * Also used as a floor when the samples themselves are perfectly still.
 */
export const MIN_SEPARATION = 0.02;

/**
 * The same floor for how much closer the inner brows come in a frown, about 7%.
 * It has its own line because a frown is the weakest movement. Read "The frown
 * mark" in HANDOFF.md before you change it.
 */
export const MIN_FROWN_GAP = 0.02;

/** Eye opening below this fraction of the closed limit is treated as closed. */
const BLINK_OPEN_FRAC = 0.5;

/**
 * Closed-eye line. Lowered brows also narrow the eyes, so the limit is the
 * smaller of the two calibrated openings, then the blink fraction.
 * @param {number} neutralOpening
 * @param {number} loweredOpening
 */
export function eyeClosedLimit(neutralOpening, loweredOpening) {
  const base = Math.min(neutralOpening, loweredOpening);
  return base * BLINK_OPEN_FRAC;
}

/**
 * A head turned further than this from the calibrated position, as a share of
 * the cheek line, hides one eye. The eye widths shrink, so the brow number grows
 * by a third or more with no brow movement.
 */
export const MAX_BROW_TURN = 0.25;

/**
 * A head tipped back lifts the nose along the forehead to chin line, and the
 * brows can then look raised. This much of that line is about 20 to 25 degrees.
 * Moving the head while signing stays under half of it (FACE_MODEL_CHECK.md),
 * so a real raise with the chin a little up still counts.
 */
export const MAX_CHIN_UP = 0.08;

/** Head meter reaches 1 at this much of the face axis. */
export const METER_SPAN = 0.25;

/**
 * @typedef {"neutral" | "up" | "lowered" | "shake" | "nod" | "unknown"} FaceState
 * @typedef {"neutral" | "up" | "lowered"} CalPhase
 * @typedef {"up" | "lowered" | "shake" | "nod"} SignalName
 * @typedef {"start" | "drop" | "end"} EventPhase
 * @typedef {{
 *   name: SignalName,
 *   phase: EventPhase,
 *   tMs: number,
 *   startMs: number,
 *   dropMs: number | null,
 *   endMs: number | null,
 * }} FaceEvent
 * @typedef {{ up: number, lowered: number, shake: number, nod: number }} FaceMeters
 * @typedef {{
 *   state: FaceState,
 *   meters: FaceMeters,
 *   events: FaceEvent[],
 *   reason: string,
 *   steady: boolean,
 *   chinUp?: boolean,
 *   nods?: number,
 * }} FaceOutput
 * @typedef {{
 *   tMs: number,
 *   raiseRatio: number,
 *   lowerRatio: number,
 *   openingRatio: number,
 *   turn: number,
 *   nod: number,
 *   steps: number | null,
 * }} CalSample
 * @typedef {{
 *   neutralRaise: number,
 *   upRaise: number,
 *   loweredRaise: number,
 *   neutralInner: number,
 *   loweredInner: number,
 *   neutralOpening: number,
 *   loweredOpening: number,
 *   neutralTurn?: number,
 *   neutralNod?: number,
 * }} CalMedians
 * @typedef {{
 *   upEnter: number,
 *   upExit: number,
 *   lowRaiseEnter: number,
 *   lowRaiseExit: number,
 *   lowInnerEnter: number,
 *   lowInnerExit: number,
 * }} CalThresholds
 * @typedef {{
 *   ok: true,
 *   reason: "",
 *   medians: CalMedians,
 *   noise: { raise: number, inner: number, opening: number },
 *   thresholds: CalThresholds,
 * } | { ok: false, reason: string, measured: CalMeasured }} CalResult
 * @typedef {{
 *   samples: { neutral: number, up: number, lowered: number },
 *   neutralRaise: number | null,
 *   upRaise: number | null,
 *   loweredRaise: number | null,
 *   neutralInner: number | null,
 *   loweredInner: number | null,
 *   upNeeds: number | null,
 *   loweredRaiseNeeds: number | null,
 *   innerNeeds: number | null,
 *   neutralOpening: number | null,
 *   loweredOpening: number | null,
 *   eyeSteps: number | null,
 * }} CalMeasured
 * @typedef {{
 *   medians: CalMedians,
 *   noise: { raise: number, inner: number, opening: number },
 *   thresholds: CalThresholds,
 *   noFrown?: true,
 * }} FaceProfile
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
 * @returns {FaceMeters}
 */
function zeroMeters() {
  return { up: 0, lowered: 0, shake: 0, nod: 0 };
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

/** The usual distance between the outer eye corners, in whole steps of SmartSpectra's points. @param {CalSample[]} samples */
function stepsOf(samples) {
  return median(samples.flatMap((sample) => sample.steps ?? []));
}

/** The inner brows, finer than the whole pixels they come in. @param {CalSample[]} samples */
function innerCenter(samples) {
  const values = samples.map((sample) => sample.lowerRatio);
  const middle = steadyMiddle(values, stepsOf(samples));
  return middle == null ? null : { median: middle, mad: mad(values, middle) };
}

/**
 * @param {number} pose
 * @param {number} neutral
 * @param {number} poseMad
 * @param {number} neutralMad
 * @param {boolean} expectLower
 * @param {number} [floor]
 */
function separated(pose, neutral, poseMad, neutralMad, expectLower, floor) {
  const gap = expectLower ? neutral - pose : pose - neutral;
  return gap >= needed(poseMad, neutralMad, floor);
}

/** Far enough for a still face, so only the jumping readings hid it. @param {number} gap @param {number} [floor] */
function shaky(gap, floor = MIN_SEPARATION) {
  return gap >= floor;
}

/** What to do when a calibration is refused. One thing to change, in words a person can act on. */
const HOLD_STILL = "The readings jumped. Keep your head still, hold each face, and try again.";
const RAISE_MORE = "Your brows did not go up enough to read. Lift them as if you are surprised, with your chin level, and try again.";
const FROWN_MORE = "Your frown was too small to read. Squeeze your brows together and down as if you are angry, with your eyes open, and try again.";
const FROWN_DOWN = "Your frown was too small to read. Your brows came together, but not down enough. Squeeze them together and down, close to your open eyes, and try again.";
const FROWN_OPEN = "Your eyes closed while you frowned, and that hides the frown. Keep them open, squeeze only your brows together and down, and try again.";
const COME_CLOSER = "Come closer to the camera too, because your face is small in the picture.";

/** How far a pose must be from the still face: more when the readings are noisy. @param {number} poseMad @param {number} neutralMad @param {number} [floor] */
function needed(poseMad, neutralMad, floor = MIN_SEPARATION) {
  return Math.max(Math.max(poseMad, neutralMad) * 2, floor);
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
 * @param {{ tMs: number, pos: number }[]} samples
 */
function reversals(samples) {
  let min = Infinity;
  let max = -Infinity;
  for (const sample of samples) {
    if (sample.pos < min) min = sample.pos;
    if (sample.pos > max) max = sample.pos;
  }
  const range = samples.length ? max - min : 0;
  let pivot = samples.length ? samples[0].pos : 0;
  let dir = 0;
  let count = 0;
  /** @type {number | null} */
  let firstMoveMs = null;
  /** @type {number | null} */
  let lastMoveMs = null;
  for (let i = 1; i < samples.length; i += 1) {
    const delta = samples[i].pos - pivot;
    if (Math.abs(delta) < MIN_REVERSAL) continue;
    if (firstMoveMs == null) firstMoveMs = samples[i].tMs;
    lastMoveMs = samples[i].tMs;
    const next = delta > 0 ? 1 : -1;
    if (dir !== 0 && next !== dir) count += 1;
    dir = next;
    pivot = samples[i].pos;
  }
  return { count, range: Number.isFinite(range) ? range : 0, firstMoveMs, lastMoveMs };
}

/**
 * @param {SignalName} name
 * @param {number} tMs
 * @param {number} startMs
 * @returns {FaceEvent}
 */
function startEvent(name, tMs, startMs) {
  return { name, phase: "start", tMs, startMs, dropMs: null, endMs: null };
}

/**
 * @param {FaceEvent[]} events
 * @param {SignalName} name
 * @param {number} tMs
 * @param {number} startMs
 * @param {number | null} dropMs
 * @param {boolean} dropAlreadyEmitted
 */
function endSignal(events, name, tMs, startMs, dropMs, dropAlreadyEmitted) {
  const dropAt = dropMs ?? tMs;
  if (!dropAlreadyEmitted) {
    events.push({ name, phase: "drop", tMs: dropAt, startMs, dropMs: dropAt, endMs: null });
  }
  events.push({ name, phase: "end", tMs, startMs, dropMs: dropAt, endMs: tMs });
}

/**
 * @param {unknown} frame
 */
function readFrame(frame) {
  if (!frame || typeof frame !== "object") return null;
  const src = /** @type {{ tMs?: unknown, points?: unknown, stable?: unknown, reset?: unknown }} */ (
    frame
  );
  if (typeof src.tMs !== "number" || !Number.isFinite(src.tMs)) return null;
  return {
    tMs: src.tMs,
    points: src.points,
    stable: src.stable === true,
    reset: src.reset === true,
  };
}

const MEDIAN_KEYS = [
  "neutralRaise",
  "upRaise",
  "loweredRaise",
  "neutralInner",
  "loweredInner",
  "neutralOpening",
  "loweredOpening",
];
const NOISE_KEYS = ["raise", "inner", "opening"];
const THRESHOLD_KEYS = [
  "upEnter",
  "upExit",
  "lowRaiseEnter",
  "lowRaiseExit",
  "lowInnerEnter",
  "lowInnerExit",
];

/**
 * Copy the named finite numbers, or null when any one is missing.
 * @param {unknown} source
 * @param {readonly string[]} keys
 * @returns {Record<string, number> | null}
 */
function copyFinite(source, keys) {
  if (!source || typeof source !== "object") return null;
  /** @type {Record<string, number>} */
  const copy = {};
  const record = /** @type {Record<string, unknown>} */ (source);
  for (const key of keys) {
    const value = record[key];
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    copy[key] = value;
  }
  return copy;
}

/**
 * @param {unknown} saved
 * @returns {FaceProfile | null}
 */
export function profileFrom(saved) {
  if (!saved || typeof saved !== "object") return null;
  const body = /** @type {Record<string, unknown>} */ (saved);
  const medians = copyFinite(body.medians, MEDIAN_KEYS);
  const noise = copyFinite(body.noise, NOISE_KEYS);
  const thresholds = copyFinite(body.thresholds, THRESHOLD_KEYS);
  if (!medians || !noise || !thresholds) return null;
  // Samples saved before the head position was kept do not have it.
  const turn = copyFinite(body.medians, ["neutralTurn"]);
  const nod = copyFinite(body.medians, ["neutralNod"]);
  return {
    medians: /** @type {CalMedians} */ ({ ...medians, ...turn, ...nod }),
    noise: /** @type {FaceProfile["noise"]} */ (noise),
    thresholds: /** @type {CalThresholds} */ (thresholds),
    ...(body.noFrown === true ? { noFrown: /** @type {const} */ (true) } : {}),
  };
}

/**
 * `cups` makes the engine of Three Cups. It never asks for a frown and never
 * reports one, and a nod is down and up twice (`nod.mjs`). The brow raise and
 * the head shake are read with the same marks either way.
 * @param {{ cups?: boolean }} [options]
 * @returns {{
 *   calibrate: (frame: unknown, phase: CalPhase) => boolean,
 *   finishCalibration: () => CalResult,
 *   getProfile: () => FaceProfile | null,
 *   loadProfile: (saved: unknown) => { ok: true } | { ok: false, reason: string },
 *   push: (frame: unknown) => FaceOutput,
 *   reset: () => void,
 * }}
 */
export function createFaceEngine({ cups = false } = {}) {
  /** @type {{ neutral: CalSample[], up: CalSample[], lowered: CalSample[] }} */
  let samples = { neutral: [], up: [], lowered: [] };
  let collecting = false;
  /** When each pose began, and the last reading of any pose. @type {Partial<Record<CalPhase, number>>} */
  let poseFrom = {};
  let lastCalMs = -Infinity;
  /** @type {FaceProfile | null} */
  let profile = null;
  const nodCounter = createNodCounter();
  const innerTrail = createInnerTrail();

  /** @type {{ tMs: number, shake: number, nod: number }[]} */
  let history = [];
  /** @type {number | null} */
  let lastT = null;
  /** @type {{ raiseRatio: number, lowerRatio: number, openingRatio: number } | null} */
  let heldBrows = null;
  /** @type {{ ratios: { raiseRatio: number, lowerRatio: number, openingRatio: number }, since: number } | null} */
  let eyeHold = null;

  /** @type {{ kind: "up" | "lowered" | null, since: number, startMs: number, confirmed: boolean, dropMs: number | null }} */
  let brow = { kind: null, since: 0, startMs: 0, confirmed: false, dropMs: null };
  /** @type {{ kind: "shake" | "nod" | null, startMs: number, lastMoveMs: number | null }} */
  let head = { kind: null, startMs: 0, lastMoveMs: null };

  function clearSamples() {
    samples = { neutral: [], up: [], lowered: [] };
    collecting = false;
    poseFrom = {};
    lastCalMs = -Infinity;
  }

  /**
   * @param {FaceEvent[]} events
   */
  function clearMotion(events) {
    if (brow.confirmed && brow.kind) {
      endSignal(events, brow.kind, lastT ?? 0, brow.startMs, brow.dropMs, brow.dropMs != null);
    }
    if (head.kind) {
      endSignal(events, head.kind, lastT ?? 0, head.startMs, head.lastMoveMs, false);
    }
    history = [];
    nodCounter.clear();
    heldBrows = null;
    eyeHold = null;
    innerTrail.clear();
    lastT = null;
    brow = { kind: null, since: 0, startMs: 0, confirmed: false, dropMs: null };
    head = { kind: null, startMs: 0, lastMoveMs: null };
  }

  function reset() {
    clearMotion([]);
  }

  /**
   * @param {string} reason
   * @returns {FaceOutput}
   */
  function unknown(reason) {
    /** @type {FaceEvent[]} */
    const events = [];
    clearMotion(events);
    return { state: "unknown", meters: zeroMeters(), events, reason, steady: false };
  }

  /**
   * @param {unknown} frame
   * @param {CalPhase} phase
   */
  function calibrate(frame, phase) {
    if (phase !== "neutral" && phase !== "up" && phase !== "lowered") return false;
    const read = readFrame(frame);
    if (!read || read.reset) return false;
    const pose = measurePose(read.points);
    if (!pose) return false;
    if (!collecting) {
      clearSamples();
      profile = null;
      collecting = true;
      reset();
    }
    const from = (poseFrom[phase] ??= read.tMs);
    lastCalMs = Math.max(lastCalMs, read.tMs);
    if (read.tMs - from < POSE_LEAD_MS) return true;
    samples[phase].push({
      tMs: read.tMs,
      raiseRatio: pose.raiseRatio,
      lowerRatio: pose.lowerRatio,
      openingRatio: pose.openingRatio,
      turn: pose.shakePos,
      nod: pose.nodPos,
      steps: eyeSteps(read.points),
    });
    return true;
  }

  /**
   * @returns {CalResult}
   */
  function finishCalibration() {
    const neutral = samples.neutral;
    const up = samples.up;
    // Without a frown the still face stands in for it, so every number stays a number. `noFrown` says so.
    const lowered = cups ? neutral : samples.lowered;
    const neutralInner = innerCenter(neutral);
    const loweredInner = innerCenter(lowered);
    const neutralOpening = center(neutral, (sample) => sample.openingRatio);
    // The same lid rule as the live reading. A frown often narrows the eyes too.
    const openAt = neutralOpening?.median ?? 0;
    const raiseOf = (/** @type {CalSample} */ sample) => raiseWithoutLid(sample.raiseRatio, sample.openingRatio, openAt);
    const neutralRaise = center(neutral, raiseOf);
    const upRaise = center(up, raiseOf);
    const loweredRaise = center(lowered, raiseOf);
    const loweredOpening = center(lowered, (sample) => sample.openingRatio);
    // A refused calibration says what it measured, so a saved report can show why.
    const measured = {
      samples: { neutral: neutral.length, up: up.length, lowered: samples.lowered.length },
      neutralRaise: neutralRaise?.median ?? null,
      upRaise: upRaise?.median ?? null,
      loweredRaise: loweredRaise?.median ?? null,
      neutralInner: neutralInner?.median ?? null,
      loweredInner: loweredInner?.median ?? null,
      upNeeds: upRaise && neutralRaise ? needed(upRaise.mad, neutralRaise.mad) : null,
      loweredRaiseNeeds: loweredRaise && neutralRaise ? needed(loweredRaise.mad, neutralRaise.mad) : null,
      innerNeeds: loweredInner && neutralInner ? needed(loweredInner.mad, neutralInner.mad, MIN_FROWN_GAP) : null,
      neutralOpening: neutralOpening?.median ?? null,
      loweredOpening: loweredOpening?.median ?? null,
      eyeSteps: stepsOf([...neutral, ...lowered]),
    };
    const fail = (/** @type {string} */ reason) => {
      clearSamples();
      profile = null;
      reset();
      return /** @type {CalResult} */ ({ ok: false, reason, measured });
    };
    if (neutral.length < MIN_PHASE_SAMPLES) {
      return fail("Not enough neutral samples. Try again.");
    }
    if (up.length < MIN_PHASE_SAMPLES) return fail("Not enough brows-up samples. Try again.");
    if (lowered.length < MIN_PHASE_SAMPLES) {
      return fail("Not enough brows-lowered samples. Try again.");
    }
    const span = lastCalMs - Math.min(...Object.values(poseFrom));
    const needs = cups ? CUPS_CALIBRATION_MS : CALIBRATION_MS;
    if (!(span >= needs)) {
      return fail(`Calibration was shorter than ${needs / 1000} seconds. Try again.`);
    }
    if (
      !neutralRaise ||
      !upRaise ||
      !loweredRaise ||
      !neutralInner ||
      !loweredInner ||
      !neutralOpening ||
      !loweredOpening
    ) {
      return fail("Not enough steady face samples. Try again.");
    }
    if (
      !separated(
        upRaise.median,
        neutralRaise.median,
        upRaise.mad,
        neutralRaise.mad,
        false,
      )
    ) {
      return fail(shaky(upRaise.median - neutralRaise.median) ? HOLD_STILL : RAISE_MORE);
    }
    const innerOk = separated(
      loweredInner.median,
      neutralInner.median,
      loweredInner.mad,
      neutralInner.mad,
      true,
      MIN_FROWN_GAP,
    );
    const lidOk = separated(
      loweredRaise.median,
      neutralRaise.median,
      loweredRaise.mad,
      neutralRaise.mad,
      true,
    );
    /** @type {CalMedians} */
    const medians = {
      neutralRaise: neutralRaise.median,
      upRaise: upRaise.median,
      loweredRaise: loweredRaise.median,
      neutralInner: neutralInner.median,
      loweredInner: loweredInner.median,
      neutralOpening: neutralOpening.median,
      loweredOpening: loweredOpening.median,
      neutralTurn: center(neutral, (sample) => sample.turn)?.median,
      neutralNod: center(neutral, (sample) => sample.nod)?.median,
    };
    /** @type {CalThresholds} */
    const thresholds = {
      upEnter: between(medians.neutralRaise, medians.upRaise, ENTER_FRAC),
      upExit: between(medians.neutralRaise, medians.upRaise, EXIT_FRAC),
      lowRaiseEnter: between(medians.neutralRaise, medians.loweredRaise, ENTER_FRAC),
      lowRaiseExit: between(medians.neutralRaise, medians.loweredRaise, EXIT_FRAC),
      lowInnerEnter: between(medians.neutralInner, medians.loweredInner, ENTER_FRAC),
      lowInnerExit: between(medians.neutralInner, medians.loweredInner, EXIT_FRAC),
    };
    const noise = {
      raise: Math.max(neutralRaise.mad, upRaise.mad, loweredRaise.mad),
      inner: Math.max(neutralInner.mad, loweredInner.mad),
      opening: neutralOpening.mad,
    };
    if (!cups && (!innerOk || !lidOk)) {
      const together = shaky(neutralInner.median - loweredInner.median, MIN_FROWN_GAP);
      const down = shaky(neutralRaise.median - loweredRaise.median);
      const small = measured.eyeSteps != null && measured.eyeSteps < FINE_EYES;
      const why = eyesNarrow(medians.loweredOpening, medians.neutralOpening) ? FROWN_OPEN : together && down ? HOLD_STILL : together ? FROWN_DOWN : FROWN_MORE;
      const refused = fail(small ? `${why} ${COME_CLOSER}` : why);
      return refused;
    }
    profile = { medians, noise, thresholds, ...(cups ? { noFrown: /** @type {const} */ (true) } : {}) };
    clearSamples();
    reset();
    return { ok: true, reason: "", medians, noise, thresholds };
  }

  /** @returns {FaceProfile | null} */
  function getProfile() {
    return profile ? profileFrom(profile) : null;
  }

  /**
   * Restore a saved profile. A bad value leaves the current profile alone.
   * @param {unknown} saved
   * @returns {{ ok: true } | { ok: false, reason: string }}
   */
  function loadProfile(saved) {
    const next = profileFrom(saved);
    if (!next) return { ok: false, reason: "The calibration is incomplete." };
    // A calibration from another screen may have a frown in it. Three Cups does not use it.
    profile = cups ? { ...next, noFrown: true } : next;
    reset();
    return { ok: true };
  }

  /**
   * @param {number} raiseRatio
   * @param {number} lowerRatio
   * @param {CalThresholds} thresholds
   * @param {"up" | "lowered" | null} confirmed
   * @returns {"up" | "lowered" | null}
   */
  function rawBrow(raiseRatio, lowerRatio, thresholds, confirmed) {
    const upOn =
      confirmed === "up" ? raiseRatio >= thresholds.upExit : raiseRatio >= thresholds.upEnter;
    const innerOn =
      confirmed === "lowered"
        ? lowerRatio <= thresholds.lowInnerExit
        : lowerRatio <= thresholds.lowInnerEnter;
    const lidOn =
      confirmed === "lowered"
        ? raiseRatio <= thresholds.lowRaiseExit
        : raiseRatio <= thresholds.lowRaiseEnter;
    const lowOn = innerOn && lidOn && !profile?.noFrown;
    if (upOn && lowOn) return null;
    if (lowOn) return "lowered";
    if (upOn) return "up";
    return null;
  }

  /**
   * @param {unknown} frame
   * @returns {FaceOutput}
   */
  function push(frame) {
    const read = readFrame(frame);
    if (!read) return unknown("missing-landmarks");
    if (read.reset) return unknown("reset");
    if (lastT != null && read.tMs < lastT) return unknown("time-reversed");
    const pose = measurePose(read.points);
    if (!pose) return unknown("missing-landmarks");
    if (!profile) {
      return {
        state: "unknown",
        meters: zeroMeters(),
        events: [],
        reason: "not-calibrated",
        steady: read.stable,
      };
    }

    const { medians, thresholds } = profile;
    const live = {
      raiseRatio: raiseWithoutLid(pose.raiseRatio, pose.openingRatio, medians.neutralOpening),
      lowerRatio: innerTrail.add(read.tMs, pose.lowerRatio, eyeSteps(read.points)),
      openingRatio: pose.openingRatio,
    };
    const closed = pose.openingRatio < eyeClosedLimit(medians.neutralOpening, medians.loweredOpening);
    const turned =
      medians.neutralTurn != null && Math.abs(pose.shakePos - medians.neutralTurn) > MAX_BROW_TURN;
    const chinUp = medians.neutralNod != null && medians.neutralNod - pose.nodPos > MAX_CHIN_UP;
    const away = turned || chinUp;
    const resting = {
      raiseRatio: medians.neutralRaise,
      lowerRatio: medians.neutralInner,
      openingRatio: medians.neutralOpening,
    };
    /** @type {{ raiseRatio: number, lowerRatio: number, openingRatio: number }} */
    let ratios;
    // A blink, a quick turn, or a tip of the head keeps the last good brow reading for a moment.
    if (!closed && !away) {
      heldBrows = live;
      eyeHold = null;
      ratios = live;
    } else if (!eyeHold || read.tMs - eyeHold.since >= EYE_HOLD_MS) {
      if (!eyeHold) {
        const frozen = heldBrows ?? resting;
        eyeHold = { ratios: frozen, since: read.tMs };
        ratios = frozen;
      } else {
        ratios = away ? resting : live;
      }
    } else {
      ratios = eyeHold.ratios;
    }

    const upSpan = medians.upRaise - medians.neutralRaise;
    const lowRaiseSpan = medians.neutralRaise - medians.loweredRaise;
    const lowInnerSpan = medians.neutralInner - medians.loweredInner;
    const meters = {
      up: upSpan > 0 ? clamp01((ratios.raiseRatio - medians.neutralRaise) / upSpan) : 0,
      lowered:
        !profile.noFrown && lowRaiseSpan > 0 && lowInnerSpan > 0
          ? Math.min(
              clamp01((medians.neutralRaise - ratios.raiseRatio) / lowRaiseSpan),
              clamp01((medians.neutralInner - ratios.lowerRatio) / lowInnerSpan),
            )
          : 0,
      shake: 0,
      nod: 0,
    };

    history = history.filter((sample) => sample.tMs >= read.tMs - MOTION_WINDOW_MS);
    history.push({ tMs: read.tMs, shake: pose.shakePos, nod: pose.nodPos });
    const shake = reversals(history.map((sample) => ({ tMs: sample.tMs, pos: sample.shake })));
    const nod = reversals(history.map((sample) => ({ tMs: sample.tMs, pos: sample.nod })));
    meters.shake = clamp01(shake.range / METER_SPAN);
    meters.nod = clamp01(nod.range / METER_SPAN);

    const shakeOn = shake.count >= 2;
    // A shake often dips the head too. Those dips are no nods.
    const turning = shake.range * CLEAR_MOTION_RATIO >= nod.range * SHAKE_PER_NOD;
    const twice = cups ? nodCounter.add(read.tMs, pose.nodPos, medians.neutralNod, pose.eyeDrop, turning) : null;
    const nodOn = twice ? twice.count >= NODS_NEEDED : nod.count >= 2;
    /** @type {"shake" | "nod" | null} */
    let headKind = null;
    if (twice) {
      meters.nod = clamp01(nod.range / NOD_SPAN);
      // Both in degrees. A shake that comes with a larger nod is not a shake, and the other way round.
      const nodded = nod.range * SHAKE_PER_NOD;
      if (nodOn && nodded > shake.range * CLEAR_MOTION_RATIO) headKind = "nod";
      else if (shakeOn && shake.range > nodded) headKind = "shake";
    } else if (shakeOn && nodOn) {
      if (shake.range > nod.range * CLEAR_MOTION_RATIO) headKind = "shake";
      else if (nod.range > shake.range * CLEAR_MOTION_RATIO) headKind = "nod";
    } else if (shakeOn) headKind = "shake";
    else if (nodOn) headKind = "nod";

    const confirmed = brow.confirmed ? brow.kind : null;
    const raw = rawBrow(ratios.raiseRatio, ratios.lowerRatio, thresholds, confirmed);

    /** @type {FaceEvent[]} */
    const events = [];
    if (brow.confirmed && brow.kind && raw === brow.kind) {
      const pastEnter =
        brow.kind === "up"
          ? ratios.raiseRatio >= thresholds.upEnter
          : ratios.lowerRatio <= thresholds.lowInnerEnter &&
            ratios.raiseRatio <= thresholds.lowRaiseEnter;
      if (!pastEnter && brow.dropMs == null) {
        brow.dropMs = read.tMs;
        events.push({
          name: brow.kind,
          phase: "drop",
          tMs: read.tMs,
          startMs: brow.startMs,
          dropMs: read.tMs,
          endMs: null,
        });
      } else if (pastEnter && brow.dropMs != null) {
        events.push({
          name: brow.kind,
          phase: "drop",
          tMs: read.tMs,
          startMs: brow.startMs,
          dropMs: null,
          endMs: null,
        });
        brow.dropMs = null;
      }
    } else if (raw == null) {
      if (brow.confirmed && brow.kind) {
        endSignal(events, brow.kind, read.tMs, brow.startMs, brow.dropMs, brow.dropMs != null);
      }
      brow = { kind: null, since: 0, startMs: 0, confirmed: false, dropMs: null };
    } else if (brow.kind !== raw) {
      if (brow.confirmed && brow.kind) {
        endSignal(events, brow.kind, read.tMs, brow.startMs, brow.dropMs, brow.dropMs != null);
      }
      brow = { kind: raw, since: read.tMs, startMs: read.tMs, confirmed: false, dropMs: null };
    } else if (!brow.confirmed && read.tMs - brow.since >= HOLD_MS) {
      brow.confirmed = true;
      events.push(startEvent(raw, read.tMs, brow.startMs));
    }

    let releasedHead = false;
    if (head.kind) {
      const axis = head.kind === "shake" ? shake : nod;
      if (axis.lastMoveMs != null) head.lastMoveMs = axis.lastMoveMs;
      const lastMove = head.lastMoveMs ?? head.startMs;
      const quiet = read.tMs - lastMove >= HEAD_QUIET_MS;
      if (quiet || headKind !== head.kind) {
        endSignal(events, head.kind, read.tMs, head.startMs, lastMove, false);
        head = { kind: null, startMs: 0, lastMoveMs: null };
        if (quiet) {
          history = history.filter((sample) => sample.tMs >= read.tMs);
          nodCounter.clear();
          releasedHead = true;
          headKind = null;
        }
      }
    }
    if (!releasedHead && headKind && head.kind !== headKind) {
      const axis = headKind === "shake" ? shake : nod;
      const startMs = twice && headKind === "nod" ? twice.startMs : (axis.firstMoveMs ?? read.tMs);
      head = { kind: headKind, startMs, lastMoveMs: axis.lastMoveMs };
      events.push(startEvent(headKind, read.tMs, startMs));
    }

    lastT = read.tMs;
    /** @type {FaceState} */
    const state = head.kind ?? (brow.confirmed && brow.kind ? brow.kind : "neutral");
    return { state, meters, events, reason: "", steady: read.stable, chinUp, ...(twice ? { nods: twice.count } : {}) };
  }

  return { calibrate, finishCalibration, getProfile, loadProfile, push, reset };
}
