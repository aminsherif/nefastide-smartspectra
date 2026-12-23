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
