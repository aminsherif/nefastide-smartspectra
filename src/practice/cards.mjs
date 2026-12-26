// @ts-check

/** @typedef {"ASL" | "EthSL"} DeckLanguage */
/** @typedef {"up" | "lowered" | "shake" | "nod"} TargetSignal */
/**
 * @typedef {{
 *   id: string,
 *   language: DeckLanguage,
 *   prompt: string,
 *   meaning: string,
 *   signal: TargetSignal,
 *   instruction: string,
 *   draft: boolean,
 * }} PracticeCard
 */

export const FACE_ONLY_NOTE = "Kindib checks the face only, not the hands.";

export const ASL_NOTE = `${FACE_ONLY_NOTE} No signer has reviewed these cards yet, so trust a teacher or signer first.`;

/** The one label for every Ethiopian Sign Language card, wherever it is shown. */
const REVIEW = "awaiting signer review";
export const DRAFT_BADGE = `Draft — ${REVIEW}`;
/** What is ready and what is not, beside the headline of the public page. */
export const SCOPE_NOTE = "The lines are American Sign Language. No signer has reviewed them yet.";

/**
 * What a screen reader hears when a card starts: which line, and which face.
 * It is short, because the countdown is running. A draft is said in English and
 * called a draft.
 * @param {{ prompt: string, meaning: string, instruction: string, draft: boolean }} card
 */
export function cardStartLine(card) {
  return card.draft ? `Draft card. ${card.meaning} ${card.instruction}` : `${card.prompt} ${card.instruction}`;
}

/**
 * Short grammar label for a practice target. Not a grade.
 * @param {unknown} signal
 */
export function ruleLabel(signal) {
  if (signal === "up") return "Yes/no question: brows up";
  if (signal === "lowered") return "Wh-question: brows lowered";
  if (signal === "shake") return "Negation: head shake";
  if (signal === "nod") return "Affirmation: nod";
  if (signal === "neutral") return "Statement: neutral face";
  return "";
}

/** @type {PracticeCard[]} */
export const PRACTICE_CARDS = [
  {
    id: "asl-want-water",
    language: "ASL",
    prompt: "YOU WANT WATER?",
    meaning: "Do you want water?",
    signal: "up",
    instruction: "Raise your eyebrows and hold.",
    draft: false,
  },
  {
    id: "asl-student",
    language: "ASL",
    prompt: "YOU STUDENT?",
    meaning: "Are you a student?",
    signal: "up",
    instruction: "Raise your eyebrows and hold.",
    draft: false,
  },
  {
    id: "asl-bathroom",
    language: "ASL",
    prompt: "BATHROOM WHERE?",
    meaning: "Where is the bathroom?",
    signal: "lowered",
    instruction: "Frown: pull your eyebrows down and together, and hold.",
    draft: false,
  },
  {
    id: "asl-name",
    language: "ASL",
    prompt: "YOUR NAME WHAT?",
    meaning: "What is your name?",
    signal: "lowered",
    instruction: "Frown: pull your eyebrows down and together, and hold.",
    draft: false,
  },
  {
    id: "asl-understand",
    language: "ASL",
    prompt: "I NOT UNDERSTAND.",
    meaning: "I don't understand.",
    signal: "shake",
    instruction: "Shake your head.",
    draft: false,
  },
  {
    id: "asl-ready",
    language: "ASL",
    prompt: "YES, I READY!",
    meaning: "Yes, I'm ready.",
    signal: "nod",
    instruction: "Nod your head.",
    draft: false,
  },
  {
    id: "eth-coffee",
    language: "EthSL",
    prompt: "ቡና ይፈልጋሉ?",
    meaning: "Do you want coffee?",
    signal: "up",
    instruction: "Raise your eyebrows and hold.",
    draft: true,
  },
  {
    id: "eth-school",
    language: "EthSL",
    prompt: "ዛሬ ትምህርት አለ?",
    meaning: "Is there school today?",
    signal: "up",
    instruction: "Raise your eyebrows and hold.",
    draft: true,
  },
  {
    id: "eth-bathroom",
    language: "EthSL",
    prompt: "መጸዳጃ ቤት የት ነው?",
    meaning: "Where is the bathroom?",
    signal: "lowered",
    instruction: "Frown: pull your eyebrows down and together, and hold.",
    draft: true,
  },
  {
    id: "eth-name",
    language: "EthSL",
    prompt: "ስምዎ ማን ነው?",
    meaning: "What is your name?",
    signal: "lowered",
    instruction: "Frown: pull your eyebrows down and together, and hold.",
    draft: true,
  },
  {
    id: "eth-understand",
    language: "EthSL",
    prompt: "አልገባኝም።",
    meaning: "I don't understand.",
    signal: "shake",
    instruction: "Shake your head.",
    draft: true,
  },
  {
    id: "eth-ready",
    language: "EthSL",
    prompt: "አዎ፣ ዝግጁ ነኝ።",
    meaning: "Yes, I'm ready.",
    signal: "nod",
    instruction: "Nod your head.",
    draft: true,
  },
];

/**
 * @param {DeckLanguage} language
 * @returns {PracticeCard[]}
 */
export function cardsFor(language) {
  return PRACTICE_CARDS.filter((card) => card.language === language);
}
