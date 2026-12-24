export const FACE_FOUND = "Face found.";

/**
 * The hidden live region must drop a tracking problem when the face returns,
 * and say "Face found." once.
 * @param {string} previous
 * @param {boolean} blocked
 * @param {string} problem
 */
export function trackingLiveLine(previous, blocked, problem) {
  const prior = typeof previous === "string" ? previous : "";
  if (blocked) {
    const text = typeof problem === "string" ? problem.trim() : "";
    if (!text || text === prior) return { text: prior, speak: false };
    return { text, speak: true };
  }
  if (!prior || prior === FACE_FOUND) return { text: prior, speak: false };
  return { text: FACE_FOUND, speak: true };
}

/**
 * True when no control has the focus: it is on the page itself or on its heading.
 * @param {{ activeElement: { tagName: string } | null }} page
 */
export function focusIsFree(page) {
  const at = page.activeElement?.tagName.toUpperCase();
  return at == null || at === "BODY" || at === "H1";
}
