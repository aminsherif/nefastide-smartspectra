import assert from "node:assert/strict";
import test from "node:test";
import { measureEyeOpen } from "../face-engine/geometry.mjs";
import { CLOSED_IGNORE_MS, ENTER_FRAC, HOLD_MS, LEAN_GAIN, createSquintEngine } from "./engine.mjs";
import { runSquintSample } from "./play.mjs";
import { squintFace } from "./sample.mjs";
import {
  NEUTRAL_EASE_MS,
  SCALE_MAX,
  SCALE_STEP,
  STEP_COOLDOWN_MS,
  createZoomController,
} from "./zoom.mjs";

/**
 * @param {{ opening?: number, scale?: number, present?: boolean }} [opts]
 * @param {number} [blankAt]
 */
function points(opts = {}, blankAt = -1) {
  const face = squintFace(opts);
  if (blankAt >= 0) face[blankAt] = null;
  return face;
}

/**
 * @param {number} tMs
 * @param {{ opening?: number, scale?: number, present?: boolean }} [opts]
 * @param {{ reset?: boolean, stable?: boolean, points?: unknown }} [flags]
 */
function frame(tMs, opts = {}, flags = {}) {
  return {
    tMs,
    points: flags.points === undefined ? points(opts) : flags.points,
    stable: flags.stable !== false,
    reset: flags.reset === true,
  };
}

/**
 * @param {ReturnType<typeof createSquintEngine>} engine
 * @param {"neutral" | "squint" | "lean"} phase
 * @param {number} t0
 * @param {number} count
 * @param {{ opening?: number, scale?: number }} opts
 */
function fill(engine, phase, t0, count, opts) {
  for (let index = 0; index < count; index += 1) {
    assert.equal(engine.calibrate(frame(t0 + index * 100, opts), phase), true);
  }
}

/** A clean 10 second setup: neutral 0.4, squint 0.2, lean 25% larger. */
function readyEngine() {
  const engine = createSquintEngine();
  fill(engine, "neutral", 0, 8, { opening: 0.4, scale: 1 });
  fill(engine, "squint", 4_000, 8, { opening: 0.2, scale: 1 });
  fill(engine, "lean", 9_200, 9, { opening: 0.4, scale: 1.25 });
  const result = engine.finishCalibration();
  assert.equal(result.ok, true, result.ok ? "" : result.reason);
  return { engine, result: /** @type {Extract<typeof result, { ok: true }>} */ (result) };
}

test("eyelid opening is the lid gap divided by eye width, averaged", () => {
  const eye = measureEyeOpen(points({ opening: 0.4, scale: 1 }));
  assert.ok(eye);
  assert.ok(Math.abs(eye.openingRatio - 0.4) < 1e-9);
  assert.ok(Math.abs(eye.leftRatio - 0.4) < 1e-9);
  assert.ok(Math.abs(eye.rightRatio - 0.4) < 1e-9);
  assert.ok(Math.abs(eye.outerEye - 140) < 1e-9);
  const closer = measureEyeOpen(points({ opening: 0.4, scale: 1.25 }));
  assert.ok(closer);
  assert.ok(Math.abs(closer.outerEye - 175) < 1e-9);
  assert.ok(Math.abs(closer.openingRatio - 0.4) < 1e-9);
});

test("a missing eyelid point is not an opening", () => {
  assert.equal(measureEyeOpen(points({ opening: 0.4 }, 145)), null);
  assert.equal(measureEyeOpen(null), null);
  assert.equal(measureEyeOpen([]), null);
});

test("ten second calibration accepts a squint and a lean that separate", () => {
  const { result } = readyEngine();
  assert.ok(result.medians.squintOpening < result.medians.neutralOpening);
  assert.ok(result.medians.leanOuter >= result.medians.neutralOuter * (1 + LEAN_GAIN));
  const enter = result.thresholds.squintEnter;
  const expected =
    result.medians.neutralOpening +
    (result.medians.squintOpening - result.medians.neutralOpening) * ENTER_FRAC;
  assert.ok(Math.abs(enter - expected) < 1e-9);
  assert.ok(result.thresholds.leanEnter > result.medians.neutralOuter);
  assert.equal(result.thresholds.closedLimit, result.medians.neutralOpening * 0.25);
});

test("calibration fails when the squint does not separate from neutral noise", () => {
  const engine = createSquintEngine();
  fill(engine, "neutral", 0, 8, { opening: 0.4, scale: 1 });
  fill(engine, "squint", 4_000, 8, { opening: 0.4, scale: 1 });
  fill(engine, "lean", 9_200, 9, { opening: 0.4, scale: 1.25 });
  const result = engine.finishCalibration();
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.reason, /Squint did not separate/);
});

test("calibration fails when lean closer is not 15% larger", () => {
  const engine = createSquintEngine();
  fill(engine, "neutral", 0, 8, { opening: 0.4, scale: 1 });
  fill(engine, "squint", 4_000, 8, { opening: 0.2, scale: 1 });
  fill(engine, "lean", 9_200, 9, { opening: 0.4, scale: 1.05 });
  const result = engine.finishCalibration();
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.reason, /15%/);
});

test("calibration fails when lean closer is buried in noise", () => {
  const engine = createSquintEngine();
  fill(engine, "neutral", 0, 6, { opening: 0.4, scale: 1 });
  fill(engine, "squint", 4_000, 6, { opening: 0.2, scale: 1 });
  const noisy = [1, 1.4, 1, 1.4, 1, 1.4];
  noisy.forEach((scale, index) => {
    engine.calibrate(frame(9_000 + index * 200, { opening: 0.4, scale }), "lean");
  });
  const result = engine.finishCalibration();
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.reason, /Lean closer/);
});

test("calibration fails when it is shorter than 10 seconds or a pose is thin", () => {
  const short = createSquintEngine();
  fill(short, "neutral", 0, 8, { opening: 0.4, scale: 1 });
  fill(short, "squint", 3_000, 8, { opening: 0.2, scale: 1 });
  fill(short, "lean", 6_000, 8, { opening: 0.4, scale: 1.25 });
  const shortResult = short.finishCalibration();
  assert.equal(shortResult.ok, false);
  if (!shortResult.ok) assert.match(shortResult.reason, /10 seconds/);

  const thin = createSquintEngine();
  fill(thin, "neutral", 0, 4, { opening: 0.4, scale: 1 });
  fill(thin, "squint", 4_000, 8, { opening: 0.2, scale: 1 });
  fill(thin, "lean", 10_000, 8, { opening: 0.4, scale: 1.25 });
  const thinResult = thin.finishCalibration();
  assert.equal(thinResult.ok, false);
  if (!thinResult.ok) assert.match(thinResult.reason, /neutral samples/);
});

test("a push before calibration does not invent a squint", () => {
  const engine = createSquintEngine();
  const output = engine.push(frame(0, { opening: 0.2 }));
  assert.equal(output.reason, "not-calibrated");
  assert.equal(output.squinting, false);
  assert.equal(output.leaning, false);
});

test("missing landmarks, a reset, and reversed time stay unknown", () => {
  const { engine } = readyEngine();
  const missing = engine.push(frame(0, {}, { points: [] }));
  assert.equal(missing.reason, "missing-landmarks");
  assert.equal(missing.squinting, false);
  const reset = engine.push(frame(100, { opening: 0.4 }, { reset: true }));
  assert.equal(reset.reason, "reset");
  engine.push(frame(200, { opening: 0.4 }));
  const backwards = engine.push(frame(50, { opening: 0.2 }));
  assert.equal(backwards.reason, "time-reversed");
  assert.equal(engine.push(frame(0, {}, { points: null })).reason, "missing-landmarks");
});

test("a partial squint must hold for 400 ms", () => {
  const { engine } = readyEngine();
  const neutral = engine.push(frame(0, { opening: 0.4 }));
  assert.equal(neutral.squinting, false);
  const started = engine.push(frame(500, { opening: 0.2 }));
  assert.equal(started.squinting, false);
  const almost = engine.push(frame(500 + HOLD_MS - 1, { opening: 0.2 }));
  assert.equal(almost.squinting, false);
  assert.equal(almost.state, "neutral");
  const held = engine.push(frame(500 + HOLD_MS, { opening: 0.2 }));
  assert.equal(held.squinting, true);
  assert.equal(held.state, "squint");
});

test("a squint shorter than 400 ms does not count, even past the enter line", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { opening: 0.2 }));
  const early = engine.push(frame(300, { opening: 0.2 }));
  assert.ok(300 < HOLD_MS);
  assert.equal(early.squinting, false);
  const released = engine.push(frame(350, { opening: 0.4 }));
  assert.equal(released.squinting, false);
  const again = engine.push(frame(350 + HOLD_MS - 1, { opening: 0.2 }));
  assert.equal(again.squinting, false);
});

test("a full blink under 350 ms does not squint and does not zoom", () => {
  const { engine } = readyEngine();
  const zoom = createZoomController();
  engine.push(frame(0, { opening: 0.4 }));
  const blink = engine.push(frame(200, { opening: 0.02 }));
  assert.equal(blink.blinking, true);
  assert.equal(blink.squinting, false);
  assert.ok(200 < 350);
  const view = zoom.push({
    tMs: 200,
    squinting: blink.squinting,
    leaning: false,
    trackingOk: true,
  });
  assert.equal(view.percent, 100);
  assert.equal(view.reason, "Neutral");
});

test("fully closed eyes are ignored for 400 ms and still do not become a squint after that", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { opening: 0.4 }));
  const ignored = engine.push(frame(100, { opening: 0.02 }));
  assert.equal(ignored.blinking, true);
  assert.equal(ignored.squinting, false);
  const stillIgnored = engine.push(frame(100 + CLOSED_IGNORE_MS, { opening: 0.02 }));
  assert.equal(stillIgnored.blinking, true);
  assert.equal(stillIgnored.squinting, false);
  const stillShut = engine.push(frame(100 + CLOSED_IGNORE_MS + 1, { opening: 0.02 }));
  assert.equal(stillShut.eyesClosed, true);
  assert.equal(stillShut.blinking, false);
  assert.equal(stillShut.squinting, false);
  assert.equal(stillShut.reason, "eyes-closed");
  const later = engine.push(frame(100 + CLOSED_IGNORE_MS + HOLD_MS + 50, { opening: 0.02 }));
  assert.equal(later.squinting, false);
});

test("squint hysteresis stays on between the exit and enter lines", () => {
  const { engine, result } = readyEngine();
  engine.push(frame(0, { opening: 0.2 }));
  const on = engine.push(frame(HOLD_MS, { opening: 0.2 }));
  assert.equal(on.squinting, true);
  const between = (result.thresholds.squintEnter + result.thresholds.squintExit) / 2;
  assert.ok(between > result.thresholds.squintEnter);
  assert.ok(between < result.thresholds.squintExit);
  const held = engine.push(frame(HOLD_MS + 100, { opening: between }));
  assert.equal(held.squinting, true);
  const fresh = createSquintEngine();
  fill(fresh, "neutral", 0, 8, { opening: 0.4, scale: 1 });
  fill(fresh, "squint", 4_000, 8, { opening: 0.2, scale: 1 });
  fill(fresh, "lean", 9_200, 9, { opening: 0.4, scale: 1.25 });
  assert.equal(fresh.finishCalibration().ok, true);
  fresh.push(frame(0, { opening: between }));
  const notYet = fresh.push(frame(HOLD_MS, { opening: between }));
  assert.equal(notYet.squinting, false);
});

test("a squint releases after the opening returns past the exit line", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { opening: 0.2 }));
  engine.push(frame(HOLD_MS, { opening: 0.2 }));
  const back = engine.push(frame(HOLD_MS + 50, { opening: 0.4 }));
  assert.equal(back.squinting, false);
  assert.equal(back.state, "neutral");
});

test("leaning closer must clear the 60% line and hold for 400 ms", () => {
  const { engine, result } = readyEngine();
  const neutral = engine.push(frame(0, { opening: 0.4, scale: 1 }));
  assert.equal(neutral.leaning, false);
  assert.ok(neutral.outerEye != null && neutral.outerEye < result.thresholds.leanEnter);
  const started = engine.push(frame(200, { opening: 0.4, scale: 1.25 }));
  assert.equal(started.leaning, false);
  const almost = engine.push(frame(200 + HOLD_MS - 1, { opening: 0.4, scale: 1.25 }));
  assert.equal(almost.leaning, false);
  const held = engine.push(frame(200 + HOLD_MS, { opening: 0.4, scale: 1.25 }));
  assert.equal(held.leaning, true);
  assert.equal(held.state, "lean");
  assert.ok(held.faceScale != null && held.faceScale >= 1.15);
});

test("a lean that never reaches the threshold does not count", () => {
  const { engine, result } = readyEngine();
  const modest = 1 + LEAN_GAIN * 0.4;
  const output = engine.push(frame(2_000, { opening: 0.4, scale: modest }));
  assert.ok(output.outerEye != null && output.outerEye < result.thresholds.leanEnter);
  assert.equal(output.leaning, false);
});

test("zoom steps 15 points with a 1.2 s cooldown and stops at 175", () => {
  const zoom = createZoomController();
  const first = zoom.push({ tMs: 0, squinting: true, leaning: true, trackingOk: true });
  assert.equal(first.percent, 100 + SCALE_STEP);
  assert.equal(first.reason, "Leaning closer");
  const soon = zoom.push({
    tMs: STEP_COOLDOWN_MS - 1,
    squinting: true,
    leaning: true,
    trackingOk: true,
  });
  assert.equal(soon.percent, first.percent);
  let view = soon;
  for (let step = 1; step <= 6; step += 1) {
    view = zoom.push({
      tMs: STEP_COOLDOWN_MS * step,
      squinting: true,
      leaning: true,
      trackingOk: true,
    });
  }
  assert.equal(view.percent, SCALE_MAX);
  assert.equal(view.scale, SCALE_MAX / 100);
  const stuck = zoom.push({
    tMs: STEP_COOLDOWN_MS * 8,
    squinting: true,
    leaning: true,
    trackingOk: true,
  });
  assert.equal(stuck.percent, SCALE_MAX);
});

test("squint aims lower than leaning closer", () => {
  const squint = createZoomController();
  let squintView = squint.push({ tMs: 0, squinting: true, trackingOk: true });
  for (let step = 1; step <= 5; step += 1) {
    squintView = squint.push({ tMs: STEP_COOLDOWN_MS * step, squinting: true, trackingOk: true });
  }
  assert.equal(squintView.percent, 130);
  assert.equal(squintView.reason, "Squinting");

  const lean = createZoomController();
  let leanView = lean.push({ tMs: 0, leaning: true, trackingOk: true });
  for (let step = 1; step <= 5; step += 1) {
    leanView = lean.push({ tMs: STEP_COOLDOWN_MS * step, leaning: true, trackingOk: true });
  }
  assert.equal(leanView.percent, 160);
  assert.equal(leanView.reason, "Leaning closer");
  assert.ok(leanView.percent > squintView.percent);
});

test("neutral reading eases back after 4 seconds, one step at a time", () => {
  const zoom = createZoomController();
  zoom.push({ tMs: 0, squinting: true, trackingOk: true });
  const grown = zoom.push({ tMs: STEP_COOLDOWN_MS, squinting: true, trackingOk: true });
  assert.equal(grown.percent, 130);
  const flicker = zoom.push({ tMs: STEP_COOLDOWN_MS + 50, trackingOk: true });
  assert.equal(flicker.percent, 130);
  assert.equal(flicker.reason, "Neutral");
  const waiting = zoom.push({
    tMs: STEP_COOLDOWN_MS + 50 + NEUTRAL_EASE_MS - 1,
    trackingOk: true,
  });
  assert.equal(waiting.percent, 130);
  const eased = zoom.push({ tMs: STEP_COOLDOWN_MS + 50 + NEUTRAL_EASE_MS, trackingOk: true });
  assert.equal(eased.percent, 115);
  const next = zoom.push({
    tMs: STEP_COOLDOWN_MS + 50 + NEUTRAL_EASE_MS + STEP_COOLDOWN_MS,
    trackingOk: true,
  });
  assert.equal(next.percent, 100);
});

test("lock freezes automatic changes, and manual controls still work", () => {
  const zoom = createZoomController();
  const locked = zoom.command({ tMs: 0, type: "lock" });
  assert.equal(locked.locked, true);
  assert.equal(locked.reason, "Locked");
  const ignored = zoom.push({ tMs: 2_000, squinting: true, leaning: true, trackingOk: true });
  assert.equal(ignored.percent, 100);
  assert.equal(ignored.reason, "Locked");
  const up = zoom.command({ tMs: 2_100, type: "increase" });
  assert.equal(up.percent, 115);
  const down = zoom.command({ tMs: 2_200, type: "decrease" });
  assert.equal(down.percent, 100);
  const again = zoom.command({ tMs: 2_300, type: "increase" });
  assert.equal(again.percent, 115);
  const reset = zoom.command({ tMs: 2_400, type: "reset" });
  assert.equal(reset.percent, 100);
  assert.equal(reset.reason, "Locked");
  const open = zoom.command({ tMs: 3_000, type: "unlock" });
  assert.equal(open.locked, false);
  const waited = zoom.push({ tMs: 3_000 + STEP_COOLDOWN_MS, squinting: true, trackingOk: true });
  assert.equal(waited.percent, 115);
  assert.equal(waited.reason, "Squinting");
});

test("tracking loss freezes the size and reports Paused", () => {
  const zoom = createZoomController();
  zoom.push({ tMs: 0, leaning: true, trackingOk: true });
  const grown = zoom.push({ tMs: STEP_COOLDOWN_MS, leaning: true, trackingOk: true });
  const paused = zoom.push({ tMs: 8_000, squinting: true, leaning: true, trackingOk: false });
  assert.equal(paused.percent, grown.percent);
  assert.equal(paused.reason, "Paused");
  const still = zoom.push({ tMs: 12_000, trackingOk: false });
  assert.equal(still.percent, grown.percent);
  const back = zoom.push({ tMs: 12_000, trackingOk: true });
  assert.equal(back.percent, grown.percent);
  assert.equal(back.reason, "Neutral");
});

test("the simulated minute ignores the blink, grows, freezes, then recovers", () => {
  const run = runSquintSample();
  assert.equal(run.ok, true, run.reason);
  assert.equal(run.label, "SIMULATED SAMPLE");
  assert.equal(run.durationMs, 60_000);
  const at = (/** @type {number} */ tMs) => {
    const view = run.views.find((item) => item.tMs === tMs);
    assert.ok(view, String(tMs));
    return view;
  };
  const blink = at(8_200);
  assert.equal(blink.phase, "blink");
  assert.equal(blink.percent, 100);
  assert.notEqual(blink.reason, "Squinting");
  assert.equal(blink.banner, "");
  const beforeSquint = at(8_600);
  assert.equal(beforeSquint.squinting, false);
  assert.equal(beforeSquint.percent, 100);
  const squinting = at(15_900);
  assert.equal(squinting.phase, "squint");
  assert.equal(squinting.percent, 130);
  assert.equal(squinting.reason, "Squinting");
  const leaning = at(27_000);
  assert.equal(leaning.phase, "lean");
  assert.equal(leaning.percent, 160);
  assert.equal(leaning.reason, "Leaning closer");
  assert.ok(leaning.percent > squinting.percent);
  const lost = at(30_000);
  assert.equal(lost.phase, "lost");
  assert.equal(lost.percent, leaning.percent);
  assert.equal(lost.reason, "Paused");
  assert.equal(lost.banner, "No face");
  const recovered = at(60_000);
  assert.equal(recovered.phase, "recovery");
  assert.equal(recovered.percent, 100);
  assert.equal(recovered.reason, "Neutral");
  assert.equal(recovered.banner, "");
});
