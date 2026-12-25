import assert from "node:assert/strict";
import test from "node:test";
import {
  MIN_BROW_LOWER_PCT,
  MIN_BROW_RAISE_PCT,
  PROMPT_MS,
  failReasons,
  judgeCameraTest,
  summarizeBrows,
  toSavedResult,
} from "./brow-test.mjs";
import {
  addBrowFrame,
  captureElapsed,
  createBrowReader,
  faceWidthShare,
  forgetHeadPosition,
  noisyReadings,
  pooledSamples,
  readingNoise,
} from "./brow-reading.mjs";

/**
 * A made-up face. `raise` and `lower` are fractions of the neutral distances.
 * @param {{ raise?: number, lower?: number, lid?: number, turn?: number, nod?: number, tilt?: number, scale?: number, x?: number }} [move]
 */
function face(move = {}) {
  /** @type {any[]} */
  const points = Array.from({ length: 478 }, () => ({ x: 320, y: 240 }));
  const brow = 24 * (1 + (move.raise ?? 0));
  const inner = 28 * (1 - (move.lower ?? 0));
  const put = (/** @type {number} */ index, /** @type {number} */ x, /** @type {number} */ y) => {
    points[index] = { x, y };
  };
  put(33, -48, 0);
  put(133, -16, 0);
  put(362, 16, 0);
  put(263, 48, 0);
  put(159, -32, -5 + (move.lid ?? 0));
  put(386, 32, -5 + (move.lid ?? 0));
  put(105, -32, -5 - brow);
  put(334, 32, -5 - brow);
  put(55, -inner / 2, -20);
  put(285, inner / 2, -20);
  put(10, 0, -60);
  put(152, 0, 100);
  put(234, -65, 10);
  put(454, 65, 10);
  put(1, (move.turn ?? 0) * 130, 40 + (move.nod ?? 0) * 160);
  const angle = ((move.tilt ?? 0) * Math.PI) / 180;
  const scale = move.scale ?? 1;
  return points.map((point, index) =>
    [1, 10, 33, 55, 105, 133, 152, 159, 234, 263, 285, 334, 362, 386, 454].includes(index)
      ? {
          x: 320 + (move.x ?? 0) + scale * (point.x * Math.cos(angle) - point.y * Math.sin(angle)),
          y: 240 + scale * (point.x * Math.sin(angle) + point.y * Math.cos(angle)),
        }
      : point,
  );
}

const KINDS = /** @type {const} */ (["neutral", "raise", "neutral", "lower"]);

/**
 * @param {(hold: number, kind: "neutral" | "raise" | "lower", frame: number) => Parameters<typeof face>[0]} move
 * @param {number} [holds]
 */
function record(move, holds = 22) {
  const reader = createBrowReader();
  for (let hold = 0; hold < holds; hold += 1) {
    const kind = KINDS[hold % 4];
    for (let frame = 0; frame < 60; frame += 1) {
      addBrowFrame(reader, hold * PROMPT_MS + 2000 + frame * 100, kind, face(move(hold, kind, frame)));
    }
  }
  return reader;
}

/** @param {"neutral" | "raise" | "lower"} kind */
const clear = (kind) => ({ raise: kind === "raise" ? 0.25 : 0, lower: kind === "lower" ? 0.08 : 0 });

test("a tilted, near, far or off-centre face reads the same as a level one", () => {
  const level = summarizeBrows(pooledSamples(record((_hold, kind) => clear(kind))));
  assert.ok(Math.abs((level.raisePct ?? 0) - 25) < 0.01);
  assert.ok(Math.abs((level.lowerPct ?? 0) - 8) < 0.01);
  for (const pose of [{ tilt: 12 }, { scale: 0.5 }, { scale: 1.6 }, { x: 90 }]) {
    const other = summarizeBrows(pooledSamples(record((_hold, kind) => ({ ...clear(kind), ...pose }))));
    assert.ok(Math.abs((other.raisePct ?? 0) - 25) < 0.01);
    assert.ok(Math.abs((other.lowerPct ?? 0) - 8) < 0.01);
  }
});

test("frames with the head turned, nodded or tilted from neutral are left out and counted", () => {
  for (const moved of [{ turn: 0.2 }, { nod: 0.15 }, { tilt: 15 }]) {
    const reader = record((hold, kind, frame) =>
      kind === "raise" && frame % 3 === 0 ? { raise: 0.9, ...moved } : clear(kind),
    );
    const brows = summarizeBrows(pooledSamples(reader));
    assert.ok(Math.abs((brows.raisePct ?? 0) - 25) < 0.01);
    assert.ok([...reader.holds.values()].some((hold) => hold.moved === 20));
  }
});

test("blinks and stray frames do not make a steady reading noisy", () => {
  const reader = record((_hold, kind, frame) =>
    frame % 12 === 0 ? { raise: 1.5, lower: 0.5 } : clear(kind),
  );
  assert.deepEqual(noisyReadings(reader), []);
});

test("holds that disagree earn one extra round, a clear low result does not", () => {
  const wild = record((hold, kind) =>
    kind === "raise" ? { raise: hold % 8 === 1 ? 0.02 : 0.4 } : clear(kind),
  );
  assert.deepEqual(noisyReadings(wild), ["raise"]);
  assert.match(readingNoise(wild, "raise").reason, /did not agree/);
  const low = record((_hold, kind) => (kind === "raise" ? { raise: 0.05 } : clear(kind)));
  assert.deepEqual(noisyReadings(low), []);
  const brows = summarizeBrows(pooledSamples(low));
  assert.equal(
    judgeCameraTest({
      ended: "finished",
      averageFps: 30,
      error14: false,
      browRaisePct: brows.raisePct,
      browLowerPct: brows.lowerPct,
    }).overall,
    "fail",
  );
  assert.deepEqual(noisyReadings(createBrowReader()), ["raise", "lower"]);
  assert.equal(MIN_BROW_RAISE_PCT, 15);
  assert.equal(MIN_BROW_LOWER_PCT, 5);
});

test("a frame belongs to the prompt it was taken in, not the one on screen when it arrives", () => {
  assert.equal(captureElapsed(1_007_900, 1_000_000, 8_300), 7_900);
  assert.equal(captureElapsed(null, 1_000_000, 8_300), 8_300);
  assert.equal(captureElapsed(5, 1_000_000, 8_300), 8_300);
  assert.equal(captureElapsed(1_009_000, 1_000_000, 8_300), 8_300);
});

test("face size is a share of the frame", () => {
  assert.ok(Math.abs((faceWidthShare(face(), 640) ?? 0) - 130 / 640) < 0.001);
  assert.equal(faceWidthShare([], 640), null);
});

test("the saved report keeps the camera mode, the check, the retry and every fail reason", () => {
  const judgment = judgeCameraTest({
    ended: "finished",
    averageFps: 18,
    error14: false,
    browRaisePct: 20,
    browLowerPct: 8,
    points: { verdict: "ok", faults: [] },
  });
  const given = { width: 640, height: 480, frameRate: 30, exposureMode: "manual", exposureTime: 312 };
  const saved = toSavedResult({
    ended: "finished",
    judgment,
    failReasons: failReasons({ judgment, ended: "finished", errors: [] }),
    camera: {
      requested: { width: 640, height: 480, frameRate: 30 },
      mode: "640x480",
      given: { ...given, deviceId: "secret-device" },
      atEnd: given,
      measuredFps: 30,
      shortExposure: true,
      usedDefaultCamera: false,
      busyRetries: 1,
      attempts: [{ mode: "640x480", shortExposure: false, fps: 15, given }],
    },
    check: { ready: true, fps: 29, items: [{ id: "light", status: "warn", text: "Dim." }] },
    restarts: 1,
    fps: { average: 18, lowest: 12, sdkPerSecond: 17 },
    brows: {
      raisePct: 20,
      retry: [{ reading: "raise", reason: "Noisy.", firstPct: 9, retryPct: 20, stillNoisy: false }],
    },
    errors: [{ code: 14, during: "check" }],
  });
  assert.equal(saved.failReasons.length, 1);
  assert.match(saved.failReasons[0], /18\.0 frames per second/);
  assert.equal(saved.camera?.given.exposureTime, 312);
  assert.equal(saved.camera?.attempts[0].fps, 15);
  assert.equal(saved.check?.items[0].text, "Dim.");
  assert.equal(saved.brows.retry[0].firstPct, 9);
  assert.equal(saved.errors[0].during, "check");
  assert.equal(saved.fps.sdkPerSecond, 17);
  assert.equal(JSON.stringify(saved).includes("secret-device"), false);
  const blocked = failReasons({ ended: "check", problems: ["Slide the shutter open."], errors: [] });
  assert.deepEqual(blocked, ["Slide the shutter open."]);
  const passed = judgeCameraTest({
    ended: "finished",
    averageFps: 30,
    error14: false,
    browRaisePct: 20,
    browLowerPct: 8,
    points: { verdict: "ok", faults: [] },
  });
  assert.deepEqual(failReasons({ judgment: passed, ended: "finished", errors: [] }), []);
});

test("a saved report gives the Error 14 reason once", () => {
  const judgment = /** @type {any} */ ({
    overall: "fail",
    items: [{ label: "Error 14", status: "fail", detail: "Error 14 happened.", fix: "Add light." }],
  });
  const reasons = failReasons({ judgment, ended: "error", errors: [{ code: 14 }, { code: 5 }] });
  assert.equal(reasons.filter((line) => line.includes("Error 14")).length, 1);
  assert.equal(reasons.filter((line) => line.startsWith("Error 5")).length, 1);
  const noJudgment = failReasons({ ended: "check", problems: [], errors: [{ code: 14 }] });
  assert.equal(noJudgment.length, 1);
});

test("someone who settles lower in the chair keeps their readings, and a turned head never becomes the new normal", () => {
  const kept = (/** @type {ReturnType<typeof createBrowReader>} */ reader) =>
    [...reader.holds.values()].filter((hold) => hold.kind === "raise").map((hold) => hold.moved);
  // The head tips 0.1 lower after the first round. That is past the limit from the first neutral hold.
  const settled = record((hold, kind) => ({ ...clear(kind), nod: hold < 4 ? 0 : 0.1 }));
  assert.deepEqual(kept(settled), [0, 0, 0, 0, 0, 0]);
  assert.ok(Math.abs((summarizeBrows(pooledSamples(settled)).raisePct ?? 0) - 25) < 0.01);
  const turned = record((hold, kind) => ({ ...clear(kind), turn: hold < 4 ? 0 : 0.3 }));
  assert.deepEqual(kept(turned), [0, 60, 60, 60, 60, 60]);
  forgetHeadPosition(turned);
  assert.equal(turned.home, null);
});

test("looking down is not a brow raise in the camera test", () => {
  // Seen with a clip of a real person run through the face model outside the SDK:
  // eyes cast down with still brows read 15.1%, just past the 15% mark.
  const down = summarizeBrows(pooledSamples(record((_hold, kind) => (kind === "raise" ? { lid: 4 } : clear(kind)))));
  assert.ok(Math.abs(/** @type {number} */ (down.raisePct)) < 0.5, String(down.raisePct));
  const wide = summarizeBrows(pooledSamples(record((_hold, kind) => (kind === "raise" ? { raise: 0.25, lid: -1 } : clear(kind)))));
  assert.ok(Math.abs(/** @type {number} */ (wide.raisePct) - 20.8) < 0.5, "wide eyes take nothing off and add nothing");
  const real = summarizeBrows(pooledSamples(record((_hold, kind) => clear(kind))));
  assert.ok(Math.abs(/** @type {number} */ (real.raisePct) - 25) < 0.5, "a raise with open eyes reads as before");
});
