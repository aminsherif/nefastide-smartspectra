// @ts-check
import { comfortFrom } from "./comfort.mjs";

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
    note: "Cream",
    scheme: "light",
    paper: "#faf4e6",
    panel: "#fffcf4",
    raised: "#f1e7d3",
    ink: "#2a1710",
    muted: "#604a3c",
    accent: "#24573a",
    accentInk: "#fffcf4",
    line: "#86705f",
    lineSubtle: "#e3d6bf",
    track: "#e8dcc5",
    ok: "#24573a",
    warn: "#8f5a06",
    danger: "#a6231c",
    canvasBg: "#f1e7d3",
    canvasInk: "#2a1710",
    canvasAccent: "#24573a",
    canvasMuted: "#604a3c",
  },
  slate: {
    id: "slate",
    label: "Slate",
    note: "Dusk",
    scheme: "dark",
    paper: "#161925",
    panel: "#1d2130",
    raised: "#282d3f",
    ink: "#f6eee0",
    muted: "#c3bdc4",
    accent: "#efb765",
    accentInk: "#2a1808",
    line: "#848699",
    lineSubtle: "#343a4f",
    track: "#2d3245",
    ok: "#9bcfa0",
    warn: "#ffd866",
    danger: "#ff9184",
    canvasBg: "#1d2130",
    canvasInk: "#f6eee0",
    canvasAccent: "#efb765",
    canvasMuted: "#c3bdc4",
  },
  forest: {
    id: "forest",
    label: "Forest",
    note: "Highland",
    scheme: "dark",
    paper: "#0e1f18",
    panel: "#142a20",
    raised: "#1d382b",
    ink: "#f3efdd",
    muted: "#b9c7b1",
    accent: "#b4d489",
    accentInk: "#13260f",
    line: "#74927e",
    lineSubtle: "#2a4637",
    track: "#243d30",
    ok: "#b4d489",
    warn: "#f2cb63",
    danger: "#ff9a86",
    canvasBg: "#142a20",
    canvasInk: "#f3efdd",
    canvasAccent: "#b4d489",
    canvasMuted: "#b9c7b1",
  },
  contrast: {
    id: "contrast",
    label: "High contrast",
    note: "Black",
    scheme: "dark",
    paper: "#000000",
    panel: "#000000",
    raised: "#1c1c1c",
    ink: "#ffffff",
    muted: "#ededed",
    accent: "#ffd60a",
    accentInk: "#000000",
    line: "#d6d6d6",
    lineSubtle: "#707070",
    track: "#333333",
    ok: "#8dffb0",
    warn: "#ffd60a",
    danger: "#ff9d94",
    canvasBg: "#000000",
    canvasInk: "#ffffff",
    canvasAccent: "#ffd60a",
    canvasMuted: "#ededed",
  },
};

/**
 * Keep consent, camera, sound, and comfort choices. Only the theme field is normalized. Sound is off until someone turns it on: the captions tell the whole story.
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
    soundOn: record.soundOn === true,
    ...comfortFrom(record),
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
