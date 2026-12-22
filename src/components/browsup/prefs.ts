export const PREFS_KEY = "browsup.prefs";

export type Prefs = {
  adultConfirmed: boolean;
  cameraConsent: boolean;
  cameraId: string;
};

const EMPTY: Prefs = { adultConfirmed: false, cameraConsent: false, cameraId: "" };

export function readPrefs(): Prefs {
  if (typeof localStorage === "undefined") return EMPTY;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    return {
      adultConfirmed: parsed.adultConfirmed === true,
      cameraConsent: parsed.cameraConsent === true,
      cameraId: typeof parsed.cameraId === "string" ? parsed.cameraId : "",
    };
  } catch {
    return EMPTY;
  }
}

export function writePrefs(prefs: Prefs) {
  if (typeof localStorage === "undefined") return;
  const stored: Prefs = {
    adultConfirmed: prefs.adultConfirmed === true,
    cameraConsent: prefs.cameraConsent === true,
    cameraId: typeof prefs.cameraId === "string" ? prefs.cameraId : "",
  };
  localStorage.setItem(PREFS_KEY, JSON.stringify(stored));
}
