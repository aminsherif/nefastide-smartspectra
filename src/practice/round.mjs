// @ts-check
/**
 * Practice round timing and the plain-language result.
 * No grade, no percent, no clock, and no face measurement.
 */

export const COUNTDOWN_MS = 3000;
export const SIGN_MS = 4000;

/** @typedef {"up" | "lowered" | "shake" | "nod"} TargetSignal */
/** @typedef {"start" | "drop" | "end"} EventPhase */
/**
 * @typedef {{
 *   name: TargetSignal,
 *   phase: EventPhase,
 *   tMs: number,
 *   startMs: number,
 *   dropMs: number | null,
 *   endMs: number | null,
 * }} RoundEvent
 */
/**
 * @typedef {{
 *   name: TargetSignal,
 *   startMs: number,
 *   dropMs: number | null,
 *   endMs: number | null,
 * }} TimelineMark
 */
/**
 * @typedef {{
 *   kind: "seen" | "late" | "returned" | "wrong" | "none",
 *   text: string,
 *   other: string,
 *   tip: string,
 *   marks: TimelineMark[],
 * }} RoundSummary
 */

const SIGNAL_LEAD = {
  up: "Brows went up",
  lowered: "Brows lowered",
  shake: "Head shake started",
  nod: "Nod started",
};

const SIGNAL_NAME = {
  up: "brows up",
  lowered: "brows lowered",
  shake: "head shake",
  nod: "nod",
};

/**
 * @param {number} ms
 */
function seconds(ms) {
  return (ms / 1000).toFixed(1);
}

/**
 * @param {unknown} value
 * @returns {value is TargetSignal}
 */
function isSignal(value) {
  return value === "up" || value === "lowered" || value === "shake" || value === "nod";
}

/**
 * @param {number} elapsedMs
 * @returns {{ phase: "count" | "sign" | "done", text: string, signNow: boolean, leftMs: number } | null}
 */
export function roundCue(elapsedMs) {
  if (typeof elapsedMs !== "number" || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  const total = COUNTDOWN_MS + SIGN_MS;
  if (elapsedMs < 1000) return { phase: "count", text: "3", signNow: false, leftMs: total - elapsedMs };
  if (elapsedMs < 2000) return { phase: "count", text: "2", signNow: false, leftMs: total - elapsedMs };
  if (elapsedMs < COUNTDOWN_MS) {
    return { phase: "count", text: "1", signNow: false, leftMs: total - elapsedMs };
  }
  if (elapsedMs < total) {
    return { phase: "sign", text: "Sign now", signNow: true, leftMs: total - elapsedMs };
  }
  return { phase: "done", text: "Done", signNow: false, leftMs: 0 };
}

/**
 * @param {RoundEvent[]} events
 * @param {TargetSignal} name
 */
function storyOf(events, name) {
  let sawStart = false;
  /** @type {number | null} */
  let startMs = null;
  /** @type {number | null} */
  let dropMs = null;
  /** @type {number | null} */
  let endMs = null;
  let returned = false;
  for (const event of events) {
    if (!event || event.name !== name) continue;
    if (event.phase === "start") {
      sawStart = true;
      startMs = event.startMs;
      dropMs = null;
      endMs = null;
      returned = false;
    } else if (event.phase === "drop") {
      if (event.dropMs == null) {
        if (dropMs != null) returned = true;
        dropMs = null;
      } else {
        dropMs = event.dropMs;
      }
    } else if (event.phase === "end") {
      endMs = event.endMs;
      if (event.dropMs != null) dropMs = event.dropMs;
    }
  }
  return { sawStart, startMs, dropMs, endMs, returned };
}

/**
 * @param {TargetSignal} name
 * @param {ReturnType<typeof storyOf>} story
 */
function describe(name, story) {
  const lead = SIGNAL_LEAD[name];
  if (story.returned && story.endMs == null) {
    return `${lead} at ${seconds(story.startMs ?? 0)} s, then came back.`;
  }
  /** @type {string[]} */
  const parts = [`${lead} at ${seconds(story.startMs ?? 0)} s`];
  if (story.dropMs != null) parts.push(`dropped at ${seconds(story.dropMs)} s`);
  if (story.endMs != null) parts.push(`ended at ${seconds(story.endMs)} s`);
  return `${parts.join(", ")}.`;
}

/**
 * @param {{ target?: unknown, events?: unknown, signMs?: unknown }} input
 * @returns {RoundSummary}
 */
export function summarizeRound(input) {
  const target = isSignal(input?.target) ? input.target : "up";
  const signMs = typeof input?.signMs === "number" && input.signMs > 0 ? input.signMs : SIGN_MS;
  /** @type {RoundEvent[]} */
  const events = [];
  if (Array.isArray(input?.events)) {
    for (const item of input.events) {
      if (!item || typeof item !== "object") continue;
      const record = /** @type {Record<string, unknown>} */ (item);
      if (!isSignal(record.name)) continue;
      if (record.phase !== "start" && record.phase !== "drop" && record.phase !== "end") continue;
      const tMs = typeof record.tMs === "number" ? record.tMs : 0;
      const startMs = typeof record.startMs === "number" ? record.startMs : tMs;
      events.push({
        name: record.name,
        phase: record.phase,
        tMs,
        startMs,
        dropMs: typeof record.dropMs === "number" ? record.dropMs : null,
        endMs: typeof record.endMs === "number" ? record.endMs : null,
      });
    }
  }
  /** @type {TargetSignal[]} */
  const names = ["up", "lowered", "shake", "nod"];
  const mine = storyOf(events, target);
  const others = names.filter((name) => name !== target && storyOf(events, name).sawStart);
  /** @type {TimelineMark[]} */
  const marks = [];
  for (const name of names) {
    const story = storyOf(events, name);
    if (!story.sawStart || story.startMs == null) continue;
    marks.push({ name, startMs: story.startMs, dropMs: story.dropMs, endMs: story.endMs });
  }
  const other = others.length
    ? `A different signal also showed up: ${others.map((name) => SIGNAL_NAME[name]).join(", ")}.`
    : "";
  if (!mine.sawStart && others.length === 0) {
    return {
      kind: "none",
      text: "No face signal showed up.",
      other: "",
      tip: "Make the face movement a little bigger and hold it.",
      marks,
    };
  }
  if (!mine.sawStart) {
    return {
      kind: "wrong",
      text: `A different signal showed up: ${others.map((name) => SIGNAL_NAME[name]).join(", ")}.`,
      other: "",
      tip: "Use the face movement named on the card.",
      marks,
    };
  }
  const text = describe(target, mine);
  if (mine.returned && mine.endMs == null) {
    return {
      kind: "returned",
      text,
      other,
      tip: "Let the movement finish instead of coming back.",
      marks,
    };
  }
  if ((mine.startMs ?? 0) > signMs / 2) {
    return {
      kind: "late",
      text,
      other,
      tip: "Start the face movement sooner.",
      marks,
    };
  }
  return {
    kind: "seen",
    text,
    other,
    tip: "The face movement showed up. You can try the next card.",
    marks,
  };
}
