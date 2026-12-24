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
import { measurePose } from "../face-engine/geometry.mjs";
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
export const MAX_TURN = 0.12;
export const MAX_NOD = 0.08;
export const MAX_TILT_DEG = 8;

/** Neutral frames needed before the head position is known. */
const NEUTRAL_FRAMES = 15;

/** A hold needs this many good frames to count. Its sampling time is 6 seconds. */
export const MIN_HOLD_FRAMES = 30;

/**
 * @typedef {"neutral" | "raise" | "lower"} HoldKind
 * @typedef {{ kind: HoldKind, raise: number[], lower: number[], seen: number, moved: number }} Hold
 * @typedef {{ holds: Map<number, Hold>, turn: number[], nod: number[], tilt: number[], home: { turn: number, nod: number, tilt: number } | null }} BrowReader
 */

/** @returns {BrowReader} */
export function createBrowReader() {
  return { holds: new Map(), turn: [], nod: [], tilt: [], home: null };
}

/**
 * Degrees between the eye line and level.
 * @param {unknown} points
 */
export function eyeTilt(points) {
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
    hold = { kind, raise: [], lower: [], seen: 0, moved: 0 };
    reader.holds.set(index, hold);
  }
  hold.seen += 1;
  if (!reader.home) {
    if (kind === "neutral") {
      reader.turn.push(pose.shakePos);
      reader.nod.push(pose.nodPos);
      reader.tilt.push(tilt);
      if (reader.turn.length >= NEUTRAL_FRAMES) {
        reader.home = {
          turn: /** @type {number} */ (median(reader.turn)),
          nod: /** @type {number} */ (median(reader.nod)),
          tilt: /** @type {number} */ (median(reader.tilt)),
        };
      }
    }
  } else if (
    Math.abs(pose.shakePos - reader.home.turn) > MAX_TURN ||
    Math.abs(pose.nodPos - reader.home.nod) > MAX_NOD ||
    Math.abs(tilt - reader.home.tilt) > MAX_TILT_DEG
  ) {
    hold.moved += 1;
    return "moved";
  }
  hold.raise.push(pose.raiseRatio);
  hold.lower.push(pose.lowerRatio);
  return "kept";
}

/**
 * Pooled samples in the shape summarizeBrows reads.
 * @param {BrowReader} reader
 * @param {{ from?: number, to?: number }} [range] hold numbers, `to` not included
 */
export function pooledSamples(reader, range = {}) {
  const from = range.from ?? 0;
  const to = range.to ?? Infinity;
  /** @type {{ neutralRaise: number[], neutralLower: number[], raise: number[], lower: number[], lowerEyelid: number[] }} */
  const out = { neutralRaise: [], neutralLower: [], raise: [], lower: [], lowerEyelid: [] };
  for (const [index, hold] of reader.holds) {
    if (index < from || index >= to) continue;
    if (hold.kind === "neutral") {
      out.neutralRaise.push(...hold.raise);
      out.neutralLower.push(...hold.lower);
    } else if (hold.kind === "raise") out.raise.push(...hold.raise);
    else {
      out.lower.push(...hold.lower);
      out.lowerEyelid.push(...hold.raise);
    }
  }
  return out;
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
  const base = median(kind === "raise" ? pool.neutralRaise : pool.neutralLower);
  const compare = kind === "raise" ? percentUp : percentDown;
  /** @type {number[]} */
  const results = [];
  let seen = 0;
  let moved = 0;
  for (const [index, hold] of reader.holds) {
    if (index < from || index >= to || hold.kind !== kind) continue;
    seen += hold.seen;
    moved += hold.moved;
    const values = kind === "raise" ? hold.raise : hold.lower;
    if (values.length < MIN_HOLD_FRAMES) continue;
    const pct = compare(base, median(values));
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
