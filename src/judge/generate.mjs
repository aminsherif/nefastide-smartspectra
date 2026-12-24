// @ts-check
/**
 * Seeded face-point sample. Results are not stored here.
 * The player runs these frames through the real engine.
 */

import { CALIBRATION_MS } from "../face-engine/engine.mjs";
import { PRACTICE_CARDS } from "../practice/cards.mjs";
import { COUNTDOWN_MS, SIGN_MS } from "../practice/round.mjs";
import { FORMAT_NOTE, RESULT_HOLD_MS, SAMPLE_FORMAT, SIMULATED_NOTE, compactFrame, sampleLabel } from "./sample.mjs";

export const SAMPLE_SEED = 8;
export const SAMPLE_DT_MS = 50;

const MIRROR_MS = 8000;
const NOD_NEUTRAL = 70 / 120;
const EASE_MS = 200;
/** About 1.5 head cycles each second. */
const HEAD_HZ = 1.5;

const PRACTICE_CARD = PRACTICE_CARDS.find((card) => card.id === "asl-want-water") ?? PRACTICE_CARDS[0];

/**
 * @param {number} t
 */
function smoothstep(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/**
 * @param {number} elapsed
 * @param {[number, number][]} keys
 */
function ramp(elapsed, keys) {
  const first = keys[0];
  if (!first || elapsed <= first[0]) return first ? first[1] : 0;
  for (let index = 1; index < keys.length; index += 1) {
    const prev = keys[index - 1];
    const next = keys[index];
    if (!prev || !next) continue;
    if (elapsed > next[0]) continue;
    const span = next[0] - prev[0];
    if (!(span > 0) || prev[1] === next[1]) return next[1];
    return prev[1] + (next[1] - prev[1]) * smoothstep((elapsed - prev[0]) / span);
  }
  const last = keys.at(-1);
  return last ? last[1] : 0;
}

/**
 * @param {number} tMs
 * @param {number} seed
 */
function liveliness(tMs, seed) {
  return {
    brow: 0.35 * Math.sin(tMs / 280 + seed * 0.2),
    pinch: 0.2 * Math.sin(tMs / 340 + seed * 0.5),
    shake: 0.01 * Math.sin(tMs / 220 + seed),
    nod: 0.008 * Math.sin(tMs / 260 + seed * 1.1),
  };
}

/**
 * Smooth head wave. Amplitude eases in and out so the pose does not jump.
 * @param {number} elapsed
 * @param {number} start
 * @param {number} stop
 * @param {number} center
 * @param {number} amp
 */
function wave(elapsed, start, stop, center, amp) {
  let env = 0;
  if (elapsed >= start && elapsed < start + EASE_MS) env = smoothstep((elapsed - start) / EASE_MS);
  else if (elapsed >= start + EASE_MS && elapsed < stop) env = 1;
  else if (elapsed >= stop && elapsed < stop + EASE_MS) env = 1 - smoothstep((elapsed - stop) / EASE_MS);
  const seconds = Math.max(0, elapsed - start) / 1000;
  return center + amp * env * Math.sin(seconds * HEAD_HZ * Math.PI * 2);
}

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
function makeSampleFace(opts = {}) {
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
    // Both brows move as a whole, so the drawn face matches the words. The engine reads only their distance.
    55: [21 + pinch, -8 - browLift + pinch * 0.4],
    285: [49 - pinch, -8 - browLift + pinch * 0.4],
    234: [-10, 10],
    454: [80, 10],
    10: [35, -50],
    152: [35, 70],
    1: [-10 + shake * 90, -50 + nod * 120],
  };
  const points = Array.from({ length: 478 }, () => /** @type {{ x: number, y: number } | null} */ (null));
  for (const [key, pair] of Object.entries(raw)) {
    points[Number(key)] = { x: pair[0] + dx, y: pair[1] + dy };
  }
  return points;
}

/**
 * @param {number} [seed]
 */
function sampleSections(seed = SAMPLE_SEED) {
  void seed;
  /** @type {{
   *   id: string,
   *   title: string,
   *   kind: string,
   *   startMs: number,
   *   endMs: number,
   *   signal?: string,
   *   prompt?: string,
   *   meaning?: string,
   *   instruction?: string,
   * }[]} */
  const sections = [];
  let cursor = 0;
  /**
   * @param {string} id
   * @param {string} title
   * @param {string} kind
   * @param {number} ms
   * @param {Record<string, string>} [extra]
   */
  function add(id, title, kind, ms, extra) {
    const startMs = cursor;
    cursor += ms;
    sections.push({ id, title, kind, startMs, endMs: cursor, ...extra });
  }
  const card = {
    signal: PRACTICE_CARD.signal,
    prompt: PRACTICE_CARD.prompt,
    meaning: PRACTICE_CARD.meaning,
    instruction: PRACTICE_CARD.instruction,
  };
  add("calibration", "Calibration", "calibration", CALIBRATION_MS + RESULT_HOLD_MS);
  add("neutral", "Neutral sentence", "mirror", MIRROR_MS);
  add("brows-up", "Brows up sentence", "mirror", MIRROR_MS);
  add("brows-lowered", "Brows lowered sentence", "mirror", MIRROR_MS);
  add("shake", "Head shake sentence", "mirror", MIRROR_MS);
  add("nod", "Nod sentence", "mirror", MIRROR_MS);
  add("practice", "Practice card", "practice", COUNTDOWN_MS + SIGN_MS + RESULT_HOLD_MS, card);
  add("not-scored", "Tracking loss", "practice-lost", COUNTDOWN_MS + SIGN_MS + RESULT_HOLD_MS, card);
  add("failed-calibration", "Failed calibration", "calibration-fail", CALIBRATION_MS + RESULT_HOLD_MS);
  return sections;
}

/**
 * @param {ReturnType<typeof sampleSections>} sections
 * @param {number} tMs
 */
function sectionAt(sections, tMs) {
  return sections.find((section) => tMs >= section.startMs && tMs < section.endMs) ?? null;
}

/**
 * Brows up about half a second after Sign now, a real drop, back up, then down.
 * @param {number} signT
 */
function practiceLift(signT) {
  return ramp(signT, [
    [0, 0],
    [400, 0],
    [600, 8],
    [1200, 8],
    [1400, 3.6],
    [1800, 3.6],
    [2000, 8],
    [2600, 8],
    [3000, 0],
    [SIGN_MS, 0],
  ]);
}

/**
 * @param {number} elapsed
 */
function calibrationLift(elapsed) {
  const third = CALIBRATION_MS / 3;
  return ramp(elapsed, [
    [0, 0],
    [third, 0],
    [third + EASE_MS, 8],
    [third * 2, 8],
    [third * 2 + EASE_MS, -4],
    [CALIBRATION_MS, -4],
    [CALIBRATION_MS + EASE_MS, 0],
    [CALIBRATION_MS + RESULT_HOLD_MS, 0],
  ]);
}

/**
 * @param {number} elapsed
 */
function calibrationPinch(elapsed) {
  const third = CALIBRATION_MS / 3;
  return ramp(elapsed, [
    [0, 0],
    [third * 2, 0],
    [third * 2 + EASE_MS, 8],
    [CALIBRATION_MS, 8],
    [CALIBRATION_MS + EASE_MS, 0],
    [CALIBRATION_MS + RESULT_HOLD_MS, 0],
  ]);
}

/**
 * @param {string} id
 * @param {number} elapsed
 */
function mirrorPose(id, elapsed) {
  const rest = { browLift: 0, pinch: 0, shake: 0.5, nod: NOD_NEUTRAL };
  if (id === "neutral") return rest;
  if (id === "brows-up") {
    return { ...rest, browLift: ramp(elapsed, [
      [0, 0],
      [400, 0],
      [400 + EASE_MS, 8],
      [6400, 8],
      [6400 + EASE_MS, 0],
      [MIRROR_MS, 0],
    ]) };
  }
  if (id === "brows-lowered") {
    return {
      ...rest,
      browLift: ramp(elapsed, [
        [0, 0],
        [400, 0],
        [400 + EASE_MS, -4],
        [6400, -4],
        [6400 + EASE_MS, 0],
        [MIRROR_MS, 0],
      ]),
      pinch: ramp(elapsed, [
        [0, 0],
        [400, 0],
        [400 + EASE_MS, 8],
        [6400, 8],
        [6400 + EASE_MS, 0],
        [MIRROR_MS, 0],
      ]),
    };
  }
  if (id === "shake") {
    return { ...rest, shake: wave(elapsed, 400, 6000, 0.5, 0.24) };
  }
  if (id === "nod") {
    return { ...rest, nod: wave(elapsed, 400, 6000, NOD_NEUTRAL, 0.22) };
  }
  return rest;
}

/**
 * @param {number} tMs
 * @param {ReturnType<typeof sampleSections>} sections
 * @param {number} seed
 */
function poseAt(tMs, sections, seed) {
  const section = sectionAt(sections, tMs);
  const sway = {
    dx: (seed % 17) * 3 + Math.sin(tMs / 900 + seed) * 2.2,
    dy: (seed % 5) * 2 + Math.sin(tMs / 1100 + seed * 1.3) * 1.6,
  };
  if (!section) return { blank: true, pose: sway };
  const elapsed = tMs - section.startMs;
  const life = liveliness(tMs, seed);
  if (section.id === "calibration") {
    return {
      blank: false,
      pose: {
        ...sway,
        browLift: calibrationLift(elapsed) + life.brow,
        pinch: Math.max(0, calibrationPinch(elapsed) + life.pinch),
        shake: 0.5 + life.shake,
        nod: NOD_NEUTRAL + life.nod,
      },
    };
  }
  if (section.id === "failed-calibration") {
    return {
      blank: false,
      pose: {
        ...sway,
        browLift: 1.4 * Math.sin(elapsed / 230 + seed),
        pinch: 0.6 * Math.sin(elapsed / 270 + 0.4),
        shake: 0.5 + 0.04 * Math.sin(elapsed / 380),
        nod: NOD_NEUTRAL + 0.035 * Math.sin(elapsed / 420),
      },
    };
  }
  if (section.kind === "mirror") {
    const pose = mirrorPose(section.id, elapsed);
    return {
      blank: false,
      pose: {
        ...sway,
        browLift: pose.browLift + life.brow,
        pinch: Math.max(0, pose.pinch + life.pinch * 0.25),
        shake: pose.shake + life.shake,
        nod: pose.nod + life.nod,
      },
    };
  }
  if (section.id === "practice") {
    const signT = elapsed - COUNTDOWN_MS;
    const lift = (signT < 0 ? 0 : practiceLift(signT)) + life.brow;
    return {
      blank: false,
      pose: {
        ...sway,
        browLift: lift,
        pinch: Math.max(0, life.pinch * 0.25),
        shake: 0.5 + life.shake,
        nod: NOD_NEUTRAL + life.nod,
      },
    };
  }
  if (section.id === "not-scored") {
    const lost = elapsed >= 3400 && elapsed < 5600;
    if (lost) return { blank: true, pose: sway };
    return {
      blank: false,
      pose: {
        ...sway,
        browLift: life.brow,
        pinch: 0,
        shake: 0.5 + life.shake,
        nod: NOD_NEUTRAL + life.nod,
      },
    };
  }
  return { blank: false, pose: { ...sway, shake: 0.5, nod: NOD_NEUTRAL } };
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
    note: SIMULATED_NOTE,
    formatNote: FORMAT_NOTE,
    label: sampleLabel("simulated"),
    sections,
    frames,
  };
}
