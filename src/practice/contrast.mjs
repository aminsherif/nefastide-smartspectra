// @ts-check
/**
 * One idea walked through the face signals, in order.
 * Neutral is scored only when no brow or head signal starts.
 */

import {
  LOWERED_SENTENCE,
  NEUTRAL_SENTENCE,
  NOD_SENTENCE,
  SHAKE_SENTENCE,
  UP_SENTENCE,
} from "../mirror/sentence.mjs";
import { cardsFor } from "./cards.mjs";

/**
 * @typedef {"up" | "lowered" | "shake" | "nod" | "neutral"} ContrastSignal
 * @typedef {{
 *   id: string,
 *   language: "ASL" | "EthSL",
 *   prompt: string,
 *   meaning: string,
 *   signal: ContrastSignal,
 *   instruction: string,
 *   draft: boolean,
 * }} ContrastCard
 */

/**
 * @param {unknown} language
 * @returns {ContrastCard[]}
 */
export function contrastDrill(language) {
  if (language === "EthSL") return ethContrast();
  return aslContrast();
}

/** @returns {ContrastCard[]} */
function aslContrast() {
  return [
    step("asl-contrast-neutral", "ASL", NEUTRAL_SENTENCE, "A neutral face is a statement.", "neutral", "Hold a neutral face.", false),
    step("asl-contrast-up", "ASL", UP_SENTENCE, "Yes/no question.", "up", "Raise your eyebrows and hold.", false),
    step("asl-contrast-lowered", "ASL", LOWERED_SENTENCE, "Wh-question.", "lowered", "Frown: pull your eyebrows down and together, and hold.", false),
    step("asl-contrast-shake", "ASL", SHAKE_SENTENCE, "Negation.", "shake", "Shake your head.", false),
    step("asl-contrast-nod", "ASL", NOD_SENTENCE, "Affirmation.", "nod", "Nod your head.", false),
  ];
}

/** @returns {ContrastCard[]} */
function ethContrast() {
  const cards = cardsFor("EthSL");
  const coffee = cards.find((card) => card.id === "eth-coffee");
  const name = cards.find((card) => card.id === "eth-name");
  const understand = cards.find((card) => card.id === "eth-understand");
  const ready = cards.find((card) => card.id === "eth-ready");
  return [
    step(
      "eth-contrast-neutral",
      "EthSL",
      "Neutral face: statement.",
      "A neutral face is a statement.",
      "neutral",
      "Hold a neutral face.",
      true,
    ),
    fromCard(coffee, "Raise your eyebrows and hold."),
    fromCard(name, "Frown: pull your eyebrows down and together, and hold."),
    fromCard(understand, "Shake your head."),
    fromCard(ready, "Nod your head."),
  ];
}

/**
 * @param {import("./cards.mjs").PracticeCard | undefined} card
 * @param {string} instruction
 * @returns {ContrastCard}
 */
function fromCard(card, instruction) {
  return step(
    card?.id ?? "missing",
    "EthSL",
    card?.prompt ?? "",
    card?.meaning ?? "",
    card?.signal ?? "up",
    instruction,
    true,
  );
}

/**
 * @param {string} id
 * @param {"ASL" | "EthSL"} language
 * @param {string} prompt
 * @param {string} meaning
 * @param {ContrastSignal} signal
 * @param {string} instruction
 * @param {boolean} draft
 * @returns {ContrastCard}
 */
function step(id, language, prompt, meaning, signal, instruction, draft) {
  return { id, language, prompt, meaning, signal, instruction, draft };
}
