// @ts-check
/**
 * Seeded face-point sample. Results are not stored here.
 * The player runs these frames through the real engine.
 */

import { FORMAT_NOTE, SAMPLE_FORMAT, SAMPLE_NOTE, compactFrame, sampleLabel } from "./sample.mjs";

export const SAMPLE_SEED = 8;
export const SAMPLE_DT_MS = 50;

const NOD_NEUTRAL = 70 / 120;

/**
 * @param {{
 *   browLift?: number,
 *   pinch?: number,
 *   shake?: number,
 *   nod?: number,
 *   dx?: number,
 *   dy?: number,
 * }} [opts]
 */
export function makeSampleFace(opts = {}) {
  const browLift = opts.browLift ?? 0;
  const pinch = opts.pinch ?? 0;
  const shake = opts.shake ?? 0.5;
  const nod = opts.nod ?? NOD_NEUTRAL;
  const dx = opts.dx ?? 0;
  const dy = opts.dy ?? 0;
  /** @type {Record<number, [number, number]>} */
  const raw = {
    33: [0, 0],
    133: [20, 0],
    105: [10, -8 - browLift],
    159: [10, -2],
    362: [70, 0],
    263: [50, 0],
    334: [60, -8 - browLift],
    386: [60, -2],
    55: [16 + pinch, -6],
    285: [44 - pinch, -6],
    234: [-10, 10],
    454: [80, 10],
    10: [35, -50],
    152: [35, 70],
    1: [-10 + shake * 90, -50 + nod * 120],
  };
  const points = Array.from({ length: 478 }, () => /** @type {{ x: number, y: number } | null} */ (null));
  for (const [key, pair] of Object.entries(raw)) {
    const x = pair[0] - 35;
    const y = pair[1] - 8;
    points[Number(key)] = { x: x + 35 + dx, y: y + 8 + dy };
  }
  return points;
}

/**
 * @param {number} [seed]
 */
export function sampleSections(seed = SAMPLE_SEED) {
  void seed;
  /** @type {{ id: string, title: string, kind: string, startMs: number, endMs: number, signal?: string }[]} */
  const sections = [];
  let cursor = 0;
  /**
   * @param {string} id
   * @param {string} title
   * @param {string} kind
   * @param {number} ms
   * @param {string} [signal]
   */
  function add(id, title, kind, ms, signal) {
    const startMs = cursor;
    cursor += ms;
    /** @type {{ id: string, title: string, kind: string, startMs: number, endMs: number, signal?: string }} */
    const section = { id, title, kind, startMs, endMs: cursor };
    if (signal) section.signal = signal;
    sections.push(section);
  }
  add("calibration", "Calibration", "calibration", 12000);
  add("neutral", "Neutral sentence", "mirror", 8000);
  add("brows-up", "Brows up sentence", "mirror", 8000);
  add("brows-lowered", "Brows lowered sentence", "mirror", 8000);
  add("shake", "Head shake sentence", "mirror", 8000);
  add("nod", "Nod sentence", "mirror", 8000);
  add("practice", "Practice card", "practice", 7000, "up");
  add("not-scored", "Tracking loss", "practice-lost", 7000, "up");
  add("failed-calibration", "Failed calibration", "calibration-fail", 4000);
  return sections;
}

/**
 * @param {{ id: string, startMs: number, endMs: number }[]} sections
 * @param {number} tMs
 */
function sectionAt(sections, tMs) {
  return sections.find((section) => tMs >= section.startMs && tMs < section.endMs) ?? null;
}

/**
 * @param {number} tMs
 * @param {ReturnType<typeof sampleSections>} sections
 * @param {number} seed
 */
function poseAt(tMs, sections, seed) {
  const section = sectionAt(sections, tMs);
  const shift = { dx: (seed % 17) * 3, dy: (seed % 5) * 2 };
  if (!section) return { blank: true, pose: shift };
  const elapsed = tMs - section.startMs;
  if (section.id === "calibration") {
    if (elapsed < 3400) return { blank: false, pose: shift };
    if (elapsed < 6700) return { blank: false, pose: { ...shift, browLift: 8 } };
    if (elapsed <= 10000) return { blank: false, pose: { ...shift, browLift: -4, pinch: 8 } };
    return { blank: false, pose: shift };
  }
  if (section.id === "brows-up") return { blank: false, pose: { ...shift, browLift: 8 } };
  if (section.id === "brows-lowered") return { blank: false, pose: { ...shift, browLift: -4, pinch: 8 } };
  if (section.id === "shake") {
    const seq = [0.5, 0.3, 0.7, 0.3];
    const index = Math.min(seq.length - 1, Math.floor(elapsed / 200));
    return { blank: false, pose: { ...shift, shake: seq[index] } };
  }
  if (section.id === "nod") {
    const seq = [0.5, 0.3, 0.7, 0.3];
    const index = Math.min(seq.length - 1, Math.floor(elapsed / 200));
    return { blank: false, pose: { ...shift, nod: seq[index] } };
  }
  if (section.id === "practice") {
    if (elapsed < 3000) return { blank: false, pose: shift };
    const sign = elapsed - 3000;
    if (sign < 1200) return { blank: false, pose: { ...shift, browLift: 8 } };
    if (sign < 2000) return { blank: false, pose: { ...shift, browLift: 3.2 } };
    return { blank: false, pose: { ...shift, browLift: 8 } };
  }
  if (section.id === "not-scored") {
    if (elapsed < 3200) return { blank: false, pose: shift };
    return { blank: true, pose: shift };
  }
  return { blank: false, pose: shift };
}

/**
 * @param {number} [seed]
 */
export function generateSample(seed = SAMPLE_SEED) {
  const used = Number.isInteger(seed) ? seed : SAMPLE_SEED;
  const sections = sampleSections(used);
  const end = sections.at(-1)?.endMs ?? 0;
  /** @type {ReturnType<typeof compactFrame>[]} */
  const frames = [];
  for (let tMs = 0; tMs < end; tMs += SAMPLE_DT_MS) {
    const posed = poseAt(tMs, sections, used);
    if (posed.blank) {
      frames.push({ tMs, points: [], stable: false, reset: false });
      continue;
    }
    frames.push(compactFrame(tMs, makeSampleFace(posed.pose)));
  }
  return {
    format: SAMPLE_FORMAT,
    source: "simulated",
    seed: used,
    note: SAMPLE_NOTE,
    formatNote: FORMAT_NOTE,
    label: sampleLabel("simulated"),
    sections,
    frames,
  };
}
