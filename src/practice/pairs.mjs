// @ts-check
/**
 * Two faces side by side, and what each one makes of the line.
 *
 * Only some lines are a true pair, where every sign stays the same and the
 * face alone changes the meaning. The others also use a sign such as WHERE or
 * NOT, and `change` says so. Ethiopian Sign Language cards get one face and no
 * comparison: nobody has checked what a neutral face would mean there.
 */

import { GRAMMAR_CONTRAST, NEUTRAL_SENTENCE } from "../mirror/sentence.mjs";

/** @typedef {"neutral" | "up" | "lowered" | "shake" | "nod"} Face */
/** @typedef {{ face: Face, line: string, meaning: string }} PairSide */
/** @typedef {{ sides: PairSide[], sameSigns: boolean, change: string }} FacePairData */

/** @type {Record<Face, string>} */
const COFFEE_MEANING = {
  neutral: "You like coffee.",
  up: "Do you like coffee?",
  lowered: "What coffee do you like?",
  shake: "You don't like coffee.",
  nod: "Yes, you like coffee!",
};

/** @type {Record<Face, string>} */
const COFFEE_CHANGE = {
  neutral: "Same signs. Only the brows change.",
  up: "Same signs. Only the brows change.",
  lowered: "The brows go down, and the sign WHAT is added.",
  shake: "The head shakes, and the sign NOT is added.",
  nod: "The head nods, and the sign YES is added.",
};

/** What a card's own signs say with a neutral face, where that is known. @type {Record<string, string>} */
const NEUTRAL_MEANING = {
  "asl-want-water": "You want water.",
  "asl-student": "You are a student.",
  "asl-bathroom": "Bathroom. Where.",
  "asl-name": "Your name. What.",
};

/** @type {Record<string, string>} */
const CARD_CHANGE = {
  "asl-want-water": "Same signs. Only the brows change.",
  "asl-student": "Same signs. Only the brows change.",
  "asl-bathroom": "Same signs. Lowered brows go with WHERE to ask.",
  "asl-name": "Same signs. Lowered brows go with WHAT to ask.",
  "asl-understand": "The head shake goes with the sign NOT.",
  "asl-ready": "The nod goes with the sign YES.",
};

/**
 * The mirror's coffee line with a neutral face, beside the same idea with another face.
 * @param {Face} face
 * @returns {FacePairData}
 */
export function coffeePair(face) {
  const other = face === "neutral" ? "up" : face;
  const line = GRAMMAR_CONTRAST.find((row) => row.signal === other)?.sentence ?? "";
  const sameSigns = other === "up";
  return {
    sides: [
      { face: "neutral", line: sameSigns ? "" : NEUTRAL_SENTENCE, meaning: COFFEE_MEANING.neutral },
      { face: other, line: sameSigns ? "" : line, meaning: COFFEE_MEANING[other] },
    ],
    sameSigns,
    change: COFFEE_CHANGE[face],
  };
}

/**
 * @param {{ id: string, language: "ASL" | "EthSL", signal: Face, meaning: string }} card
 * @returns {FacePairData}
 */
export function facePair(card) {
  if (card.language === "ASL" && card.id.startsWith("asl-contrast-")) return coffeePair(card.signal);
  /** @type {PairSide} */
  const own = { face: card.signal, line: "", meaning: card.meaning };
  if (card.language !== "ASL") return { sides: [own], sameSigns: false, change: "" };
  const neutral = NEUTRAL_MEANING[card.id];
  const change = CARD_CHANGE[card.id] ?? "";
  if (!neutral) return { sides: [own], sameSigns: false, change };
  return { sides: [{ face: "neutral", line: "", meaning: neutral }, own], sameSigns: true, change };
}

/**
 * The face to point at after a round. A different signal, or a round that was
 * not scored, points at nothing.
 * @param {Face} target
 * @param {unknown} kind
 * @param {boolean} notScored
 * @returns {Face | null}
 */
export function sawFace(target, kind, notScored) {
  if (notScored || kind === "wrong") return null;
  if (kind === "none") return "neutral";
  if (kind === "seen" || kind === "late" || kind === "returned") return target;
  return null;
}
