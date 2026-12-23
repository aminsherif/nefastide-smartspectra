import { DEFAULT_THEME, prefsWithTheme } from "@/design/themes.mjs";

export const PREFS_KEY = "browsup.prefs";

export type ThemeId = "paper" | "slate" | "forest" | "contrast";

export type Prefs = {
  adultConfirmed: boolean;
  cameraConsent: boolean;
  cameraId: string;
  theme: ThemeId;
};

const EMPTY: Prefs = {
  adultConfirmed: false,
  cameraConsent: false,
  cameraId: "",
  theme: DEFAULT_THEME,
};

export function readPrefs(): Prefs {
  if (typeof localStorage === "undefined") return { ...EMPTY };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    return prefsWithTheme(parsed, parsed.theme);
  } catch {
    return { ...EMPTY };
  }
}

export function writePrefs(prefs: Prefs) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefsWithTheme(prefs, prefs.theme)));
}

export function readThemePref(): ThemeId {
  return readPrefs().theme;
}

/** Update only the theme field. Consent and camera choice stay as stored. */
export function writeThemePref(theme: ThemeId) {
  writePrefs(prefsWithTheme(readPrefs(), theme));
}
