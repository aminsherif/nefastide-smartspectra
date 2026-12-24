import { useEffect, useState } from "react";
import { REPO_URL } from "@/judge/sample.mjs";
import { JudgeScreen } from "./judge-screen";
import { ThreeCupsPreview } from "./three-cups-preview";
import { useTheme } from "./use-comfort";

/** The signal replay is one step in. Any other address opens Three Cups. */
const REPLAY_HASH = "#replay";

/** The public page. It has no camera screen. The address picks what to show. */
export function ReplayApp() {
  const [cups, setCups] = useState(() => window.location.hash !== REPLAY_HASH);
  // Watches the system setting on every screen, also those that show no colors to pick.
  useTheme();

  useEffect(() => {
    const onHash = () => setCups(window.location.hash !== REPLAY_HASH);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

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
      onThreeCups={() => {
        window.location.hash = "#three-cups";
      }}
    />
  );
}
