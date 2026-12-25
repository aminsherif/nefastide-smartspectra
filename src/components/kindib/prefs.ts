import { applyMotion, type Comfort } from "@/design/comfort.mjs";
import { DEFAULT_THEME, MORE_CONTRAST, applyTheme, choiceFromPick, pickFromChoice, prefsWithTheme, themeToShow, type ThemePick } from "@/design/themes.mjs";

const PREFS_KEY = "kindib.prefs";
/** The agreement lasts until the app is closed, and never longer, so it is not kept with the other choices. */
const AGREED_KEY = "kindib.agreed";

export type ThemeId = "paper" | "slate" | "forest" | "contrast";

export type Prefs = {
  adultConfirmed: boolean;
  cameraConsent: boolean;
  cameraId: string;
  theme: ThemeId;
  /** False until someone picks a theme, so the system may still ask for more contrast. */
  themeChosen: boolean;
  soundOn: boolean;
  /** Ask the camera for 1280 by 720. Nobody has tried it with SmartSpectra yet, so it starts off. */
  largePicture: boolean;
} & Comfort;

const EMPTY: Prefs = {
  adultConfirmed: false,
  cameraConsent: false,
  cameraId: "",
  theme: DEFAULT_THEME,
  themeChosen: false,
  soundOn: false,
  largePicture: false,
  shortcutsOn: true,
  calmMotion: false,
};

export function readPrefs(): Prefs {
  if (typeof localStorage === "undefined") return { ...EMPTY };
  try {
    const parsed = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") as Partial<Prefs>;
    const agreed = sessionStorage.getItem(AGREED_KEY) === "yes";
    return { ...EMPTY, ...prefsWithTheme({ ...parsed, adultConfirmed: agreed, cameraConsent: agreed }, parsed.theme) };
  } catch {
    return { ...EMPTY };
  }
}

export function writePrefs(prefs: Prefs) {
  if (typeof localStorage === "undefined") return;
  const { adultConfirmed, cameraConsent, ...kept } = prefsWithTheme(prefs, prefs.theme);
  if (adultConfirmed && cameraConsent) sessionStorage.setItem(AGREED_KEY, "yes");
  else sessionStorage.removeItem(AGREED_KEY);
  localStorage.setItem(PREFS_KEY, JSON.stringify(kept));
}

type ThemeChoice = Pick<Prefs, "theme" | "themeChosen">;

let themeChoice: ThemeChoice | null = null;
const themeWatchers = new Set<() => void>();

/** What to store. The theme on the page can differ while the system asks for more contrast. */
export function readThemeChoice(): ThemeChoice {
  if (!themeChoice) {
    const { theme, themeChosen } = readPrefs();
    themeChoice = { theme, themeChosen };
  }
  return themeChoice;
}

export function systemWantsContrast() {
  return MORE_CONTRAST.some((query) => window.matchMedia(query).matches);
}

/** The theme on the page. */
export function readThemePref(): ThemeId {
  return themeToShow(readThemeChoice(), systemWantsContrast());
}

/** The picked theme, or "system" while the system setting decides. */
export function readThemePick(): ThemePick {
  return pickFromChoice(readThemeChoice());
}

/** Update only the theme fields. When storage is blocked the choice lasts until reload. */
export function writeThemePref(pick: ThemePick) {
  themeChoice = choiceFromPick(pick);
  // The page first: a canvas reads its colors from there.
  applyTheme(readThemePref(), document);
  try {
    writePrefs({ ...readPrefs(), ...themeChoice });
  } catch {
    /* the colors are already on the page */
  }
  themeWatchers.forEach((changed) => changed());
}

/** Tells when someone picks a theme, and when the system setting changes while the page is open. */
export function onTheme(changed: () => void) {
  const onSystem = () => {
    applyTheme(readThemePref(), document);
    changed();
  };
  const queries = MORE_CONTRAST.map((query) => window.matchMedia(query));
  themeWatchers.add(changed);
  queries.forEach((query) => query.addEventListener("change", onSystem));
  return () => {
    themeWatchers.delete(changed);
    queries.forEach((query) => query.removeEventListener("change", onSystem));
  };
}

/** Update only the sound field. When storage is blocked the choice lasts until reload. */
export function writeSoundPref(soundOn: boolean) {
  try {
    writePrefs({ ...readPrefs(), soundOn });
  } catch {
    /* the sound itself is already switched */
  }
}

/** Used by the next start of the camera, on every screen. */
export function readLargePicture() {
  return readPrefs().largePicture === true;
}

export function writeLargePicture(largePicture: boolean) {
  try {
    writePrefs({ ...readPrefs(), largePicture });
  } catch {
    /* the usual picture stays */
  }
}

let comfort: Comfort | null = null;
const comfortWatchers = new Set<() => void>();

/** The same object until a switch changes, so every screen can watch it. */
export function readComfort(): Comfort {
  if (!comfort) {
    const { shortcutsOn, calmMotion } = readPrefs();
    comfort = { shortcutsOn, calmMotion };
  }
  return comfort;
}

/** Update only the comfort fields. When storage is blocked the choice lasts until reload. */
export function writeComfort(change: Partial<Comfort>) {
  comfort = { ...readComfort(), ...change };
  applyMotion(comfort.calmMotion, document);
  try {
    writePrefs({ ...readPrefs(), ...comfort });
  } catch {
    /* the switch itself already works */
  }
  comfortWatchers.forEach((changed) => changed());
}

export function onComfort(changed: () => void) {
  comfortWatchers.add(changed);
  return () => {
    comfortWatchers.delete(changed);
  };
}
