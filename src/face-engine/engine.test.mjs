import assert from "node:assert/strict";
import test from "node:test";
import { CALIBRATION_MS, CUPS_CALIBRATION_MS, createFaceEngine, EYE_HOLD_MS, eyeClosedLimit, HEAD_QUIET_MS, HOLD_MS, MIN_PHASE_SAMPLES, MOTION_WINDOW_MS, POSE_LEAD_MS } from "./engine.mjs";
import { measureBrows, measurePose } from "./geometry.mjs";

/**
 * @typedef {{
 *   browLift?: number,
 *   pinch?: number,
 *   lidDrop?: number,
 *   shake?: number,
 *   nod?: number,
 *   scale?: number,
 *   dx?: number,
 *   dy?: number,
 *   roll?: number,
 * }} Pose
 */

const NOD_NEUTRAL = 70 / 120;

/**
 * @param {Pose} [opts]
 */
function makeFace(opts = {}) {
  const browLift = opts.browLift ?? 0;
  const pinch = opts.pinch ?? 0;
  const lidDrop = opts.lidDrop ?? 0;
  const shake = opts.shake ?? 0.5;
  const nod = opts.nod ?? NOD_NEUTRAL;
  const scale = opts.scale ?? 1;
  const dx = opts.dx ?? 0;
  const dy = opts.dy ?? 0;
  const roll = opts.roll ?? 0;
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  /** @type {Record<number, [number, number]>} */
  const raw = {
    33: [0, 0],
    133: [20, 0],
    105: [10, -8 - browLift],
    159: [10, -2 + lidDrop],
    362: [70, 0],
    263: [50, 0],
    334: [60, -8 - browLift],
    386: [60, -2 + lidDrop],
    55: [16 + pinch, -6],
    285: [44 - pinch, -6],
    234: [-10, 10],
    454: [80, 10],
    10: [35, -50],
    152: [35, 70],
    1: [-10 + shake * 90, -50 + nod * 120],
  };
  const points = Array.from({ length: 455 }, () => ({ x: 0, y: 0 }));
  for (const [key, pair] of Object.entries(raw)) {
    const x = pair[0] - 35;
    const y = pair[1] - 8;
    points[Number(key)] = {
      x: (x * cos - y * sin + 35) * scale + dx,
      y: (x * sin + y * cos + 8) * scale + dy,
    };
  }
  return points;
}

/**
 * @param {number} tMs
 * @param {Pose} [pose]
 * @param {{ stable?: boolean, reset?: boolean, points?: unknown }} [flags]
 */
function frame(tMs, pose = {}, flags = {}) {
  return {
    tMs,
    points: flags.points === undefined ? makeFace(pose) : flags.points,
    stable: flags.stable !== false,
    reset: flags.reset === true,
  };
}

/**
 * @param {import("./engine.mjs").createFaceEngine extends () => infer E ? E : never} engine
 * @param {{ upLift?: number, lowLift?: number, pinch?: number, end?: number, lidDrop?: number, stable?: boolean }} [adjust]
 */
function calibrate(engine, adjust = {}) {
  const upLift = adjust.upLift ?? 8;
  const lowLift = adjust.lowLift ?? -4;
  const pinch = adjust.pinch ?? 8;
  const end = adjust.end ?? CALIBRATION_MS;
  const lidDrop = adjust.lidDrop ?? 0;
  const stable = adjust.stable !== false;
  /** @type {["neutral" | "up" | "lowered", number, Pose][]} */
  const phases = [
    ["neutral", 0, {}],
    ["up", CALIBRATION_MS / 3, { browLift: upLift }],
    ["lowered", (CALIBRATION_MS * 2) / 3, { browLift: lowLift, pinch, lidDrop }],
  ];
  for (const [phase, start, pose] of phases) {
    for (let i = 0; i <= 30; i += 1) {
      const stop = phase === "lowered" ? end : start + CALIBRATION_MS / 3 - 1;
      const t = start + ((stop - start) * i) / 30;
      engine.calibrate(frame(t, pose, { stable }), phase);
    }
  }
  return engine.finishCalibration();
}

/**
 * @param {ReturnType<typeof createFaceEngine>} engine
 * @param {Array<[number, number]>} samples
 * @param {"shake" | "nod"} key
 */
function pushAxis(engine, samples, key) {
  /** @type {ReturnType<typeof engine.push> | null} */
  let last = null;
  for (const [tMs, value] of samples) {
    last = engine.push(frame(tMs, { [key]: value }));
  }
  return last;
}

function readyEngine() {
  const engine = createFaceEngine();
  const result = calibrate(engine);
  assert.equal(result.ok, true, result.ok ? "" : result.reason);
  return { engine, result };
}

test("brow and head measures ignore scale", () => {
  const base = measurePose(makeFace());
  const scaled = measurePose(makeFace({ scale: 3.5 }));
  assert.ok(base && scaled);
  assert.ok(Math.abs(base.raiseRatio - scaled.raiseRatio) < 1e-9);
  assert.ok(Math.abs(base.lowerRatio - scaled.lowerRatio) < 1e-9);
  assert.ok(Math.abs(base.shakePos - scaled.shakePos) < 1e-9);
  assert.ok(Math.abs(base.nodPos - scaled.nodPos) < 1e-9);
  assert.equal(measureBrows(makeFace({ scale: 2 }))?.raiseRatio, base.raiseRatio);
});

test("brow and head measures ignore position", () => {
  const base = measurePose(makeFace());
  const moved = measurePose(makeFace({ dx: 180, dy: -90 }));
  assert.ok(base && moved);
  assert.ok(Math.abs(base.raiseRatio - moved.raiseRatio) < 1e-9);
  assert.ok(Math.abs(base.lowerRatio - moved.lowerRatio) < 1e-9);
  assert.ok(Math.abs(base.shakePos - moved.shakePos) < 1e-9);
  assert.ok(Math.abs(base.nodPos - moved.nodPos) < 1e-9);
});

test("brow and head measures ignore a small head roll", () => {
  const base = measurePose(makeFace());
  const rolled = measurePose(makeFace({ roll: (12 * Math.PI) / 180 }));
  assert.ok(base && rolled);
  assert.ok(Math.abs(base.raiseRatio - rolled.raiseRatio) < 1e-9);
  assert.ok(Math.abs(base.lowerRatio - rolled.lowerRatio) < 1e-9);
  assert.ok(Math.abs(base.openingRatio - rolled.openingRatio) < 1e-9);
  assert.ok(Math.abs(base.shakePos - rolled.shakePos) < 1e-6);
  assert.ok(Math.abs(base.nodPos - rolled.nodPos) < 1e-6);
});

test("a scaled, shifted, rolled face still reads as brows up", () => {
  const { engine } = readyEngine();
  const pose = { browLift: 8, scale: 2.2, dx: -40, dy: 25, roll: (8 * Math.PI) / 180 };
  assert.notEqual(engine.push(frame(0, pose)).state, "up");
  const held = engine.push(frame(HOLD_MS + 1, pose));
  assert.equal(held.state, "up");
  assert.ok(held.meters.up > 0.9);
});

test("brows up holds for 250 ms: 249 does not count and 251 does", () => {
  const early = readyEngine().engine;
  early.push(frame(0, { browLift: 8 }));
  const at249 = early.push(frame(249, { browLift: 8 }));
  assert.notEqual(at249.state, "up");
  assert.equal(
    at249.events.some((event) => event.phase === "start"),
    false,
  );

  const late = readyEngine().engine;
  late.push(frame(0, { browLift: 8 }));
  const at251 = late.push(frame(251, { browLift: 8 }));
  assert.equal(at251.state, "up");
  assert.equal(at251.steady, true);
  const start = at251.events.find((event) => event.phase === "start");
  assert.equal(start?.name, "up");
  assert.equal(start?.startMs, 0);
  assert.equal(start?.tMs, 251);
});

test("brows lowered holds for 250 ms and needs both movements", () => {
  const { engine } = readyEngine();
  const pose = { browLift: -4, pinch: 8 };
  engine.push(frame(0, pose));
  assert.notEqual(engine.push(frame(249, pose)).state, "lowered");
  assert.equal(engine.push(frame(251, pose)).state, "lowered");
});

test("inner brows alone do not count as lowered", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { pinch: 8 }));
  const out = engine.push(frame(400, { pinch: 8 }));
  assert.notEqual(out.state, "lowered");
  assert.equal(out.meters.lowered, 0);
});

test("a smaller brow-to-eyelid distance alone does not count as lowered", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { browLift: -4 }));
  const out = engine.push(frame(400, { browLift: -4 }));
  assert.notEqual(out.state, "lowered");
  assert.equal(out.meters.lowered, 0);
});

test("a blink drops the upper eyelid and does not count as brows up", () => {
  const { engine, result } = readyEngine();
  assert.equal(result.ok, true);
  const blink = makeFace({ lidDrop: 14 });
  const raw = measurePose(blink);
  assert.ok(raw);
  assert.ok(result.ok);
  assert.ok(raw.raiseRatio > result.thresholds.upEnter);
  engine.push(frame(0, {}));
  const out = engine.push(frame(300, {}, { points: blink }));
  assert.notEqual(out.state, "up");
  assert.ok(out.meters.up < 0.2);
});

test("hysteresis keeps brows up between the enter and exit cuts", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { browLift: 8 }));
  assert.equal(engine.push(frame(251, { browLift: 8 })).state, "up");
  const held = engine.push(frame(500, { browLift: 4 }));
  assert.equal(held.state, "up");
  assert.equal(held.events.some((event) => event.phase === "drop" && event.dropMs === 500), true);
  assert.equal(held.events.some((event) => event.phase === "end"), false);
  const back = engine.push(frame(700, {}));
  assert.equal(back.state, "neutral");
  assert.equal(back.events.some((event) => event.phase === "end" && event.endMs === 700), true);
  assert.equal(back.events.some((event) => event.phase === "drop"), false);
});

test("jitter inside the minimum movement is not a head shake", () => {
  const { engine } = readyEngine();
  const samples = [0, 80, 160, 240, 320, 400, 480, 560].map(
    (tMs, index) => /** @type {[number, number]} */ ([tMs, index % 2 === 0 ? 0.5 : 0.51]),
  );
  const out = pushAxis(engine, samples, "shake");
  assert.notEqual(out?.state, "shake");
  assert.ok((out?.meters.shake ?? 1) < 0.2);
});

test("a slow head turn is not a shake", () => {
  const { engine } = readyEngine();
  /** @type {Array<[number, number]>} */
  const samples = [];
  for (let tMs = 0; tMs <= 2000; tMs += 100) {
    samples.push([tMs, 0.4 + (0.35 * tMs) / 2000]);
  }
  const out = pushAxis(engine, samples, "shake");
  assert.equal(out?.state, "neutral");
  assert.ok((out?.meters.shake ?? 0) > 0.5);
});

test("one direction change is not a shake or a nod", () => {
  const { engine } = readyEngine();
  const shake = pushAxis(
    engine,
    [
      [0, 0.5],
      [200, 0.3],
      [400, 0.7],
    ],
    "shake",
  );
  assert.notEqual(shake?.state, "shake");
  const nod = pushAxis(
    createFaceEngineAndCalibrate(),
    [
      [0, 0.4],
      [200, 0.2],
      [400, 0.65],
    ],
    "nod",
  );
  assert.notEqual(nod?.state, "nod");
});

test("two direction changes in the window are a shake", () => {
  const { engine } = readyEngine();
  const out = pushAxis(
    engine,
    [
      [0, 0.5],
      [200, 0.3],
      [400, 0.7],
      [600, 0.3],
    ],
    "shake",
  );
  assert.equal(out?.state, "shake");
  const start = out?.events.find((event) => event.name === "shake" && event.phase === "start");
  assert.equal(start?.tMs, 600);
  assert.equal(start?.startMs, 200);
});

test("two direction changes in the window are a nod", () => {
  const { engine } = readyEngine();
  const out = pushAxis(
    engine,
    [
      [0, 0.55],
      [200, 0.3],
      [400, 0.75],
      [600, 0.35],
    ],
    "nod",
  );
  assert.equal(out?.state, "nod");
});

test("shake and nod together cancel when neither is clearly larger", () => {
  const { engine } = readyEngine();
  const values = [0.5, 0.3, 0.7, 0.3];
  const last = values.map((value, index) =>
    engine.push(frame(index * 200, { shake: value, nod: NOD_NEUTRAL + (value - 0.5) })),
  );
  const out = last[last.length - 1];
  assert.equal(out.state, "neutral");
  assert.notEqual(out.state, "shake");
  assert.notEqual(out.state, "nod");
});

test("a clearly larger shake wins over a nod", () => {
  const { engine } = readyEngine();
  const shake = [0.5, 0.2, 0.85, 0.2];
  const nod = [0.58, 0.5, 0.66, 0.5];
  const outs = shake.map((value, index) =>
    engine.push(frame(index * 200, { shake: value, nod: nod[index] })),
  );
  assert.equal(outs[outs.length - 1].state, "shake");
});

test("a clearly larger nod wins over a shake", () => {
  const { engine } = readyEngine();
  const nod = [0.5, 0.2, 0.85, 0.2];
  const shake = [0.5, 0.42, 0.58, 0.42];
  const outs = nod.map((value, index) =>
    engine.push(frame(index * 200, { nod: value, shake: shake[index] })),
  );
  assert.equal(outs[outs.length - 1].state, "nod");
});

test("the 1.6 second window keeps a reversal on the edge and drops it 1 ms later", () => {
  const { engine } = readyEngine();
  const samples = [
    [0, 0.5],
    [50, 0.3],
    [100, 0.7],
    [1200, 0.3],
    [MOTION_WINDOW_MS, 0.3],
  ];
  const onEdge = pushAxis(
    engine,
    samples.map((sample) => /** @type {[number, number]} */ ([sample[0], sample[1]])),
    "shake",
  );
  assert.equal(onEdge?.state, "shake");
  const past = engine.push(frame(MOTION_WINDOW_MS + 1, { shake: 0.3 }));
  assert.notEqual(past.state, "shake");
});

test("a quiet head releases 500 ms after the last movement", () => {
  const { engine } = readyEngine();
  const stillOn = pushAxis(
    engine,
    [
      [0, 0.5],
      [200, 0.3],
      [400, 0.7],
      [600, 0.3],
      [600 + HEAD_QUIET_MS - 1, 0.3],
    ],
    "shake",
  );
  assert.equal(stillOn?.state, "shake");
  const released = engine.push(frame(600 + HEAD_QUIET_MS, { shake: 0.3 }));
  assert.notEqual(released.state, "shake");
  const drop = released.events.find((event) => event.phase === "drop");
  const end = released.events.find((event) => event.phase === "end");
  assert.equal(drop?.dropMs, 600);
  assert.equal(drop?.tMs, 600);
  assert.equal(end?.endMs, 1100);
  assert.equal(end?.startMs, 200);
  const later = engine.push(frame(1300, { shake: 0.3 }));
  assert.notEqual(later.state, "shake");
});

test("calibration stores medians and puts thresholds between the poses", () => {
  const { result } = readyEngine();
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.ok(result.thresholds.upEnter > result.medians.neutralRaise);
  assert.ok(result.thresholds.upEnter < result.medians.upRaise);
  assert.ok(result.thresholds.upExit > result.medians.neutralRaise);
  assert.ok(result.thresholds.upExit < result.thresholds.upEnter);
  assert.ok(result.thresholds.lowInnerEnter < result.medians.neutralInner);
  assert.ok(result.thresholds.lowInnerEnter > result.medians.loweredInner);
  assert.ok(result.thresholds.lowRaiseEnter < result.medians.neutralRaise);
  assert.ok(result.thresholds.lowRaiseEnter > result.medians.loweredRaise);
  assert.equal(result.reason, "");
});

test("a slow start to each pose stays out of the baseline", () => {
  const engine = createFaceEngine();
  const pose = CALIBRATION_MS / 3;
  /** The person moves 0.8 seconds after each prompt. @type {["neutral" | "up" | "lowered", Pose, Pose][]} */
  const steps = [
    ["neutral", { browLift: 8 }, {}],
    ["up", {}, { browLift: 8 }],
    ["lowered", { browLift: 8 }, { browLift: -4, pinch: 8 }],
  ];
  steps.forEach(([phase, before, after], index) => {
    for (let t = 0; t < pose + 40; t += 40) {
      const tMs = index * pose + Math.min(t, pose);
      engine.calibrate(frame(tMs, t < 800 ? before : after), phase);
    }
  });
  const result = engine.finishCalibration();
  assert.equal(result.ok, true, result.reason);
  if (!result.ok) return;
  assert.deepEqual(result.medians, readyEngine().result.medians);
  assert.ok(result.noise.raise < 1e-9, "no late reading was kept");
});

test("a person who moves as late as the 10 second calibration allowed still gets the same marks", () => {
  // Three 3.33 second poses that kept every reading: the median held to half a pose.
  const allowedBefore = 10_000 / 3 / 2;
  const allowedNow = (CALIBRATION_MS / 3 + POSE_LEAD_MS) / 2;
  assert.ok(allowedNow >= allowedBefore, `${allowedNow} < ${allowedBefore}`);
});

test("a pose with too few settled readings is refused", () => {
  const engine = createFaceEngine();
  const pose = CALIBRATION_MS / 3;
  for (const [index, phase] of /** @type {const} */ (["neutral", "up", "lowered"]).entries()) {
    // The lead, then one reading short of enough.
    const times = [0, ...Array.from({ length: MIN_PHASE_SAMPLES - 1 }, (_, at) => POSE_LEAD_MS + at * 50), pose];
    for (const t of phase === "up" ? times.slice(0, -1) : times) engine.calibrate(frame(index * pose + t), phase);
  }
  const result = engine.finishCalibration();
  assert.equal(result.ok, false);
  assert.match(result.reason, /Not enough brows-up samples/);
  assert.ok(!result.ok && result.measured.samples.neutral >= 10 && result.measured.samples.up < 10);
  assert.ok(!result.ok && Number(result.measured.neutralRaise) > 0);
});

test("calibration shorter than its full length fails and does not pretend", () => {
  const engine = createFaceEngine();
  const result = calibrate(engine, { end: CALIBRATION_MS - 100 });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.reason, /shorter than 7\.5 seconds/);
  assert.match(result.reason, /try again/i);
  const later = engine.push(frame(0, { browLift: 8 }));
  assert.equal(later.state, "unknown");
  assert.equal(later.reason, "not-calibrated");
  assert.notEqual(later.state, "up");
});

test("calibration fails when brows up stay inside the noise", () => {
  const engine = createFaceEngine();
  const result = calibrate(engine, { upLift: 0.2 });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.reason, /brows did not go up enough/);
  assert.match(result.reason, /try again/i);
  assert.equal(engine.push(frame(300, { browLift: 8 })).state, "unknown");
});

test("calibration fails when brows lowered move only one way", () => {
  const engine = createFaceEngine();
  const result = calibrate(engine, { lowLift: 0, pinch: 8 });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.reason, /frown was too small.*came together, but not down enough.*together and down/);
  assert.match(result.reason, /try again/i);
  const retry = calibrate(engine);
  assert.equal(retry.ok, true);
});

test("reset clears motion history so a partial shake cannot finish", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { shake: 0.5 }));
  engine.push(frame(200, { shake: 0.3 }));
  const cleared = engine.push(frame(400, { shake: 0.7 }, { reset: true }));
  assert.equal(cleared.state, "unknown");
  assert.equal(cleared.reason, "reset");
  const after = pushAxis(
    engine,
    [
      [600, 0.7],
      [800, 0.3],
    ],
    "shake",
  );
  assert.notEqual(after?.state, "shake");
  const again = pushAxis(
    engine,
    [
      [1000, 0.5],
      [1200, 0.3],
      [1400, 0.7],
      [1600, 0.3],
    ],
    "shake",
  );
  assert.equal(again?.state, "shake");
});

test("unstable frames are used, and only a reset or missing points are unknown", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { shake: 0.5 }));
  engine.push(frame(200, { shake: 0.3 }));
  const unstable = engine.push(frame(400, { shake: 0.7 }, { stable: false }));
  assert.notEqual(unstable.state, "unknown");
  assert.equal(unstable.steady, false);
  assert.equal(unstable.reason, "");
  const confirmed = engine.push(frame(600, { shake: 0.3 }));
  assert.equal(confirmed.state, "shake");
  assert.equal(confirmed.steady, true);
  const missing = engine.push(frame(800, {}, { points: [] }));
  assert.equal(missing.state, "unknown");
  assert.equal(missing.reason, "missing-landmarks");
  assert.equal(missing.steady, false);
  const tail = pushAxis(
    engine,
    [
      [1000, 0.7],
      [1200, 0.3],
    ],
    "shake",
  );
  assert.notEqual(tail?.state, "shake");
});

test("calibration accepts unstable frames when the points are present", () => {
  const engine = createFaceEngine();
  const result = calibrate(engine, { stable: false });
  assert.equal(result.ok, true, result.ok ? "" : result.reason);
});

test("a brow drop is not the end, and a return clears it", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { browLift: 8 }));
  engine.push(frame(251, { browLift: 8 }));
  const dipped = engine.push(frame(500, { browLift: 4 }));
  assert.equal(dipped.state, "up");
  assert.equal(dipped.events.find((event) => event.phase === "drop")?.dropMs, 500);
  assert.equal(dipped.events.some((event) => event.phase === "end"), false);
  const returned = engine.push(frame(650, { browLift: 8 }));
  assert.equal(returned.state, "up");
  assert.equal(returned.events.find((event) => event.phase === "drop")?.dropMs, null);
  const again = engine.push(frame(800, { browLift: 4 }));
  assert.equal(again.events.find((event) => event.phase === "drop")?.dropMs, 800);
  const ended = engine.push(frame(1000, {}));
  const end = ended.events.find((event) => event.phase === "end");
  assert.equal(ended.state, "neutral");
  assert.equal(end?.dropMs, 800);
  assert.equal(end?.endMs, 1000);
  assert.notEqual(end?.dropMs, end?.endMs);
});

test("a closed eye holds brows for at most 400 ms", () => {
  const { engine } = readyEngine();
  const blink = makeFace({ lidDrop: 14 });
  engine.push(frame(0, {}));
  const held = engine.push(frame(EYE_HOLD_MS - 1, {}, { points: blink }));
  assert.ok(held.meters.up < 0.2);
  assert.notEqual(held.state, "up");
  const fresh = readyEngine().engine;
  fresh.push(frame(0, {}));
  fresh.push(frame(1, {}, { points: blink }));
  const live = fresh.push(frame(1 + EYE_HOLD_MS, {}, { points: blink }));
  // The lid sank and the brow did not move, so this is no raise.
  assert.ok(live.meters.up < 0.2);
  const lifted = makeFace({ lidDrop: 14, browLift: 8 });
  const raised = fresh.push(frame(2 + EYE_HOLD_MS, {}, { points: lifted }));
  assert.ok(raised.meters.up > 0.8);
});

test("eyes that look down or stay closed are not raised brows", () => {
  // Seen with clips of real people run through the face model outside the SDK:
  // a lowered lid added 13 to 25% to the brow number with no brow movement.
  for (const lidDrop of [0.8, 1.2, 2, 6]) {
    const { engine } = readyEngine();
    const raw = measurePose(makeFace({ lidDrop: 6 }));
    assert.ok(raw && raw.raiseRatio > 0.42);
    for (let tMs = 0; tMs <= 3_000; tMs += 40) {
      const out = engine.push(frame(tMs, { lidDrop }));
      assert.equal(out.state, "neutral", `lid ${lidDrop} at ${tMs}`);
    }
    for (let tMs = 3_040; tMs <= 4_000; tMs += 40) engine.push(frame(tMs, { browLift: 8 }));
    assert.equal(engine.push(frame(4_040, { browLift: 8 })).state, "up");
  }
});

test("a frown that also narrows the eyes can be calibrated and seen", () => {
  // The lid sinks as far as the brow, so the distance between them stays the same.
  const engine = createFaceEngine();
  const result = calibrate(engine, { lidDrop: 1.5, lowLift: -1.5 });
  assert.equal(result.ok, true, result.ok ? "" : result.reason);
  const face = { lidDrop: 1.5, browLift: -1.5, pinch: 8 };
  engine.push(frame(0, face));
  assert.equal(engine.push(frame(HOLD_MS + 10, face)).state, "lowered");
});

test("a head turned far to one side does not raise the brows", () => {
  const { engine } = readyEngine();
  // The far eye gets narrow in the picture, so the brow number grows.
  const away = makeFace({ shake: 0.85 });
  away[362] = { ...away[362], x: away[263].x + 9 };
  const raw = measurePose(away);
  assert.ok(raw && raw.raiseRatio > 0.42);
  for (let tMs = 0; tMs <= 2_000; tMs += 40) {
    const out = engine.push(frame(tMs, {}, { points: away }));
    assert.notEqual(out.state, "up", `at ${tMs}`);
  }
  // The same turn is fine for a person who was calibrated that way round.
  const saved = engine.getProfile();
  assert.ok(saved && Math.abs((saved.medians.neutralTurn ?? 0) - 0.5) < 0.01);
  const old = createFaceEngine();
  const { neutralTurn: _turn, neutralNod: _nod, ...medians } = saved.medians;
  assert.equal(old.loadProfile({ ...saved, medians }).ok, true, "a sample saved before this still loads");
});

test("a head tipped far back is not raised brows, and a real raise with the chin a little up still is", () => {
  const { engine } = readyEngine();
  // Tipped back, the brow number is as large as in a raise.
  for (let tMs = 0; tMs <= 2_000; tMs += 40) {
    const out = engine.push(frame(tMs, { browLift: 8, nod: NOD_NEUTRAL - 0.12 }));
    assert.notEqual(out.state, "up", `at ${tMs}`);
    assert.equal(out.chinUp, true);
  }
  // Up to 0.037 of the line was seen in people who sign and do not move their brows.
  const raising = readyEngine().engine;
  for (let tMs = 0; tMs <= HOLD_MS + 40; tMs += 40) raising.push(frame(tMs, { browLift: 8, nod: NOD_NEUTRAL - 0.05 }));
  const raised = raising.push(frame(400, { browLift: 8, nod: NOD_NEUTRAL - 0.05 }));
  assert.equal(raised.state, "up");
  assert.equal(raised.chinUp, false);
  // Level again, the brows are read again.
  for (let tMs = 2_040; tMs <= 2_400; tMs += 40) engine.push(frame(tMs, { browLift: 8 }));
  assert.equal(engine.push(frame(2_440, { browLift: 8 })).state, "up");
});

test("the closed-eye limit uses the smaller calibrated opening", () => {
  assert.equal(eyeClosedLimit(0.1, 0.05), 0.025);
  assert.equal(eyeClosedLimit(0.04, 0.1), 0.02);
  const engine = createFaceEngine();
  const result = calibrate(engine, { lidDrop: 1 });
  assert.equal(result.ok, true, result.ok ? "" : result.reason);
  if (!result.ok) return;
  assert.ok(result.medians.loweredOpening < result.medians.neutralOpening);
  const limit = eyeClosedLimit(result.medians.neutralOpening, result.medians.loweredOpening);
  const narrowed = measurePose(makeFace({ browLift: -4, pinch: 8, lidDrop: 1.2 }));
  assert.ok(narrowed);
  assert.ok(narrowed.openingRatio < result.medians.neutralOpening * 0.5);
  assert.ok(narrowed.openingRatio >= limit);
  engine.push(frame(0, { browLift: -4, pinch: 8, lidDrop: 1.2 }));
  const out = engine.push(frame(251, { browLift: -4, pinch: 8, lidDrop: 1.2 }));
  assert.equal(out.state, "lowered");
});

test("different frame rates agree on the hold and on a shake", () => {
  /**
   * @param {number} step
   */
  function holdResult(step) {
    const engine = readyEngine().engine;
    let early = false;
    let late = false;
    for (let tMs = 0; tMs <= 400; tMs += step) {
      const state = engine.push(frame(tMs, { browLift: 8 })).state;
      if (tMs < HOLD_MS && state === "up") early = true;
      if (tMs >= HOLD_MS && state === "up") late = true;
    }
    return { early, late };
  }
  const fine = holdResult(40);
  const coarse = holdResult(100);
  assert.equal(fine.early, false);
  assert.equal(coarse.early, false);
  assert.equal(fine.late, true);
  assert.equal(coarse.late, true);

  /**
   * @param {number} step
   */
  function shakeResult(step) {
    const engine = readyEngine().engine;
    const stops = [0.5, 0.3, 0.7, 0.3, 0.7];
    /** @type {ReturnType<typeof engine.push> | null} */
    let last = null;
    for (let tMs = 0; tMs <= 800; tMs += step) {
      const index = Math.min(stops.length - 1, Math.floor(tMs / 200));
      last = engine.push(frame(tMs, { shake: stops[index] }));
    }
    return last?.state;
  }
  assert.equal(shakeResult(40), "shake");
  assert.equal(shakeResult(100), "shake");
});

test("a finished brow signal reports start, drop, and end times", () => {
  const { engine } = readyEngine();
  engine.push(frame(0, { browLift: 8 }));
  const started = engine.push(frame(251, { browLift: 8 }));
  const start = started.events.find((event) => event.phase === "start");
  assert.ok(start);
  assert.equal(start?.startMs, 0);
  assert.equal(start?.dropMs, null);
  assert.equal(start?.endMs, null);
  const done = engine.push(frame(800, {}));
  const drop = done.events.find((event) => event.phase === "drop");
  const end = done.events.find((event) => event.phase === "end");
  assert.equal(drop?.startMs, 0);
  assert.equal(drop?.dropMs, 800);
  assert.equal(end?.endMs, 800);
  assert.equal(end?.tMs, 800);
  assert.equal(done.state, "neutral");
});

test("meters stay between 0 and 1", () => {
  const { engine } = readyEngine();
  const outputs = [
    engine.push(frame(0, {})),
    engine.push(frame(100, { browLift: 20, pinch: 10 })),
    engine.push(frame(200, { browLift: -8, pinch: 10, shake: 0.1, nod: 0.9 })),
  ];
  for (const out of outputs) {
    for (const value of Object.values(out.meters)) {
      assert.ok(value >= 0 && value <= 1);
    }
  }
  assert.equal(outputs[0].state, "neutral");
});

/**
 * @returns {ReturnType<typeof createFaceEngine>}
 */
function createFaceEngineAndCalibrate() {
  return readyEngine().engine;
}

test("getProfile is empty until calibration and then returns a copy", () => {
  const engine = createFaceEngine();
  assert.equal(engine.getProfile(), null);
  const result = calibrate(engine);
  assert.equal(result.ok, true);
  const profile = engine.getProfile();
  assert.ok(profile);
  if (!profile) return;
  profile.medians.upRaise = -999;
  profile.thresholds.upEnter = -999;
  const again = engine.getProfile();
  assert.ok(again);
  if (!again) return;
  assert.notEqual(again, profile);
  assert.notEqual(again.medians, profile.medians);
  assert.notEqual(again.medians.upRaise, -999);
  assert.notEqual(again.thresholds.upEnter, -999);
});

test("loadProfile restores brow and head detection without a new calibration", () => {
  const source = readyEngine().engine;
  const saved = source.getProfile();
  assert.ok(saved);
  if (!saved) return;
  const brows = createFaceEngine();
  assert.equal(brows.getProfile(), null);
  const loaded = brows.loadProfile(saved);
  assert.equal(loaded.ok, true);
  brows.push(frame(0, { browLift: 8 }));
  assert.equal(brows.push(frame(251, { browLift: 8 })).state, "up");
  const head = createFaceEngine();
  assert.equal(head.loadProfile(saved).ok, true);
  const shook = pushAxis(
    head,
    [
      [0, 0.5],
      [200, 0.3],
      [400, 0.7],
      [600, 0.3],
    ],
    "shake",
  );
  assert.equal(shook?.state, "shake");
});

test("loadProfile rejects a partial profile and does not replace the current one", () => {
  const { engine } = readyEngine();
  const saved = engine.getProfile();
  assert.ok(saved);
  if (!saved) return;
  const partial = engine.loadProfile({
    medians: { neutralRaise: 1 },
    noise: saved.noise,
    thresholds: saved.thresholds,
  });
  assert.equal(partial.ok, false);
  const still = engine.getProfile();
  assert.ok(still);
  if (!still) return;
  assert.equal(still.medians.neutralRaise, saved.medians.neutralRaise);
  assert.equal(still.thresholds.upEnter, saved.thresholds.upEnter);
  const fresh = createFaceEngine();
  assert.equal(fresh.loadProfile(null).ok, false);
  assert.equal(fresh.loadProfile(undefined).ok, false);
  assert.equal(fresh.loadProfile({ medians: saved.medians, noise: saved.noise }).ok, false);
  assert.equal(fresh.getProfile(), null);
  const broken = engine.loadProfile({
    medians: { ...saved.medians, neutralOpening: Number.POSITIVE_INFINITY },
    noise: saved.noise,
    thresholds: saved.thresholds,
  });
  assert.equal(broken.ok, false);
  assert.equal(engine.getProfile()?.medians.neutralOpening, saved.medians.neutralOpening);
});

/** The two poses of Three Cups. @param {{ upLift?: number }} [move] */
function cupsEngine({ upLift = 8 } = {}) {
  const engine = createFaceEngine({ cups: true });
  for (let tMs = 0; tMs <= CUPS_CALIBRATION_MS; tMs += 40) {
    const up = tMs >= CUPS_CALIBRATION_MS / 2;
    engine.calibrate(frame(tMs, up ? { browLift: upLift } : {}), up ? "up" : "neutral");
  }
  return { engine, result: engine.finishCalibration() };
}

test("Three Cups learns two poses and never reports a frown", () => {
  const { engine, result } = cupsEngine();
  assert.equal(result.ok, true);
  assert.equal(engine.getProfile()?.noFrown, true);
  // A calibration from Practice has a frown in it. Three Cups leaves it out.
  const other = createFaceEngine();
  calibrate(other);
  const shared = createFaceEngine({ cups: true });
  assert.equal(shared.loadProfile(other.getProfile()).ok, true);
  for (const live of [engine, shared]) {
    live.reset();
    live.push(frame(0, { browLift: 8 }));
    assert.equal(live.push(frame(251, { browLift: 8 })).state, "up");
    live.reset();
    live.push(frame(0, { browLift: -5, pinch: 10 }));
    const frown = live.push(frame(400, { browLift: -5, pinch: 10 }));
    assert.deepEqual([frown.state, frown.meters.lowered], ["neutral", 0]);
    live.reset();
    assert.equal(pushAxis(live, [[0, 0.5], [200, 0.3], [400, 0.7], [600, 0.3]], "shake")?.state, "shake");
  }
});

test("the raise has the same marks with and without the frown pose, and is still refused when small", () => {
  const { engine } = cupsEngine();
  const full = createFaceEngine();
  calibrate(full);
  assert.equal(engine.getProfile()?.thresholds.upEnter, full.getProfile()?.thresholds.upEnter);
  assert.equal(engine.getProfile()?.thresholds.upExit, full.getProfile()?.thresholds.upExit);
  assert.equal(cupsEngine({ upLift: 0 }).result.ok, false);
});
