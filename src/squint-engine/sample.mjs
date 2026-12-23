// @ts-check
/**
 * A repeatable 60 second reading sample.
 * No camera, no key, no clock, no network.
 */

import { CALIBRATION_MS, calibrationCue } from "./engine.mjs";

export const SAMPLE_DT_MS = 100;
export const SAMPLE_MS = 60_000;

/**
 * @typedef {"neutral" | "blink" | "squint" | "lean" | "lost" | "recovery"} SamplePhase
 * @typedef {{ x: number, y: number } | null} SamplePoint
 * @typedef {{ tMs: number, points: SamplePoint[], stable: boolean, reset: boolean, phase: SamplePhase }} SampleFrame
 */

/**
 * Build the landmark slots SquintLens reads.
 * Opening is the lid gap divided by a 60px eye width.
 * Scale grows the outer-eye distance (33–263) without changing the opening ratio.
 * @param {{ opening?: number, scale?: number, present?: boolean }} [opts]
 * @returns {SamplePoint[]}
 */
export function squintFace(opts = {}) {
  if (opts.present === false) return [];
  const opening = opts.opening ?? 0.4;
  const scale = opts.scale ?? 1;
  /** @type {SamplePoint[]} */
  const points = Array.from({ length: 478 }, () => null);
  const place = (/** @type {number} */ index, /** @type {number} */ x, /** @type {number} */ y) => {
    points[index] = { x: 200 + (x - 200) * scale, y: 200 + (y - 200) * scale };
  };
  const half = (opening * 60) / 2;
  place(33, 100, 200);
  place(133, 160, 200);
  place(159, 130, 200 - half);
  place(145, 130, 200 + half);
  place(362, 300, 200);
  place(263, 240, 200);
  place(386, 270, 200 - half);
  place(374, 270, 200 + half);
  return points;
}

/**
 * @param {number} tMs
 * @returns {SamplePhase}
 */
export function samplePhase(tMs) {
  if (tMs < 8_000) return "neutral";
  if (tMs < 8_300) return "blink";
  if (tMs < 16_000) return "squint";
  if (tMs < 28_000) return "lean";
  if (tMs < 34_000) return "lost";
  return "recovery";
}

/**
 * @param {SamplePhase} phase
 */
function poseFor(phase) {
  if (phase === "blink") return squintFace({ opening: 0.02, scale: 1 });
  if (phase === "squint") return squintFace({ opening: 0.2, scale: 1 });
  if (phase === "lean") return squintFace({ opening: 0.4, scale: 1.25 });
  if (phase === "lost") return squintFace({ present: false });
  return squintFace({ opening: 0.4, scale: 1 });
}

/**
 * @param {number} start
 * @param {number} end
 * @param {(tMs: number) => SamplePoint[]} pointsAt
 * @param {SamplePhase} phase
 * @returns {SampleFrame[]}
 */
function framesBetween(start, end, pointsAt, phase) {
  /** @type {SampleFrame[]} */
  const frames = [];
  for (let tMs = start; tMs <= end; tMs += SAMPLE_DT_MS) {
    frames.push({
      tMs,
      points: pointsAt(tMs),
      stable: phase !== "lost",
      reset: false,
      phase,
    });
  }
  return frames;
}

/**
 * Ten seconds of neutral, squint, then lean closer, on the same face as the sample.
 * @returns {SampleFrame[]}
 */
export function calibrationFrames() {
  return framesBetween(
    0,
    CALIBRATION_MS,
    (tMs) => {
      const cue = calibrationCue(tMs);
      if (cue?.phase === "squint") return squintFace({ opening: 0.2, scale: 1 });
      if (cue?.phase === "lean") return squintFace({ opening: 0.4, scale: 1.25 });
      return squintFace({ opening: 0.4, scale: 1 });
    },
    "neutral",
  );
}

/**
 * The visible 60 second story: neutral, a short blink, squint, lean closer,
 * a missing face, then neutral again.
 * @returns {{
 *   format: "squintlens-sample-v1",
 *   source: "simulated",
 *   label: "SIMULATED SAMPLE",
 *   durationMs: number,
 *   calibration: SampleFrame[],
 *   frames: SampleFrame[],
 * }}
 */
export function generateSquintSample() {
  return {
    format: "squintlens-sample-v1",
    source: "simulated",
    label: "SIMULATED SAMPLE",
    durationMs: SAMPLE_MS,
    calibration: calibrationFrames(),
    frames: framesBetween(0, SAMPLE_MS, (tMs) => poseFor(samplePhase(tMs)), "neutral").map(
      (frame) => ({ ...frame, phase: samplePhase(frame.tMs) }),
    ),
  };
}
