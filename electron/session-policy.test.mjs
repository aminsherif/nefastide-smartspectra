import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { classifySdkError } from "../src/stability-gate.mjs";
import {
  PRIVACY_DOC_URL,
  RECONNECT_CAP,
  adultConfirmed,
  allowedDocUrl,
  bindSdkErrors,
  breathingFallback,
  consentAccepted,
  createGenerationLock,
  frameToRgba,
  handleSdkError,
  isDecoderMissing,
  metricAttemptPlan,
  talkingGuardStatus,
  fileIdleAction,
  reconnectPlan,
  processingReaction,
  requireDecoder,
} from "./session-policy.mjs";

test("ipc start rejects a session that is missing either consent flag", () => {
  assert.equal(consentAccepted({ adultConfirmed: true, cameraConsent: true }), true);
  assert.equal(consentAccepted({ adultConfirmed: true, cameraConsent: false }), false);
  assert.equal(consentAccepted({ adultConfirmed: false, cameraConsent: true }), false);
  assert.equal(consentAccepted({ adultConfirmed: "true", cameraConsent: true }), false);
  assert.equal(consentAccepted(undefined), false);
  assert.equal(consentAccepted({}), false);
});

test("reconnect stops after the cap and a stale generation cannot restart", () => {
  assert.equal(reconnectPlan(1).action, "retry");
  assert.equal(reconnectPlan(1).status, "reconnecting");
  assert.equal(reconnectPlan(RECONNECT_CAP).action, "retry");
  assert.equal(reconnectPlan(RECONNECT_CAP + 1).action, "give-up");
  assert.equal(reconnectPlan(RECONNECT_CAP + 1).status, "session-error");
  const delays = [];
  for (let count = 1; count <= RECONNECT_CAP; count += 1) {
    const plan = reconnectPlan(count);
    assert.equal(plan.action, "retry");
    if (plan.action === "retry") delays.push(plan.delayMs);
  }
  assert.ok(delays.every((delay, index) => index === 0 || delay >= delays[index - 1]));
  assert.ok(delays.every((delay) => delay <= 8000));

  const lock = createGenerationLock();
  const first = lock.current();
  lock.bump();
  assert.equal(lock.isCurrent(first), false);
  const second = lock.current();
  assert.equal(lock.isCurrent(second), true);
});

test("error 14 does not schedule a reconnect, and a network error does", () => {
  const ended = [];
  const emitter = new EventEmitter();
  bindSdkErrors(emitter, {
    classify: classifySdkError,
    onStatus: (status) => ended.push(status),
    onStop: () => ended.push("stop"),
    onReconnect: () => ended.push("reconnect"),
  });
  emitter.emit("error", 14, "kSustainedLowFrameRate");
  assert.deepEqual(ended, ["session-ended", "stop"]);
  assert.equal(ended.includes("reconnect"), false);

  const again = [];
  const network = new EventEmitter();
  bindSdkErrors(network, {
    classify: classifySdkError,
    onStatus: (status) => again.push(status),
    onStop: () => again.push("stop"),
    onReconnect: () => again.push("reconnect"),
  });
  network.emit("error", 5, "network");
  assert.deepEqual(again, ["reconnect"]);

  const blocked = [];
  const noRetry = new EventEmitter();
  bindSdkErrors(noRetry, {
    classify: classifySdkError,
    onStatus: (status) => blocked.push(status),
    onStop: () => blocked.push("stop"),
    onReconnect: () => blocked.push("reconnect"),
  });
  noRetry.emit("error", 5, "network", false);
  assert.deepEqual(blocked, ["session-error", "stop"]);
  assert.equal(blocked.includes("reconnect"), false);

  const endedRetryable = [];
  const fileEnd = new EventEmitter();
  bindSdkErrors(fileEnd, {
    classify: classifySdkError,
    onStatus: (status) => endedRetryable.push(status),
    onStop: () => endedRetryable.push("stop"),
    onReconnect: () => endedRetryable.push("reconnect"),
  });
  fileEnd.emit("error", 14, "kSustainedLowFrameRate", true);
  assert.deepEqual(endedRetryable, ["session-ended", "stop"]);
});

test("a video file needs age confirmation, and only the privacy note can be opened", () => {
  assert.equal(adultConfirmed({ adultConfirmed: true }), true);
  assert.equal(adultConfirmed({ adultConfirmed: true, cameraConsent: false }), true);
  assert.equal(adultConfirmed({ adultConfirmed: false }), false);
  assert.equal(allowedDocUrl(PRIVACY_DOC_URL), true);
  assert.equal(allowedDocUrl("https://example.com"), false);
  assert.equal(allowedDocUrl(`${PRIVACY_DOC_URL}?next=1`), false);
});

test("configuration drops talking before it drops pulse", () => {
  assert.deepEqual(metricAttemptPlan({ status: "configuration", includeTalking: true, breathingOnly: false }), {
    action: "drop-talking",
  });
  assert.deepEqual(metricAttemptPlan({ status: "configuration", includeTalking: false, breathingOnly: false }), {
    action: "breathing-only",
  });
  assert.deepEqual(metricAttemptPlan({ status: "configuration", includeTalking: false, breathingOnly: true }), {
    action: "stop",
  });
  assert.deepEqual(metricAttemptPlan({ status: "session-error", includeTalking: true, breathingOnly: false }), {
    action: "stop",
  });
});

test("breathing-only mode says the talking guard is off", () => {
  assert.equal(talkingGuardStatus({ breathingOnly: true, includeTalking: false }), "talking-guard-off");
  assert.equal(talkingGuardStatus({ breathingOnly: true, includeTalking: undefined }), "talking-guard-off");
  assert.equal(talkingGuardStatus({ breathingOnly: false, includeTalking: false }), "");
  assert.equal(talkingGuardStatus({ breathingOnly: true, includeTalking: true }), "");
});

test("configuration falls back to breathing once, then stops", () => {
  assert.equal(
    breathingFallback({ status: "configuration", breathingOnly: false, alreadyUsed: false }),
    true,
  );
  assert.equal(
    breathingFallback({ status: "configuration", breathingOnly: true, alreadyUsed: false }),
    false,
  );
  assert.equal(
    breathingFallback({ status: "configuration", breathingOnly: false, alreadyUsed: true }),
    false,
  );
  assert.equal(
    breathingFallback({ status: "camera-unavailable", breathingOnly: false, alreadyUsed: false }),
    false,
  );
});

test("a missing metrics decoder throws instead of returning the raw buffer", () => {
  assert.throws(() => requireDecoder(undefined), (error) => {
    assert.equal(isDecoderMissing(error), true);
    return true;
  });
  const decode = (buf) => buf;
  assert.equal(requireDecoder(decode), decode);
  assert.equal(isDecoderMissing(new Error("other")), false);
});

test("a processing error is not a network error, and it does not reconnect", () => {
  assert.equal(processingReaction(5), "session-error");
  assert.equal(processingReaction(3), "running");
  assert.equal(processingReaction(2), "sdk-starting");
  assert.equal(processingReaction(1), "idle");
  assert.equal(processingReaction(4), "ignore");
  assert.equal(fileIdleAction("idle", true, "file"), "end-file");
  assert.equal(fileIdleAction("idle", false, "file"), "ignore");
  assert.equal(fileIdleAction("idle", true, "camera"), "ignore");
  assert.equal(fileIdleAction("running", true, "file"), "ignore");
  const seen = [];
  const status = handleSdkError(8, "processing failed", {
    classify: classifySdkError,
    onStatus: (next) => seen.push(next),
    onStop: () => seen.push("stop"),
    onReconnect: () => seen.push("reconnect"),
  });
  assert.equal(status, "session-error");
  assert.deepEqual(seen, ["session-error", "stop"]);
  assert.equal(seen.includes("reconnect"), false);
});

test("a non-retryable error does not schedule a reconnect", () => {
  const seen = [];
  const status = handleSdkError(
    5,
    "network",
    {
      classify: classifySdkError,
      onStatus: (next) => seen.push(next),
      onStop: () => seen.push("stop"),
      onReconnect: () => seen.push("reconnect"),
    },
    false,
  );
  assert.equal(status, "session-error");
  assert.deepEqual(seen, ["session-error", "stop"]);
  assert.equal(seen.includes("reconnect"), false);
});

test("preview frames are small RGBA buffers, not base64 bitmaps", () => {
  const width = 320;
  const height = 180;
  const stride = width * 3;
  const buf = Buffer.alloc(stride * height, 40);
  buf[2] = 200;
  const frame = frameToRgba(buf, width, height, stride, 0);
  assert.ok(frame);
  assert.ok(frame.width <= 96);
  assert.ok(frame.rgba.length === frame.width * frame.height * 4);
  assert.ok(frame.rgba.length < 80_000);
  assert.equal(frame.rgba[3], 255);
  assert.equal(frameToRgba(buf, 1, 1, 3, 0), null);
});
