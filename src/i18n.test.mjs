import assert from "node:assert/strict";
import test from "node:test";
import { COPY, LOCALES, cueFromValidation, formatMark, speechLang, translate } from "./i18n.mjs";

function bannedPattern() {
  /**
   * @param {...number} codes
   */
  const word = (...codes) => String.fromCharCode(...codes);
  const words = [
    word(114, 104, 100),
    word(99, 108, 105, 110, 105, 99, 97, 108),
    word(100, 105, 115, 101, 97, 115, 101),
    word(100, 105, 115, 101, 97, 115, 101, 115),
    word(99, 97, 114, 100, 105, 97, 99),
    word(112, 101, 100, 105, 97, 116, 114, 105, 99),
    word(99, 104, 105, 108, 100, 114, 101, 110),
    word(115, 121, 109, 112, 116, 111, 109),
    word(115, 121, 109, 112, 116, 111, 109, 115),
    word(112, 97, 116, 105, 101, 110, 116),
    word(112, 97, 116, 105, 101, 110, 116, 115),
    word(116, 104, 101, 114, 97, 112, 121),
    word(104, 111, 115, 112, 105, 116, 97, 108),
    word(100, 111, 99, 116, 111, 114),
  ];
  return new RegExp(`\\b(${words.join("|")})\\b`, "i");
}

const BANNED = bannedPattern();

test("every locale has the same non-empty lines", () => {
  const englishKeys = Object.keys(COPY.en).sort();
  assert.ok(englishKeys.length > 40);
  for (const locale of LOCALES) {
    assert.deepEqual(Object.keys(COPY[locale]).sort(), englishKeys);
    for (const key of englishKeys) {
      const line = COPY[locale][key];
      assert.equal(typeof line, "string");
      assert.ok(line.trim().length > 0, `${locale}.${key} is empty`);
    }
  }
});

const BOUNDARY =
  "Everyday wellbeing experience only. Not cleared for medical diagnosis, treatment, or clinical decision-making.";

test("copy stays inside adult wellness wording", () => {
  for (const locale of LOCALES) {
    for (const [key, line] of Object.entries(COPY[locale])) {
      if (key === "wellbeingBanner") {
        assert.ok(line.includes(BOUNDARY), `${locale}.wellbeingBanner`);
        assert.equal(BANNED.test(line.replace(BOUNDARY, "")), false, `${locale}.wellbeingBanner`);
        continue;
      }
      assert.equal(
        BANNED.test(line),
        false,
        `${locale}.${key} is outside wellness wording: ${line}`,
      );
    }
    assert.match(COPY[locale].disclaimer, /NefasTide/);
    assert.match(COPY[locale].disclaimer, /18/);
    assert.match(COPY[locale].disclaimer, /not for diagnosis or treatment/i);
    assert.match(COPY[locale].keyboard, /\bR\b/);
    assert.match(COPY[locale].keyboard, /\bL\b/);
    assert.match(COPY[locale].keyboard, /Space/);
    assert.match(COPY[locale].keyboard, /\bM\b/);
    assert.match(COPY[locale].keyboard, /Esc/);
  }
  assert.equal(COPY.en.sampleReplay, "Scripted Sample");
  assert.notEqual(COPY.am.sampleReplay, COPY.en.sampleReplay);
  assert.notEqual(COPY.om.sampleReplay, COPY.en.sampleReplay);
  assert.equal(COPY.am.sampleReplay, "የተጻፈ ናሙና");
  assert.equal(COPY.om.sampleReplay, "Fakkeenya barreeffame");
  assert.doesNotMatch(COPY.am.cModes, /Sample Replay Mode/);
  assert.doesNotMatch(COPY.om.cModes, /Sample Replay Mode/);
  assert.equal(COPY.en.rhythmVar, "Heart rhythm variation (HRV)");
  assert.doesNotMatch(COPY.en.cLocal, /breathing variability/i);
  assert.equal(COPY.en.signalPaused, "Camera signal paused, holding steady pace.");
  assert.equal(COPY.en.warmingUp, "Warming up");
  assert.equal(COPY.en.samplePin, "SCRIPTED SAMPLE");
  assert.equal(COPY.am.samplePin, "የተጻፈ ናሙና");
  assert.equal(COPY.om.samplePin, "Fakkeenya barreeffame");
  assert.notEqual(COPY.am.samplePin, COPY.en.samplePin);
  assert.notEqual(COPY.om.samplePin, COPY.en.samplePin);
  assert.equal(COPY.en.livePin, "LIVE CAMERA");
  assert.equal(COPY.am.livePin, "ቀጥታ ካሜራ");
  assert.equal(COPY.om.livePin, "Kaameera kallattii");
  assert.equal(COPY.en.filePin, "VIDEO FILE");
  assert.equal(COPY.am.filePin, "የቪዲዮ ፋይል");
  assert.equal(COPY.om.filePin, "Faayila viidiyoo");
  assert.equal(COPY.en.endedPin, "SESSION ENDED");
  assert.equal(COPY.am.endedPin, "ክፍለ ጊዜ ተጠናቋል");
  assert.equal(COPY.om.endedPin, "Tajaajilli xumurame");
  assert.equal(COPY.en.fileEndedPin, "FILE ENDED");
  assert.equal(COPY.am.fileEndedPin, "ፋይሉ አለቀ");
  assert.equal(COPY.om.fileEndedPin, "Faayilli xumurame");
  assert.match(COPY.en.talkingGuardOff, /talking guard is off/i);
  assert.match(COPY.en.fpsOk, /fresh signal/i);
  assert.notEqual(COPY.am.talkingGuardOff, COPY.en.talkingGuardOff);
  assert.notEqual(COPY.om.talkingGuardOff, COPY.en.talkingGuardOff);
  assert.notEqual(COPY.om.fpsOk, COPY.en.fpsOk);
  assert.match(COPY.en.sampleStopped, /camera stayed off/i);
  assert.match(COPY.en.deleteArmed, /Press again/i);
  assert.match(COPY.en.keyboard, /Esc ends the session/);
  assert.equal(COPY.en.hintEsc, "End session");
  assert.match(COPY.en.hintEscLive, /live camera/i);
  assert.equal(COPY.en.shortcuts, "Shortcuts");
  assert.equal(COPY.en.statusVoiceOn, "Status voice on.");
  assert.equal(COPY.en.statusVoiceOff, "Status voice off.");
  assert.ok(COPY.am.statusVoiceOn.length > 0);
  assert.ok(COPY.om.statusVoiceOff.length > 0);
  assert.match(COPY.en.errorBody, /camera stays off/i);
  assert.equal(COPY.en.errorReload, "Reload");
  assert.equal(COPY.am.hintEsc.length > 0, true);
  assert.equal(COPY.om.hintEsc.length > 0, true);
  assert.match(COPY.en.sampleReplayNote, /not SDK output/i);
  assert.match(COPY.en.cModes, /video file/i);
  assert.match(COPY.en.cModes, /not SDK output/i);
  assert.equal(COPY.en.fileCamera, "Off. File input.");
  assert.equal(COPY.en.homeCaption, "No camera on this screen.");
  assert.equal(COPY.en.working, "Starting");
  assert.match(COPY.en.hostedLive, /camera off/i);
  assert.match(COPY.en.startWait, /other actions wait/i);
  assert.match(COPY.en.fileMetricSlow, /camera stays off/i);
  assert.match(COPY.en.fileSessionError, /camera stayed off/i);
  assert.match(COPY.en.fileStopped, /camera stayed off/i);
  assert.equal(COPY.en.pacerOn, "On");
  assert.equal(COPY.en.pacerOff, "Off");
  assert.match(COPY.en.sdkCamerasNone, /reported none/i);
  assert.equal(COPY.en.fileValue, "SDK file, not the camera");
  assert.match(COPY.en.fileSignal, /camera stays off/i);
  assert.equal(COPY.en.signalRateIdle, "No metric packets yet");
  assert.match(COPY.en.signalRateNote, /not a camera frame rate/i);
  assert.match(COPY.en.cStorage, /video path/i);
  assert.match(COPY.en.fileNote, /useFile/);
  assert.match(COPY.en.sdkHonest, /not pulse/i);
  assert.match(COPY.en.fileSession, /not written into page storage/i);
  assert.match(COPY.en.fileMissing, /No number was filled in/);
  assert.doesNotMatch(COPY.en.cModes, /recording, not a live/i);
  assert.match(COPY.en.cNetwork, /enableTelemetry: false/);
  assert.match(COPY.en.cNetwork, /TLS/);
  assert.doesNotMatch(COPY.en.cNetwork, /anonymous telemetry is off/i);
  assert.match(COPY.en.cAi, /none/i);
  for (const key of [
    "cFrames",
    "cNetwork",
    "cStorage",
    "cDeletion",
    "cSdkTelemetry",
    "cAi",
    "warmingUp",
    "signalPaused",
  ]) {
    assert.ok(COPY.en[key].length > 5, key);
    assert.ok(COPY.am[key].length > 2, key);
    assert.ok(COPY.om[key].length > 2, key);
  }
  assert.match(COPY.en.disclaimer, /mindful breathing/i);
  assert.match(COPY.en.disclaimer, /adults 18 and older/i);
  assert.match(COPY.en.disclaimer, /not for diagnosis or treatment/i);
  assert.match(COPY.en.cWellness, /non-medical/i);
  assert.equal(COPY.en.liveCamera, "Live Camera");
  assert.equal(COPY.en.centerFace, "Center face in soft light");
  assert.equal(COPY.en.breathLocked, "Breathing signal locked");
  assert.match(COPY.en.keyStoreUnavailable, /not saved/i);
  assert.match(COPY.en.sdkCamerasHeld, /18 or older/i);
  assert.notEqual(COPY.am.keyStoreUnavailable, COPY.en.keyStoreUnavailable);
  assert.notEqual(COPY.om.sdkCamerasHeld, COPY.en.sdkCamerasHeld);
  assert.match(COPY.en.breathLockedTrace, /chest trace/i);
  assert.match(COPY.en.breathLockedRate, /trace has not settled/i);
  assert.equal(COPY.en.paceFromTrace, "Chest trace");
  assert.match(COPY.en.paceFromRate, /trace not settled/i);
  assert.notEqual(COPY.am.paceFromTrace, COPY.en.paceFromTrace);
  assert.notEqual(COPY.om.paceFromRate, COPY.en.paceFromRate);
  for (const key of ["cAdult", "cWellness", "cLocal", "cTelemetry", "cStop", "cModes"]) {
    assert.ok(COPY.en[key].length > 10, key);
    assert.match(COPY.am[key], /./);
    assert.match(COPY.om[key], /./);
  }
  assert.equal(COPY.en.sampleReplay, "Scripted Sample");
  assert.match(COPY.en.adultNotice, /18\+/);
  assert.match(COPY.en.dTelemetry, /telemetry/i);
  assert.match(COPY.en.dTelemetry, /API/);
  for (const key of ["dOptIn", "dFrames", "dHistory", "dOnline", "dTelemetry", "dLocal"]) {
    assert.ok(COPY.en[key].length > 10, key);
  }
});

test("unknown keys fall back without throwing", () => {
  assert.equal(translate("am", "inhale"), COPY.am.inhale);
  assert.equal(translate("nope", "exhale"), COPY.en.exhale);
  assert.equal(translate("om", "missing-line"), "missing-line");
});

test("speech language tags and breath marks", () => {
  assert.equal(speechLang("en"), "en-US");
  assert.equal(speechLang("am"), "am-ET");
  assert.equal(speechLang("om"), "om-ET");
  assert.equal(speechLang("fr"), "en-US");
  assert.equal(formatMark("en", 2), "Breath 2 / 3");
  assert.match(formatMark("am", 1), /^ትንፋሽ 1 \/ 3$/);
  assert.match(formatMark("om", 3), /^Hafuura 3 \/ 3$/);
});

test("validation hints become short positioning cues", () => {
  assert.equal(cueFromValidation("NO_FACE_FOUND", ""), "faceCamera");
  assert.equal(cueFromValidation({ name: "MULTIPLE_FACES_FOUND" }, ""), "onePerson");
  assert.equal(cueFromValidation("", "Move closer please"), "moveCloser");
  assert.equal(cueFromValidation("LOW_FPS", "at least 25 frames per second"), "lowFps");
  assert.equal(cueFromValidation("", "Hold still"), "holdStill");
  assert.equal(cueFromValidation("", "lighting is dim"), "brighterLight");
  assert.equal(cueFromValidation(0, ""), "ready");
  assert.equal(cueFromValidation(1, ""), "faceCamera");
  assert.equal(cueFromValidation(11, ""), "lowFps");
  assert.equal(cueFromValidation(14, ""), "moveCloser");
  assert.equal(cueFromValidation(6, ""), "softerLight");
  assert.equal(cueFromValidation(13, ""), "moveBack");
  assert.equal(cueFromValidation("OK", "Good frame"), "ready");
  assert.equal(cueFromValidation("", ""), null);
  assert.equal(cueFromValidation(undefined, undefined), null);
  assert.equal(cueFromValidation("UNRECOGNIZED", "nothing useful"), null);
});
