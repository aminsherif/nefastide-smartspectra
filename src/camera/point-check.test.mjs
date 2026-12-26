// @ts-check
import assert from "node:assert/strict";
import test from "node:test";
import { judgeCameraTest, toSavedResult } from "./brow-test.mjs";
import { addBrowFrame, createBrowReader, holdNumbers } from "./brow-reading.mjs";
import {
  EXPECTED_POINTS,
  POINTS_TITLE,
  createPointCheck,
  createPointMap,
  pointFaultText,
  pointFaults,
  pointRow,
  savedPointCheck,
} from "./point-check.mjs";
import { measureBrows } from "../face-engine/geometry.mjs";
import { toRunReport } from "../cups/run-report.mjs";
import { face } from "./made-face.mjs";

const FRAME = { width: 640, height: 480 };

/** @param {ReturnType<typeof face>} points @param {[number, number][]} swaps */
function swapped(points, swaps) {
  const next = points.slice();
  for (const [a, b] of swaps) [next[a], next[b]] = [next[b], next[a]];
  return next;
}

/** @param {ReturnType<typeof createPointCheck>} check @param {unknown} points @param {number} times */
function feed(check, points, times) {
  let found = check.now();
  for (let at = 0; at < times; at += 1) found = check.add({ points, ...FRAME, units: "pixels" });
  return found;
}

test("a real face shape is never called wrong, also raised, frowning, near, far, and a little turned", () => {
  for (const pose of [
    {},
    { lift: 1.5 },
    { frown: 0.9 },
    { scale: 5 },
    { scale: 22 },
    { yaw: 20 },
    { yaw: -20 },
    { pitch: 15 },
    { pitch: -15 },
    { roll: 15 },
    { roll: -15 },
    { yaw: 12, pitch: 10, roll: 10, lift: 1.5 },
    { yaw: -12, pitch: -10, roll: -10, frown: 0.9 },
  ]) {
    assert.deepEqual(pointFaults(face(pose), FRAME), [], JSON.stringify(pose));
  }
});

test("each kind of wrong number gets its own plain words", () => {
  const good = face();
  assert.deepEqual(pointFaults(swapped(good, [[105, 159], [334, 386]]), FRAME), ["brows"]);
  assert.ok(pointFaults(swapped(good, [[105, 334]]), FRAME).includes("sides"));
  assert.deepEqual(pointFaults(swapped(good, [[1, 10]]), FRAME), ["nose", "edge"]);
  assert.ok(pointFaults(swapped(good, [[1, 234]]), FRAME).includes("nose"));
  assert.deepEqual(pointFaults(good.map((point) => ({ x: 640 - point.x, y: point.y })), FRAME), ["swapped"]);
  assert.ok(pointFaults(good.map((point) => ({ x: point.x, y: 480 - point.y })), FRAME).includes("brows"));
  assert.deepEqual(pointFaults(good.map((point) => ({ x: point.x + 900, y: point.y })), FRAME), ["outside"]);
  assert.deepEqual(pointFaults(good.slice(0, 68), FRAME), ["missing"]);
  assert.deepEqual(pointFaults([], FRAME), ["missing"]);
  // Another order altogether: every number moved by one place, or read backwards.
  assert.notDeepEqual(pointFaults([good[477], ...good.slice(0, 477)], FRAME), []);
  assert.notDeepEqual(pointFaults(good.slice().reverse(), FRAME), []);
  for (const fault of ["missing", "swapped", "brows", "sides", "nose", "edge", "outside"]) {
    const text = pointFaultText({ verdict: "wrong", faults: [fault] });
    assert.ok(text.startsWith(POINTS_TITLE) && text.length > POINTS_TITLE.length + 10, fault);
    assert.doesNotMatch(text, /landmark|index|mesh|\d/i);
  }
});

test("many faults are one sentence, not a list", () => {
  const text = pointFaultText({ verdict: "wrong", faults: ["brows", "sides", "nose", "edge"] });
  assert.equal(text, `${POINTS_TITLE} The brows, eyes, nose, and edge are in the wrong places.`);
});

test("a verdict needs a second of frames, and one good second settles it", () => {
  const check = createPointCheck();
  const wrong = swapped(face(), [[105, 159], [334, 386]]);
  assert.equal(feed(check, wrong, 29).verdict, "unsure");
  assert.deepEqual(feed(check, wrong, 1), { verdict: "wrong", faults: ["brows"] });
  assert.equal(feed(check, face(), 30).verdict, "ok", "a good second takes the warning back");
  assert.equal(feed(check, face({ yaw: 80 }), 90).verdict, "ok", "a head that turns later says nothing about the numbers");
  assert.equal(pointFaultText(check.now()), "");
});

test("the camera test cannot pass on points that are not a face", () => {
  const good = { ended: "finished", averageFps: 30, error14: false, browRaisePct: 30, browLowerPct: 12 };
  assert.equal(judgeCameraTest({ ...good, points: { verdict: "ok", faults: [] } }).overall, "pass");
  const wrong = judgeCameraTest({ ...good, points: { verdict: "wrong", faults: ["brows"] } });
  assert.equal(wrong.overall, "fail");
  assert.match(wrong.items.find((item) => item.id === "points")?.detail ?? "", /not above the eyes/);
  assert.equal(judgeCameraTest({ ...good, points: { verdict: "unsure", faults: [] } }).overall, "fail");
  assert.equal(judgeCameraTest(good).overall, "fail", "not measured is never a pass");
  assert.equal(pointRow({ verdict: "wrong" }, "live").word, "Do not fit a face");
  assert.equal(pointRow({ verdict: "unsure" }, "idle").state, "not-tested");
});

test("the file explains a wrong point or threshold, and holds the points only when asked", () => {
  const check = createPointCheck();
  const map = createPointMap();
  const reader = createBrowReader();
  const poses = /** @type {const} */ ({ neutral: {}, raise: { lift: 1.5 }, lower: { frown: 0.9 } });
  const kinds = /** @type {const} */ (["neutral", "raise", "neutral", "lower"]);
  for (let hold = 0; hold < 4; hold += 1) {
    for (let at = 0; at < 180; at += 1) {
      const points = face(poses[kinds[hold]]);
      check.add({ points, ...FRAME, units: "pixels" });
      map.add(kinds[hold], points, FRAME);
      addBrowFrame(reader, hold * 8000 + 2000 + at * 33, kinds[hold], points);
    }
  }
  const run = { ended: "finished", pointCheck: check.report(), brows: { holds: holdNumbers(reader) } };
  // The page shapes the result, and the desktop side shapes it again.
  const plain = toSavedResult(toSavedResult(run));
  assert.deepEqual(plain, toSavedResult(run));
  assert.equal("pointMap" in plain, false);
  assert.equal(plain.dotsOnFace, "not answered");
  assert.deepEqual([plain.pointCheck?.verdict, plain.pointCheck?.pointsReceived, plain.pointCheck?.units], ["ok", 478, "pixels"]);
  assert.deepEqual(plain.brows.holds.map((hold) => [hold.startSecond, hold.face]), [[0, "neutral"], [8, "raise"], [16, "neutral"], [24, "lower"]]);
  const [rest, up, , low] = plain.brows.holds;
  assert.ok(Number(up.browToLid.middle) > Number(rest.browToLid.middle) * 1.15);
  assert.ok(Number(low.innerBrows.middle) < Number(rest.innerBrows.middle) * 0.95);

  const full = toSavedResult({ ...plain, dotsOnFace: "no", pointCheck: check.report(), pointMap: map.read() });
  assert.equal(full.dotsOnFace, "no");
  const saved = JSON.parse(JSON.stringify(full)).pointMap;
  assert.equal(saved.neutral.points.length, EXPECTED_POINTS);
  assert.match(saved.note, /You ticked the box/);
  // From the file alone: the points that rise with the brows are the brows.
  const risen = saved.neutral.points.flatMap((/** @type {number[]} */ point, /** @type {number} */ at) => (point[1] - saved.raise.points[at][1] > 5 ? [at] : []));
  assert.deepEqual(risen, [55, 105, 285, 334]);
  assert.ok(measureBrows(saved.neutral.points.map((/** @type {number[]} */ [x, y]) => ({ x, y }))));
  assert.ok(JSON.stringify(full).length < 120_000);
});

test("no picture or key can ride along in the map or the check", () => {
  const secret = "data:image/png;base64,AAAA";
  const saved = toSavedResult({
    pointCheck: { verdict: secret, faults: [secret, "brows"], units: secret, count: secret, box: { left: secret } },
    pointMap: { width: secret, note: secret, faces: { neutral: { frames: 1, points: [[1, 2], [secret, 1], secret] } } },
  });
  assert.equal(JSON.stringify(saved).includes("base64"), false);
  assert.deepEqual(saved.pointMap?.neutral.points, [[1, 2], null, null]);
  assert.equal(createPointMap().read(), null);
  assert.equal(savedPointCheck(null), null);
});

test("the Three Cups report says how the points fit and how far each movement came", () => {
  const check = createPointCheck();
  feed(check, face(), 40);
  const report = toRunReport({
    source: "camera",
    lines: [{ cup: 0, said: "neutral", lost: false, reason: "", readings: 90, strongest: { up: 0.523, lowered: 0, shake: 0.1, nod: 0 } }],
    pointCheck: check.report(),
    calibration: { medians: {} },
  });
  assert.equal(report.pointCheck?.verdict, "ok");
  assert.deepEqual(report.cups[0].tries[0].strongest, { up: 0.52, lowered: 0, shake: 0.1, nod: 0 });
  assert.equal(report.calibration, null, "half a calibration is no calibration");
});

test("a head that leans to one side still fits a face, and wrong numbers on it do not", () => {
  // Found with photos of real people run through the face model outside the SDK:
  // on a leaning head the forehead point can be lower in the picture than the higher brow.
  for (const [roll, yaw, pitch] of [[-30, -15, 20], [30, 15, 20], [-30, 0, -20], [30, 0, -20], [30, 0, 0], [-15, 15, 0]]) {
    const points = face({ roll, yaw, pitch });
    assert.deepEqual(pointFaults(points, FRAME), [], `roll ${roll}, yaw ${yaw}, pitch ${pitch}`);
    const mirrored = points.map(({ x, y }) => ({ x: 640 - x, y }));
    assert.deepEqual(pointFaults(mirrored, FRAME), ["swapped"], `mirrored, roll ${roll}, yaw ${yaw}`);
    assert.ok(pointFaults(points.map((_, at) => points[(at + 1) % points.length]), FRAME).length > 0);
    assert.ok(pointFaults(points.map(({ x, y }) => ({ x, y: 480 - y })), FRAME).length > 0, `upside down, roll ${roll}`);
  }
});
