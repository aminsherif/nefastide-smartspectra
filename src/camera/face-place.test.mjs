// @ts-check
import assert from "node:assert/strict";
import { test } from "node:test";
import { SEAT_GOOD, SEAT_WAIT_MS, createSeatWatch, faceSeat, seatWord, seatWords, usualSeat } from "./face-place.mjs";
import { face } from "./made-face.mjs";
import { VALIDATION } from "../tracking/guard.mjs";
import { awayNotice } from "../cups/flow.mjs";
import { CHECK_MS, judgePrecheck, nextAfterCheck, preflightRows, testAdvice } from "./precheck.mjs";
import { MIN_BROW_LOWER_PCT, judgeCameraTest, onlyTheFrown, promptAt } from "./brow-test.mjs";

/** A made-up face in whole pixels. Its outer eye corners are 8.9 times the scale apart. @param {number} scale @param {number} [down] @param {number} [right] */
const whole = (scale, down = 0, right = 0) => face({ scale }).map(({ x, y }) => ({ x: Math.round(x + right), y: Math.round(y + down) }));
/** @param {number} scale @param {number} [down] @param {number} [right] */
const seat = (scale, down, right) => {
  const found = faceSeat(whole(scale, down, right), 640, 480);
  assert.ok(found);
  return usualSeat([found]);
};

test("a small face is asked to come closer, and a large one is not", () => {
  assert.match(seatWords(seat(8)), /small in the picture.*Come closer/);
  assert.equal(seatWord(seat(8)), "Come closer");
  assert.equal(seatWord(seat(10)), "A little closer");
  assert.equal(seatWords(seat(12)), "");
  assert.equal(seatWord(seat(12)), "Good now");
  // Finer points than whole pixels need no large face.
  assert.equal(usualSeat([/** @type {any} */ (faceSeat(face({ scale: 7 }), 640, 480))]).small, false);
  assert.equal(faceSeat([], 640, 480), null);
});

test("a face near the edge is told which way to go", () => {
  assert.match(seatWords(seat(12, 110)), /low in the picture/);
  assert.match(seatWords(seat(12, -130)), /high in the picture/);
  assert.match(seatWords(seat(12, 0, 215)), /side of the picture/);
  assert.match(seatWords(seat(8, 150)), /small.*low in the picture/);
});

const good = (/** @type {any} */ seats) => ({
  startMs: 0,
  endMs: CHECK_MS,
  answered: true,
  cameraStamps: Array.from({ length: 450 }, (_, at) => at * 33.3),
  faceTimes: Array.from({ length: 450 }, (_, at) => at * 33.3),
  faceShares: [0.2],
  lights: [{ mean: 120, spread: 40 }],
  codes: [0],
  seats,
});

test("the check waits for a small face, and then starts anyway", () => {
  const small = judgePrecheck(good([faceSeat(whole(8), 640, 480)]));
  assert.equal(small.ready, true, "it advises and does not lock out");
  assert.equal(nextAfterCheck(small, { checkedMs: CHECK_MS, wasCovered: false }), "wait");
  assert.equal(nextAfterCheck(small, { checkedMs: CHECK_MS + SEAT_WAIT_MS, wasCovered: false }), "test");
  assert.equal(preflightRows({ check: small }).find((row) => row.id === "seat")?.word, "Small, so come closer");
  const large = judgePrecheck(good([faceSeat(whole(12), 640, 480)]));
  assert.equal(nextAfterCheck(large, { checkedMs: CHECK_MS, wasCovered: false }), "test");
  assert.equal(preflightRows({ check: large }).find((row) => row.id === "seat")?.word, "Good for a frown");
  assert.equal(preflightRows({ live: { nowMs: 0, seats: [/** @type {any} */ (faceSeat(whole(8), 640, 480))] } }).find((row) => row.id === "seat")?.word, "Come closer");
});

test("Three Cups waits for the face to come closer, says when it is good, and never waits for ever", () => {
  const near = faceSeat(whole(12), 640, 480);
  const far = faceSeat(whole(8), 640, 480);
  const watch = createSeatWatch();
  let now = 0;
  const add = (/** @type {any} */ what, count = 12) => Array.from({ length: count }, () => watch.add((now += 33), what)).at(-1);
  assert.match(add(far)?.text ?? "", /Come closer/);
  assert.equal(add(far)?.ready, false);
  assert.deepEqual(add(near, 14), { ready: true, text: SEAT_GOOD });
  const quick = createSeatWatch();
  assert.deepEqual(Array.from({ length: 12 }, (_, at) => quick.add(at * 33, near)).at(-1), { ready: true, text: "" });
  const stuck = createSeatWatch();
  for (let at = 0; at < 20; at += 1) stuck.add(at * 33, far);
  assert.deepEqual(stuck.add(SEAT_WAIT_MS, far), { ready: true, text: "" });
});

test("half shut eyes are said while the person frowns, and in the result", () => {
  const now = { elapsedMs: 30_000, kind: "lower", recentFps: 30, moved: false, raisePct: 20, lowerPct: 2 };
  assert.match(testAdvice({ ...now, eyesShut: true }), /Keep your eyes open/);
  assert.equal(testAdvice(now), "");
  assert.equal(testAdvice({ ...now, eyesShut: true, lowerPct: 9 }), "", "a frown that reads is left alone");
  assert.equal(testAdvice({ ...now, eyesShut: true, kind: "raise" }), "");
  assert.match(promptAt(26_000)?.text ?? "", /eyes open/);

  const judged = (/** @type {any} */ more) =>
    judgeCameraTest({ ended: "finished", averageFps: 30, browRaisePct: 20, browLowerPct: 3, points: { verdict: "ok", faults: [] }, ...more }).items.find((item) => item.id === "lower");
  const shut = judged({ frowns: { narrow: 3, of: 5 }, eyeSteps: 80 });
  assert.equal(shut?.status, "fail");
  assert.match(shut?.fix ?? "", /half shut in 3 of 5 frowns.*Come closer/);
  assert.ok(`Brow lowering: ${shut?.detail} ${shut?.fix}`.length <= 240, "the saved sentence is not cut");
  assert.doesNotMatch(judged({ frowns: { narrow: 1, of: 5 }, eyeSteps: 120 })?.fix ?? "", /half shut|closer/);
  assert.equal(judged({ browLowerPct: MIN_BROW_LOWER_PCT, eyeSteps: 60 })?.status, "fail", "a small face does not lower the mark");
});

const bars = { mean: 84, spread: 40, bars: /** @type {const} */ ("sides") };
const TURN = /Turn your phone sideways, so the picture fills the box\./;

test("an upright phone is told to turn, and the light is not blamed", () => {
  const seats = [faceSeat(whole(8), 640, 480)];
  const found = judgePrecheck({ ...good(seats), lights: [bars] });
  assert.equal(found.ready, true, "it only advises");
  assert.equal(found.items.find((item) => item.id === "light")?.status, "ok");
  assert.equal(found.problems.length, 1);
  assert.match(found.problems[0], TURN);
  assert.equal(nextAfterCheck(found, { checkedMs: CHECK_MS, wasCovered: false }), "wait");
  assert.equal(preflightRows({ check: found }).find((row) => row.id === "seat")?.word, "Turn your phone sideways");
  // SmartSpectra may take the bars for a dark room as well.
  const lost = judgePrecheck({ ...good(seats), lights: [bars], faceTimes: [], codes: [VALIDATION.kTooDark, VALIDATION.kTooDark] });
  assert.equal(lost.problems.length, 1);
  assert.match(lost.problems[0], /^No face was found\. Turn your phone sideways.*eye level/);
  const live = preflightRows({ live: { nowMs: 0, answered: true, lights: [bars] } });
  assert.equal(live.find((row) => row.id === "light")?.word, "Bright enough now");
  assert.equal(live.find((row) => row.id === "seat")?.word, "Turn your phone sideways");
});

test("a missing face in good light is about the seat and the camera, not about a lamp", () => {
  const { problems } = judgePrecheck({ ...good([]), faceTimes: [] });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /whole face in view.*eye level/);
  assert.doesNotMatch(problems[0], /light|lamp|shutter/);
  const away = awayNotice({ heard: true, silentMs: 0, blockedMs: 9_000, reason: "", codeName: "kNoFaceFound", picture: true, cause: "" });
  assert.match(away?.detail ?? "", /^Sit facing the camera.*eye level/);
  assert.doesNotMatch(away?.detail ?? "", /light|shutter/);
});

test("Three Cups asks for the phone to be turned before the calibration, and goes on once it is", () => {
  const near = faceSeat(whole(12), 640, 480);
  const watch = createSeatWatch();
  let turned = false;
  const add = (/** @type {number} */ from) => Array.from({ length: 30 }, (_, at) => watch.add(from + at * 33, near, () => !turned)).at(-1);
  assert.match(add(0)?.text ?? "", TURN);
  turned = true;
  assert.deepEqual(add(1_000), { ready: true, text: SEAT_GOOD });
});

test("a frown that only just passes is told that Practice needs a stronger one, and the mark stays", () => {
  const lower = (/** @type {number} */ browLowerPct) =>
    judgeCameraTest({ ended: "finished", averageFps: 29.6, browRaisePct: 32.7, browLowerPct, points: { verdict: "ok", faults: [] } });
  const narrow = lower(5.8);
  assert.equal(narrow.overall, "pass");
  assert.match(narrow.items.find((item) => item.id === "lower")?.fix ?? "", /Practice and Live mirror need a stronger frown/);
  assert.equal(lower(9).items.find((item) => item.id === "lower")?.fix, "");
  assert.equal(lower(5).overall, "fail");
});

test("a weak frown alone is said not to stop Three Cups, and the test still fails", () => {
  const run = (/** @type {any} */ more) => judgeCameraTest({ ended: "finished", averageFps: 29, browRaisePct: 26, browLowerPct: 0.5, points: { verdict: "ok", faults: [] }, ...more });
  assert.equal(run({}).overall, "fail");
  assert.match(onlyTheFrown(run({})), /did not pass\. Three Cups does not need the frown/);
  assert.equal(onlyTheFrown(run({ browRaisePct: 5 })), "");
  assert.equal(onlyTheFrown(run({ averageFps: 12 })), "");
  assert.equal(onlyTheFrown(run({ browLowerPct: 9 })), "");
  assert.equal(onlyTheFrown(run({ browLowerPct: null })), "", "a frown that was not measured is not a weak one");
  assert.equal(onlyTheFrown(null), "");
});
