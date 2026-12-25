// @ts-check
/**
 * Keeps the brow samples of the camera test, hold by hold.
 *
 * A frame is left out when the head has turned, nodded or tilted away from the
 * person's own neutral position, because that changes the brow ratios without
 * any brow movement. Left-out frames are counted and saved.
 *
 * The pass marks live in brow-test.mjs and are not used to choose samples.
 * One extra round is allowed when a reading is noisy. A clear reading below a
 * pass mark is a real result and never earns another round.
 */
import { measurePose, raiseWithoutLid } from "../face-engine/geometry.mjs";
import { eyeSteps, eyesNarrow, steadyMiddle } from "../face-engine/steady.mjs";
import {
  MIN_BROW_LOWER_PCT,
  MIN_BROW_RAISE_PCT,
  PROMPT_MS,
  median,
  percentDown,
  percentUp,
} from "./brow-test.mjs";

/** One extra neutral, raise, neutral, lower round. */
export const RETRY_MS = PROMPT_MS * 4;

/** Allowed drift from the neutral head position. */
const MAX_TURN = 0.12;
const MAX_NOD = 0.08;
const MAX_TILT_DEG = 8;

/** Neutral frames needed before the head position is known. */
const NEUTRAL_FRAMES = 15;

/**
 * People sink in their chair over 3 minutes. Each neutral hold sets the head
 * position again, but no further than this many times the allowed drift from the
 * first one, because the neutral frames of all holds are compared together.
 */
const HOME_SHIFT = 1.5;

/** A hold needs this many good frames to count. Its sampling time is 6 seconds. */
const MIN_HOLD_FRAMES = 30;

/**
 * @typedef {"neutral" | "raise" | "lower"} HoldKind
 * @typedef {{ browToLid: number, innerBrows: number, eyeOpening: number, headTurn: number, headNod: number, headTilt: number }} BrowFrame
 * @typedef {{ kind: HoldKind, raise: number[], lower: number[], open: number[], steps: number[], seen: number, moved: number, frames: BrowFrame[] }} Hold
 * @typedef {{ turn: number, nod: number, tilt: number }} Home
 * @typedef {{ holds: Map<number, Hold>, turn: number[], nod: number[], tilt: number[], settling: number, first: Home | null, home: Home | null }} BrowReader
 */

/** @returns {BrowReader} */
export function createBrowReader() {
  return { holds: new Map(), turn: [], nod: [], tilt: [], settling: -1, first: null, home: null };
}

/**
 * The extra round compares its frames only with its own neutral holds, so it
 * may start from wherever the person sits now.
 * @param {BrowReader} reader
 */
export function forgetHeadPosition(reader) {
  reader.settling = -1;
  reader.first = null;
  reader.home = null;
}

/** @param {Home} a @param {Home} b @param {number} times */
function headMoved(a, b, times) {
  return (
    Math.abs(a.turn - b.turn) > MAX_TURN * times ||
    Math.abs(a.nod - b.nod) > MAX_NOD * times ||
    Math.abs(a.tilt - b.tilt) > MAX_TILT_DEG * times
  );
}

/**
 * Degrees between the eye line and level.
 * @param {unknown} points
 */
function eyeTilt(points) {
  const list = Array.isArray(points) ? points : [];
  const a = list[33];
  const b = list[263];
  if (!a || !b) return null;
  const tilt = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return Number.isFinite(tilt) ? tilt : null;
}

/**
 * Cheek to cheek width as a share of the frame.
 * @param {unknown} points
 * @param {number} frameWidth
 */
export function faceWidthShare(points, frameWidth) {
  const list = Array.isArray(points) ? points : [];
  const a = list[234];
  const b = list[454];
  if (!a || !b || !(frameWidth > 0)) return null;
  const share = Math.hypot(b.x - a.x, b.y - a.y) / frameWidth;
  return Number.isFinite(share) ? share : null;
}

/**
 * When the picture was taken, on the test clock. Readings reach the page after
 * the frame was captured, so the arrival time can already belong to the next
 * prompt. Falls back to the arrival time when the SDK time is not usable.
 * @param {unknown} frameEpochMs
 * @param {number} startEpochMs
 * @param {number} arrivalElapsedMs
 */
export function captureElapsed(frameEpochMs, startEpochMs, arrivalElapsedMs) {
  if (typeof frameEpochMs !== "number" || !Number.isFinite(frameEpochMs)) return arrivalElapsedMs;
  const elapsed = frameEpochMs - startEpochMs;
  const delay = arrivalElapsedMs - elapsed;
  return delay >= 0 && delay <= 5_000 ? elapsed : arrivalElapsedMs;
}

/**
 * @param {BrowReader} reader
 * @param {number} elapsedMs
 * @param {HoldKind} kind
 * @param {unknown} points
 * @returns {"kept" | "moved" | "no-face"}
 */
export function addBrowFrame(reader, elapsedMs, kind, points) {
  const pose = measurePose(points);
  const tilt = eyeTilt(points);
  if (!pose || tilt == null) return "no-face";
  const index = Math.floor(elapsedMs / PROMPT_MS);
  let hold = reader.holds.get(index);
  if (!hold) {
    hold = { kind, raise: [], lower: [], open: [], steps: [], seen: 0, moved: 0, frames: [] };
    reader.holds.set(index, hold);
  }
  hold.seen += 1;
  const steps = eyeSteps(points);
  if (steps != null) hold.steps.push(steps);
  const head = { turn: pose.shakePos, nod: pose.nodPos, tilt };
  hold.frames.push({
    browToLid: pose.raiseRatio,
    innerBrows: pose.lowerRatio,
    eyeOpening: pose.openingRatio,
    headTurn: head.turn,
    headNod: head.nod,
    headTilt: tilt,
  });
  if (kind === "neutral" && reader.settling !== index) {
    reader.settling = index;
    reader.turn = [];
    reader.nod = [];
    reader.tilt = [];
  }
  if (kind === "neutral" && reader.turn.length < NEUTRAL_FRAMES) {
    reader.turn.push(head.turn);
    reader.nod.push(head.nod);
    reader.tilt.push(head.tilt);
    if (reader.turn.length === NEUTRAL_FRAMES) {
      const now = {
        turn: /** @type {number} */ (median(reader.turn)),
        nod: /** @type {number} */ (median(reader.nod)),
        tilt: /** @type {number} */ (median(reader.tilt)),
      };
      reader.first ??= now;
      if (!headMoved(now, reader.first, HOME_SHIFT)) reader.home = now;
    }
  }
  if (reader.home && headMoved(head, reader.home, 1)) {
    hold.moved += 1;
    return "moved";
  }
  hold.raise.push(pose.raiseRatio);
  hold.lower.push(pose.lowerRatio);
  hold.open.push(pose.openingRatio);
  return "kept";
}

/**
 * How far the eyes are open at rest, over the neutral holds.
 * @param {BrowReader} reader
 * @param {number} from
 * @param {number} to
 */
function neutralOpening(reader, from, to) {
  const open = [...reader.holds]
    .filter(([index, hold]) => index >= from && index < to && hold.kind === "neutral")
    .flatMap(([, hold]) => hold.open);
  return median(open);
}

/**
 * How finely the brows could be read: the usual distance between the outer eye
 * corners in whole steps. Null when the points are finer than whole pixels.
 * @param {BrowReader} reader
 */
export function readingSteps(reader) {
  return median([...reader.holds.values()].flatMap((hold) => hold.steps));
}

/**
 * In how many of the frowns the eyes were half shut.
 * @param {BrowReader} reader
 */
export function narrowFrowns(reader) {
  const resting = neutralOpening(reader, 0, Infinity);
  const frowns = [...reader.holds.values()].filter((hold) => hold.kind === "lower" && hold.frames.length > 0);
  const narrow = frowns.filter((hold) => eyesNarrow(median(hold.frames.map((frame) => frame.eyeOpening)), resting));
  return { narrow: narrow.length, of: frowns.length };
}

/** Half a second of readings, so a blink does not count. */
const EYE_FRAMES = 15;

/** Are the eyes half shut in the frown that is held right now? @param {BrowReader} reader */
export function eyesShutNow(reader) {
  const hold = [...reader.holds.values()].at(-1);
  if (hold?.kind !== "lower" || hold.frames.length < EYE_FRAMES) return false;
  return eyesNarrow(median(hold.frames.slice(-EYE_FRAMES).map((frame) => frame.eyeOpening)), neutralOpening(reader, 0, Infinity));
}

/**
 * The brow heights of one hold, without what a sinking eyelid adds to them.
 * Three Cups reads the brows the same way.
 * @param {Hold} hold
 * @param {number | null} openAt
 */
function raiseReadings(hold, openAt) {
  return openAt == null ? hold.raise : hold.raise.map((value, at) => raiseWithoutLid(value, hold.open[at], openAt));
}

/**
 * Pooled samples in the shape summarizeBrows reads.
 * @param {BrowReader} reader
 * @param {{ from?: number, to?: number }} [range] hold numbers, `to` not included
 */
export function pooledSamples(reader, range = {}) {
  const from = range.from ?? 0;
  const to = range.to ?? Infinity;
  /** @type {{ neutralRaise: number[], neutralLower: number[], raise: number[], lower: number[], lowerEyelid: number[], steps: number | null }} */
  const out = { neutralRaise: [], neutralLower: [], raise: [], lower: [], lowerEyelid: [], steps: readingSteps(reader) };
  const openAt = neutralOpening(reader, from, to);
  for (const [index, hold] of reader.holds) {
    if (index < from || index >= to) continue;
    const raise = raiseReadings(hold, openAt);
    if (hold.kind === "neutral") {
      out.neutralRaise.push(...raise);
      out.neutralLower.push(...hold.lower);
    } else if (hold.kind === "raise") out.raise.push(...raise);
    else {
      out.lower.push(...hold.lower);
      out.lowerEyelid.push(...raise);
    }
  }
  return out;
}

/** @param {number[]} values */
function spread(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const at = (/** @type {number} */ share) => Math.round(sorted[Math.round((sorted.length - 1) * share)] * 10_000) / 10_000;
  return { low: at(0.1), middle: at(0.5), high: at(0.9) };
}

/**
 * Every hold in numbers, for the saved file. Frames that were left out count
 * here, so the file can show if they were left out for a good reason.
 * @param {BrowReader} reader
 */
export function holdNumbers(reader) {
  return [...reader.holds]
    .sort(([a], [b]) => a - b)
    .map(([index, hold]) => {
      const of = (/** @type {keyof BrowFrame} */ name) => spread(hold.frames.map((frame) => frame[name]));
      return {
        startSecond: (index * PROMPT_MS) / 1000,
        face: hold.kind,
        frames: hold.seen,
        leftOut: hold.moved,
        browToLid: of("browToLid"),
        innerBrows: of("innerBrows"),
        eyeOpening: of("eyeOpening"),
        headTurn: of("headTurn"),
        headNod: of("headNod"),
        headTilt: of("headTilt"),
      };
    });
}

/**
 * Steady, or the plain reason it is noisy. Holds are compared with each other,
 * not with the pass mark: half the mark is only the size of spread that could
 * hide or fake a result.
 * @param {BrowReader} reader
 * @param {"raise" | "lower"} kind
 * @param {{ from?: number, to?: number }} [range]
 * @returns {{ noisy: boolean, reason: string, holds: number, spreadPct: number | null }}
 */
export function readingNoise(reader, kind, range = {}) {
  const from = range.from ?? 0;
  const to = range.to ?? Infinity;
  const pool = pooledSamples(reader, range);
  const middleOf = (/** @type {number[]} */ values) => (kind === "raise" ? median(values) : steadyMiddle(values, pool.steps));
  const base = middleOf(kind === "raise" ? pool.neutralRaise : pool.neutralLower);
  const compare = kind === "raise" ? percentUp : percentDown;
  /** @type {number[]} */
  const results = [];
  const openAt = neutralOpening(reader, from, to);
  let seen = 0;
  let moved = 0;
  for (const [index, hold] of reader.holds) {
    if (index < from || index >= to || hold.kind !== kind) continue;
    seen += hold.seen;
    moved += hold.moved;
    const values = kind === "raise" ? raiseReadings(hold, openAt) : hold.lower;
    if (values.length < MIN_HOLD_FRAMES) continue;
    const pct = compare(base, middleOf(values));
    if (pct != null) results.push(pct);
  }
  if (results.length === 0) {
    const reason =
      moved > seen / 2 ? "Your head moved during the holds." : "Your face was not seen long enough.";
    return { noisy: true, reason, holds: 0, spreadPct: null };
  }
  const centre = /** @type {number} */ (median(results));
  const spreadPct = /** @type {number} */ (median(results.map((value) => Math.abs(value - centre))));
  const limit = (kind === "raise" ? MIN_BROW_RAISE_PCT : MIN_BROW_LOWER_PCT) / 2;
  if (spreadPct > limit) {
    return { noisy: true, reason: "The holds did not agree with each other.", holds: results.length, spreadPct };
  }
  if (moved > seen / 2) {
    return { noisy: true, reason: "Your head moved during the holds.", holds: results.length, spreadPct };
  }
  return { noisy: false, reason: "", holds: results.length, spreadPct };
}

/**
 * Which readings may be taken again after the main test.
 * @param {BrowReader} reader
 */
export function noisyReadings(reader) {
  return /** @type {("raise" | "lower")[]} */ (["raise", "lower"]).filter(
    (kind) => readingNoise(reader, kind).noisy,
  );
}
