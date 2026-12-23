import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowsUpApp } from "@/components/browsup/browsup-app";
import { readThemePref } from "@/components/browsup/prefs";
import { applyTheme } from "@/design/themes.mjs";
import "@/styles.css";

applyTheme(readThemePref(), document);

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <BrowsUpApp />
    </StrictMode>,
  );
}
