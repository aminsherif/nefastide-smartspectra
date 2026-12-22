import assert from "node:assert/strict";
import test from "node:test";
import {
  CALIBRATION_MS,
  calibrationRemaining,
  classifySdkError,
  frameFeedsPacer,
  gatedDisplay,
  isArterialPressureMetric,
  isRejectedMetricName,
  metricStable,
  metricsForSession,
  normalizeReadiness,
  pacerMayFollow,
  readinessDetail,
  selectCamera,
} from "./stability-gate.mjs";

/**
 * @param {number} value
 * @param {number} confidence
 * @param {boolean} [stable]
 */
const reading = (value, confidence, stable = true) => ({ value, confidence, stable });

test("stability requires the stable flag and the confidence floor", () => {
  assert.equal(metricStable(reading(70, 40), "pulse"), true);
  assert.equal(metricStable(reading(70, 39.9), "pulse"), false);
  assert.equal(metricStable(reading(70, 100, false), "pulse"), false);
  assert.equal(metricStable(reading(12, 45), "breathingRate"), true);
  assert.equal(metricStable(reading(12, 44.9), "breathingRate"), false);
  assert.equal(metricStable({ value: 30, confidence: 50, stable: true }, "hrv"), true);
  assert.equal(metricStable({ rmssd: 30, confidence: 50, stable: true }, "hrv"), true);
  assert.equal(metricStable({ rmssd: 30, confidence: 49.9, stable: true }, "hrv"), false);
  assert.equal(metricStable(null, "pulse"), false);
  assert.equal(metricStable({ value: 70, stable: true }, "pulse"), false);
});

test("the tide follows steady breathing even when pulse or rhythm variation is missing", () => {
  const good = {
    breathing: {
      rate: [{ value: 14, confidence: 45, stable: true }],
      upperTrace: [{ value: 1, timestampUs: 10 }],
    },
    cardio: {
      pulseRate: [{ value: 72, confidence: 40, stable: true }],
      hrv: [{ rmssd: 40, confidence: 50, stable: true }],
    },
  };
  assert.equal(frameFeedsPacer(good), true);
  assert.equal(gatedDisplay(good).pulse, 72);
  assert.equal(gatedDisplay(good).hrv, 40);
  assert.equal(gatedDisplay(good).breathingRate, 14);
  assert.equal(gatedDisplay(good).feedsPacer, true);

  const lowBreath = structuredClone(good);
  lowBreath.breathing.rate[0].confidence = 44;
  assert.equal(frameFeedsPacer(lowBreath), false);
  assert.equal(gatedDisplay(lowBreath).breathingRate, null);
  assert.equal(gatedDisplay(lowBreath).pulse, 72);
  assert.equal(gatedDisplay(lowBreath).feedsPacer, false);

  const unstablePulse = structuredClone(good);
  unstablePulse.cardio.pulseRate[0].stable = false;
  assert.equal(frameFeedsPacer(unstablePulse), true);
  assert.equal(gatedDisplay(unstablePulse).pulse, null);
  assert.equal(gatedDisplay(unstablePulse).feedsPacer, true);
  assert.equal(gatedDisplay(unstablePulse).hrv, 40);

  const breathingOnly = { breathing: good.breathing };
  assert.equal(frameFeedsPacer(breathingOnly), true);
  assert.equal(gatedDisplay(breathingOnly).pulse, null);
  assert.equal(gatedDisplay(breathingOnly).hrv, null);
  assert.equal(gatedDisplay(breathingOnly).feedsPacer, true);
  assert.equal(gatedDisplay(null).feedsPacer, false);
});

test("calibration countdown is real and does not unlock the tide by itself", () => {
  assert.equal(calibrationRemaining(0, 0, false), CALIBRATION_MS);
  assert.equal(calibrationRemaining(0, 10_000, false), 20_000);
  assert.equal(calibrationRemaining(0, 40_000, false), 0);
  assert.equal(calibrationRemaining(0, 1_000, true), 0);
  assert.equal(pacerMayFollow(false), false);
  assert.equal(pacerMayFollow(true), true);
});

test("readiness names stay inside the public set", () => {
  assert.equal(normalizeReadiness("Ready"), "Ready");
  assert.equal(normalizeReadiness("ready"), "Ready");
  assert.equal(normalizeReadiness("limited"), "Limited");
  assert.equal(normalizeReadiness("blocked"), "Blocked");
  assert.equal(normalizeReadiness("inconclusive"), "Inconclusive");
  assert.equal(Boolean("blocked"), true);
  assert.equal(normalizeReadiness({ verdict: "blocked" }), "Blocked");
  assert.equal(normalizeReadiness({ status: "Limited" }), "Limited");
  assert.equal(normalizeReadiness({ level: "allowed" }), "Ready");
  assert.equal(normalizeReadiness(null), "Inconclusive");
  assert.equal(normalizeReadiness("something else"), "Inconclusive");
  assert.equal(normalizeReadiness("incompatible"), "Blocked");
});

test("camera selection never uses front or back selectors", () => {
  assert.deepEqual(selectCamera([], null), { mode: "default", id: null });
  assert.deepEqual(selectCamera(undefined, "front"), { mode: "default", id: null });
  assert.deepEqual(selectCamera([{ id: "cam-a", name: "Desk" }], null), { mode: "default", id: null });
  assert.deepEqual(selectCamera([{ id: "cam-a", name: "Desk" }], ""), { mode: "default", id: null });
  assert.deepEqual(selectCamera([{ id: "cam-a", name: "Desk" }], "Default camera"), {
    mode: "default",
    id: null,
  });
  assert.deepEqual(selectCamera([{ id: "cam-a" }, { id: "cam-b" }], "cam-b"), {
    mode: "byId",
    id: "cam-b",
  });
  assert.deepEqual(selectCamera([{ id: "cam-a" }], "missing"), { mode: "default", id: null });
  const chosen = selectCamera([{ id: "front" }], "front");
  assert.equal(chosen.mode, "byId");
  assert.equal(chosen.id, "front");
  assert.notEqual(chosen.mode, "front");
  assert.notEqual(chosen.mode, "back");
});

test("unavailable metrics are refused and bundles are not mutated", () => {
  for (const name of [
    "BREATHING_AMPLITUDE",
    "APNEA",
    "RESPIRATORY_LINE_LENGTH",
    "BASELINE",
    "INHALE_EXHALE_RATIO",
  ]) {
    assert.equal(isRejectedMetricName(name), true);
    assert.equal(isRejectedMetricName({ name }), true);
  }
  assert.equal(isRejectedMetricName("CHEST_BREATHING"), false);
  assert.equal(isRejectedMetricName("HRV"), false);
  assert.equal(isArterialPressureMetric(16), true);
  assert.equal(isArterialPressureMetric("ARTERIAL_PRESSURE_TRACE"), true);
  assert.equal(isArterialPressureMetric(15), false);
  assert.equal(isArterialPressureMetric(17), false);
  const breathing = ["CHEST_BREATHING", "ABDOMEN_BREATHING", "BREATHING_RATE"];
  const cardio = [15, 16, 17];
  assert.deepEqual(metricsForSession({ breathingMetrics: breathing, cardioMetrics: cardio }, false), [
    ...breathing,
    15,
    17,
  ]);
  assert.deepEqual(metricsForSession({ breathingMetrics: breathing, cardioMetrics: cardio }, true), breathing);
  assert.deepEqual(
    metricsForSession(
      { breathingMetrics: breathing, cardioMetrics: ["PULSE_RATE", "ARTERIAL_PRESSURE_TRACE", "HRV"] },
      false,
    ),
    [...breathing, "PULSE_RATE", "HRV"],
  );
  assert.deepEqual(breathing, ["CHEST_BREATHING", "ABDOMEN_BREATHING", "BREATHING_RATE"]);
  assert.deepEqual(cardio, [15, 16, 17]);
  assert.throws(() => metricsForSession({ breathingMetrics: ["APNEA"], cardioMetrics: [] }, false));
});

test("sdk errors become short public statuses without the raw message", () => {
  assert.equal(classifySdkError("kNetworkError", "timed out"), "reconnecting");
  assert.equal(classifySdkError("kAuthenticationFailed", ""), "key-rejected");
  assert.equal(classifySdkError("kCreditExhausted", ""), "credits");
  assert.equal(classifySdkError("kConfigurationFailed", "device keys"), "configuration");
  assert.equal(classifySdkError("kInputUnavailable", ""), "camera-unavailable");
  assert.equal(classifySdkError(5, ""), "reconnecting");
  assert.equal(classifySdkError(7, ""), "camera-unavailable");
  assert.equal(classifySdkError(2, ""), "key-rejected");
  assert.equal(classifySdkError(13, ""), "configuration");
  assert.equal(classifySdkError(14, "sustained low frame rate"), "session-ended");
  assert.equal(classifySdkError("kSustainedLowFrameRate", ""), "session-ended");
  assert.equal(classifySdkError("nope", "nope"), "session-error");
  const status = classifySdkError("kNetworkError", "secret-key-value");
  assert.equal(status.includes("secret"), false);
});

test("talking is requested alone, and a readiness reason is only the SDK string", () => {
  const breathing = [0, 1, 2];
  const cardio = [15, 16, 17];
  const full = metricsForSession({ breathingMetrics: breathing, cardioMetrics: cardio }, false, {
    includeTalking: true,
  });
  assert.deepEqual(full, [0, 1, 2, 15, 17, 13]);
  assert.equal(full.includes(11), false);
  assert.equal(full.includes(12), false);
  assert.equal(full.includes(14), false);
  assert.equal(full.includes(16), false);
  const quiet = metricsForSession({ breathingMetrics: breathing, cardioMetrics: cardio }, true, {
    includeTalking: true,
  });
  assert.deepEqual(quiet, breathing);
  assert.deepEqual(readinessDetail({ verdict: "Ready", reason: "  soft light  " }), {
    verdict: "Ready",
    reason: "soft light",
  });
  assert.deepEqual(readinessDetail({ status: "ready" }), { verdict: "Ready", reason: "" });
  assert.equal(readinessDetail(null).reason, "");
  assert.equal(JSON.stringify(readinessDetail({ verdict: "Limited", reason: "dim" })).includes("pulse"), false);
});
