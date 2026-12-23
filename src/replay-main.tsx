import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SquintJudgeScreen } from "@/components/browsup/squint-judge";
import "@/styles.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <SquintJudgeScreen />
    </StrictMode>,
  );
}
