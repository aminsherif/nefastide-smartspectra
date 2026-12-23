// @ts-check
/**
 * Practice counts for this screen session. Not stored on disk.
 */

/** @typedef {"seen" | "unseen" | "not-scored"} CardStatus */
/** @typedef {Record<string, CardStatus>} SessionResults */

/**
 * Latest result for a card replaces an earlier try.
 * @param {SessionResults | null | undefined} results
 * @param {unknown} id
 * @param {unknown} status
 * @returns {SessionResults}
 */
export function noteResult(results, id, status) {
  const next = results && typeof results === "object" ? { ...results } : {};
  if (typeof id !== "string" || !id) return next;
  if (status !== "seen" && status !== "unseen" && status !== "not-scored") return next;
  next[id] = status;
  return next;
}

/**
 * @param {SessionResults | null | undefined} results
 */
export function sessionCounts(results) {
  const ids = results && typeof results === "object" ? Object.keys(results) : [];
  let seen = 0;
  let notScored = 0;
  for (const id of ids) {
    if (results?.[id] === "seen") seen += 1;
    else if (results?.[id] === "not-scored") notScored += 1;
  }
  return { tried: ids.length, seen, notScored };
}

/**
 * @param {SessionResults | null | undefined} results
 */
export function sessionLine(results) {
  const counts = sessionCounts(results);
  return `This session: ${counts.tried} cards tried, ${counts.seen} seen, ${counts.notScored} not scored.`;
}

/**
 * Cards that were not seen, or were not scored, in deck order.
 * @param {SessionResults | null | undefined} results
 * @param {readonly string[] | null | undefined} order
 */
export function missedCardIds(results, order) {
  const list = Array.isArray(order) ? order : [];
  return list.filter((id) => results?.[id] === "unseen" || results?.[id] === "not-scored");
}

/**
 * A seen target is the named signal, including a late or returned one.
 * Neutral is seen only when no brow or head signal started.
 * @param {unknown} kind
 * @param {boolean | null} [neutralHeld]
 * @returns {CardStatus}
 */
export function resultStatus(kind, neutralHeld) {
  if (neutralHeld === true) return "seen";
  if (neutralHeld === false) return "unseen";
  if (kind === "seen" || kind === "late" || kind === "returned") return "seen";
  return "unseen";
}
