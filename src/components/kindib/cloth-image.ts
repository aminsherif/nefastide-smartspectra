import { CLOTH_ROWS, PANEL_COLUMNS, clothCells, type Panel, type Tone } from "@/cups/weave.mjs";

export const CLOTH_TONES: Record<Tone, string> = {
  rim: "--s-berry",
  gold: "--s-straw",
  neutral: "--s-hair",
  up: "--s-leaf",
  lowered: "--s-berry",
  shake: "--s-indigo",
  nod: "--s-straw-dark",
};

/** Draw the finished cloth as a PNG and hand it to the browser to save. `from` lends its colors. */
export function saveCloth(panels: Panel[], from: Element) {
  const cell = 12;
  const pad = 60;
  const colors = getComputedStyle(from);
  const canvas = document.createElement("canvas");
  canvas.width = PANEL_COLUMNS * panels.length * cell + pad * 2;
  canvas.height = CLOTH_ROWS * cell + pad * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = colors.getPropertyValue("--s-cloth");
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  panels.forEach((panel, at) => {
    for (const item of clothCells(panel, at * PANEL_COLUMNS)) {
      ctx.fillStyle = colors.getPropertyValue(CLOTH_TONES[item.tone]);
      ctx.fillRect(pad + item.x * cell, pad + item.y * cell, cell - 1, cell - 1);
    }
  });
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "kindib-cloth.png";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, "image/png");
}
