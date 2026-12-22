import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowsUpPlaceholder } from "@/components/browsup/placeholder";
import "@/styles.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <BrowsUpPlaceholder />
    </StrictMode>,
  );
}
