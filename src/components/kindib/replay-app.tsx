import { useEffect, useState } from "react";
import { applyTheme, type ThemeId } from "@/design/themes.mjs";
import { JudgeScreen } from "./judge-screen";
import { readThemePref, writeThemePref } from "./prefs";
import { ThreeCupsPreview } from "./three-cups-preview";

const CUPS_HASH = "#three-cups";

/** The public page. It has no camera screen. The address picks what to show. */
export function ReplayApp() {
  const [cups, setCups] = useState(() => window.location.hash === CUPS_HASH);
  const [theme, setTheme] = useState<ThemeId>(() => readThemePref());

  useEffect(() => {
    const onHash = () => setCups(window.location.hash === CUPS_HASH);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function chooseTheme(next: ThemeId) {
    applyTheme(next, document);
    writeThemePref(next);
    setTheme(next);
  }

  if (cups) {
    return (
      <ThreeCupsPreview
        backLabel="Judge sample"
        theme={theme}
        onTheme={chooseTheme}
        onBack={() => {
          window.location.hash = "";
        }}
      />
    );
  }
  return (
    <JudgeScreen
      theme={theme}
      onTheme={chooseTheme}
      onThreeCups={() => {
        window.location.hash = CUPS_HASH;
      }}
    />
  );
}
