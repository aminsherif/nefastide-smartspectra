// @ts-check
import { CUPS, FACE_NAME } from "./story.mjs";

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
const MAX_THREAD_GAP_MS = 250;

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

/**
 * The table-edge reading for a face picked with a button, a few columns into its
 * panel. It is made up, like the panel, and stays up when the panel is done.
 * @param {FaceSaid} face
 * @param {number} column
 */
export function pickedMeters(face, column) {
  const meters = { up: 0, lowered: 0, shake: 0, nod: 0 };
  if (face !== "neutral") meters[face] = 0.92 * Math.min(1, Math.max(0, (column - 7) / 7));
  return meters;
}

/** A cloth to look at before anyone has signed. @type {Panel[]} */
export const SAMPLE_CLOTH = [pickedPanel("up"), pickedPanel("lowered"), pickedPanel("shake")];

/** The scene color each tone borrows. Red is used twice, so color is never the only sign. @type {Record<Tone, string>} */
export const TONE_COLORS = {
  rim: "--s-berry",
  gold: "--s-straw",
  neutral: "--s-hair",
  up: "--s-leaf",
  lowered: "--s-berry",
  shake: "--s-indigo",
  nod: "--s-straw-dark",
};

/**
 * The stitch each tone is made of, as corners inside a cell one unit wide.
 * Every tone has its own, so the cloth reads in gray and without red and green.
 * @type {Record<Tone, [number, number][]>}
 */
export const TONE_MARKS = {
  rim: [[0, 0], [0.92, 0], [0.92, 0.92], [0, 0.92]],
  gold: [[0.3, 0], [0.62, 0], [0.62, 0.3], [0.92, 0.3], [0.92, 0.62], [0.62, 0.62], [0.62, 0.92], [0.3, 0.92], [0.3, 0.62], [0, 0.62], [0, 0.3], [0.3, 0.3]],
  neutral: [[0.2, 0.2], [0.72, 0.2], [0.72, 0.72], [0.2, 0.72]],
  up: [[0.46, 0], [0.98, 0.96], [-0.06, 0.96]],
  lowered: [[0, 0.24], [1, 0.24], [1, 0.68], [0, 0.68]],
  shake: [[0.46, -0.08], [1, 0.46], [0.46, 1], [-0.08, 0.46]],
  nod: [[0.22, -0.02], [0.7, -0.02], [0.7, 0.98], [0.22, 0.98]],
};

/** @param {Tone} tone @param {number} x @param {number} y @returns {string} one stitch as SVG path data */
export function markPath(tone, x, y) {
  /** @param {number} value */
  const short = (value) => Number(value.toFixed(2));
  return `M${TONE_MARKS[tone].map(([dx, dy]) => `${short(x + dx)} ${short(y + dy)}`).join("L")}z`;
}

/**
 * What the woven panels hold, cup by cup. Everything here is read from the stitches.
 * @param {Panel[]} panels
 * @param {boolean} [noFrown] the cup for the frown was left out, because no frown was read
 * @returns {{ name: string, woven: boolean, bare: string, faces: FaceSaid[], gaps: boolean }[]}
 */
export function clothSummary(panels, noFrown = false) {
  return CUPS.map((cup, at) => {
    const panel = panels[at] ?? [];
    const faces = clothFaces([panel]);
    const moved = faces.filter((face) => face !== "neutral");
    return {
      name: cup.name,
      woven: faces.length > 0,
      /** Why there is nothing on this panel. */
      bare: faces.length > 0 ? "" : noFrown && cup.wants === "lowered" ? "frown not read" : "not woven",
      // A neutral face sits between the movements, so it is only named when it is all there is.
      faces: moved.length > 0 ? moved : faces,
      gaps: faces.length > 0 && (panel.includes(null) || panel.length < PANEL_COLUMNS * 0.9),
    };
  });
}

/** @param {Panel[]} panels @param {boolean} [noFrown] @returns {string} the finished cloth in words */
export function describeCloth(panels, noFrown = false) {
  const cups = clothSummary(panels, noFrown);
  const count = cups.filter((cup) => cup.woven).length;
  const parts = cups.map((cup) => {
    if (!cup.woven) return `${cup.name}: ${cup.bare}.`;
    const names = cup.faces.map((face) => FACE_NAME[face]).join(", then ");
    return `${cup.name}: ${names}${cup.gaps ? ", with bare thread where no face was read" : ""}.`;
  });
  return `Woven cloth, ${count} of ${cups.length} cups woven. ${parts.join(" ")}`;
}

/** @param {Panel[]} panels @returns {FaceSaid[]} every face stitched into the cloth, in order of first appearance */
export function clothFaces(panels) {
  return [...new Set(panels.flatMap((panel) => panel.flatMap((stitch) => (stitch ? [stitch.face] : []))))];
}

/**
 * Where a saved cloth came from. Only a run with the camera may say live.
 * @param {boolean} picked true when the faces were picked with buttons
 */
export function clothSource(picked) {
  return picked
    ? { label: "Simulated", note: "Faces picked with buttons, no camera", file: "kindib-cloth-simulated.png" }
    : { label: "Live", note: "Face movement from a webcam, no photo", file: "kindib-cloth-live.png" };
}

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
