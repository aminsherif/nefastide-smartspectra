import assert from "node:assert/strict";
import test from "node:test";
import {
  GENTLE_START_PERIOD_MS,
  TARGET_PERIOD_MS,
  TRACE_SETTLE_WAIT_MS,
  TRACE_WINDOW_MS,
  followBreathPeriod,
  mergeTraceSamples,
  periodAfterCycle,
  settledBreathPeriod,
  peakToPeakIntervals,
  tideFollowAction,
  traceSpanMs,
} from "./pacer.mjs";

/**
 * @param {number} startMs
 * @param {number} breaths
 * @param {number} periodMs
 */
function sineBreaths(startMs, breaths, periodMs) {
  /** @type {{ t: number, value: number }[]} */
  const points = [];
  const step = 200;
  for (let t = startMs; t <= startMs + periodMs * breaths; t += step) {
    const phase = ((t - startMs) % periodMs) / periodMs;
    points.push({ t, value: Math.sin(Math.PI * phase) });
  }
  return points;
}

test("a trace keeps 45 seconds and drops duplicate timestamps", () => {
  const existing = [];
  for (let t = 0; t <= 60_000; t += 1_000) existing.push({ t, value: t / 1000 });
  const incoming = [
    { t: 60_000, value: 999 },
    { t: 61_000, value: 1 },
  ];
  const merged = mergeTraceSamples(existing, incoming);
  assert.equal(TRACE_WINDOW_MS, 45_000);
  assert.equal(merged[0]?.t, 16_000);
  assert.equal(merged[merged.length - 1]?.t, 61_000);
  assert.equal(merged.filter((sample) => sample.t === 60_000).length, 1);
  assert.equal(merged.find((sample) => sample.t === 60_000)?.value, 999);
  assert.ok(merged.every((sample) => sample.t >= 61_000 - TRACE_WINDOW_MS));
  assert.equal(traceSpanMs(merged), 45_000);
});

test("the tide keeps following a settled trace after it locks", () => {
  const first = sineBreaths(0, 4, 5_000);
  const firstPeriod = settledBreathPeriod(peakToPeakIntervals(first));
  assert.equal(firstPeriod, 5_000);
  const shifted = mergeTraceSamples(first, sineBreaths(20_000, 4, 4_000));
  const nextPeriod = settledBreathPeriod(peakToPeakIntervals(shifted));
  assert.equal(nextPeriod, 4_000);
  const locked = tideFollowAction({
    paused: false,
    locked: true,
    periodMs: firstPeriod,
    source: "trace",
    next: { periodMs: nextPeriod ?? 0, source: "trace" },
  });
  assert.equal(locked.lock, false);
  assert.equal(locked.start, false);
  assert.equal(locked.update, true);
  assert.equal(locked.periodMs, 4_000);
  assert.equal(locked.source, "trace");
});

test("live and scripted periods do not ease toward six breaths a minute", () => {
  assert.equal(periodAfterCycle(5_200, "live"), 5_200);
  assert.equal(periodAfterCycle(5_200, "script"), 5_200);
  assert.equal(periodAfterCycle(GENTLE_START_PERIOD_MS, "timer"), 5_600);
  assert.ok(periodAfterCycle(GENTLE_START_PERIOD_MS, "timer") < TARGET_PERIOD_MS);
  assert.notEqual(periodAfterCycle(5_200, "live"), periodAfterCycle(5_200, "timer"));
});

test("a stable breathing rate is used only when the trace cannot settle", () => {
  assert.equal(
    followBreathPeriod({
      tracePeriodMs: null,
      breathingRate: 12,
      traceSpanMs: TRACE_SETTLE_WAIT_MS - 1,
      waitedMs: 0,
      rateStable: true,
    }),
    null,
  );
  assert.equal(
    followBreathPeriod({
      tracePeriodMs: null,
      breathingRate: 12,
      traceSpanMs: 0,
      waitedMs: TRACE_SETTLE_WAIT_MS,
      rateStable: false,
    }),
    null,
  );
  assert.equal(
    followBreathPeriod({
      tracePeriodMs: null,
      breathingRate: null,
      traceSpanMs: TRACE_SETTLE_WAIT_MS,
      waitedMs: TRACE_SETTLE_WAIT_MS,
      rateStable: true,
    }),
    null,
  );
  assert.deepEqual(
    followBreathPeriod({
      tracePeriodMs: null,
      breathingRate: 12,
      traceSpanMs: 1_000,
      waitedMs: TRACE_SETTLE_WAIT_MS,
      rateStable: true,
    }),
    { periodMs: 5_000, source: "rate" },
  );
  assert.deepEqual(
    followBreathPeriod({
      tracePeriodMs: 4_200,
      breathingRate: 12,
      traceSpanMs: 30_000,
      waitedMs: 30_000,
      rateStable: true,
    }),
    { periodMs: 4_200, source: "trace" },
  );
  assert.equal(
    followBreathPeriod({
      tracePeriodMs: null,
      breathingRate: 80,
      waitedMs: TRACE_SETTLE_WAIT_MS,
      rateStable: true,
    }),
    null,
  );
});

test("pausing during settling cannot lock or start the tide", () => {
  const blocked = tideFollowAction({
    paused: true,
    locked: false,
    periodMs: 5_000,
    source: "",
    next: { periodMs: 5_000, source: "trace" },
  });
  assert.deepEqual(blocked, { lock: false, start: false, update: false, periodMs: null, source: "" });
  const pausedAfterLock = tideFollowAction({
    paused: true,
    locked: true,
    periodMs: 5_000,
    source: "trace",
    next: { periodMs: 4_000, source: "rate" },
  });
  assert.deepEqual(pausedAfterLock, blocked);
  const opened = tideFollowAction({
    paused: false,
    locked: false,
    next: { periodMs: 5_000, source: "trace" },
  });
  assert.equal(opened.lock, true);
  assert.equal(opened.start, true);
  assert.equal(opened.source, "trace");
});
