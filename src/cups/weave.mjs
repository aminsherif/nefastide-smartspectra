// @ts-check
/**
 * The cloth. One line of signing is woven into one panel, column by column,
 * from the same brow and head readings the guest answers. It is a pattern of
 * movement and not a picture of a face.
 */

/** @typedef {import("./story.mjs").FaceSaid} FaceSaid */
/** @typedef {{ level: number, face: FaceSaid }} Stitch */
/** @typedef {(Stitch | null)[]} Panel */
/** @typedef {{ tMs: number, up: number, lowered: number, face: FaceSaid }} Reading */
/** @typedef {"rim" | "gold" | FaceSaid} Tone */
/** @typedef {{ x: number, y: number, tone: Tone }} Cell */

export const PANEL_COLUMNS = 60;
/** Rows are mirrored around the middle one, like the border on a shawl. */
export const CLOTH_ROWS = 17;
/** A short gap between two camera frames keeps the last stitch. A longer one leaves bare thread. */
export const MAX_THREAD_GAP_MS = 250;

const MIDDLE = (CLOTH_ROWS - 1) / 2;

/**
 * @param {Reading[]} readings in time order, measured from the start of the line
 * @param {number} lineMs
 * @returns {Panel} only the columns that time has reached
 */
export function weavePanel(readings, lineMs) {
  const last = readings.at(-1);
  if (!last || !(lineMs > 0)) return [];
  const step = lineMs / PANEL_COLUMNS;
  const reached = Math.min(PANEL_COLUMNS, Math.floor(last.tMs / step) + 1);
  /** @type {Panel} */
  const panel = [];
  let at = 0;
  for (let column = 0; column < reached; column += 1) {
    const end = (column + 1) * step;
    while (at + 1 < readings.length && readings[at + 1].tMs < end) at += 1;
    const reading = readings[at];
    const near = reading.tMs < end && end - reading.tMs <= MAX_THREAD_GAP_MS + step;
    const level = Math.max(-1, Math.min(1, reading.up - reading.lowered));
    panel.push(near && Number.isFinite(level) ? { level, face: reading.face } : null);
  }
  return panel;
}

/**
 * The panel for a face picked with a button. The movement is made up.
 * @param {FaceSaid} face
 * @returns {Panel}
 */
export function pickedPanel(face) {
  return Array.from({ length: PANEL_COLUMNS }, (_, column) => {
    const edge = Math.min(1, Math.max(0, Math.min(column - 7, PANEL_COLUMNS - 5 - column) / 7));
    const size = edge * (0.9 + 0.1 * Math.sin(column / 3));
    const level = face === "up" ? size : face === "lowered" ? -size : 0;
    return { level, face: edge > 0.55 ? face : "neutral" };
  });
}

/** A cloth to look at before anyone has signed. @type {Panel[]} */
export const SAMPLE_CLOTH = [pickedPanel("up"), pickedPanel("lowered"), pickedPanel("shake")];

const SHAKE = [1, 2, 3, 4, 5, 4, 3, 2];
const NOD = [1, 1, 1, 5, 5, 5];

/** @param {Stitch} stitch @param {number} column */
function reach(stitch, column) {
  if (stitch.face === "shake") return SHAKE[column % SHAKE.length];
  if (stitch.face === "nod") return NOD[column % NOD.length];
  return Math.round(2 + stitch.level * (stitch.level > 0 ? 4 : 2));
}

/**
 * Every stitch as a cell in a grid. The two rims are always there.
 * @param {Panel} panel
 * @param {number} [from] first column, so the pattern runs on between panels
 * @returns {Cell[]}
 */
export function clothCells(panel, from = 0) {
  /** @type {Cell[]} */
  const cells = [];
  for (let at = 0; at < PANEL_COLUMNS; at += 1) {
    const x = from + at;
    for (const y of [0, CLOTH_ROWS - 1]) cells.push({ x, y, tone: "rim" });
    if (x % 4 < 2) for (const y of [1, CLOTH_ROWS - 2]) cells.push({ x, y, tone: "gold" });
    const stitch = panel[at];
    if (!stitch) continue;
    if (stitch.face === "lowered") {
      // Lowered brows press in from the two rims, the opposite of raised ones.
      const deep = Math.max(1, Math.round(-stitch.level * 4));
      cells.push({ x, y: MIDDLE, tone: "lowered" });
      for (let row = MIDDLE - 2; row > MIDDLE - 2 - deep; row -= 1) {
        if (row !== MIDDLE - 1 - deep && (row + x) % 3 !== 0) continue;
        cells.push({ x, y: MIDDLE - row, tone: "lowered" }, { x, y: MIDDLE + row, tone: "lowered" });
      }
      continue;
    }
    const top = reach(stitch, x);
    for (let row = 0; row <= top; row += 1) {
      if (row !== top && (row + x) % 3 !== 0) continue;
      cells.push({ x, y: MIDDLE - row, tone: stitch.face });
      if (row > 0) cells.push({ x, y: MIDDLE + row, tone: stitch.face });
    }
  }
  return cells;
}
