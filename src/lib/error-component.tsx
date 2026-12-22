import { useEffect } from "react";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { crashStopPlan, localeFromPrefs, publicErrorLine } from "@/a11y.mjs";
import { translate } from "@/i18n.mjs";

function readLocale() {
  if (typeof window === "undefined") return "en";
  try {
    const raw = localStorage.getItem("nefastide.prefs");
    if (!raw) return "en";
    return localeFromPrefs(JSON.parse(raw));
  } catch {
    return "en";
  }
}

export function AppErrorComponent({ error }: ErrorComponentProps) {
  const locale = readLocale();
  const detail = publicErrorLine(error);
  const lang = locale === "am" ? "am" : locale === "om" ? "om" : "en";
  useEffect(() => {
    if (crashStopPlan(window.nefastide)) void window.nefastide?.stopLive();
  }, []);
  return (
    <main
      className={locale === "am" ? "app-error font-ethiopic" : "app-error"}
      lang={lang}
      role="alert"
    >
      <h1>{translate(locale, "errorTitle")}</h1>
      <p>{translate(locale, "errorBody")}</p>
      {detail ? <p>{detail}</p> : null}
      <button type="button" onClick={() => window.location.reload()}>
        {translate(locale, "errorReload")}
      </button>
    </main>
  );
}
