// @ts-check
import assert from "node:assert/strict";
import { test } from "node:test";
import { MIN_BROW_LOWER_PCT, summarizeBrows } from "../camera/brow-test.mjs";
import { addBrowFrame, createBrowReader, narrowFrowns, pooledSamples, readingSteps } from "../camera/brow-reading.mjs";
import { face } from "../camera/made-face.mjs";
import { CALIBRATION_MS, MIN_FROWN_GAP, createFaceEngine } from "./engine.mjs";
import { FINE_EYES, createEyeWatch, eyeSteps, eyesNarrow, steadyMiddle } from "./steady.mjs";

/** The same numbers on every run. */
function dice(seed = 7) {
  let state = seed;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  return { next, bell: () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next()) };
}

/**
 * A made-up person whose points arrive as whole pixels.
 * @param {number} eyes pixels between the outer eye corners @param {ReturnType<typeof dice>} random
 */
function person(eyes, random) {
  const still = face({ scale: 1 });
  const scale = eyes / (still[263].x - still[33].x);
  const [atX, atY] = [random.next(), random.next()];
  let sway = 0;
  /** @param {{ closer?: number, lift?: number }} [brows] `closer` is a percentage of the inner distance */
  return ({ closer = 0, lift = 0 } = {}) => {
    sway = sway * 0.99 + random.bell() * 0.05;
    return still.map((point, index) => {
      let x = (point.x - 320) * scale;
      let y = (point.y - 240) * scale;
      if (index === 55 || index === 285) x = Math.sign(x) * 0.1475 * eyes * (1 - closer / 100);
      if ([55, 105, 285, 334].includes(index)) y -= lift * scale;
      return { x: Math.round(320 + atX + sway + x + random.bell() * 0.3), y: Math.round(240 + atY + sway + y + random.bell() * 0.3) };
    });
  };
}

/** The lowering a whole camera test would give. @param {number} eyes @param {number} closer @param {number} seed */
function testResult(eyes, closer, seed) {
  const random = dice(seed);
  const reader = createBrowReader();
  for (let hold = 0; hold < 16; hold += 1) {
    const kind = /** @type {const} */ (["neutral", "raise", "neutral", "lower"])[hold % 4];
    const now = person(eyes, random);
    for (let at = 0; at < 120; at += 1) addBrowFrame(reader, hold * 8000 + 2000 + at * 50, kind, now(kind === "lower" ? { closer } : {}));
  }
  const samples = pooledSamples(reader);
  return { steady: summarizeBrows(samples).lowerPct ?? NaN, median: summarizeBrows({ ...samples, steps: null }).lowerPct ?? NaN };
}

const SEEDS = Array.from({ length: 12 }, (_, at) => at + 1);

test("on a small face the lowering is closer to the truth than a plain median, in both directions", () => {
  let steadyOff = 0;
  let medianOff = 0;
  for (const closer of [0, 3, 4, 6, 8]) {
    for (const seed of SEEDS) {
      const { steady, median } = testResult(72, closer, seed);
      steadyOff = Math.max(steadyOff, Math.abs(steady - closer));
      medianOff = Math.max(medianOff, Math.abs(median - closer));
      assert.equal(steady > MIN_BROW_LOWER_PCT, closer > MIN_BROW_LOWER_PCT, `${closer}% was read as ${steady.toFixed(1)}%`);
    }
  }
  assert.ok(steadyOff < 1, `${steadyOff}`);
  assert.ok(medianOff > 1.5, `${medianOff}`);
});

test("a blink, a late frown, and points finer than pixels change nothing", () => {
  const frown = [...Array(70).fill(0.26), ...Array(30).fill(0.3)];
  assert.equal(steadyMiddle(frown, 72), 0.26);
  assert.equal(steadyMiddle([0.2, 0.21, 0.3], null), 0.21);
  assert.equal(steadyMiddle([], 72), null);
});

test("steps are pixels, or pairs of pixels, or nothing when the points are finer", () => {
  const whole = person(80, dice())();
  const steps = eyeSteps(whole);
  assert.ok(steps && Math.abs(steps - 80) < 2);
  assert.equal(eyeSteps(whole.map(({ x, y }) => ({ x: x * 2, y: y * 2 }))), steps);
  assert.equal(eyeSteps(face()), null);
  assert.equal(eyeSteps([]), null);
  assert.equal(FINE_EYES, 100);
});

/** A calibration and then a frown of two seconds. @param {number} eyes @param {number} closer @param {number} seed */
function calibrateAndFrown(eyes, closer, seed) {
  const engine = createFaceEngine();
  const now = person(eyes, dice(seed));
  let tMs = 0;
  for (const [phase, brows] of /** @type {const} */ ([["neutral", {}], ["up", { lift: 0.6 }], ["lowered", { closer, lift: -0.45 }]])) {
    for (let at = 0; at < 84; at += 1, tMs += 30) engine.calibrate({ tMs, points: now(brows), stable: true }, phase);
  }
  assert.ok(tMs > CALIBRATION_MS);
  const result = engine.finishCalibration();
  if (!result.ok) return { result, still: 0, read: 0 };
  let still = 0;
  let read = 0;
  for (let at = 0; at < 60; at += 1, tMs += 30) still += engine.push({ tMs, points: now(), stable: true }).state === "lowered" ? 1 : 0;
  for (let at = 0; at < 60; at += 1, tMs += 30) read += engine.push({ tMs, points: now({ closer, lift: -0.45 }), stable: true }).state === "lowered" ? 1 : 0;
  return { result, still, read: read / 60 };
}

test("Three Cups holds on to a small frown on a small face, and still refuses one under its mark", () => {
  const good = SEEDS.map((seed) => calibrateAndFrown(74, 9, seed));
  const read = good.filter((one) => one.result.ok);
  assert.ok(read.length >= 11, `${read.length} of 12 calibrations`);
  assert.ok(read.every((one) => one.still === 0), "a resting face is never a frown");
  assert.ok(read.reduce((sum, one) => sum + one.read, 0) / read.length > 0.75);
  for (const seed of SEEDS) assert.equal(calibrateAndFrown(74, 3, seed).result.ok, false);
  assert.equal(MIN_FROWN_GAP, 0.02);
});

test("a refused frown on a small face asks the person to come closer", () => {
  const { result } = calibrateAndFrown(70, 1, 3);
  assert.ok(!result.ok);
  assert.match(result.reason, /Come closer/);
  const near = calibrateAndFrown(130, 1, 3).result;
  assert.ok(!near.ok);
  assert.doesNotMatch(near.reason, /Come closer/);
});

test("half shut eyes are named after half a second, and a blink is not", () => {
  assert.equal(eyesNarrow(0.1, 0.2), true);
  assert.equal(eyesNarrow(0.16, 0.2), false);
  assert.equal(eyesNarrow(null, 0.2), false);
  const watch = createEyeWatch();
  assert.equal(watch.add(0, 0.05, 0.2), false);
  assert.equal(watch.add(200, 0.2, 0.2), false);
  assert.equal(watch.add(300, 0.05, 0.2), false);
  assert.equal(watch.add(850, 0.05, 0.2), true);
});

test("the camera test counts the frowns with half shut eyes", () => {
  const reader = createBrowReader();
  const now = person(120, dice());
  const shut = () => {
    const points = now();
    for (const lid of [159, 386]) points[lid] = { ...points[lid], y: points[33].y };
    return points;
  };
  for (let at = 0; at < 40; at += 1) {
    addBrowFrame(reader, 2000 + at * 30, "neutral", now());
    addBrowFrame(reader, 26_000 + at * 30, "lower", shut());
    addBrowFrame(reader, 58_000 + at * 30, "lower", now());
  }
  assert.deepEqual(narrowFrowns(reader), { narrow: 1, of: 2 });
  assert.ok(Math.abs((readingSteps(reader) ?? 0) - 120) < 2);
});
