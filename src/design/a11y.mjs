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
