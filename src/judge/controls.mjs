// @ts-check
/**
 * Keyboard rules for judge mode.
 * Space plays only when focus is not already on a button or link.
 */

/**
 * @param {unknown} tagName
 * @returns {"ignore" | "native" | "play"}
 */
export function spaceAction(tagName) {
  const tag = String(tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return "ignore";
  if (tag === "BUTTON" || tag === "A") return "native";
  return "play";
}

/**
 * Which way an arrow key moves the timeline. The other keys keep what the browser gives them.
 * @param {string} key
 * @returns {-1 | 0 | 1}
 */
export function timelineDirection(key) {
  if (key === "ArrowRight" || key === "ArrowUp") return 1;
  if (key === "ArrowLeft" || key === "ArrowDown") return -1;
  return 0;
}
