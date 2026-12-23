// @ts-check
/**
 * Play a sample through the real calibration, engine, guard, and round code.
 * Nothing here stores a sentence or a score in advance.
 */

import { createFaceEngine } from "../face-engine/engine.mjs";
import { calibrationCue, meterMarks, sentenceFor } from "../mirror/sentence.mjs";
import { shapeSignalChart } from "../practice/signal-chart.mjs";
import { SIGN_MS, roundCue, summarizeRound } from "../practice/round.mjs";
import {
  createGuardState,
  freshCardScore,
  landmarksUsable,
  noteTrackingBlock,
  practiceOutcome,
  stepGuard,
} from "../tracking/guard.mjs";
import { loadSample, pointsFromTriples, sampleLabel } from "./sample.mjs";

/**
 * @param {Record<string, unknown>[]} sections
 * @param {number} tMs
 */
function sectionAt(sections, tMs) {
  return (
    sections.find((section) => {
      const start = /** @type {{ startMs?: unknown }} */ (section).startMs;
      const end = /** @type {{ endMs?: unknown }} */ (section).endMs;
      return typeof start === "number" && typeof end === "number" && tMs >= start && tMs < end;
    }) ?? null
  );
}

/**
 * @param {unknown} sample
 */
export function runSample(sample) {
  const loaded = loadSample(sample);
  if (!loaded.ok) return { ok: false, reason: loaded.reason, views: [], findings: null, label: "" };
  const data = loaded.sample;
  const sections = /** @type {Record<string, unknown>[]} */ (data.sections);
  const frames = /** @type {Record<string, unknown>[]} */ (data.frames);
  const engine = createFaceEngine();
  let failedEngine = createFaceEngine();
  let calDone = false;
  /** @type {{ ok: boolean, reason?: string } | null} */
  let calResult = null;
  /** @type {{ sentence: string, untilMs: number } | null} */
  let held = null;
  /** @type {Set<string>} */
  const sentences = new Set();
  /** @type {import("../practice/round.mjs").RoundEvent[]} */
  let practiceEvents = [];
  /** @type {{ tMs: number, up: number, lowered: number, shake: number, nod: number }[]} */
  let practiceMeters = [];
  /** @type {number | null} */
  let practiceOrigin = null;
  let practiceScore = freshCardScore();
  let guard = createGuardState();
  /** @type {string} */
  let practiceId = "";
  /** @type {import("../practice/round.mjs").RoundSummary | null} */
  let practiceSummary = null;
  /** @type {ReturnType<typeof practiceOutcome> | null} */
  let lostSummary = null;
  /** @type {{ ok: boolean, reason?: string } | null} */
  let failResult = null;
  const marks = meterMarks();
  /** @type {Record<string, unknown>[]} */
  const views = [];

  for (let index = 0; index < frames.length; index += 1) {
    const frame = frames[index];
    const tMs = /** @type {number} */ (frame?.tMs);
    const section = sectionAt(sections, tMs);
    const points = pointsFromTriples(frame?.points);
    const engineFrame = {
      tMs,
      points,
      stable: frame?.stable !== false,
      reset: frame?.reset === true,
    };
    const kind = typeof section?.kind === "string" ? section.kind : "";
    const sectionId = typeof section?.id === "string" ? section.id : "";
    let line = typeof section?.title === "string" ? section.title : "";
    /** @type {ReturnType<typeof shapeSignalChart> | null} */
    let chart = null;

    if (kind === "calibration") {
      const start = /** @type {number} */ (section?.startMs);
      const elapsed = tMs - start;
      const cue = calibrationCue(Math.max(0, Math.min(elapsed, 10000)));
      if (!calDone && cue && elapsed <= 10000) {
        engine.calibrate(engineFrame, cue.phase);
        line = cue.text;
      }
      if (!calDone && elapsed >= 10000) {
        const result = engine.finishCalibration();
        calResult = result;
        calDone = true;
        line = result.ok ? "Calibration finished." : result.reason;
      } else if (calDone) {
        line = calResult?.ok ? "Calibration finished." : calResult?.reason || line;
      }
    } else if (kind === "mirror") {
      const output = engine.push(engineFrame);
      const spoken = sentenceFor(output.state, tMs, held);
      held = spoken.held;
      if (spoken.sentence) sentences.add(spoken.sentence);
      line = spoken.text;
    } else if (kind === "practice" || kind === "practice-lost") {
      if (practiceId !== sectionId) {
        practiceId = sectionId;
        practiceOrigin = null;
        practiceEvents = [];
        practiceMeters = [];
        practiceScore = freshCardScore();
        guard = createGuardState();
      }
      const start = /** @type {number} */ (section?.startMs);
      const cue = roundCue(tMs - start);
      line = cue?.text || line;
      const signal = section?.signal === "lowered" || section?.signal === "shake" || section?.signal === "nod"
        ? section.signal
        : "up";
      if (cue?.signNow) {
        if (practiceOrigin == null) {
          engine.reset();
          practiceOrigin = tMs;
        }
        const stepped = stepGuard(guard, {
          tMs,
          usable: landmarksUsable(points, frame?.reset === true),
          code: null,
        });
        guard = stepped.state;
        if (stepped.status === "blocked") {
          practiceScore = noteTrackingBlock(practiceScore, stepped.reason);
          engine.reset();
          line = stepped.reason;
        } else {
          const output = engine.push(engineFrame);
          const origin = practiceOrigin;
          for (const event of output.events) {
            practiceEvents.push({
              name: event.name,
              phase: event.phase,
              tMs: event.tMs - origin,
              startMs: event.startMs - origin,
              dropMs: event.dropMs == null ? null : event.dropMs - origin,
              endMs: event.endMs == null ? null : event.endMs - origin,
            });
          }
          practiceMeters.push({ tMs: tMs - origin, ...output.meters });
        }
        const story = summarizeRound({ target: signal, events: practiceEvents, signMs: SIGN_MS });
        const mark = story.marks.find((item) => item.name === signal) ?? null;
        chart = shapeSignalChart({
          signal,
          samples: practiceMeters,
          threshold: marks[signal],
          marks: mark,
        });
      }
      const next = frames[index + 1];
      const nextSection = next ? sectionAt(sections, /** @type {number} */ (next.tMs)) : null;
      if (practiceOrigin != null && nextSection?.id !== sectionId) {
        const outcome = practiceOutcome(practiceScore);
        if (outcome.counted === "not scored") {
          lostSummary = outcome;
          line = `Not scored. ${outcome.reason}`;
        } else {
          const signal =
            section?.signal === "lowered" || section?.signal === "shake" || section?.signal === "nod"
              ? section.signal
              : "up";
          practiceSummary = summarizeRound({ target: signal, events: practiceEvents, signMs: SIGN_MS });
          line = practiceSummary.text;
        }
      }
    } else if (kind === "calibration-fail") {
      const start = /** @type {number} */ (section?.startMs);
      const elapsed = tMs - start;
      const cue = calibrationCue(elapsed);
      const phase = cue?.phase ?? "neutral";
      failedEngine.calibrate(engineFrame, phase);
      line = cue?.text || "Calibration";
      const next = frames[index + 1];
      const nextSection = next ? sectionAt(sections, /** @type {number} */ (next.tMs)) : null;
      if (nextSection?.id !== sectionId) {
        failResult = failedEngine.finishCalibration();
        failedEngine = createFaceEngine();
        line = failResult.ok ? "Calibration finished." : failResult.reason || "Try again.";
      }
    }

    views.push({
      tMs,
      sectionId,
      line,
      points,
      chart,
    });
  }

  const durationMs = frames.length ? /** @type {number} */ (frames[frames.length - 1]?.tMs) : 0;
  return {
    ok: true,
    reason: "",
    label: sampleLabel(data.source),
    durationMs,
    views,
    findings: {
      calibrationOk: calResult?.ok === true,
      sentences: [...sentences],
      practiceKind: practiceSummary?.kind ?? "",
      practiceText: practiceSummary?.text ?? "",
      lost: lostSummary?.counted ?? "",
      lostRight: lostSummary?.right === true,
      lostWrong: lostSummary?.wrong === true,
      failedCalibration: failResult?.ok === false,
      failedReason: failResult && failResult.ok === false ? failResult.reason : "",
    },
  };
}
