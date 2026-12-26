import { useEffect, useRef, useState } from "react";
import { CameraTestScreen } from "./camera-test";
import { ConsentGate } from "./consent-gate";
import { HomeScreen } from "./home-screen";
import { JudgeScreen } from "./judge-screen";
import { LiveMirrorScreen } from "./live-mirror";
import { PracticeScreen } from "./practice-screen";
import { readComfort, readPrefs, readThemeChoice, writePrefs, type Prefs } from "./prefs";
import { SelfTestScreen } from "./self-test-screen";
import { SettingsPanel } from "./settings-panel";
import { ThreeCupsScreen, type CupsRun } from "./three-cups";
import { ThreeCupsPreview } from "./three-cups-preview";
import { useTheme } from "./use-comfort";
import { createFaceEngine } from "@/face-engine/engine.mjs";

type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;

export function KindibApp() {
  const [prefs, setPrefs] = useState<Prefs>(() => readPrefs());
  const [screen, setScreen] = useState<
    "home" | "settings" | "test" | "mirror" | "practice" | "selftest" | "judge" | "cups" | "cups-preview"
  >("home");
  // Watches the system setting on every screen, also those that show no colors to pick.
  useTheme();
  /** Judge mode opens on Three Cups. The face signal replay is one step in. */
  const [judgeCups, setJudgeCups] = useState(true);
  const [draftKey, setDraftKey] = useState("");
  const [calibration, setCalibration] = useState<SavedProfile>(null);
  /** The unfinished or unsaved ceremony. It is in memory only, so closing the app forgets it. */
  const cupsRun = useRef<CupsRun | null>(null);
  const consented = prefs.adultConfirmed === true && prefs.cameraConsent === true;

  useEffect(() => {
    setCalibration(null);
    if (cupsRun.current) cupsRun.current.calibration = null;
  }, [prefs.cameraId]);

  function openJudge() {
    setJudgeCups(true);
    setScreen("judge");
  }

  function update(next: Prefs) {
    setPrefs(next);
    // The theme, sound, picture size, and comfort switches save themselves, so the stored choices are the newer.
    writePrefs({ ...next, soundOn: readPrefs().soundOn, largePicture: readPrefs().largePicture, ...readComfort(), ...readThemeChoice() });
  }

  function pickCamera(cameraId: string) {
    update({ ...prefs, cameraId });
  }

  if (screen === "judge") {
    // The same two screens as the public page, in the same order.
    return judgeCups ? (
      <ThreeCupsPreview backLabel="See the face signals" onBack={() => setJudgeCups(false)} />
    ) : (
      <JudgeScreen onBack={() => setScreen("home")} onThreeCups={() => setJudgeCups(true)} />
    );
  }

  if (!consented) {
    return (
      <ConsentGate
        onAccept={() => update({ ...prefs, adultConfirmed: true, cameraConsent: true })}
        onJudge={openJudge}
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
        onCameraId={pickCamera}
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
        onCameraId={pickCamera}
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
      onJudge={openJudge}
    />
  );
}
