import { useState } from "react";
import { CameraTestScreen } from "./camera-test";
import { ConsentGate } from "./consent-gate";
import { HomeScreen } from "./home-screen";
import { readPrefs, writePrefs, type Prefs } from "./prefs";
import { SettingsPanel } from "./settings-panel";
import { SquintJudgeScreen } from "./squint-judge";
import { SquintReaderScreen } from "./squint-reader";

export function BrowsUpApp() {
  const [prefs, setPrefs] = useState<Prefs>(() => readPrefs());
  const [screen, setScreen] = useState<"home" | "settings" | "test" | "reader" | "judge">("reader");
  const [draftKey, setDraftKey] = useState("");
  const consented = prefs.adultConfirmed === true && prefs.cameraConsent === true;

  function update(next: Prefs) {
    setPrefs(next);
    writePrefs(next);
  }

  if (screen === "judge") {
    return <SquintJudgeScreen onBack={() => setScreen("home")} />;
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

  if (screen === "reader") {
    return (
      <SquintReaderScreen
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
        onHome={() => setScreen("home")}
      />
    );
  }

  return (
    <HomeScreen
      onSettings={() => setScreen("settings")}
      onCameraTest={() => setScreen("test")}
      onRead={() => setScreen("reader")}
      onJudge={() => setScreen("judge")}
    />
  );
}
