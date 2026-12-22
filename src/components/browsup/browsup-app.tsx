import { useState } from "react";
import { ConsentGate } from "./consent-gate";
import { HomeScreen } from "./home-screen";
import { readPrefs, writePrefs, type Prefs } from "./prefs";
import { SettingsPanel } from "./settings-panel";

export function BrowsUpApp() {
  const [prefs, setPrefs] = useState<Prefs>(() => readPrefs());
  const [screen, setScreen] = useState<"home" | "settings">("home");
  const consented = prefs.adultConfirmed === true && prefs.cameraConsent === true;

  function update(next: Prefs) {
    setPrefs(next);
    writePrefs(next);
  }

  if (!consented) {
    return (
      <ConsentGate
        onAccept={() => update({ ...prefs, adultConfirmed: true, cameraConsent: true })}
      />
    );
  }

  if (screen === "settings") {
    return <SettingsPanel prefs={prefs} onChange={update} onBack={() => setScreen("home")} />;
  }

  return <HomeScreen onSettings={() => setScreen("settings")} />;
}
