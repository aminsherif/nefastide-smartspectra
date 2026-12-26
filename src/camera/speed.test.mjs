// @ts-check
import assert from "node:assert/strict";
import test from "node:test";
import { looksLikePhone } from "./camera-mode.mjs";
import { createSpeedMeter, savedComputer, savedSpeed, slowSide, slowWarning } from "./speed.mjs";

/** @param {{ camera: number, offered: number, taken: number, seconds: number, counts?: boolean, startedFps?: number }} so */
function run({ camera, offered, taken, seconds, counts = true, startedFps }) {
  const meter = createSpeedMeter(startedFps);
  let [o, t] = [0, 0];
  for (let second = 0; second <= seconds; second += 1) {
    for (; o < offered * second; o += 1) meter.frame(t < (taken * o) / offered && Boolean((t += 1)));
    meter.tick({ atMs: second * 1000, cameraFrames: counts ? camera * second : null, lagMs: second, load: second === 7 ? { sdkCpu: 13.5, onBattery: false } : null });
  }
  return meter;
}

test("a fast camera and a busy SmartSpectra are told apart", () => {
  const busy = run({ camera: 29, offered: 29, taken: 13, seconds: 15 });
  const { cameraFps, offeredFps, takenFps, side } = busy.now(true);
  assert.equal(cameraFps, 29);
  assert.equal(offeredFps, 29);
  assert.ok(Math.abs((takenFps ?? 0) - 13) < 0.5);
  assert.equal(side, "computer");
  assert.match(slowWarning(busy.now()), /computer is slow now: SmartSpectra keeps up with 1[23] of 29.*can still read you/);
  assert.equal(run({ camera: 14, offered: 14, taken: 14, seconds: 15 }).now(true).side, "camera");
  assert.equal(run({ camera: 30, offered: 30, taken: 30, seconds: 15 }).now().side, "");
  // The page lost the pictures on the way. The camera is still not the slow part.
  assert.equal(run({ camera: 29, offered: 13, taken: 13, seconds: 15 }).now().side, "computer");
  // Error 14 with everything fast can only be a moment that was missed, so the camera is not blamed.
  assert.equal(slowSide({ cameraFps: 29, takenFps: 28, stopped: true }), "computer");
  assert.equal(slowSide({ cameraFps: null, takenFps: 13, stopped: true }), "");
});

test("without the browser's own count, only a rate that is certain is given", () => {
  assert.equal(run({ camera: 0, offered: 29, taken: 13, seconds: 10, counts: false }).now().cameraFps, 29);
  assert.equal(run({ camera: 0, offered: 14, taken: 14, seconds: 10, counts: false, startedFps: 14.2 }).now().side, "camera");
  // It began fast and fewer pictures arrive now. That can be the camera or the page, so nobody is blamed.
  const unknown = run({ camera: 0, offered: 13, taken: 13, seconds: 10, counts: false, startedFps: 29.02 }).now(true);
  assert.equal(unknown.cameraFps, null);
  assert.equal(unknown.side, "");
});

test("a start that has taken nothing yet is not called slow", () => {
  assert.deepEqual(createSpeedMeter().now(), { cameraFps: null, offeredFps: null, takenFps: null, side: "" });
  assert.equal(createSpeedMeter().report(), null);
  const waiting = run({ camera: 30, offered: 30, taken: 0, seconds: 10 }).now();
  assert.equal(waiting.takenFps, null);
  assert.equal(waiting.side, "");
  assert.equal(slowWarning(waiting), "");
});

test("the saved file has both speeds, second by second, and nothing else", () => {
  const report = run({ camera: 29, offered: 29, taken: 13, seconds: 60 }).report();
  const saved = savedSpeed({ .../** @type {object} */ (report), cameraName: "Somebody's phone", side: "computer" });
  assert.ok(saved);
  assert.equal(saved.cameraFps, 29);
  assert.ok(Math.abs((saved.droppedShare ?? 0) - 0.55) < 0.02);
  assert.equal(saved.slow, "computer");
  assert.deepEqual(savedSpeed(saved), saved);
  assert.deepEqual(saved.lines.slice(0, 3).map((line) => line.second), [0, 5, 10]);
  assert.equal(saved.lines[1].sdkCpu, 13.5);
  assert.equal(saved.lines[1].onBattery, false);
  assert.equal(saved.lines[1].pageLagMs, 10);
  assert.equal(JSON.stringify(saved).includes("Somebody"), false);
  assert.ok((savedSpeed(run({ camera: 29, offered: 29, taken: 13, seconds: 1500 }).report())?.lines.length ?? 0) <= 60);
  assert.equal(savedSpeed(null), null);
  assert.deepEqual(savedComputer({ processor: "A  chip", threads: 8, memoryGb: 16, system: "win32 10", graphics: "enabled", user: "x" }), {
    processor: "A chip",
    threads: 8,
    memoryGb: 16,
    system: "win32 10",
    graphics: "enabled",
  });
});

test("a phone is recognised by what Windows calls it, and only a yes or no is kept", () => {
  const stream = (/** @type {string} */ label) => ({ getVideoTracks: () => [{ label }] });
  assert.equal(looksLikePhone(stream("A phone (Windows Virtual Camera)")), true);
  assert.equal(looksLikePhone(stream("Integrated Camera (04f2:b6d9)")), false);
  assert.equal(looksLikePhone(null), false);
});
