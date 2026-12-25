import assert from "node:assert/strict";
import test from "node:test";
import { RUN_REPORT_FORMAT, RUN_REPORT_NOTE, SAMPLE_LABEL, createFrameMeter, toRunReport } from "./run-report.mjs";

/** @param {number} cup @param {string | null} said @param {object} [more] */
const line = (cup, said, more = {}) => ({ cup, said, lost: false, reason: "", readings: 110, ...more });

const RUN = {
  source: "camera",
  appVersion: "1.0.0",
  sdkVersion: "3.5.0",
  savedAt: "2026-12-25T12:00:00.000Z",
  finished: true,
  reached: 2,
  soundOn: true,
  camera: { mode: "vga-30", measuredFps: 29.8, given: { width: 640, height: 480, frameRate: 30 } },
  sdkPerSecond: 27.1,
  speed: { cameraFps: 29.4, offeredFps: 29.3, takenFps: 27.2, droppedShare: 0.07, lines: [] },
  lines: [
    line(0, "neutral"),
    line(0, "up"),
    line(1, null, { lost: true, reason: "I lost the face. Look at the camera.", readings: 31 }),
    line(1, "up"),
    line(2, "shake"),
  ],
  errors: [{ code: 14, during: "line" }],
};

test("a finished run is reported cup by cup, as it happened", () => {
  const report = toRunReport(RUN);
  assert.equal(report.format, RUN_REPORT_FORMAT);
  assert.equal(report.note, "face movements only — no photo, no key, no raw frames");
  assert.equal(report.note, RUN_REPORT_NOTE);
  assert.deepEqual(report.app, { name: "kindib", version: "1.0.0" });
  assert.equal(report.source, "camera");
  assert.equal(report.soundOn, true);
  assert.deepEqual(report.camera, { mode: "vga-30", width: 640, height: 480, frameRate: 30, fpsAtStart: 29.8, virtualCamera: false });
  assert.equal(report.fps.average, 29.4);
  const [abol, tona, baraka] = report.cups;
  assert.equal(abol.targetFace, "raised brows");
  assert.deepEqual([abol.result, abol.served, abol.retried, abol.lostFace], ["served", true, true, false]);
  assert.deepEqual(abol.tries.map((item) => item.detected), ["neutral face", "raised brows"]);
  assert.deepEqual([tona.result, tona.served, tona.retried, tona.lostFace], ["skipped", false, true, true]);
  assert.deepEqual([baraka.result, baraka.retried], ["served", false]);
});

test("a lost face is not a detected face, and too few readings is not a lost face", () => {
  const report = toRunReport({ ...RUN, lines: [RUN.lines[2], line(0, null, { reason: "There were too few face readings.", readings: 4 })] });
  assert.deepEqual(report.cups[1].tries, [
    { detected: null, lostFace: true, reason: "I lost the face. Look at the camera.", faceReadings: 31, nods: null, strongest: null },
  ]);
  assert.deepEqual(report.cups[0].tries, [
    { detected: null, lostFace: false, reason: "There were too few face readings.", faceReadings: 4, nods: null, strongest: null },
  ]);
});

test("a run that stopped early claims nothing it did not measure", () => {
  const report = toRunReport({ source: "camera", finished: false, reached: 1, lines: [line(1, "up")], errors: [{ code: 14, during: "line" }] });
  assert.deepEqual(report.cups.map((cup) => cup.result), ["skipped", "not served", "not reached"]);
  assert.equal(report.camera, null);
  assert.equal(report.fps.average, null);
  assert.equal(report.errors[0].code, 14);
  assert.ok(report.errors[0].meaning.length > 0);
  assert.equal(report.errors[0].during, "line");
  const empty = toRunReport(null);
  assert.ok(empty.cups.every((cup) => cup.result === "not reached" && cup.tries.length === 0));
});

test("no photo, key, landmark or frame can get into the file", () => {
  const secret = "sk-not-a-real-key-0123456789";
  const text = JSON.stringify(
    toRunReport({
      ...RUN,
      apiKey: secret,
      photo: "data:image/png;base64,AAAA",
      frames: [[1, 2, 3]],
      points: [{ x: 1, y: 2 }],
      camera: { ...RUN.camera, deviceId: secret, label: "My webcam", frames: [1] },
      lines: [{ ...RUN.lines[0], points: [{ x: 1, y: 2 }], frames: [1, 2, 3], said: secret }],
      errors: [{ code: `failed for key ${secret}`, message: secret, during: secret }],
    }),
  );
  for (const word of [secret, "base64", "points", "deviceId", "My webcam", '"frames"', '"x"', "message"]) {
    assert.equal(text.includes(word), false, word);
  }
});

test("a run made with buttons can never pass for a camera run", () => {
  assert.equal(toRunReport({ ...RUN, source: "buttons" }).source, SAMPLE_LABEL);
  assert.equal(SAMPLE_LABEL, "Sample made with buttons");
});

test("the frame rate is measured after a warm-up, on every camera start", () => {
  const meter = createFrameMeter();
  assert.equal(meter.average(), null);
  for (let at = 0; at < 2000; at += 100) meter.add(at);
  assert.equal(meter.average(), null);
  for (let at = 2000; at <= 6000; at += 40) meter.add(at);
  assert.equal(meter.average(), 25);
  // The minute the camera was off does not count as slow frames.
  meter.restart();
  for (let at = 66_000; at <= 72_000; at += 40) meter.add(at);
  assert.equal(meter.average(), 25);
  meter.clear();
  assert.equal(meter.average(), null);
});

test("a refused calibration is in the file with its numbers and nothing else", () => {
  const refused = (/** @type {number} */ at) => ({
    ok: false,
    reason: `Try ${at}`,
    points: [1, 2],
    measured: { samples: { neutral: 40, up: 41, lowered: 42 }, neutralInner: 0.281234, loweredInner: 0.27, innerNeeds: 0.02, secret: 1 },
  });
  const report = toRunReport({ ...RUN, lines: [], refused: [1, 2, 3, 4, 5, 6].map(refused) });
  assert.deepEqual(report.refusedCalibrations.map((item) => item.reason), ["Try 2", "Try 3", "Try 4", "Try 5", "Try 6"]);
  assert.deepEqual(report.refusedCalibrations[0], {
    reason: "Try 2",
    samples: { neutral: 40, up: 41, lowered: 42 },
    neutralRaise: null,
    upRaise: null,
    loweredRaise: null,
    neutralInner: 0.2812,
    loweredInner: 0.27,
    upNeeds: null,
    loweredRaiseNeeds: null,
    innerNeeds: 0.02,
    neutralOpening: null,
    loweredOpening: null,
    eyeSteps: null,
  });
  assert.deepEqual(toRunReport(RUN).refusedCalibrations, []);
});

test("a run says how a nod is counted, and that no frown was measured", () => {
  const medians = { neutralRaise: 0.8, upRaise: 1, loweredRaise: 0.8, neutralInner: 0.28, loweredInner: 0.28, neutralOpening: 0.2, loweredOpening: 0.2, neutralNod: 0.53 };
  const thresholds = { upEnter: 0.92, upExit: 0.87, lowRaiseEnter: 0.8, lowRaiseExit: 0.8, lowInnerEnter: 0.28, lowInnerExit: 0.28 };
  const noise = { raise: 0.01, inner: 0.002, opening: 0.01 };
  const report = toRunReport({ ...RUN, calibration: { medians, thresholds, noise, noFrown: true }, lines: [line(1, "neutral", { nods: 1 }), line(1, "nod", { nods: 3 })] });
  assert.deepEqual(report.cups[1].tries.map((item) => [item.detected, item.nods]), [["neutral face", 1], ["nod", 3]]);
  assert.deepEqual([report.cups[1].targetFace, report.cups[1].served, report.nod.needed], ["nod", true, 2]);
  assert.equal(report.calibration?.medians.upRaise, 1);
  assert.equal(report.calibration?.medians.neutralNod, 0.53);
  assert.deepEqual([report.calibration?.medians.loweredInner, report.calibration?.thresholds.lowInnerEnter], [null, null], "what was not measured is null");
});
