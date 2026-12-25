import assert from "node:assert/strict";
import test from "node:test";
import {
  FPS_WARMUP_MS,
  MIN_AVERAGE_FPS,
  MIN_BROW_LOWER_PCT,
  MIN_BROW_RAISE_PCT,
  PASS_MARKS,
  faceReadingNote,
  faceShare,
  fpsStats,
  judgeCameraTest,
  measureBrows,
  median,
  promptAt,
  stampsFromPlayback,
  summarizeBrows,
  toSavedResult,
} from "./brow-test.mjs";

const good = {
  ended: "finished",
  averageFps: 30,
  error14: false,
  browRaisePct: 20,
  browLowerPct: 8,
  points: { verdict: "ok", faults: [] },
};

test("thresholds pass only above the brow cuts and at the frame-rate floor", () => {
  assert.equal(judgeCameraTest(good).overall, "pass");
  assert.equal(judgeCameraTest({ ...good, averageFps: MIN_AVERAGE_FPS }).overall, "pass");
  const slow = judgeCameraTest({ ...good, averageFps: MIN_AVERAGE_FPS - 0.1 });
  assert.equal(slow.overall, "fail");
  assert.equal(slow.items.find((item) => item.id === "fps")?.status, "fail");
  assert.equal(judgeCameraTest({ ...good, browRaisePct: MIN_BROW_RAISE_PCT }).overall, "fail");
  const raised = judgeCameraTest({ ...good, browRaisePct: MIN_BROW_RAISE_PCT + 0.1 });
  assert.equal(raised.overall, "pass");
  assert.equal(judgeCameraTest({ ...good, browLowerPct: MIN_BROW_LOWER_PCT }).overall, "fail");
  assert.equal(
    judgeCameraTest({ ...good, browLowerPct: MIN_BROW_LOWER_PCT + 0.1 }).overall,
    "pass",
  );
  const error14 = judgeCameraTest({ ...good, error14: true, ended: "error" });
  assert.equal(error14.overall, "fail");
  const errorItem = error14.items.find((item) => item.id === "error14");
  assert.equal(errorItem?.status, "fail");
  assert.match(errorItem?.fix ?? "", /Restart Camera/);
  // A camera at 30 is not the reason, so nobody is sent to buy a lamp.
  assert.match(`${errorItem?.detail} ${errorItem?.fix}`, /computer is too slow.*Best performance/);
  assert.doesNotMatch(errorItem?.fix ?? "", /lamp|light/);
  const dim = judgeCameraTest({ ...good, averageFps: 14, error14: true, ended: "error" }).items.find((item) => item.id === "error14");
  assert.match(`${dim?.detail} ${dim?.fix}`, /camera is running too slowly.*lamp/);
});

test("missing data and an early stop are never a pass", () => {
  const missing = judgeCameraTest({
    ended: "finished",
    averageFps: null,
    error14: false,
    browRaisePct: null,
    browLowerPct: null,
  });
  assert.equal(missing.overall, "fail");
  assert.equal(missing.items.find((item) => item.id === "fps")?.status, "not-measured");
  assert.equal(missing.items.find((item) => item.id === "raise")?.status, "not-measured");
  assert.equal(missing.items.find((item) => item.id === "lower")?.status, "not-measured");
  assert.equal(missing.items.find((item) => item.id === "error14")?.status, "pass");
  const early = judgeCameraTest({ ...good, ended: "stopped" });
  assert.equal(early.overall, "not-complete");
  assert.equal(
    early.items.some((item) => item.status === "pass"),
    false,
  );
});

test("saved JSON keeps numbers and drops landmarks and keys", () => {
  const saved = toSavedResult({
    appVersion: "1.0.0",
    sdkVersion: "3.5.0",
    date: "2026-12-23T00:00:00.000Z",
    ended: "finished",
    durationMs: 180000,
    fps: { average: 30, lowest: 25 },
    errors: [{ code: 14, meaning: "ignored" }],
    brows: { raisePct: 18, lowerPct: 7, eyelidDropPct: 4 },
    faceShare: 0.9,
    steadyShare: 0.5,
    tracking: [{ code: "kMultipleFacesFound", reason: "I can only follow one face." }],
    judgment: judgeCameraTest(good),
    apiKey: "super-secret-key",
    landmarks: [{ x: 1, y: 2 }],
    points: [{ x: 3, y: 4 }],
    image: "data:image/png;base64,aaaa",
  });
  const text = JSON.stringify(saved);
  assert.equal(text.includes("super-secret-key"), false);
  assert.equal(text.includes("landmarks"), false);
  assert.equal(text.includes('"points":'), false);
  assert.equal(text.includes('"pointMap"'), false);
  assert.equal(text.includes("base64"), false);
  assert.equal(saved.appVersion, "1.0.0");
  assert.equal(saved.sdkVersion, "3.5.0");
  assert.equal(saved.date, "2026-12-23T00:00:00.000Z");
  assert.equal(saved.thresholds.minAverageFps, 25);
  assert.equal(saved.thresholds.minBrowRaisePct, 15);
  assert.equal(saved.thresholds.minBrowLowerPct, 5);
  assert.equal(saved.fps.average, 30);
  assert.equal(saved.fps.lowest, 25);
  assert.equal(saved.steadyShare, 0.5);
  assert.equal(saved.tracking[0]?.code, "kMultipleFacesFound");
  assert.equal(saved.tracking[0]?.reason, "I can only follow one face.");
  assert.equal(saved.errors[0].code, 14);
  assert.equal("apiKey" in saved, false);
  assert.equal("landmarks" in saved, false);
});

test("camera frame rate is separate from face readings", () => {
  const camera = [];
  for (let t = 0; t <= 5000; t += 40) camera.push(t);
  const faces = [];
  for (let t = 0; t <= 5000; t += 100) faces.push(t);
  const cameraRate = fpsStats(camera);
  const faceRate = fpsStats(faces);
  assert.equal(cameraRate.average, 25);
  assert.equal(faceRate.average, 10);
  assert.equal(
    judgeCameraTest({ ...good, averageFps: cameraRate.average }).overall,
    "pass",
  );
  assert.match(faceReadingNote(faceRate.average), /under 15/);
  assert.match(faceReadingNote(faceRate.average), /not fail/);
  assert.equal(faceReadingNote(30), "");
  assert.equal(faceReadingNote(null), "");
  assert.deepEqual(
    stampsFromPlayback([
      { tMs: 0, totalFrames: 0 },
      { tMs: 100, totalFrames: 5 },
    ]),
    [20, 40, 60, 80, 100],
  );
  const saved = toSavedResult({
    ...good,
    ended: "finished",
    fps: { average: cameraRate.average, lowest: cameraRate.lowest },
    faceReadings: { perSecond: faceRate.average, warning: "ignored" },
    landmarks: [{ x: 1, y: 2 }],
    apiKey: "super-secret-key",
  });
  const text = JSON.stringify(saved);
  assert.equal(saved.faceReadings.perSecond, 10);
  assert.match(saved.faceReadings.warning, /under 15/);
  assert.equal(text.includes("landmarks"), false);
  assert.equal(text.includes("super-secret-key"), false);
  assert.equal(text.includes("ignored"), false);
});

test("frame rate maths uses the warm-up and full one second windows", () => {
  const stamps = [];
  for (let t = 0; t <= 5000; t += 40) stamps.push(t);
  const steady = fpsStats(stamps);
  assert.equal(steady.average, 25);
  assert.equal(steady.lowest, 25);
  assert.equal(steady.windows, 3);
  const dipped = [];
  for (let t = 0; t < 3000; t += 40) dipped.push(t);
  for (let n = 0; n < 5; n += 1) dipped.push(3000 + n * 200);
  for (let t = 4000; t <= 5000; t += 40) dipped.push(t);
  const uneven = fpsStats(dipped);
  assert.equal(typeof uneven.lowest, "number");
  assert.equal(uneven.lowest != null && uneven.lowest < 25, true);
  assert.equal(fpsStats([0, FPS_WARMUP_MS]).windows, 0);
  assert.equal(fpsStats([0, FPS_WARMUP_MS]).average, null);
});

test("brow medians compare raise and lowering with neutral", () => {
  const points = Array.from({ length: 400 }, () => ({ x: 0, y: 0 }));
  points[33] = { x: 0, y: 0 };
  points[133] = { x: 16, y: 0 };
  points[105] = { x: 8, y: -4 };
  points[159] = { x: 8, y: 0 };
  points[362] = { x: 48, y: 0 };
  points[263] = { x: 32, y: 0 };
  points[334] = { x: 40, y: -4 };
  points[386] = { x: 40, y: 0 };
  points[55] = { x: 8, y: 0 };
  points[285] = { x: 24, y: 0 };
  const measured = measureBrows(points);
  assert.equal(measured?.raiseRatio, 0.25);
  assert.equal(measured?.lowerRatio, 0.5);
  assert.equal(measureBrows(points.slice(0, 10)), null);
  const summary = summarizeBrows({
    neutralRaise: [4, 4, 4],
    neutralLower: [10, 10, 10],
    raise: [5, 5, 5],
    lower: [9, 9, 9],
    lowerEyelid: [3, 3, 3],
  });
  assert.equal(summary.raisePct, 25);
  assert.equal(summary.lowerPct, 10);
  assert.equal(summary.eyelidDropPct, 25);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([]), null);
  assert.equal(faceShare(3, 4), 0.75);
  assert.equal(faceShare(0, 0), null);
  assert.equal(promptAt(0)?.kind, "neutral");
  assert.equal(promptAt(0)?.sampling, false);
  assert.equal(promptAt(2000)?.sampling, true);
  assert.equal(promptAt(8000)?.kind, "raise");
  assert.equal(promptAt(24000)?.kind, "lower");
  assert.equal(promptAt(180000), null);
});

test("the pass marks a person reads are the ones that decide the result", () => {
  const input = { ended: "finished", averageFps: MIN_AVERAGE_FPS, browRaisePct: MIN_BROW_RAISE_PCT + 0.1, browLowerPct: MIN_BROW_LOWER_PCT + 0.1, points: { verdict: "ok", faults: [] } };
  assert.equal(judgeCameraTest(input).overall, "pass");
  assert.equal(judgeCameraTest({ ...input, averageFps: MIN_AVERAGE_FPS - 0.1 }).overall, "fail");
  assert.equal(judgeCameraTest({ ...input, browRaisePct: MIN_BROW_RAISE_PCT }).overall, "fail");
  assert.equal(judgeCameraTest({ ...input, browLowerPct: MIN_BROW_LOWER_PCT }).overall, "fail");
  assert.deepEqual([MIN_AVERAGE_FPS, MIN_BROW_RAISE_PCT, MIN_BROW_LOWER_PCT], [25, 15, 5]);
  assert.match(PASS_MARKS, /face points that fit a face/);
  assert.match(PASS_MARKS, /at least 25 frames per second/);
  assert.match(PASS_MARKS, /more than 15%, and brows lowered by more than 5%/);
});

test("wrong points fail the test, and nobody is told to move their brows more", () => {
  const judged = judgeCameraTest({
    ended: "finished",
    averageFps: 30,
    browRaisePct: -9,
    browLowerPct: -6,
    points: { verdict: "wrong", faults: ["brows"] },
  });
  assert.equal(judged.overall, "fail");
  const brows = judged.items.filter((item) => item.label.startsWith("Brow"));
  assert.equal(brows.length, 2);
  for (const item of brows) {
    assert.equal(item.status, "fail");
    assert.match(item.fix, /from the wrong points\. Moving more will not help\./);
  }
});
