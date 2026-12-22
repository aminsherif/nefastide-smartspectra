import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { decodeMetrics } from "@smartspectra/node-sdk";
import { gatedDisplay } from "../src/stability-gate.mjs";
import { samplesFromTrace } from "../src/pacer.mjs";
import { plainMetrics, appendBreathTrace, trimTracePoints } from "./smartspectra-session.mjs";

const require = createRequire(import.meta.url);
const { Metrics } = require("@smartspectra/node-sdk/messages");

test("a talking flag is kept and the pressure trace is not", () => {
  const frame = plainMetrics({
    breathing: { rate: [{ value: 12, confidence: 80, stable: true }] },
    cardio: {
      pulseRate: [{ value: 70, confidence: 80, stable: true }],
      hrv: [{ value: 46, confidence: 70, stable: true }],
    },
    face: { talking: [{ detected: false }, { detected: true }] },
    ignored: { name: "ARTERIAL_PRESSURE_TRACE" },
  });
  assert.equal(frame?.talking, true);
  assert.equal(JSON.stringify(frame).includes("ARTERIAL"), false);
  assert.equal(JSON.stringify(frame).includes("ignored"), false);
  const quiet = plainMetrics({ face: { talking: [{ detected: false }] } });
  assert.equal(quiet?.talking, false);
});

test("a protobuf fixture from the installed SDK passes the same gates", () => {
  const encoded = Metrics.encode(
    Metrics.create({
      breathing: {
        rate: [{ value: 14, confidence: 60, stable: true, timestamp: 5_000_000 }],
        upperTrace: [{ value: 0.2, timestamp: 1_000_000 }, { value: 0.9, timestamp: 3_000_000 }],
      },
      cardio: {
        pulseRate: [{ value: 72, confidence: 20, stable: true, timestamp: 5_000_000 }],
        hrv: [{ rmssd: 42, confidence: 70, stable: true, timestamp: 5_000_000 }],
        arterialPressureTrace: [{ value: 3, confidence: 90, stable: true, timestamp: 1 }],
      },
      face: { talking: [{ detected: false, timestamp: 1 }, { detected: true, timestamp: 5_000_000 }] },
    }),
  ).finish();
  const decoded = decodeMetrics(Buffer.from(encoded));
  const frame = plainMetrics(decoded);
  assert.equal(frame?.talking, true);
  assert.equal(JSON.stringify(frame).includes("arterial"), false);
  assert.equal(frame?.cardio.hrv[0].rmssd, 42);
  assert.equal(frame?.breathing.rate[0].timestampUs, 5_000_000);
  const shown = gatedDisplay(frame);
  assert.equal(shown.breathingRate, 14);
  assert.equal(shown.pulse, null);
  assert.equal(shown.hrv, 42);
  assert.equal(shown.feedsPacer, true);
  const samples = samplesFromTrace(frame?.breathing.upperTrace, 0);
  assert.equal(samples.length, 2);
  assert.equal(samples[0].t, 1000);
});

test("the breathing trace keeps 45 seconds and does not stop at 24 points", () => {
  const points = [];
  for (let second = 0; second <= 59; second += 1) {
    points.push({ value: second, timestampUs: second * 1_000_000 });
  }
  const trimmed = trimTracePoints(
    points.map((point) => ({ value: point.value, timestampUs: point.timestampUs })),
  );
  assert.ok(trimmed.length > 24);
  assert.equal(trimmed[0]?.timestampUs, 14_000_000);
  assert.equal(trimmed[trimmed.length - 1]?.timestampUs, 59_000_000);
  const duplicated = trimTracePoints([
    { value: 1, timestampUs: 5_000_000 },
    { value: 2, timestampUs: 5_000_000 },
    { value: 3, timestampUs: 6_000_000 },
  ]);
  assert.equal(duplicated.length, 2);
  assert.equal(duplicated[0]?.value, 2);
  const frame = plainMetrics({
    breathing: {
      upperTrace: points.slice(0, 30),
      lowerTrace: [{ value: 0.2, timestamp: 2_000_000 }],
      rate: [{ value: 12, confidence: 80, stable: true, timestamp: 2_000_000 }],
    },
  });
  assert.equal(frame?.breathing.upperTrace.length, 30);
  const first = appendBreathTrace({ upper: [], lower: [] }, frame);
  const later = plainMetrics({
    breathing: {
      upperTrace: points.slice(30),
    },
  });
  const second = appendBreathTrace({ upper: first.upper, lower: first.lower }, later);
  assert.ok(second.upper.length > 24);
  assert.equal(second.upper[0]?.timestampUs, 14_000_000);
  assert.equal(second.upper[second.upper.length - 1]?.timestampUs, 59_000_000);
  assert.equal(second.upper.filter((point) => point.timestampUs === 29_000_000).length, 1);
});

