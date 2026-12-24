import { useSyncExternalStore } from "react";
import { onComfort, onTheme, readComfort, readThemePick, readThemePref } from "./prefs";

const SYSTEM_CALM = "(prefers-reduced-motion: reduce)";

export function systemIsCalm() {
  return window.matchMedia(SYSTEM_CALM).matches;
}

function onSystem(changed: () => void) {
  const query = window.matchMedia(SYSTEM_CALM);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

/** The two comfort choices. Every screen that uses them changes at once. */
export function useComfort() {
  return useSyncExternalStore(onComfort, readComfort);
}

export function useSystemCalm() {
  return useSyncExternalStore(onSystem, systemIsCalm);
}

/** The theme on the page, whoever picked it: a person, or the system's contrast setting. */
export function useTheme() {
  return useSyncExternalStore(onTheme, readThemePref);
}

/** What the picker shows. It can change while the theme on the page stays: Paper, then "Follow system". */
export function useThemePick() {
  return useSyncExternalStore(onTheme, readThemePick);
}
