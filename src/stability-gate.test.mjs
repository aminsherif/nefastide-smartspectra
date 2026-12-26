import assert from "node:assert/strict";
import test from "node:test";
import {
  FACE_LANDMARKS_METRIC,
  TALKING_METRIC,
  classifySdkError,
  faceMetricIds,
  normalizeReadiness,
  readinessDetail,
  selectCamera,
} from "./stability-gate.mjs";

test("the session asks for face landmarks, and for talking only in Live mirror", () => {
  assert.equal(FACE_LANDMARKS_METRIC, 11);
  assert.equal(TALKING_METRIC, 13);
  assert.deepEqual(faceMetricIds(), [11]);
  assert.deepEqual(faceMetricIds(true), [11, 13]);
  assert.equal(faceMetricIds().includes(12), false);
  assert.equal(faceMetricIds().includes(14), false);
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
  assert.deepEqual(selectCamera([{ id: "cam-a", name: "Desk" }], null), {
    mode: "default",
    id: null,
  });
  assert.deepEqual(selectCamera([{ id: "cam-a", name: "Desk" }], ""), {
    mode: "default",
    id: null,
  });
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

test("a readiness reason is only the SDK string", () => {
  assert.deepEqual(readinessDetail({ verdict: "Ready", reason: "  soft light  " }), {
    verdict: "Ready",
    reason: "soft light",
  });
  assert.deepEqual(readinessDetail({ status: "ready" }), { verdict: "Ready", reason: "" });
  assert.equal(readinessDetail(null).reason, "");
});
