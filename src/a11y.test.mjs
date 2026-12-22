import assert from "node:assert/strict";
import test from "node:test";
import {
  REDUCED_MOTION_QUERY,
  crashStopPlan,
  escapeAction,
  homeBlockNote,
  meterValue,
  modeCopyKey,
  prefsWithoutKey,
  shortcutWhilePending,
  spaceKeyAction,
  splitLegacyPrefs,
  stopCopyKey,
  joinLiveLines,
  localeFromPrefs,
  nextLocale,
  publicErrorLine,
  shortcutFeedback,
  statusVoiceKey,
} from "./a11y.mjs";

test("a render crash stops the live camera when the desktop bridge is present", () => {
  assert.equal(crashStopPlan(null), false);
  assert.equal(crashStopPlan({}), false);
  assert.equal(crashStopPlan({ stopLive: "nope" }), false);
  assert.equal(
    crashStopPlan({
      stopLive() {
        return undefined;
      },
    }),
    true,
  );
});

test("the tide meter uses a continuous swell, not a binary inhale flag", () => {
  assert.equal(meterValue(0), 0);
  assert.equal(meterValue(0.333), 0.33);
  assert.equal(meterValue(1), 1);
  assert.equal(meterValue(4), 1);
  assert.equal(meterValue(-1), 0);
  assert.equal(meterValue("nope"), 0);
  assert.notEqual(meterValue(0.5), meterValue(0));
});

test("a disabled home action names the reason, and a ready one does not", () => {
  assert.equal(
    homeBlockNote({ kind: "live", desktop: true, adultOk: false, consent: true }),
    "adultRequired",
  );
  assert.equal(
    homeBlockNote({ kind: "live", desktop: true, adultOk: true, consent: false }),
    "agreeFirst",
  );
  assert.equal(homeBlockNote({ kind: "live", desktop: true, adultOk: true, consent: true }), "");
  assert.equal(
    homeBlockNote({ kind: "live", desktop: false, adultOk: false, consent: false }),
    "hostedLive",
  );
  assert.equal(
    homeBlockNote({ kind: "file", adultOk: false, fileNamed: true, extensionOk: true }),
    "adultFile",
  );
  assert.equal(
    homeBlockNote({ kind: "file", adultOk: true, fileNamed: false, extensionOk: false }),
    "fileEmpty",
  );
  assert.equal(
    homeBlockNote({ kind: "file", adultOk: true, fileNamed: true, extensionOk: false }),
    "fileType",
  );
  assert.equal(
    homeBlockNote({ kind: "file", adultOk: true, fileNamed: true, extensionOk: true }),
    "",
  );
});

test("a video file does not reuse the camera-pause line", () => {
  assert.equal(modeCopyKey("signalPaused", true), "fileSignal");
  assert.equal(modeCopyKey("metricSlow", true), "fileMetricSlow");
  assert.equal(modeCopyKey("sessionError", true), "fileSessionError");
  assert.equal(modeCopyKey("sessionEnded", true), "fileSessionEnded");
  assert.equal(modeCopyKey("stopped", true), "fileStopped");
  assert.equal(modeCopyKey("lowFps", true), "lowFps");
  assert.equal(modeCopyKey("signalPaused", false), "signalPaused");
  assert.equal(modeCopyKey("stopped", false), "stopped");
});

test("esc names the mode that stopped, and a second start waits", () => {
  assert.equal(stopCopyKey("file"), "fileStopped");
  assert.equal(stopCopyKey("script"), "sampleStopped");
  assert.equal(stopCopyKey("camera"), "stopped");
  assert.equal(stopCopyKey(""), "stopped");
  assert.equal(shortcutWhilePending("live", "r"), "ignore");
  assert.equal(shortcutWhilePending("file", "space"), "ignore");
  assert.equal(shortcutWhilePending("live", "l"), "allow");
  assert.equal(shortcutWhilePending("live", "m"), "allow");
  assert.equal(shortcutWhilePending("", "r"), "allow");
  assert.equal(shortcutWhilePending("", "space"), "allow");
});

test("a repeated status line is announced once", () => {
  assert.equal(joinLiveLines(["Camera off.", "Camera off.", ""]), "Camera off.");
  assert.equal(joinLiveLines(["In.", "Hold."]), "In. Hold.");
  assert.equal(joinLiveLines(["Scripted Sample", "Center face"]), "Scripted Sample. Center face");
  assert.equal(joinLiveLines([null, "  ", "Settling."]), "Settling.");
  assert.equal(joinLiveLines("nope"), "");
});

test("saved language stays inside the three locales", () => {
  assert.equal(localeFromPrefs({ locale: "am" }), "am");
  assert.equal(localeFromPrefs({ locale: "om" }), "om");
  assert.equal(localeFromPrefs({ locale: "en" }), "en");
  assert.equal(localeFromPrefs({ locale: "fr" }), "en");
  assert.equal(localeFromPrefs(null), "en");
  assert.equal(localeFromPrefs("am"), "am");
});

test("an error line hides paths and stacks", () => {
  assert.equal(publicErrorLine(new Error("The tide could not draw.")), "The tide could not draw.");
  assert.equal(publicErrorLine(new Error("failed at /src/app.tsx")), "");
  assert.equal(publicErrorLine(new Error("line one\nline two")), "");
  assert.equal(publicErrorLine("   "), "");
  assert.equal(publicErrorLine(null), "");
});

test("language and status voice keys name the next state", () => {
  assert.equal(nextLocale("en"), "am");
  assert.equal(nextLocale("am"), "om");
  assert.equal(nextLocale("om"), "en");
  assert.equal(nextLocale("fr"), "en");
  assert.equal(nextLocale(null), "en");
  assert.equal(statusVoiceKey(true), "statusVoiceOn");
  assert.equal(statusVoiceKey(false), "statusVoiceOff");
  assert.equal(statusVoiceKey("yes"), "statusVoiceOff");
  assert.deepEqual(shortcutFeedback({ key: "M", locale: "en", statusOn: true, speechOn: false }), {
    kind: "status",
    locale: "en",
    statusOn: false,
    copyKey: "statusVoiceOff",
    speak: true,
  });
  assert.deepEqual(shortcutFeedback({ key: "l", locale: "am", statusOn: false, speechOn: false }), {
    kind: "locale",
    locale: "om",
    speak: false,
  });
  assert.equal(
    shortcutFeedback({ key: "L", locale: "om", statusOn: true, speechOn: false })?.speak,
    true,
  );
  assert.equal(shortcutFeedback({ key: "r", locale: "en", statusOn: true, speechOn: true }), null);
});

test("reduced motion uses the standard media query", () => {
  assert.equal(REDUCED_MOTION_QUERY, "(prefers-reduced-motion: reduce)");
});

test("escape closes settings and does not stop the camera while it is open", () => {
  assert.equal(escapeAction(true, "live"), "close-settings");
  assert.equal(escapeAction(true, "home"), "close-settings");
  assert.equal(escapeAction(false, "home"), "idle");
  assert.equal(escapeAction(false, "live"), "stop-session");
  assert.equal(escapeAction(false, "timer"), "stop-session");
});

test("space is prevented outside fields and does not toggle under settings", () => {
  assert.deepEqual(spaceKeyAction({ field: true, settingsOpen: false, homeButton: false }), {
    prevent: false,
    toggle: false,
  });
  assert.deepEqual(spaceKeyAction({ field: false, settingsOpen: true, homeButton: false }), {
    prevent: true,
    toggle: false,
  });
  assert.deepEqual(spaceKeyAction({ field: false, settingsOpen: false, homeButton: true }), {
    prevent: false,
    toggle: false,
  });
  assert.deepEqual(spaceKeyAction({ field: false, settingsOpen: false, homeButton: false }), {
    prevent: true,
    toggle: true,
  });
});

test("saved preferences drop the API key, including a legacy copy", () => {
  const stored = prefsWithoutKey({
    locale: "am",
    apiKey: "secret-key",
    filePath: "/home/a/clip.mp4",
    sound: true,
  });
  assert.equal("apiKey" in stored, false);
  assert.equal("filePath" in stored, false);
  assert.equal(stored.locale, "am");
  const legacy = splitLegacyPrefs({ apiKey: "legacy-key", locale: "en" });
  assert.equal(legacy.legacyKey, "legacy-key");
  assert.equal("apiKey" in legacy.prefs, false);
  assert.deepEqual(splitLegacyPrefs(null), { legacyKey: "", prefs: {} });
});
