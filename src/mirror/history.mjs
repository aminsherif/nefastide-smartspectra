// @ts-check
/**
 * In-memory recent sentences for Live mirror. Nothing here is written to disk.
 */

/**
 * @typedef {{
 *   text: string,
 *   amharic: string,
 *   gloss: string,
 *   label: string,
 *   atMs: number,
 *   draft: boolean,
 * }} RecentSentence
 */

/**
 * @param {unknown} ms
 */
function clockLabel(ms) {
  const safe = typeof ms === "number" && Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const total = Math.floor(safe / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Newest first. A repeat of the current sentence is ignored. At most five.
 * @param {readonly RecentSentence[] | null | undefined} history
 * @param {{ text?: unknown, amharic?: unknown, gloss?: unknown, draft?: unknown } | null | undefined} entry
 * @param {unknown} atMs
 * @returns {RecentSentence[]}
 */
export function pushRecentSentence(history, entry, atMs) {
  const list = Array.isArray(history) ? history.slice(0, 5) : [];
  const text = entry && typeof entry.text === "string" ? entry.text.trim() : "";
  if (!text) return list.length === (Array.isArray(history) ? history.length : 0) ? /** @type {RecentSentence[]} */ (history ?? []) : list;
  if (list[0] && list[0].text === text) return /** @type {RecentSentence[]} */ (history);
  const at = typeof atMs === "number" && Number.isFinite(atMs) ? Math.max(0, atMs) : 0;
  return [
    {
      text,
      amharic: entry && typeof entry.amharic === "string" ? entry.amharic : "",
      gloss: entry && typeof entry.gloss === "string" ? entry.gloss : "",
      label: clockLabel(at),
      atMs: at,
      draft: entry?.draft === true,
    },
    ...list,
  ].slice(0, 5);
}
