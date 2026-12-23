// @ts-check
/**
 * Sentence and calibration prompts for the live mirror.
 * The face engine decides the state. This file only maps it.
 */

import { CALIBRATION_MS, ENTER_FRAC, METER_SPAN, MIN_REVERSAL } from "../face-engine/engine.mjs";

export const NEUTRAL_SENTENCE = "YOU LIKE COFFEE.";
export const UP_SENTENCE = "YOU LIKE COFFEE?";
export const LOWERED_SENTENCE = "WHAT COFFEE YOU LIKE?";
export const SHAKE_SENTENCE = "YOU NOT LIKE COFFEE.";
export const NOD_SENTENCE = "YES, YOU LIKE COFFEE!";
export const LOOKING_TEXT = "Looking for your face";
export const LINGER_MS = 1000;
export const ANNOUNCE_GAP_MS = 1000;

/** Face movement beside the sentence it changes. Notes are meanings, not scores. */
export const GRAMMAR_CONTRAST = [
  { signal: "neutral", face: "Neutral", sentence: NEUTRAL_SENTENCE, meaning: "" },
  { signal: "up", face: "Brows up", sentence: UP_SENTENCE, meaning: "yes/no question" },
  { signal: "lowered", face: "Brows lowered", sentence: LOWERED_SENTENCE, meaning: "wh-question" },
  { signal: "shake", face: "Head shake", sentence: SHAKE_SENTENCE, meaning: "negation" },
  { signal: "nod", face: "Nod", sentence: NOD_SENTENCE, meaning: "affirmation" },
];

/**
 * @param {unknown} sentence
 * @returns {string}
 */
export function grammarSignalForSentence(sentence) {
  if (typeof sentence !== "string") return "";
  const row = GRAMMAR_CONTRAST.find((item) => item.sentence === sentence);
  return row ? row.signal : "";
}

/** Marks on the 0 to 1 meters. Brow marks sit on each person's own range. */
export function meterMarks() {
  return {
    up: ENTER_FRAC,
    lowered: ENTER_FRAC,
    shake: MIN_REVERSAL / METER_SPAN,
    nod: MIN_REVERSAL / METER_SPAN,
  };
}

/**
 * @param {number} elapsedMs
 * @returns {{ phase: "neutral" | "up" | "lowered", text: string, leftMs: number } | null}
 */
export function calibrationCue(elapsedMs) {
  if (typeof elapsedMs !== "number" || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  if (elapsedMs > CALIBRATION_MS) return null;
  const third = CALIBRATION_MS / 3;
  const leftMs = Math.max(0, CALIBRATION_MS - elapsedMs);
  if (elapsedMs < third) {
    return {
      phase: "neutral",
      text: "Neutral face. Look straight ahead and hold still.",
      leftMs,
    };
  }
  if (elapsedMs < third * 2) {
    return { phase: "up", text: "Raise your eyebrows and hold.", leftMs };
  }
  return { phase: "lowered", text: "Lower your eyebrows and hold.", leftMs };
}

/**
 * @typedef {{ sentence: string, untilMs: number }} Linger
 * @typedef {{ text: string, sentence: string | null, held: Linger | null }} Spoken
 */

/**
 * @param {unknown} state
 * @param {number} tMs
 * @param {Linger | null | undefined} held
 * @returns {Spoken}
 */
export function sentenceFor(state, tMs, held) {
  if (state === "unknown" || state == null || state === "") {
    return { text: LOOKING_TEXT, sentence: null, held: null };
  }
  if (state === "shake" || state === "nod") {
    const sentence = state === "shake" ? SHAKE_SENTENCE : NOD_SENTENCE;
    return { text: sentence, sentence, held: { sentence, untilMs: tMs + LINGER_MS } };
  }
  if (held && Number.isFinite(held.untilMs) && Number.isFinite(tMs) && tMs < held.untilMs) {
    return { text: held.sentence, sentence: held.sentence, held };
  }
  const sentence =
    state === "up" ? UP_SENTENCE : state === "lowered" ? LOWERED_SENTENCE : NEUTRAL_SENTENCE;
  return { text: sentence, sentence, held: null };
}

/**
 * Screen readers hear a change about once a second, not on every frame.
 * @param {{ text: string, atMs: number } | null | undefined} previous
 * @param {string} text
 * @param {number} tMs
 */
export function announceLine(previous, text, tMs) {
  if (!previous) return { text, atMs: tMs, speak: true };
  if (text === previous.text) return { text: previous.text, atMs: previous.atMs, speak: false };
  if (!(tMs - previous.atMs >= ANNOUNCE_GAP_MS)) {
    return { text: previous.text, atMs: previous.atMs, speak: false };
  }
  return { text, atMs: tMs, speak: true };
}

/**
 * A failed calibration shows the engine's reason and asks for another try.
 * It never reports success when the engine refused.
 * @param {{ ok?: unknown, reason?: unknown } | null | undefined} result
 */
export function mirrorAfterCalibration(result) {
  if (result && result.ok === true) {
    return { mode: "live", calibrated: true, message: "" };
  }
  const reason =
    result && typeof result.reason === "string" && result.reason.trim()
      ? result.reason.trim()
      : "Calibration did not finish. Try again.";
  return { mode: "retry", calibrated: false, message: reason };
}
