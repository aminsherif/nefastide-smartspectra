// @ts-check
/**
 * Two choices for comfort: one-key shortcuts, and less movement. Shortcuts are
 * on until someone turns them off. Movement follows the system, and the switch
 * can only make it calmer.
 */

/** @typedef {{ shortcutsOn: boolean, calmMotion: boolean }} Comfort */

/**
 * @param {Record<string, unknown>} record what was stored
 * @returns {Comfort}
 */
export function comfortFrom(record) {
  return { shortcutsOn: record.shortcutsOn !== false, calmMotion: record.calmMotion === true };
}

/**
 * True when a key press may work as a shortcut of the page. Held keys and
 * presses with Ctrl, Alt, or Cmd belong to the browser or the system. Esc, Tab,
 * and Enter or Space on a button are not shortcuts, so they are never asked here.
 * @param {boolean} shortcutsOn
 * @param {{ metaKey?: boolean, ctrlKey?: boolean, altKey?: boolean }} event
 */
export function mayShortcut(shortcutsOn, event) {
  return shortcutsOn && !event.metaKey && !event.ctrlKey && !event.altKey;
}

/**
 * @param {boolean} calmMotion the switch
 * @param {boolean} systemCalm prefers-reduced-motion
 */
export function motionIsCalm(calmMotion, systemCalm) {
  return calmMotion || systemCalm;
}

/**
 * Puts the switch on the page for the stylesheet. The system setting has its own rule there.
 * @param {boolean} calmMotion
 * @param {{ documentElement: { dataset: Record<string, string | undefined> } }} page
 */
export function applyMotion(calmMotion, page) {
  if (calmMotion) page.documentElement.dataset.motion = "calm";
  else delete page.documentElement.dataset.motion;
}
