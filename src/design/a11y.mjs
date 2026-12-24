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
 * True when no control has the focus: it is on the page itself, on its heading,
 * or on a button that has just become unavailable.
 * @param {{ activeElement: { tagName: string, disabled?: boolean } | null }} page
 */
export function focusIsFree(page) {
  const active = page.activeElement;
  const at = active?.tagName.toUpperCase();
  return at == null || at === "BODY" || at === "H1" || active?.disabled === true;
}

/**
 * True when the control that had the focus was removed, hidden, or disabled, so
 * the keyboard would start again at the top of the page. A click on an empty part
 * of the page also leaves no focus, but that is the person's choice and stays.
 * @param {{ activeElement: unknown, body: unknown }} page
 * @param {{ isConnected: boolean, disabled?: boolean, closest: (selector: string) => unknown } | null} last
 */
export function focusWasLost(page, last) {
  if (!last) return false;
  const active = page.activeElement;
  if (active != null && active !== page.body && active !== last) return false;
  return !last.isConnected || last.disabled === true || last.closest(".hidden, [hidden]") != null;
}

/**
 * How long a spoken line waits, so lines that change quickly are not all read out.
 * The first is said at once. After that only the latest is said, one for each gap.
 * @param {number | null} lastMs when the last line was said
 * @param {number} nowMs
 * @param {number} gapMs
 */
export function announceWait(lastMs, nowMs, gapMs) {
  return lastMs == null ? 0 : Math.max(0, lastMs + gapMs - nowMs);
}
