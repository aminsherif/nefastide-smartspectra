import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { JudgeScreen } from "@/components/kindib/judge-screen";
import { readThemePref } from "@/components/kindib/prefs";
import { applyTheme } from "@/design/themes.mjs";
import "@/styles.css";

applyTheme(readThemePref(), document);

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <JudgeScreen />
    </StrictMode>,
  );
}
