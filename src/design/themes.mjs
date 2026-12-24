// @ts-check

/**
 * @typedef {"paper" | "slate" | "forest" | "contrast"} ThemeId
 * @typedef {"light" | "dark"} ColorScheme
 * @typedef {{
 *   id: ThemeId,
 *   label: string,
 *   note: string,
 *   scheme: ColorScheme,
 *   paper: string,
 *   panel: string,
 *   raised: string,
 *   ink: string,
 *   muted: string,
 *   accent: string,
 *   accentInk: string,
 *   line: string,
 *   lineSubtle: string,
 *   track: string,
 *   ok: string,
 *   warn: string,
 *   danger: string,
 *   canvasBg: string,
 *   canvasInk: string,
 *   canvasAccent: string,
 *   canvasMuted: string,
 * }} Theme
 */

/** @type {ThemeId} */
export const DEFAULT_THEME = "paper";

/** @type {ThemeId[]} */
export const THEME_IDS = ["paper", "slate", "forest", "contrast"];

/** @type {Record<ThemeId, Theme>} */
export const THEMES = {
  paper: {
    id: "paper",
    label: "Paper",
    note: "Daylight",
    scheme: "light",
    paper: "#ffffff",
    panel: "#ffffff",
    raised: "#f5f1ec",
    ink: "#241812",
    muted: "#5f5049",
    accent: "#1d6b45",
    accentInk: "#ffffff",
    line: "#857269",
    lineSubtle: "#e2d8d0",
    track: "#eae2da",
    ok: "#15803d",
    warn: "#a16207",
    danger: "#b91c1c",
    canvasBg: "#f5f1ec",
    canvasInk: "#241812",
    canvasAccent: "#1d6b45",
    canvasMuted: "#5f5049",
  },
  slate: {
    id: "slate",
    label: "Slate",
    note: "Graphite",
    scheme: "dark",
    paper: "#111317",
    panel: "#191c22",
    raised: "#22262f",
    ink: "#f0f2f5",
    muted: "#b4bcc9",
    accent: "#5ea1ff",
    accentInk: "#0a192f",
    line: "#727d91",
    lineSubtle: "#2c313c",
    track: "#252a34",
    ok: "#4ade80",
    warn: "#facc15",
    danger: "#f87171",
    canvasBg: "#14181e",
    canvasInk: "#f0f2f5",
    canvasAccent: "#5ea1ff",
    canvasMuted: "#b4bcc9",
  },
  forest: {
    id: "forest",
    label: "Forest",
    note: "Pine",
    scheme: "dark",
    paper: "#0f1512",
    panel: "#16201b",
    raised: "#1e2b24",
    ink: "#edf4ef",
    muted: "#acc0b4",
    accent: "#5cd6a0",
    accentInk: "#082417",
    line: "#678273",
    lineSubtle: "#283930",
    track: "#213029",
    ok: "#5cd6a0",
    warn: "#f2c94c",
    danger: "#f87171",
    canvasBg: "#121a16",
    canvasInk: "#edf4ef",
    canvasAccent: "#5cd6a0",
    canvasMuted: "#acc0b4",
  },
  contrast: {
    id: "contrast",
    label: "High contrast",
    note: "Black",
    scheme: "dark",
    paper: "#000000",
    panel: "#0d0d0d",
    raised: "#1a1a1a",
    ink: "#ffffff",
    muted: "#e5e5e5",
    accent: "#66d9ff",
    accentInk: "#000000",
    line: "#b8b8b8",
    lineSubtle: "#4a4a4a",
    track: "#262626",
    ok: "#7dffb3",
    warn: "#ffe066",
    danger: "#ff8080",
    canvasBg: "#000000",
    canvasInk: "#ffffff",
    canvasAccent: "#66d9ff",
    canvasMuted: "#e5e5e5",
  },
};

/**
 * Keep consent, camera and sound choice. Only the theme field is normalized. Sound is on until turned off.
 * @param {unknown} current
 * @param {unknown} theme
 */
export function prefsWithTheme(current, theme) {
  const record = current && typeof current === "object" ? /** @type {Record<string, unknown>} */ (current) : {};
  return {
    adultConfirmed: record.adultConfirmed === true,
    cameraConsent: record.cameraConsent === true,
    cameraId: typeof record.cameraId === "string" ? record.cameraId : "",
    theme: normalizeTheme(theme),
    soundOn: record.soundOn !== false,
  };
}

/**
 * @param {unknown} id
 * @returns {ThemeId}
 */
export function normalizeTheme(id) {
  if (id === "paper" || id === "slate" || id === "forest" || id === "contrast") return id;
  return DEFAULT_THEME;
}

/**
 * Canvas colours for the active theme. `el` can be an element or a document.
 * @param {Element | Document | undefined | null} el
 */
export function readCanvasColors(el) {
  const doc = el && "ownerDocument" in el && el.ownerDocument ? el.ownerDocument : el;
  const themeName = doc && "documentElement" in doc ? doc.documentElement?.dataset?.theme : undefined;
  const theme = THEMES[normalizeTheme(themeName)];
  return {
    bg: theme.canvasBg,
    ink: theme.canvasInk,
    accent: theme.canvasAccent,
    muted: theme.canvasMuted,
  };
}

/**
 * Paint the document with a theme. Safe when `doc` is missing.
 * @param {unknown} id
 * @param {Document | undefined} [doc]
 * @returns {ThemeId}
 */
export function applyTheme(id, doc) {
  const themeId = normalizeTheme(id);
  const theme = THEMES[themeId];
  const root = doc?.documentElement;
  if (!root || !theme) return themeId;
  root.dataset.theme = theme.id;
  root.style.colorScheme = theme.scheme;
  const meta = typeof doc.querySelector === "function" ? doc.querySelector('meta[name="theme-color"]') : null;
  if (meta) meta.setAttribute("content", theme.paper);
  return themeId;
}
