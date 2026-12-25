import { savePicture } from "@/cups/cloth-save.mjs";
import { FACE_NAME } from "@/cups/story.mjs";
import {
  CLOTH_ROWS,
  PANEL_COLUMNS,
  TONE_COLORS,
  TONE_MARKS,
  clothCells,
  clothSource,
  clothSummary,
  type Panel,
  type Tone,
} from "@/cups/weave.mjs";

const CELL = 18;
const MARGIN = 90;
const LABELS = 330;
const HEAD = 150;
const FOOT = 80;
const BAND = CLOTH_ROWS * CELL;
const GAP = CELL * 1.5;

/**
 * Draw the finished cloth as a card, one band for each cup. `from` lends its
 * colors. `picked` marks a cloth made with buttons.
 */
async function drawCloth(panels: Panel[], from: Element, picked: boolean, noFrown: boolean) {
  const styles = getComputedStyle(from);
  const read = (name: string) => styles.getPropertyValue(name).trim();
  const family = read("--font-serif") || "sans-serif";
  const ink = read("--s-hair");
  const source = clothSource(picked);
  const cups = clothSummary(panels, noFrown);
  await Promise.all([700, 500].map((weight) => document.fonts.load(`${weight} 40px ${family}`))).catch(() => undefined);

  const canvas = document.createElement("canvas");
  canvas.width = MARGIN * 2 + LABELS + PANEL_COLUMNS * CELL;
  canvas.height = MARGIN * 2 + HEAD + cups.length * BAND + (cups.length - 1) * GAP + FOOT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const stitch = (tone: Tone, x: number, y: number, size: number) => {
    ctx.fillStyle = read(TONE_COLORS[tone]);
    ctx.beginPath();
    for (const [dx, dy] of TONE_MARKS[tone]) ctx.lineTo(x + dx * size, y + dy * size);
    ctx.fill();
  };
  const write = (text: string, x: number, y: number, size: number, weight = 500, align: CanvasTextAlign = "left") => {
    ctx.fillStyle = ink;
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  };

  const right = canvas.width - MARGIN;
  ctx.fillStyle = read("--s-cloth");
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  write("Kindib", MARGIN - 4, MARGIN + 76, 104, 700);
  write("Three Cups", right, MARGIN + 76, 56, 700, "right");

  cups.forEach((cup, at) => {
    const top = MARGIN + HEAD + at * (BAND + GAP);
    for (const cell of clothCells(panels[at] ?? [])) stitch(cell.tone, MARGIN + LABELS + cell.x * CELL, top + cell.y * CELL, CELL);
    write(cup.name, MARGIN, top + 44, 56, 700);
    if (!cup.woven) write(cup.bare, MARGIN, top + 104, 36);
    cup.faces.forEach((face, row) => {
      const y = top + 104 + row * 52;
      stitch(face, MARGIN, y - 29, 32);
      write(FACE_NAME[face], MARGIN + 48, y, 36);
    });
  });

  const base = canvas.height - MARGIN;
  write(source.label, MARGIN, base, 34, 700);
  write(source.note, right, base, 34, 500, "right");

  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
}

/** Save the finished cloth as a picture, and say what became of it. */
export function saveCloth(panels: Panel[], from: Element, picked: boolean, noFrown: boolean) {
  return savePicture({
    draw: () => drawCloth(panels, from, picked, noFrown),
    open: (blob) => URL.createObjectURL(blob),
    send(url) {
      const link = document.createElement("a");
      link.href = url;
      link.download = clothSource(picked).file;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
    watch: window.kindib?.onDownload,
  });
}
