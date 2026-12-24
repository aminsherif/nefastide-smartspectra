import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ReplayApp } from "@/components/kindib/replay-app";
import { readComfort, readThemePref } from "@/components/kindib/prefs";
import { applyMotion } from "@/design/comfort.mjs";
import { applyTheme } from "@/design/themes.mjs";
import "@/styles.css";

applyTheme(readThemePref(), document);
applyMotion(readComfort().calmMotion, document);

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ReplayApp />
    </StrictMode>,
  );
}
