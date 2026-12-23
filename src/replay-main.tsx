import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { JudgeScreen } from "@/components/browsup/judge-screen";
import "@/styles.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <JudgeScreen />
    </StrictMode>,
  );
}
