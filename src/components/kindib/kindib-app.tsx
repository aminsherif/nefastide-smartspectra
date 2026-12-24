import { useEffect, useRef, useState } from "react";
import { CameraTestScreen } from "./camera-test";
import { ConsentGate } from "./consent-gate";
import { HomeScreen } from "./home-screen";
import { JudgeScreen } from "./judge-screen";
import { LiveMirrorScreen } from "./live-mirror";
import { PracticeScreen } from "./practice-screen";
import { readComfort, readPrefs, writePrefs, type Prefs } from "./prefs";
import { applyTheme } from "@/design/themes.mjs";
import { SelfTestScreen } from "./self-test-screen";
import { SettingsPanel } from "./settings-panel";
import { ThreeCupsScreen, type CupsRun } from "./three-cups";
import { ThreeCupsPreview } from "./three-cups-preview";
import { createFaceEngine } from "@/face-engine/engine.mjs";

type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;

export function KindibApp() {
  const [prefs, setPrefs] = useState<Prefs>(() => readPrefs());
  const [screen, setScreen] = useState<
    "home" | "settings" | "test" | "mirror" | "practice" | "selftest" | "judge" | "cups" | "cups-preview"
  >("home");
  const [draftKey, setDraftKey] = useState("");
  const [calibration, setCalibration] = useState<SavedProfile>(null);
  /** The unfinished or unsaved ceremony. It is in memory only, so closing the app forgets it. */
  const cupsRun = useRef<CupsRun | null>(null);
  const consented = prefs.adultConfirmed === true && prefs.cameraConsent === true;

  useEffect(() => {
    setCalibration(null);
  }, [prefs.cameraId]);

  useEffect(() => {
    applyTheme(prefs.theme, document);
  }, [prefs.theme]);

  function update(next: Prefs) {
    setPrefs(next);
    // The sound and comfort switches save themselves, so the stored choices are the newer.
    writePrefs({ ...next, soundOn: readPrefs().soundOn, ...readComfort() });
  }

  const themeProps = {
    theme: prefs.theme,
    onTheme: (theme: Prefs["theme"]) => update({ ...prefs, theme }),
  };

  if (screen === "judge") {
    return <JudgeScreen onBack={() => setScreen("home")} theme={prefs.theme} onTheme={themeProps.onTheme} />;
  }

  if (!consented) {
    return (
      <ConsentGate
        onAccept={() => update({ ...prefs, adultConfirmed: true, cameraConsent: true })}
        onJudge={() => setScreen("judge")}
      />
    );
  }

  if (screen === "settings") {
    return (
      <SettingsPanel
        prefs={prefs}
        draftKey={draftKey}
        onDraftKey={setDraftKey}
        onChange={update}
        onBack={() => setScreen("home")}
        theme={prefs.theme}
        onTheme={themeProps.onTheme}
      />
    );
  }

  if (screen === "practice") {
    return (
      <PracticeScreen
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
        onBack={() => setScreen("home")}
        onSettings={() => setScreen("settings")}
        calibration={calibration}
        onCalibration={setCalibration}
      />
    );
  }

  if (screen === "cups-preview") {
    return <ThreeCupsPreview onBack={() => setScreen("cups")} />;
  }

  if (screen === "cups") {
    return (
      <ThreeCupsScreen
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
        onBack={() => setScreen("home")}
        onSettings={() => setScreen("settings")}
        keep={cupsRun}
        onPreview={() => setScreen("cups-preview")}
        calibration={calibration}
        onCalibration={setCalibration}
      />
    );
  }

  if (screen === "selftest") {
    return (
      <SelfTestScreen
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
        onBack={() => setScreen("home")}
        onSettings={() => setScreen("settings")}
        calibration={calibration}
        onCalibration={setCalibration}
      />
    );
  }

  if (screen === "mirror") {
    return (
      <LiveMirrorScreen
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
        onBack={() => setScreen("home")}
        onSettings={() => setScreen("settings")}
        calibration={calibration}
        onCalibration={setCalibration}
      />
    );
  }

  if (screen === "test") {
    return (
      <CameraTestScreen
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
        onBack={() => setScreen("home")}
        onSettings={() => setScreen("settings")}
      />
    );
  }

  return (
    <HomeScreen
      draftKey={draftKey}
      calibrated={calibration != null}
      onSettings={() => setScreen("settings")}
      onCameraTest={() => setScreen("test")}
      onLiveMirror={() => setScreen("mirror")}
      onThreeCups={() => setScreen("cups")}
      onPractice={() => setScreen("practice")}
      onSelfTest={() => setScreen("selftest")}
      onJudge={() => setScreen("judge")}
    />
  );
}
