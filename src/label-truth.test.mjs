import assert from "node:assert/strict";
import test from "node:test";
import {
  cameraValueKey,
  frameOriginAllowed,
  livePinKey,
  lowFpsGate,
  pillDetailText,
  sessionEndEffects,
} from "./label-truth.mjs";

test("scripted replay ignores camera frames, and a live session ignores scripted frames", () => {
  const scripted = { origin: "scripted", breathing: { rate: [{ value: 12 }] } };
  const live = { breathing: { rate: [{ value: 14, stable: true }] } };
  assert.equal(frameOriginAllowed(true, scripted), true);
  assert.equal(frameOriginAllowed(true, live), false);
  assert.equal(frameOriginAllowed(true, null), false);
  assert.equal(frameOriginAllowed(false, scripted), false);
  assert.equal(frameOriginAllowed(false, live), true);
  assert.equal(frameOriginAllowed(false, null), true);
});

test("a mode label stays on the pill after lock", () => {
  assert.equal(
    pillDetailText({
      mode: "Scripted, not measured",
      locked: "Locked",
      source: "Breathing signal locked",
    }),
    "Scripted, not measured · Locked · Breathing signal locked",
  );
  assert.equal(
    pillDetailText({ mode: "SDK file, not the camera", locked: "Locked" }),
    "SDK file, not the camera · Locked",
  );
  assert.equal(pillDetailText({ locked: "Locked", source: "Chest trace" }), "Locked · Chest trace");
  assert.equal(
    pillDetailText({
      stale: "Not fresh",
      mode: "Scripted, not measured",
      locked: "Locked",
    }),
    "Not fresh",
  );
  assert.equal(pillDetailText({ warm: "12s" }), "12s");
});

test("an ended session clears Ready and drops the live camera pin", () => {
  assert.equal(cameraValueKey({ run: "idle", readiness: "Ready" }), "statusOff");
  assert.equal(cameraValueKey({ run: "guiding", readiness: "Ready" }), "statusReady");
  assert.equal(cameraValueKey({ run: "calibrating", readiness: "" }), "settling");
  assert.equal(sessionEndEffects("session-ended").clearReadiness, true);
  assert.equal(sessionEndEffects("session-error").clearReadiness, true);
  assert.equal(sessionEndEffects("file-ended").clearReadiness, true);
  assert.equal(sessionEndEffects("low-fps").clearReadiness, false);
  assert.equal(sessionEndEffects("file-ended").ended, true);
  assert.equal(sessionEndEffects("session-ended").stopAudio, true);
  assert.equal(sessionEndEffects("session-error").stopAudio, true);
  assert.equal(sessionEndEffects("file-ended").stopAudio, true);
  assert.equal(sessionEndEffects("low-fps").stopAudio, false);
  assert.equal(sessionEndEffects("running").stopAudio, false);
  assert.equal(
    livePinKey({ replayOn: false, fileOn: false, ended: true, run: "idle" }),
    "endedPin",
  );
  assert.equal(
    livePinKey({ replayOn: false, fileOn: true, ended: true, run: "idle" }),
    "fileEndedPin",
  );
  assert.equal(
    livePinKey({ replayOn: false, fileOn: false, ended: false, run: "idle" }),
    "endedPin",
  );
  assert.equal(
    livePinKey({ replayOn: false, fileOn: false, ended: false, run: "guiding" }),
    "livePin",
  );
  assert.equal(
    livePinKey({ replayOn: true, fileOn: false, ended: true, run: "idle" }),
    "samplePin",
  );
});

test("a slow picture hides numbers until the signal is fresh again", () => {
  const hidden = lowFpsGate({ held: false, kind: "low-fps" });
  assert.deepEqual(hidden, { held: true, hideNumbers: true, acceptMetrics: false });
  assert.deepEqual(lowFpsGate({ held: true, kind: "validation", cue: "lowFps" }), hidden);
  assert.deepEqual(lowFpsGate({ held: true, kind: "metrics" }), hidden);
  assert.deepEqual(lowFpsGate({ held: true, kind: "validation", cue: "faceCamera" }), hidden);
  assert.deepEqual(lowFpsGate({ held: true, kind: "fps-ok" }), {
    held: false,
    hideNumbers: false,
    acceptMetrics: true,
  });
  assert.deepEqual(lowFpsGate({ held: true, kind: "validation", cue: "ready" }), {
    held: false,
    hideNumbers: false,
    acceptMetrics: true,
  });
  assert.equal(lowFpsGate({ held: false, kind: "metrics" }).acceptMetrics, true);
});
