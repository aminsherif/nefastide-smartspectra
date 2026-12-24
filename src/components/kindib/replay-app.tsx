import { useEffect, useState } from "react";
import { applyTheme, type ThemeId } from "@/design/themes.mjs";
import { REPO_URL } from "@/judge/sample.mjs";
import { JudgeScreen } from "./judge-screen";
import { readThemePref, writeThemePref } from "./prefs";
import { ThreeCupsPreview } from "./three-cups-preview";

/** The signal replay is one step in. Any other address opens Three Cups. */
const REPLAY_HASH = "#replay";

/** The public page. It has no camera screen. The address picks what to show. */
export function ReplayApp() {
  const [cups, setCups] = useState(() => window.location.hash !== REPLAY_HASH);
  const [theme, setTheme] = useState<ThemeId>(() => readThemePref());

  useEffect(() => {
    const onHash = () => setCups(window.location.hash !== REPLAY_HASH);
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
        backLabel="See the face signals"
        liveUrl={`${REPO_URL}#readme`}
        onBack={() => {
          window.location.hash = REPLAY_HASH;
        }}
      />
    );
  }
  return (
    <JudgeScreen
      theme={theme}
      onTheme={chooseTheme}
      onThreeCups={() => {
        window.location.hash = "#three-cups";
      }}
    />
  );
}
