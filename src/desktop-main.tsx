import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowsUpApp } from "@/components/browsup/browsup-app";
import "@/styles.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <BrowsUpApp />
    </StrictMode>,
  );
}
