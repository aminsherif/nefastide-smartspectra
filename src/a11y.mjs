// @ts-check

/**
 * Continuous tide level for role="meter". 0 is empty, 1 is full.
 * @param {unknown} swell
 */
export function meterValue(swell) {
  const value = typeof swell === "number" ? swell : Number(swell);
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(1, Math.max(0, value));
  return Number(clamped.toFixed(2));
}

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * A render crash has to release the camera. The browser sample has no bridge.
 * @param {unknown} bridge
 * @returns {boolean}
 */
export function crashStopPlan(bridge) {
  return Boolean(bridge) && typeof /** @type {{ stopLive?: unknown }} */ (bridge).stopLive === "function";
}

/**
 * Escape closes Settings first. It stops a session only when Settings is shut.
 * @param {boolean} settingsOpen
 * @param {string} screen
 * @returns {"close-settings" | "idle" | "stop-session"}
 */
export function escapeAction(settingsOpen, screen) {
  if (settingsOpen) return "close-settings";
  if (screen === "home") return "idle";
  return "stop-session";
}

/**
 * Space outside a text field must not scroll the page.
 * A focused button on the home screen keeps the browser click.
 * @param {{ field: boolean, settingsOpen: boolean, homeButton: boolean }} input
 * @returns {{ prevent: boolean, toggle: boolean }}
 */
export function spaceKeyAction(input) {
  if (input.field) return { prevent: false, toggle: false };
  if (input.settingsOpen) return { prevent: true, toggle: false };
  if (input.homeButton) return { prevent: false, toggle: false };
  return { prevent: true, toggle: true };
}

/**
 * Page storage must never receive the API key.
 * @param {Record<string, unknown> | null | undefined} prefs
 */
export function prefsWithoutKey(prefs) {
  if (!prefs || typeof prefs !== "object") return {};
  const copy = { ...prefs };
  delete copy.apiKey;
  delete copy.filePath;
  delete copy.videoPath;
  return copy;
}

/**
 * @param {Record<string, unknown> | null | undefined} stored
 */
export function splitLegacyPrefs(stored) {
  const source = stored && typeof stored === "object" ? stored : {};
  const legacyKey = typeof source.apiKey === "string" ? source.apiKey : "";
  return { legacyKey, prefs: prefsWithoutKey(source) };
}

/**
 * Why a home action stays disabled. Empty string means the button can run.
 * @param {{ kind?: string, desktop?: boolean, adultOk?: boolean, consent?: boolean, fileNamed?: boolean, extensionOk?: boolean }} input
 * @returns {"" | "adultRequired" | "agreeFirst" | "hostedLive" | "adultFile" | "fileEmpty" | "fileType"}
 */
export function homeBlockNote(input) {
  const kind = input?.kind === "file" ? "file" : "live";
  if (kind === "file") {
    if (!input?.adultOk) return "adultFile";
    if (!input?.fileNamed) return "fileEmpty";
    if (!input?.extensionOk) return "fileType";
    return "";
  }
  if (!input?.desktop) return "hostedLive";
  if (!input?.adultOk) return "adultRequired";
  if (!input?.consent) return "agreeFirst";
  return "";
}

/**
 * A video file must not be spoken as if the camera opened.
 * Scripted replay keeps the camera-pause line, because that clock is not a file.
 * @param {string} key
 * @param {boolean} fileOn
 */
export function modeCopyKey(key, fileOn) {
  if (!fileOn || typeof key !== "string") return typeof key === "string" ? key : "";
  if (key === "signalPaused") return "fileSignal";
  if (key === "metricSlow") return "fileMetricSlow";
  if (key === "sessionError") return "fileSessionError";
  if (key === "sessionEnded") return "fileSessionEnded";
  if (key === "stopped") return "fileStopped";
  return key;
}

/**
 * Esc copy follows the mode that just stopped. A scripted clock never opened the camera.
 * @param {unknown} kind
 * @returns {"stopped" | "fileStopped" | "sampleStopped"}
 */
export function stopCopyKey(kind) {
  if (kind === "file") return "fileStopped";
  if (kind === "script") return "sampleStopped";
  return "stopped";
}

/**
 * A start that is still opening must not take a second start.
 * Language, mute, and Esc stay available.
 * @param {unknown} pending
 * @param {unknown} key
 * @returns {"ignore" | "allow"}
 */
export function shortcutWhilePending(pending, key) {
  if (pending !== "live" && pending !== "file") return "allow";
  const name = String(key || "").toLowerCase();
  if (name === "r" || name === "space") return "ignore";
  return "allow";
}

/**
 * One polite line. Identical copies and blanks are not repeated.
 * @param {unknown} lines
 * @returns {string}
 */
export function joinLiveLines(lines) {
  const seen = new Set();
  const unique = [];
  const list = Array.isArray(lines) ? lines : [];
  for (const line of list) {
    const text = typeof line === "string" ? line.trim() : "";
    if (!text || seen.has(text)) continue;
    seen.add(text);
    unique.push(text);
  }
  return unique
    .map((text, index) => {
      if (index === unique.length - 1 || /[.!?።]$/.test(text)) return text;
      return `${text}.`;
    })
    .join(" ");
}

/**
 * Saved language is only one of the three locales. Anything else is English.
 * @param {unknown} stored
 * @returns {"en" | "am" | "om"}
 */
export function localeFromPrefs(stored) {
  const source =
    stored && typeof stored === "object" && "locale" in stored ? stored.locale : stored;
  if (source === "am" || source === "om" || source === "en") return source;
  return "en";
}

/**
 * A short error line can be shown. Paths, stacks, and long dumps stay off the screen.
 * @param {unknown} error
 * @returns {string}
 */
export function publicErrorLine(error) {
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const text = typeof message === "string" ? message.trim() : "";
  if (!text || text.length > 160) return "";
  if (/[\n\r]/.test(text) || text.includes("\\") || text.includes("/")) return "";
  return text;
}

/**
 * Language key order is English, then Amharic, then Afaan Oromo, then English again.
 * @param {unknown} current
 * @returns {"en" | "am" | "om"}
 */
export function nextLocale(current) {
  if (current === "en") return "am";
  if (current === "am") return "om";
  return "en";
}

/**
 * Copy key for the status-voice confirmation. Only a real on state says on.
 * @param {unknown} on
 * @returns {"statusVoiceOn" | "statusVoiceOff"}
 */
export function statusVoiceKey(on) {
  return on === true ? "statusVoiceOn" : "statusVoiceOff";
}

/**
 * What the eyes-closed M and L keys should announce.
 * M always speaks the new status, including the off confirmation.
 * L speaks only when spoken coach or the status voice is already on.
 * @param {{ key?: unknown, locale?: unknown, statusOn?: unknown, speechOn?: unknown }} input
 * @returns {{ kind: "status", locale: "en" | "am" | "om", statusOn: boolean, copyKey: "statusVoiceOn" | "statusVoiceOff", speak: true } | { kind: "locale", locale: "en" | "am" | "om", speak: boolean } | null}
 */
export function shortcutFeedback(input) {
  const key = String(input?.key || "").toLowerCase();
  const locale = input?.locale === "am" || input?.locale === "om" ? input.locale : "en";
  const statusOn = input?.statusOn === true;
  const speechOn = input?.speechOn === true;
  if (key === "m") {
    const next = !statusOn;
    return {
      kind: "status",
      locale,
      statusOn: next,
      copyKey: statusVoiceKey(next),
      speak: true,
    };
  }
  if (key === "l") {
    return {
      kind: "locale",
      locale: nextLocale(locale),
      speak: speechOn || statusOn,
    };
  }
  return null;
}
