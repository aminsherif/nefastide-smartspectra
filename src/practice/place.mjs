// @ts-check
/**
 * Where the learner is in Practice, so a camera restart or a new calibration
 * goes back to the same card and not to the list. Kept in memory only.
 */

/** @template Card */
export function createCardPlace() {
  /** @type {Card | null} */
  let card = null;
  let answered = false;
  return {
    /** A round with this card starts. @param {Card} next */
    begin(next) {
      card = next;
      answered = false;
    },
    /** The round is over and its result is on the screen. */
    finish() {
      if (card !== null) answered = true;
    },
    /** The learner is choosing a card, or reads the summary. */
    leave() {
      card = null;
      answered = false;
    },
    /** A new calibration cleared the result, so the card is signed again. */
    recalibrated() {
      answered = false;
    },
    /**
     * An unfinished round starts again from its countdown. A result stays.
     * @returns {{ card: Card, show: "round" | "result" } | null}
     */
    resume() {
      return card === null ? null : { card, show: answered ? "result" : "round" };
    },
  };
}
