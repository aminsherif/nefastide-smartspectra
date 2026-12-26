import assert from "node:assert/strict";
import test from "node:test";
import { ValidationCode } from "@smartspectra/node-sdk";
import { describeCameraFailure } from "./failures.mjs";
import {
  VALIDATION,
  createGuardState,
  freshCardScore,
  noteTrackingBlock,
  practiceOutcome,
  problemAnnouncement,
  roundElapsed,
  startRoundClock,
  stepGuard,
  stepRoundClock,
} from "./guard.mjs";

test("guard code numbers match the installed SDK names", () => {
  for (const [name, value] of Object.entries(VALIDATION)) {
    assert.equal(ValidationCode[/** @type {keyof typeof ValidationCode} */ (name)], value, name);
  }
});

test("499 ms without a face does not block, and 500 ms does", () => {
  let step = stepGuard(createGuardState(), { tMs: 0, usable: false, code: null });
  step = stepGuard(step.state, { tMs: 499, usable: false, code: VALIDATION.kNoFaceFound });
  assert.equal(step.status, "ok");
  step = stepGuard(step.state, { tMs: 500, usable: false, code: VALIDATION.kNoFaceFound });
  assert.equal(step.status, "blocked");
  assert.match(step.reason, /lost the face/i);
});

test("tracking stays blocked until it has been fine for 500 ms", () => {
  let step = stepGuard(createGuardState(), { tMs: 0, usable: false, code: null });
  step = stepGuard(step.state, { tMs: 500, usable: false, code: null });
  assert.equal(step.status, "blocked");
  step = stepGuard(step.state, { tMs: 600, usable: true, code: VALIDATION.kOk });
  assert.equal(step.status, "blocked");
  step = stepGuard(step.state, { tMs: 1099, usable: true, code: VALIDATION.kOk });
  assert.equal(step.status, "blocked");
  step = stepGuard(step.state, { tMs: 1100, usable: true, code: VALIDATION.kOk });
  assert.equal(step.status, "ok");
  assert.equal(step.reason, "");
});

test("a second face blocks at once with the one-face fix", () => {
  const step = stepGuard(createGuardState(), {
    tMs: 20,
    usable: true,
    code: "kMultipleFacesFound",
  });
  assert.equal(step.status, "blocked");
  assert.equal(step.codeName, "kMultipleFacesFound");
  assert.equal(
    step.reason,
    "I can only follow one face. Ask the other person to step out of view.",
  );
});

test("a brief motion or not-forward code does not block", () => {
  for (const code of [VALIDATION.kExcessiveMotion, VALIDATION.kFaceNotForward]) {
    let step = stepGuard(createGuardState(), { tMs: 0, usable: true, code });
    step = stepGuard(step.state, { tMs: 499, usable: true, code });
    assert.equal(step.status, "ok");
    step = stepGuard(step.state, { tMs: 500, usable: true, code });
    assert.equal(step.status, "blocked");
  }
});

test("bad light, distance, centre, tuning, and low frame rate use SDK codes", () => {
  /** @type {[number, RegExp][]} */
  const cases = [
    [VALIDATION.kTooDark, /light is too dim/],
    [VALIDATION.kTooBright, /too bright/],
    [VALIDATION.kCameraTuning, /tuning/],
    [VALIDATION.kFaceTooClose, /too close/],
    [VALIDATION.kFaceTooFar, /too far/],
    [VALIDATION.kFaceNotCentered, /centre/],
  ];
  for (const [code, pattern] of cases) {
    const step = stepGuard(createGuardState(), { tMs: 0, usable: true, code });
    assert.equal(step.status, "blocked");
    assert.match(step.reason, pattern);
  }
  // Few pictures do not hide a face that is still being read. With no face it blocks at once.
  const slow = { tMs: 0, code: VALIDATION.kFrameRateTooLow };
  assert.equal(stepGuard(createGuardState(), { ...slow, usable: true }).status, "ok");
  const lost = stepGuard(createGuardState(), { ...slow, usable: false });
  assert.equal(lost.status, "blocked");
  assert.match(lost.reason, /too few pictures/);
});

test("a blocked card stays not scored and is never right or wrong", () => {
  let score = freshCardScore();
  score = noteTrackingBlock(score, "I lost the face. Look at the camera.");
  score = noteTrackingBlock(score, "A later reason must not replace the first.");
  const outcome = practiceOutcome(score);
  assert.equal(outcome.counted, "not scored");
  assert.equal(outcome.right, false);
  assert.equal(outcome.wrong, false);
  assert.equal(outcome.reason, "I lost the face. Look at the camera.");
  const again = practiceOutcome(freshCardScore());
  assert.equal(again.counted, "open");
  assert.equal(again.right, false);
  assert.equal(again.wrong, false);
});

test("a problem is announced once", () => {
  const first = problemAnnouncement("", "Move back. You are too close.");
  assert.equal(first.speak, true);
  const again = problemAnnouncement(first.previous, "Move back. You are too close.");
  assert.equal(again.speak, false);
});

test("a block freezes the round clock and recovery continues it", () => {
  let clock = startRoundClock(0);
  assert.equal(roundElapsed(clock, 1000), 1000);
  clock = stepRoundClock(clock, 1000, true);
  assert.equal(roundElapsed(clock, 1800), 1000);
  clock = stepRoundClock(clock, 1800, false);
  assert.equal(roundElapsed(clock, 2000), 1200);
});

test("each camera failure has its own words and does not reconnect", () => {
  const slow = describeCameraFailure({ code: 14 });
  assert.equal(slow.title, "SmartSpectra stopped, because it got too few pictures.");
  assert.equal(describeCameraFailure({ code: 14, cameraFps: 13 }).title, "The camera is running too slowly.");
  assert.match(describeCameraFailure({ code: 14, cameraFps: 13 }).fixes.join(" "), /lamp/);
  assert.match(describeCameraFailure({ code: 14, cameraFps: 13, phone: true }).fixes.join(" "), /Wi-Fi/);
  const busy = describeCameraFailure({ code: 14, cameraFps: 29.4, phone: true });
  assert.equal(busy.title, "This computer is too slow for SmartSpectra right now.");
  assert.match(busy.fixes.join(" "), /camera is fast enough.*Best performance.*close other apps.*Restart Camera/);
  assert.doesNotMatch(busy.fixes.join(" "), /lamp|light|router/);
  assert.equal(slow.autoReconnect, false);
  assert.equal(slow.action, "restart");
  assert.equal(slow.actionLabel, "Restart Camera");
  assert.ok(slow.fixes.length >= 2 && slow.fixes.length <= 3);
  const titles = [
    describeCameraFailure({ name: "NotReadableError" }).title,
    describeCameraFailure({ name: "NotAllowedError" }).title,
    describeCameraFailure({ code: "key-missing" }).title,
    describeCameraFailure({ code: 2 }).title,
    describeCameraFailure({ code: 5 }).title,
  ];
  assert.equal(new Set(titles).size, titles.length);
  assert.match(titles[0], /unplugged or busy/);
  assert.match(titles[1], /permission was denied/);
  assert.match(titles[2], /Add an API key/);
  assert.match(titles[3], /key was rejected/);
  assert.match(titles[4], /no internet/);
  for (const item of [slow, ...titles.map((title) => describeCameraFailure({ message: title }))]) {
    assert.equal(item.autoReconnect, false);
  }
});

test("every way the SDK can refuse a start names one next step", () => {
  const read = (/** @type {unknown} */ code) => describeCameraFailure({ code });
  // The key can only be changed in Settings, so the button goes there. Everything else is a fresh start.
  for (const code of ["key-missing", "key-unreadable", 2, 4]) assert.equal(read(code).action, "settings", String(code));
  for (const code of [3, 5, 6, 7, 8, 14, "permission-denied", "camera-busy", "SMARTSPECTRA_IPC_TIMEOUT", undefined]) {
    assert.equal(read(code).action, "restart", String(code));
  }
  assert.equal(new Set([2, 4, 5, 6, 7, 14, "key-unreadable"].map((code) => read(code).title)).size, 7);
});
