import { FACE_NAME } from "@/cups/story.mjs";
import { CLOTH_ROWS, PANEL_COLUMNS, TONE_COLORS, TONE_MARKS, clothCells, clothFaces, type Panel, type Tone } from "@/cups/weave.mjs";

const CELL = 12;
const PAD = 60;
const STRIP = 190;

/**
 * Draw the finished cloth as a card and hand it to the browser to save.
 * `from` lends its colors. `picked` marks a cloth made with buttons.
 */
export function saveCloth(panels: Panel[], from: Element, picked = false) {
  const styles = getComputedStyle(from);
  const read = (name: string) => styles.getPropertyValue(name).trim();
  const canvas = document.createElement("canvas");
  canvas.width = PANEL_COLUMNS * panels.length * CELL + PAD * 2;
  const clothEnd = CLOTH_ROWS * CELL + PAD * 2;
  canvas.height = clothEnd + STRIP;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const stitch = (tone: Tone, x: number, y: number, size: number) => {
    ctx.fillStyle = read(TONE_COLORS[tone]);
    ctx.beginPath();
    for (const [dx, dy] of TONE_MARKS[tone]) ctx.lineTo(x + dx * size, y + dy * size);
    ctx.fill();
  };

  ctx.fillStyle = read("--s-cloth");
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  panels.forEach((panel, at) => {
    for (const item of clothCells(panel, at * PANEL_COLUMNS)) stitch(item.tone, PAD + item.x * CELL, PAD + item.y * CELL, CELL);
  });

  ctx.fillStyle = read("--s-cloth-fold");
  ctx.fillRect(PAD, clothEnd, canvas.width - PAD * 2, 3);
  const font = read("--font-serif") || "sans-serif";
  const ink = read("--s-hair");
  ctx.textBaseline = "middle";
  ctx.fillStyle = ink;
  ctx.font = `700 52px ${font}`;
  ctx.fillText("Kindib · Three Cups", PAD, clothEnd + 58);
  ctx.font = `500 40px ${font}`;
  ctx.textAlign = "right";
  ctx.fillText(
    picked ? "Sample made with buttons · Face movements only — no photo" : "Face movements only — no photo",
    canvas.width - PAD,
    clothEnd + 58,
  );
  ctx.textAlign = "left";
  let x = PAD;
  for (const face of clothFaces(panels)) {
    const name = FACE_NAME[face][0].toUpperCase() + FACE_NAME[face].slice(1);
    stitch(face, x, clothEnd + 114, 34);
    ctx.fillStyle = ink;
    ctx.fillText(name, x + 50, clothEnd + 132);
    x += 50 + ctx.measureText(name).width + 64;
  }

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
