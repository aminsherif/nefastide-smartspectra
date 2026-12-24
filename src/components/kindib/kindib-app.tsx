import { useEffect, useState } from "react";
import { CameraTestScreen } from "./camera-test";
import { ConsentGate } from "./consent-gate";
import { HomeScreen } from "./home-screen";
import { JudgeScreen } from "./judge-screen";
import { LiveMirrorScreen } from "./live-mirror";
import { PracticeScreen } from "./practice-screen";
import { readPrefs, writePrefs, type Prefs } from "./prefs";
import { applyTheme } from "@/design/themes.mjs";
import { SelfTestScreen } from "./self-test-screen";
import { SettingsPanel } from "./settings-panel";
import { ThreeCupsScreen } from "./three-cups";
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
  const consented = prefs.adultConfirmed === true && prefs.cameraConsent === true;

  useEffect(() => {
    setCalibration(null);
  }, [prefs.cameraId]);

  useEffect(() => {
    applyTheme(prefs.theme, document);
  }, [prefs.theme]);

  function update(next: Prefs) {
    setPrefs(next);
    writePrefs(next);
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
        theme={prefs.theme}
        onTheme={themeProps.onTheme}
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
        calibration={calibration}
        onCalibration={setCalibration}
      />
    );
  }

  if (screen === "cups-preview") {
    return (
      <ThreeCupsPreview
        onBack={() => setScreen("cups")}
        theme={prefs.theme}
        onTheme={themeProps.onTheme}
      />
    );
  }

  if (screen === "cups") {
    return (
      <ThreeCupsScreen
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
        onBack={() => setScreen("home")}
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
      />
    );
  }

  return (
    <HomeScreen
      prefs={prefs}
      draftKey={draftKey}
      calibrated={calibration != null}
      theme={prefs.theme}
      onTheme={themeProps.onTheme}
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
