import assert from "node:assert/strict";
import test from "node:test";
import {
  CAMERA_FRAME_HZ,
  SIGNAL_STABILITY_HZ,
  SIGNAL_WINDOW_NS,
  frameRateEdge,
  signalRateHz,
  signalRateLow,
  signalRateOrIdle,
} from "./signal-rate.mjs";

test("signal rate counts only the rolling 3 second window", () => {
  const now = 20_000_000_000n;
  const stamps = [];
  for (let i = 1; i <= 90; i += 1) {
    stamps.push(now - SIGNAL_WINDOW_NS + BigInt(i) * 33_000_000n);
  }
  stamps.push(now - SIGNAL_WINDOW_NS - 1n);
  const hz = signalRateHz(stamps, now);
  assert.equal(hz, 30);
  assert.equal(signalRateLow(hz), false);
  assert.equal(SIGNAL_STABILITY_HZ, 15);
});

test("a sparse window is below the stability floor and a single event is not a rate", () => {
  const now = 8_000_000_000n;
  const hz = signalRateHz([now - 4_000_000_000n, now - 2_000_000_000n, now - 500_000_000n], now);
  assert.equal(hz, 2 / 3);
  assert.equal(signalRateLow(hz), true);
  assert.equal(signalRateHz([now], now), null);
  assert.equal(signalRateLow(null), false);
});

test("camera frames use a higher floor than metric cadence", () => {
  assert.equal(CAMERA_FRAME_HZ, 25);
  assert.equal(signalRateLow(20), false);
  assert.equal(signalRateLow(20, CAMERA_FRAME_HZ), true);
  assert.equal(signalRateLow(30, CAMERA_FRAME_HZ), false);
  assert.equal(signalRateLow(null, CAMERA_FRAME_HZ), false);
});

test("a slow camera is announced once, and the recovery is announced once", () => {
  assert.deepEqual(frameRateEdge(false, 10, true), { low: true, status: "low-fps" });
  assert.deepEqual(frameRateEdge(true, 8, true), { low: true, status: "" });
  assert.deepEqual(frameRateEdge(true, 30, false), { low: false, status: "fps-ok" });
  assert.deepEqual(frameRateEdge(false, 30, false), { low: false, status: "" });
  assert.deepEqual(frameRateEdge(true, null, false), { low: true, status: "" });
});

test("after a full window with no arrivals the rate is measured as zero", () => {
  const started = 1_000_000_000n;
  const now = started + SIGNAL_WINDOW_NS;
  assert.equal(signalRateOrIdle([], now, started), 0);
  assert.equal(signalRateLow(0), true);
  assert.equal(signalRateOrIdle([], started + 1_000_000_000n, started), null);
});
