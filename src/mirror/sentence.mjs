// @ts-check
/**
 * Sentence and calibration prompts for the live mirror.
 * The face engine decides the state. This file only maps it.
 */

import { CALIBRATION_MS, ENTER_FRAC, METER_SPAN, MIN_REVERSAL } from "../face-engine/engine.mjs";
import { cardsFor } from "../practice/cards.mjs";

export const NEUTRAL_SENTENCE = "YOU LIKE COFFEE.";
export const UP_SENTENCE = "YOU LIKE COFFEE?";
export const LOWERED_SENTENCE = "WHAT COFFEE YOU LIKE?";
export const SHAKE_SENTENCE = "YOU NOT LIKE COFFEE.";
export const NOD_SENTENCE = "YES, YOU LIKE COFFEE!";
export const LOOKING_TEXT = "Looking for your face";
const LINGER_MS = 1000;
const ANNOUNCE_GAP_MS = 1000;
export const ETHSL_NEUTRAL = "Neutral face: statement.";

const ETH_UP = cardsFor("EthSL").find((card) => card.id === "eth-coffee");
const ETH_LOWERED = cardsFor("EthSL").find((card) => card.id === "eth-name");
const ETH_SHAKE = cardsFor("EthSL").find((card) => card.id === "eth-understand");
const ETH_NOD = cardsFor("EthSL").find((card) => card.id === "eth-ready");

/**
 * @param {"neutral" | "up" | "lowered" | "shake" | "nod"} state
 * @param {"ASL" | "EthSL"} language
 */
function lineFor(state, language) {
  if (language === "EthSL") {
    const card =
      state === "up" ? ETH_UP : state === "lowered" ? ETH_LOWERED : state === "shake" ? ETH_SHAKE : state === "nod" ? ETH_NOD : null;
    if (!card) {
      return { text: ETHSL_NEUTRAL, sentence: ETHSL_NEUTRAL, amharic: "", gloss: "", draft: true };
    }
    return {
      text: `${card.prompt} ${card.meaning}`,
      sentence: card.prompt,
      amharic: card.prompt,
      gloss: card.meaning,
      draft: true,
    };
  }
  const sentence =
    state === "up"
      ? UP_SENTENCE
      : state === "lowered"
        ? LOWERED_SENTENCE
        : state === "shake"
          ? SHAKE_SENTENCE
          : state === "nod"
            ? NOD_SENTENCE
            : NEUTRAL_SENTENCE;
  return { text: sentence, sentence, amharic: "", gloss: "", draft: false };
}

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

/**
 * The sentence for a screen reader. Two of them differ only in a question mark,
 * which many screen readers skip, so the face and its meaning are said first.
 * @param {string} text
 */
export function spokenSentence(text) {
  const row = GRAMMAR_CONTRAST.find((item) => item.sentence === text);
  if (!row) return text;
  return `${row.face}, ${row.meaning || "statement"}. ${text}`;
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
 * The face a calibration prompt asks for, so a drawing can show it.
 * @param {string} prompt
 * @returns {"neutral" | "up" | "lowered"}
 */
export function poseForPrompt(prompt) {
  if (/^raise/i.test(prompt)) return "up";
  return /^frown/i.test(prompt) ? "lowered" : "neutral";
}

/**
 * @param {number} elapsedMs
 * @param {number} [lengthMs] of the whole calibration. Three Cups stops after two of the three faces.
 * @returns {{ phase: "neutral" | "up" | "lowered", text: string, leftMs: number } | null}
 */
export function calibrationCue(elapsedMs, lengthMs = CALIBRATION_MS) {
  if (typeof elapsedMs !== "number" || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  if (elapsedMs > lengthMs) return null;
  const third = CALIBRATION_MS / 3;
  const leftMs = Math.max(0, lengthMs - elapsedMs);
  if (elapsedMs < third) {
    return {
      phase: "neutral",
      text: "Neutral face. Look straight ahead and hold still.",
      leftMs,
    };
  }
  if (elapsedMs < third * 2 || lengthMs <= third * 2) {
    return { phase: "up", text: "Raise your eyebrows and hold.", leftMs };
  }
  return { phase: "lowered", text: "Frown: pull your eyebrows down and together, eyes open, and hold.", leftMs };
}

/**
 * @typedef {{
 *   sentence: string,
 *   untilMs: number,
 *   text?: string,
 *   amharic?: string,
 *   gloss?: string,
 *   draft?: boolean,
 * }} Linger
 * @typedef {{
 *   text: string,
 *   sentence: string | null,
 *   held: Linger | null,
 *   amharic: string,
 *   gloss: string,
 *   draft: boolean,
 * }} Spoken
 */

/**
 * @param {unknown} state
 * @param {number} tMs
 * @param {Linger | null | undefined} held
 * @param {unknown} [language]
 * @returns {Spoken}
 */
export function sentenceFor(state, tMs, held, language) {
  const lang = language === "EthSL" ? "EthSL" : "ASL";
  if (state === "unknown" || state == null || state === "") {
    return { text: LOOKING_TEXT, sentence: null, held: null, amharic: "", gloss: "", draft: false };
  }
  if (state === "shake" || state === "nod") {
    const line = lineFor(state, lang);
    return {
      ...line,
      held: {
        sentence: line.sentence,
        untilMs: tMs + LINGER_MS,
        text: line.text,
        amharic: line.amharic,
        gloss: line.gloss,
        draft: line.draft,
      },
    };
  }
  if (held && Number.isFinite(held.untilMs) && Number.isFinite(tMs) && tMs < held.untilMs) {
    return {
      text: typeof held.text === "string" ? held.text : held.sentence,
      sentence: held.sentence,
      held,
      amharic: typeof held.amharic === "string" ? held.amharic : "",
      gloss: typeof held.gloss === "string" ? held.gloss : "",
      draft: held.draft === true,
    };
  }
  const face = state === "up" || state === "lowered" ? state : "neutral";
  return { ...lineFor(face, lang), held: null };
}

/**
 * Brow marks as a percent of this face's own range. No health wording.
 * @param {unknown} profile
 */
export function calibrationSummary(profile) {
  const base = "Calibrated to your face.";
  const body = profile && typeof profile === "object" ? /** @type {Record<string, unknown>} */ (profile) : null;
  const medians =
    body?.medians && typeof body.medians === "object"
      ? /** @type {Record<string, unknown>} */ (body.medians)
      : null;
  const thresholds =
    body?.thresholds && typeof body.thresholds === "object"
      ? /** @type {Record<string, unknown>} */ (body.thresholds)
      : null;
  const raise = rangeFraction(medians?.neutralRaise, medians?.upRaise, thresholds?.upEnter);
  const lowered = rangeFraction(medians?.neutralRaise, medians?.loweredRaise, thresholds?.lowRaiseEnter);
  if (raise == null || lowered == null) return base;
  return `${base} Your marks sit at ${Math.round(raise * 100)}% of your brow raise and ${Math.round(lowered * 100)}% of your brow lowering.`;
}

/**
 * @param {unknown} neutral
 * @param {unknown} pose
 * @param {unknown} threshold
 */
function rangeFraction(neutral, pose, threshold) {
  if (
    typeof neutral !== "number" ||
    typeof pose !== "number" ||
    typeof threshold !== "number" ||
    !Number.isFinite(neutral) ||
    !Number.isFinite(pose) ||
    !Number.isFinite(threshold)
  ) {
    return null;
  }
  const span = pose - neutral;
  if (span === 0) return null;
  const fraction = (threshold - neutral) / span;
  if (!Number.isFinite(fraction)) return null;
  return Math.min(1, Math.max(0, fraction));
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
