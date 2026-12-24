// @ts-check
/**
 * Play a sample through the real calibration, engine, guard, and round code.
 * Nothing here stores a sentence or a score in advance.
 */

import { CALIBRATION_MS, createFaceEngine } from "../face-engine/engine.mjs";
import {
  LOWERED_SENTENCE,
  NEUTRAL_SENTENCE,
  NOD_SENTENCE,
  SHAKE_SENTENCE,
  UP_SENTENCE,
  calibrationCue,
  meterMarks,
  sentenceFor,
} from "../mirror/sentence.mjs";
import { shapeSignalChart } from "../practice/signal-chart.mjs";
import { COUNTDOWN_MS, SIGN_MS, roundCue, summarizeRound } from "../practice/round.mjs";
import {
  createGuardState,
  freshCardScore,
  landmarksUsable,
  noteTrackingBlock,
  practiceOutcome,
  stepGuard,
} from "../tracking/guard.mjs";
import { RESULT_HOLD_MS, loadSample, pointsFromTriples, sampleLabel } from "./sample.mjs";

/** @type {Record<string, string>} */
const SENTENCE_WHY = {
  [NEUTRAL_SENTENCE]: "The face is neutral, so this is a statement.",
  [UP_SENTENCE]: "Eyebrows are up, so this is a yes or no question.",
  [LOWERED_SENTENCE]: "Eyebrows are lowered, so this is a wh-question.",
  [SHAKE_SENTENCE]: "The head is shaking, so this is a negative.",
  [NOD_SENTENCE]: "The head is nodding, so this is a yes.",
};

/**
 * @typedef {{
 *   tMs: number,
 *   sectionId: string,
 *   line: string,
 *   hero: string,
 *   why: string,
 *   prompt: string,
 *   holding: boolean,
 *   points: ({ x: number, y: number } | null)[],
 *   chart: ReturnType<typeof shapeSignalChart> | null,
 *   meters: { up: number, lowered: number, shake: number, nod: number },
 * }} JudgeView
 */

/**
 * @param {string | null | undefined} sentence
 */
export function whyForSentence(sentence) {
  if (!sentence) return "";
  return SENTENCE_WHY[sentence] ?? "";
}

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
 * How long a file's calibration lasts. A file saved when it took 10 seconds
 * still plays through its own three poses.
 * @param {Record<string, unknown> | null | undefined} section
 */
function calibrationSpan(section) {
  const length = Number(section?.endMs) - Number(section?.startMs) - RESULT_HOLD_MS;
  return Math.max(CALIBRATION_MS, length || 0);
}

/**
 * The same moment, on the clock of calibrationCue.
 * @param {Record<string, unknown> | null | undefined} section
 * @param {number} elapsed
 */
function calibrationAt(section, elapsed) {
  const span = calibrationSpan(section);
  return (Math.max(0, Math.min(elapsed, span)) * CALIBRATION_MS) / span;
}

/**
 * @param {unknown} value
 */
function textOf(value) {
  return typeof value === "string" ? value : "";
}

/**
 * Last frame whose time is still at or before `timeMs`.
 * Playback uses this so 30 fps and 20 fps both follow the clock.
 * @param {readonly number[]} times
 * @param {number} timeMs
 */
export function frameIndexAtTime(times, timeMs) {
  const count = Array.isArray(times) ? times.length : 0;
  if (count === 0) return 0;
  const time = typeof timeMs === "number" && Number.isFinite(timeMs) ? timeMs : 0;
  const first = times[0] ?? 0;
  if (time <= first) return 0;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if ((times[mid] ?? Infinity) <= time) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * One arrow key on the timeline: a second, which is what its clock counts.
 * Where the frames are further apart than that, it is the next frame, so a press always moves.
 * @param {readonly number[]} times
 * @param {number} index
 * @param {-1 | 1} direction
 */
export function stepTimeline(times, index, direction) {
  const next = nearestFrameIndex(times, (times[index] ?? 0) + direction * 1000);
  if (direction > 0 ? next > index : next < index) return next;
  return Math.max(0, Math.min(times.length - 1, index + direction));
}

/** @type {readonly [0.5, 1, 2]} */
export const PLAYBACK_SPEEDS = [0.5, 1, 2];

/**
 * Elapsed wall time, scaled by the playback rate. Unknown rates stay at 1×.
 * @param {unknown} elapsedMs
 * @param {unknown} speed
 */
export function scaledPlaybackMs(elapsedMs, speed) {
  const rate = speed === 0.5 || speed === 1 || speed === 2 ? speed : 1;
  const elapsed = typeof elapsedMs === "number" && Number.isFinite(elapsedMs) ? elapsedMs : 0;
  return Math.max(0, elapsed) * rate;
}

/**
 * @param {unknown} speed
 * @param {unknown} direction -1 slower, anything else faster
 */
export function stepPlaybackSpeed(speed, direction) {
  const index = PLAYBACK_SPEEDS.indexOf(/** @type {0.5 | 1 | 2} */ (speed));
  const at = index >= 0 ? index : 1;
  const delta = direction === -1 ? -1 : 1;
  return PLAYBACK_SPEEDS[Math.min(PLAYBACK_SPEEDS.length - 1, Math.max(0, at + delta))] ?? 1;
}

/**
 * Frame closest to `timeMs`. A tie stays on the earlier frame.
 * @param {readonly number[]} times
 * @param {number} timeMs
 */
export function nearestFrameIndex(times, timeMs) {
  const count = Array.isArray(times) ? times.length : 0;
  if (count === 0) return 0;
  const at = frameIndexAtTime(times, timeMs);
  const next = Math.min(count - 1, at + 1);
  if (next === at) return at;
  const time = typeof timeMs === "number" && Number.isFinite(timeMs) ? timeMs : 0;
  const left = times[at] ?? 0;
  const right = times[next] ?? left;
  return time - left <= right - time ? at : next;
}

/**
 * @param {unknown} sample
 */
export function runSample(sample) {
  const loaded = loadSample(sample);
  if (!loaded.ok) {
    return { ok: false, reason: loaded.reason, views: /** @type {JudgeView[]} */ ([]), findings: null, label: "", durationMs: 0 };
  }
  const data = loaded.sample;
  const sections = /** @type {Record<string, unknown>[]} */ (data.sections);
  const frames = /** @type {Record<string, unknown>[]} */ (data.frames);
  const engine = createFaceEngine();
  if (data.profile) engine.loadProfile(data.profile);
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
  let failDone = false;
  const marks = meterMarks();
  const zeroMeters = { up: 0, lowered: 0, shake: 0, nod: 0 };
  /** @type {typeof zeroMeters} */
  let liveMeters = { ...zeroMeters };
  /** @type {JudgeView[]} */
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
    const prompt = textOf(section?.prompt);
    const instruction = textOf(section?.instruction);
    let line = textOf(section?.title);
    let hero = line;
    let why = "";
    let holding = false;
    /** @type {ReturnType<typeof shapeSignalChart> | null} */
    let chart = null;

    if (kind === "calibration") {
      const start = /** @type {number} */ (section?.startMs);
      const elapsed = tMs - start;
      const cue = calibrationCue(calibrationAt(section, elapsed));
      if (!calDone && cue && elapsed <= calibrationSpan(section)) {
        engine.calibrate(engineFrame, cue.phase);
        line = cue.text;
      }
      if (!calDone && elapsed >= calibrationSpan(section)) {
        calResult = engine.finishCalibration();
        calDone = true;
      }
      if (calDone) {
        holding = true;
        line = calResult?.ok ? "Calibration finished." : calResult?.reason || "Try again.";
        why = calResult?.ok
          ? "Your threshold is set from this face."
          : "The engine refused this calibration.";
        if (calResult?.ok) {
          const output = engine.push(engineFrame);
          liveMeters = { ...output.meters };
        }
      } else {
        why = "Kindib learns your own brow range here.";
      }
      hero = line;
    } else if (kind === "mirror") {
      const output = engine.push(engineFrame);
      liveMeters = { ...output.meters };
      const spoken = sentenceFor(output.state, tMs, held);
      held = spoken.held;
      if (spoken.sentence) sentences.add(spoken.sentence);
      line = spoken.text;
      hero = spoken.text;
      const hasPoints = points.some(Boolean);
      const calibrated = engine.getProfile() != null;
      why =
        whyForSentence(spoken.sentence) ||
        (hasPoints && !calibrated
          ? "This file has no calibration profile, so sentences are not scored."
          : "The points are missing, so there is no sentence.");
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
      const elapsed = tMs - start;
      const cue = roundCue(elapsed);
      const signal =
        section?.signal === "lowered" || section?.signal === "shake" || section?.signal === "nod"
          ? section.signal
          : "up";
      const signNow = elapsed >= COUNTDOWN_MS && elapsed < COUNTDOWN_MS + SIGN_MS;
      if (elapsed >= COUNTDOWN_MS && practiceOrigin == null) {
        engine.reset();
        practiceOrigin = tMs;
      }
      /** @type {string} */
      let status = cue?.text || line;
      if (signNow) {
        const stepped = stepGuard(guard, {
          tMs,
          usable: landmarksUsable(points, frame?.reset === true),
          code: null,
        });
        guard = stepped.state;
        if (stepped.status === "blocked") {
          practiceScore = noteTrackingBlock(practiceScore, stepped.reason);
          status = stepped.reason;
        } else {
          const output = engine.push(engineFrame);
          liveMeters = { ...output.meters };
          const origin = practiceOrigin ?? tMs;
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
          status = cue?.phase === "sign" ? "Sign now" : status;
        }
      }
      if (practiceOrigin != null) {
        const story = summarizeRound({ target: signal, events: practiceEvents, signMs: SIGN_MS });
        const mark = story.marks.find((item) => item.name === signal) ?? null;
        chart = shapeSignalChart({
          signal,
          samples: practiceMeters,
          threshold: marks[signal],
          marks: mark,
          returned: story.kind === "returned",
        });
      }
      if (elapsed >= COUNTDOWN_MS + SIGN_MS && practiceOrigin != null) {
        holding = true;
        const outcome = practiceOutcome(practiceScore);
        if (outcome.counted === "not scored") {
          lostSummary = outcome;
          status = `Not scored. ${outcome.reason}`;
        } else {
          practiceSummary = summarizeRound({ target: signal, events: practiceEvents, signMs: SIGN_MS });
          status = practiceSummary.text;
        }
      } else if (cue?.phase === "count") {
        status = instruction ? `${cue.text}. ${instruction}` : cue.text;
      } else if (cue?.phase === "sign" && status === "Sign now" && instruction) {
        status = `Sign now. ${instruction}`;
      }
      line = status;
      hero = prompt || line;
      why = status;
    } else if (kind === "calibration-fail") {
      const start = /** @type {number} */ (section?.startMs);
      const elapsed = tMs - start;
      const cue = calibrationCue(calibrationAt(section, elapsed));
      if (!failDone && cue && elapsed <= calibrationSpan(section)) {
        failedEngine.calibrate(engineFrame, cue.phase);
        line = cue.text;
        why = "The face keeps moving, but not enough to separate the poses.";
      }
      if (!failDone && elapsed >= calibrationSpan(section)) {
        failResult = failedEngine.finishCalibration();
        failedEngine = createFaceEngine();
        failDone = true;
      }
      if (failDone) {
        holding = true;
        line = failResult?.ok ? "Calibration finished." : failResult?.reason || "Try again.";
        why = "This is the engine's own reason.";
      }
      hero = line;
    }

    views.push({
      tMs,
      sectionId,
      line,
      hero,
      why,
      prompt,
      holding,
      points,
      chart,
      meters: { ...liveMeters },
    });
  }

  const lastSection = sections.at(-1);
  const durationMs =
    lastSection && typeof lastSection.endMs === "number" ? lastSection.endMs : 0;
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
