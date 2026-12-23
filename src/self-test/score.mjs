// @ts-check
/**
 * 24-prompt self test scoring. No camera, no percent, no grade.
 * A trial is right or wrong only at the end. Not-scored trials stay out of
 * the denominator. Zero scored trials are "no result", not 0 or 100 percent.
 */

export const GET_READY_MS = 1000;
export const RESPOND_MS = 3000;
export const REST_MS = 1000;

export const SELF_TEST_FORMAT = "browsup-self-test-v1";

export const SELF_TEST_DISCLAIMER =
  "This measures how well BrowsUp read the face you made for each prompt, for one person on one camera. It is not a signing score.";

export const INCOMPLETE_TEXT = "This run is incomplete.";

/** @typedef {"up" | "lowered" | "shake" | "nod" | "neutral"} PromptSignal */

/** @type {PromptSignal[]} */
export const PROMPT_SIGNALS = ["up", "lowered", "shake", "nod", "neutral"];

/** @type {[PromptSignal, number][]} */
const PROMPT_PLAN = [
  ["up", 5],
  ["lowered", 5],
  ["shake", 5],
  ["nod", 5],
  ["neutral", 4],
];

const THRESHOLD_KEYS = [
  "upEnter",
  "upExit",
  "lowRaiseEnter",
  "lowRaiseExit",
  "lowInnerEnter",
  "lowInnerExit",
];

/**
 * @typedef {{ id: string, signal: PromptSignal }} PromptItem
 * @typedef {{
 *   id: string,
 *   prompt: PromptSignal,
 *   detected: PromptSignal | null,
 *   notScored: boolean,
 *   detectionMs: number | null,
 * }} Trial
 */

/**
 * @param {unknown} value
 * @returns {value is PromptSignal}
 */
export function isPromptSignal(value) {
  return value === "up" || value === "lowered" || value === "shake" || value === "nod" || value === "neutral";
}

/**
 * Held face signals. Neutral and unknown are not a detection.
 * @param {unknown} state
 */
export function isHeldSignal(state) {
  return state === "up" || state === "lowered" || state === "shake" || state === "nod";
}

/**
 * First held signal, or neutral when the window has none.
 * @param {unknown} states
 * @returns {PromptSignal}
 */
export function detectedAnswer(states) {
  const list = Array.isArray(states) ? states : [];
  for (const state of list) {
    if (isHeldSignal(state)) return /** @type {PromptSignal} */ (state);
  }
  return "neutral";
}

/**
 * @returns {PromptItem[]}
 */
export function buildPromptList() {
  /** @type {PromptItem[]} */
  const list = [];
  for (const [signal, count] of PROMPT_PLAN) {
    for (let index = 0; index < count; index += 1) {
      list.push({ id: `${signal}-${index + 1}`, signal });
    }
  }
  return list;
}

/**
 * @param {PromptItem[]} prompts
 * @param {() => number} [random]
 * @returns {PromptItem[]}
 */
export function shufflePrompts(prompts, random = Math.random) {
  const next = Array.isArray(prompts) ? prompts.slice() : [];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const draw = typeof random === "function" ? random() : 0;
    const span = Number.isFinite(draw) ? Math.max(0, Math.min(0.999999, draw)) : 0;
    const swap = Math.floor(span * (index + 1));
    const item = next[index];
    next[index] = next[swap];
    next[swap] = item;
  }
  return next;
}

/**
 * @param {number} elapsedMs
 * @returns {{ phase: "ready" | "respond" | "rest" | "done", text: string, leftMs: number } | null}
 */
export function promptCue(elapsedMs) {
  if (typeof elapsedMs !== "number" || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  if (elapsedMs < GET_READY_MS) {
    return { phase: "ready", text: "Get ready", leftMs: GET_READY_MS - elapsedMs };
  }
  const respondEnd = GET_READY_MS + RESPOND_MS;
  if (elapsedMs < respondEnd) {
    return { phase: "respond", text: "Now", leftMs: respondEnd - elapsedMs };
  }
  const doneAt = respondEnd + REST_MS;
  if (elapsedMs < doneAt) {
    return { phase: "rest", text: "Rest", leftMs: doneAt - elapsedMs };
  }
  return { phase: "done", text: "Rest", leftMs: 0 };
}

/**
 * @param {unknown} source
 */
export function selfTestLabel(source) {
  return source === "simulated" ? "SIMULATED SAMPLE" : "";
}

/**
 * @returns {Record<PromptSignal, { prompted: number, scored: number, correct: number, notScored: number }>}
 */
function emptyPer() {
  /** @type {Record<string, { prompted: number, scored: number, correct: number, notScored: number }>} */
  const rows = {};
  for (const name of PROMPT_SIGNALS) {
    rows[name] = { prompted: 0, scored: 0, correct: 0, notScored: 0 };
  }
  return /** @type {ReturnType<typeof emptyPer>} */ (rows);
}

/**
 * @returns {Record<PromptSignal, Record<PromptSignal, number>>}
 */
function emptyConfusion() {
  /** @type {Record<string, Record<string, number>>} */
  const table = {};
  for (const row of PROMPT_SIGNALS) {
    /** @type {Record<string, number>} */
    const cells = {};
    for (const column of PROMPT_SIGNALS) cells[column] = 0;
    table[row] = cells;
  }
  return /** @type {ReturnType<typeof emptyConfusion>} */ (table);
}

/**
 * @param {number[]} values
 * @returns {number | null}
 */
export function medianNumber(values) {
  const list = values
    .filter((value) => typeof value === "number" && Number.isFinite(value))
    .slice()
    .sort((left, right) => left - right);
  if (list.length === 0) return null;
  const mid = Math.floor(list.length / 2);
  if (list.length % 2 === 1) return list[mid];
  return (list[mid - 1] + list[mid]) / 2;
}

/**
 * @param {unknown} value
 * @returns {Trial[]}
 */
export function normalizeTrials(value) {
  if (!Array.isArray(value)) return [];
  /** @type {Trial[]} */
  const trials = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = /** @type {Record<string, unknown>} */ (item);
    if (!isPromptSignal(record.prompt)) continue;
    const notScored = record.notScored === true;
    const detected = isPromptSignal(record.detected) ? record.detected : null;
    const detectionMs =
      typeof record.detectionMs === "number" && Number.isFinite(record.detectionMs) && record.detectionMs >= 0
        ? record.detectionMs
        : null;
    trials.push({
      id: typeof record.id === "string" ? record.id : "",
      prompt: record.prompt,
      detected: notScored ? null : detected,
      notScored,
      detectionMs: notScored ? null : detectionMs,
    });
  }
  return trials;
}

/**
 * @param {unknown} trials
 */
export function scoreTrials(trials) {
  const list = normalizeTrials(trials);
  const perSignal = emptyPer();
  const confusion = emptyConfusion();
  /** @type {number[]} */
  const times = [];
  let correct = 0;
  let scored = 0;
  let notScored = 0;
  for (const trial of list) {
    perSignal[trial.prompt].prompted += 1;
    if (trial.notScored) {
      notScored += 1;
      perSignal[trial.prompt].notScored += 1;
      continue;
    }
    scored += 1;
    perSignal[trial.prompt].scored += 1;
    const detected = trial.detected ?? "neutral";
    confusion[trial.prompt][detected] += 1;
    if (detected === trial.prompt) {
      correct += 1;
      perSignal[trial.prompt].correct += 1;
    }
    if (trial.detectionMs != null) times.push(trial.detectionMs);
  }
  const result = scored === 0 ? "no result" : "scored";
  return {
    prompts: list.length,
    correct,
    scored,
    notScored,
    result,
    incomplete: scored < 24,
    summary: result === "no result" ? "no result" : `${correct} correct out of ${scored} scored`,
    perSignal,
    confusion,
    medianDetectionMs: medianNumber(times),
    detectionMs: times,
  };
}

/**
 * @param {Trial[]} trials
 * @param {boolean} alreadyRepeated
 */
export function canRepeat(trials, alreadyRepeated) {
  if (alreadyRepeated) return false;
  return normalizeTrials(trials).some((trial) => trial.notScored);
}

/**
 * @param {Trial[]} trials
 * @returns {PromptItem[]}
 */
export function repeatQueue(trials) {
  return normalizeTrials(trials)
    .filter((trial) => trial.notScored)
    .map((trial) => ({ id: trial.id, signal: trial.prompt }));
}

/**
 * @param {Trial[]} trials
 * @param {Trial[]} repeats
 * @returns {Trial[]}
 */
export function applyRepeat(trials, repeats) {
  const original = normalizeTrials(trials);
  const queue = normalizeTrials(repeats);
  let index = 0;
  return original.map((trial) => {
    if (!trial.notScored) return trial;
    const next = queue[index];
    index += 1;
    return next ?? trial;
  });
}

/**
 * @param {unknown} value
 * @returns {Record<string, unknown>}
 */
function asObject(value) {
  return value && typeof value === "object" ? /** @type {Record<string, unknown>} */ (value) : {};
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function savedNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * @param {unknown} value
 */
function shortText(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, 80);
}

/**
 * @param {unknown} value
 */
function cleanThresholds(value) {
  const src = asObject(value);
  /** @type {Record<string, number | null>} */
  const thresholds = {};
  for (const key of THRESHOLD_KEYS) thresholds[key] = savedNumber(src[key]);
  return thresholds;
}

/**
 * @param {"camera" | "simulated"} source
 * @param {Record<string, unknown>} src
 * @param {ReturnType<typeof scoreTrials>} scored
 */
function exportBody(source, src, scored) {
  const label = selfTestLabel(source);
  const average = savedNumber(src.averageFps);
  return {
    format: SELF_TEST_FORMAT,
    source,
    label,
    date: shortText(src.date),
    appVersion: shortText(src.appVersion),
    sdkVersion: shortText(src.sdkVersion),
    counts: {
      prompts: scored.prompts,
      correct: scored.correct,
      scored: scored.scored,
      notScored: scored.notScored,
    },
    perSignal: scored.perSignal,
    confusion: scored.confusion,
    timings: {
      medianDetectionMs: scored.medianDetectionMs,
      detectionMs: scored.detectionMs,
    },
    thresholds: cleanThresholds(src.thresholds),
    averageFps: average != null && average >= 0 ? average : null,
    incomplete: scored.incomplete,
    result: scored.result,
    summary: scored.summary,
  };
}

/**
 * @param {unknown} input
 */
function scoreFromExport(input) {
  const src = asObject(input);
  const counts = asObject(src.counts);
  const timings = asObject(src.timings);
  const perIn = asObject(src.perSignal);
  const confusionIn = asObject(src.confusion);
  const perSignal = emptyPer();
  const confusion = emptyConfusion();
  for (const name of PROMPT_SIGNALS) {
    const row = asObject(perIn[name]);
    perSignal[name] = {
      prompted: savedNumber(row.prompted) ?? 0,
      scored: savedNumber(row.scored) ?? 0,
      correct: savedNumber(row.correct) ?? 0,
      notScored: savedNumber(row.notScored) ?? 0,
    };
    const cells = asObject(confusionIn[name]);
    for (const column of PROMPT_SIGNALS) {
      confusion[name][column] = savedNumber(cells[column]) ?? 0;
    }
  }
  const scored = savedNumber(counts.scored) ?? 0;
  const correct = savedNumber(counts.correct) ?? 0;
  const notScored = savedNumber(counts.notScored) ?? 0;
  const prompts = savedNumber(counts.prompts) ?? 0;
  const detectionMs = Array.isArray(timings.detectionMs)
    ? timings.detectionMs.filter((value) => typeof value === "number" && Number.isFinite(value) && value >= 0)
    : [];
  const result = scored === 0 ? "no result" : "scored";
  return {
    prompts,
    correct,
    scored,
    notScored,
    result,
    incomplete: scored < 24,
    summary: result === "no result" ? "no result" : `${correct} correct out of ${scored} scored`,
    perSignal,
    confusion,
    medianDetectionMs: medianNumber(/** @type {number[]} */ (detectionMs)),
    detectionMs: /** @type {number[]} */ (detectionMs),
  };
}

/**
 * Numbers only. Drops landmarks, video, names, and keys.
 * A simulated source is labeled SIMULATED SAMPLE. Anything else is camera.
 * @param {unknown} input
 */
export function toSelfTestExport(input) {
  const src = asObject(input);
  const source = src.source === "simulated" ? "simulated" : "camera";
  const scored = Array.isArray(src.trials) ? scoreTrials(normalizeTrials(src.trials)) : scoreFromExport(src);
  return exportBody(source, src, scored);
}
