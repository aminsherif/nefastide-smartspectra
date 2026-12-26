// @ts-check
/**
 * SmartSpectra sends its face points as whole pixels. On a small face the inner
 * brows are about 20 pixels apart, so one pixel is about 5% of them, and the
 * middle reading of a hold can only jump from one whole step to the next.
 */

/** The points whose numbers matter here. If all of them are whole, the rest are too. */
const LOOKED_AT = [33, 55, 105, 133, 159, 263, 285, 334, 362, 386];

/** The inner brows of a resting face, as a share of the distance between the outer eye corners: 0.25 to 0.33 on photos. */
const INNER_SHARE = 0.29;

/** A face that does not frown strays up to 3.6% by itself (FACE_MODEL_CHECK.md). */
const STILL_FACE_PCT = 3.6;

/**
 * The outer eye corners should be this many pixels apart. One pixel is then
 * smaller than what a still face does by itself: 100 / (0.29 × 3.6), rounded up.
 */
export const FINE_EYES = Math.ceil(100 / (INNER_SHARE * STILL_FACE_PCT) / 10) * 10;

/**
 * How many steps SmartSpectra's points can take between the outer eye corners.
 * That is the distance in pixels, or half of it if only every second pixel is used.
 * Null when a point is missing, or when the points are finer than whole pixels.
 * @param {unknown} points
 */
export function eyeSteps(points) {
  if (!Array.isArray(points)) return null;
  let step = 2;
  for (const index of LOOKED_AT) {
    const point = points[index];
    if (!point || !Number.isInteger(point.x) || !Number.isInteger(point.y)) return null;
    if (point.x % 2 !== 0 || point.y % 2 !== 0) step = 1;
  }
  const steps = Math.hypot(points[263].x - points[33].x, points[263].y - points[33].y) / step;
  return steps > 0 ? steps : null;
}

/** @param {number[]} values */
export function middle(values) {
  if (values.length === 0) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const at = sorted.length >> 1;
  return sorted.length % 2 ? sorted[at] : (sorted[at - 1] + sorted[at]) / 2;
}

/** Rounding moves a distance by at most one step to either side, and by a little more when the face leans. */
const NEAR_STEPS = 1.5;

/**
 * The middle of a hold, finer than one pixel: the readings that are only a
 * rounding step away from the median are averaged. A blink, or a frown that came
 * late, is further away and stays out, as it does with a plain median.
 * It is as likely to give a smaller number as a larger one.
 * @param {number[]} values shares of the eye distance
 * @param {number | null | undefined} steps from `eyeSteps`. Without it, the plain median.
 */
export function steadyMiddle(values, steps) {
  const centre = middle(values);
  if (centre == null || !steps || !(steps > 0)) return centre;
  const near = values.filter((value) => Math.abs(value - centre) <= NEAR_STEPS / steps);
  return near.length === 0 ? centre : centre + near.reduce((sum, value) => sum + (value - centre), 0) / near.length;
}

/** On a small face the last few readings are averaged. It costs about 80 milliseconds. */
const SMOOTH_MS = 170;

/** The inner brows from one reading to the next, without the jumps of whole pixels. */
export function createInnerTrail() {
  /** @type {{ tMs: number, value: number }[]} */
  let trail = [];
  return {
    /** @param {number} tMs @param {number} value @param {number | null} steps */
    add(tMs, value, steps) {
      if (steps == null || steps >= FINE_EYES) {
        trail = [];
        return value;
      }
      trail = [...trail.filter((item) => tMs - item.tMs < SMOOTH_MS), { tMs, value }];
      return trail.reduce((sum, item) => sum + item.value, 0) / trail.length;
    },
    clear() {
      trail = [];
    },
  };
}

/** A frown narrows the eyes a little. Under this share of the resting opening they are half shut. */
const NARROW_SHARE = 0.65;

/**
 * Half shut eyes hide a frown: the lids sink away from the brows, and the brow height looks unchanged.
 * @param {number | null | undefined} opening @param {number | null | undefined} resting
 */
export function eyesNarrow(opening, resting) {
  return opening != null && resting != null && resting > 0 && opening < resting * NARROW_SHARE;
}

/** Longer than a blink. */
const NARROW_MS = 500;

/** True while the eyes have been half shut for longer than a blink. */
export function createEyeWatch() {
  /** @type {number | null} */
  let since = null;
  return {
    /** @param {number} tMs @param {number | null | undefined} opening @param {number | null | undefined} resting */
    add(tMs, opening, resting) {
      if (!eyesNarrow(opening, resting)) since = null;
      else since ??= tMs;
      return since != null && tMs - since >= NARROW_MS;
    },
    clear() {
      since = null;
    },
  };
}

export const EYES_OPEN = "Keep your eyes open while you frown.";
