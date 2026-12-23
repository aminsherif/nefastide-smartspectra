// @ts-check
/**
 * Play the simulated reading sample through the real SquintLens engine,
 * zoom controller, and tracking guard. Nothing here opens a camera.
 */

import { landmarksUsable, createGuardState, stepGuard } from "../tracking/guard.mjs";
import { createSquintEngine, calibrationCue } from "./engine.mjs";
import { generateSquintSample } from "./sample.mjs";
import { createZoomController } from "./zoom.mjs";

/**
 * @typedef {{
 *   tMs: number,
 *   phase: import("./sample.mjs").SamplePhase,
 *   percent: number,
 *   reason: string,
 *   banner: string,
 *   squinting: boolean,
 *   leaning: boolean,
 * }} SquintView
 */

/**
 * @param {ReturnType<typeof generateSquintSample>} sample
 */
export function runSquintSample(sample = generateSquintSample()) {
  const engine = createSquintEngine();
  for (const frame of sample.calibration) {
    const cue = calibrationCue(frame.tMs);
    if (!cue) continue;
    engine.calibrate(frame, cue.phase);
  }
  const calibrated = engine.finishCalibration();
  if (!calibrated.ok) {
    return {
      ok: false,
      reason: calibrated.reason,
      label: "SIMULATED SAMPLE",
      durationMs: sample.durationMs,
      views: /** @type {SquintView[]} */ ([]),
    };
  }
  const zoom = createZoomController();
  let guard = createGuardState();
  /** @type {SquintView[]} */
  const views = [];
  for (const frame of sample.frames) {
    const usable = landmarksUsable(frame.points, frame.reset);
    const stepped = stepGuard(guard, {
      tMs: frame.tMs,
      usable,
      code: usable ? 0 : 1,
    });
    guard = stepped.state;
    const output = engine.push(frame);
    const trackingOk = usable && stepped.status === "ok";
    const view = zoom.push({
      tMs: frame.tMs,
      squinting: trackingOk && output.squinting,
      leaning: trackingOk && output.leaning,
      trackingOk,
    });
    const missing = !usable || stepped.status === "blocked";
    views.push({
      tMs: frame.tMs,
      phase: frame.phase,
      percent: view.percent,
      reason: view.reason,
      banner: missing ? "No face" : "",
      squinting: view.squinting,
      leaning: view.leaning,
    });
  }
  return {
    ok: true,
    reason: "",
    label: "SIMULATED SAMPLE",
    durationMs: sample.durationMs,
    views,
  };
}
