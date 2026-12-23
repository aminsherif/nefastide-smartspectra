import { useEffect, useState } from "react";
import { CameraMirror } from "./camera-mirror";
import type { Prefs, ThemeId } from "./prefs";
import { useFocusHeading } from "./focus-heading";
import { AppHeader, Kbd, Screen, ThemePicker, buttonClass } from "./screen";

export function HomeScreen({
  prefs,
  draftKey,
  calibrated,
  theme,
  onTheme,
  onSettings,
  onCameraTest,
  onLiveMirror,
  onPractice,
  onSelfTest,
  onJudge,
}: {
  prefs: Prefs;
  draftKey: string;
  calibrated: boolean;
  theme: ThemeId;
  onTheme: (theme: ThemeId) => void;
  onSettings: () => void;
  onCameraTest: () => void;
  onLiveMirror: () => void;
  onPractice: () => void;
  onSelfTest: () => void;
  onJudge: () => void;
}) {
  const headingRef = useFocusHeading();
  const [keyLine, setKeyLine] = useState("");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "c" || event.key === "C") onCameraTest();
      if (event.key === "l" || event.key === "L") onLiveMirror();
      if (event.key === "p" || event.key === "P") onPractice();
      if (event.key === "t" || event.key === "T") onSelfTest();
      if (event.key === "j" || event.key === "J") onJudge();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCameraTest, onLiveMirror, onPractice, onSelfTest, onJudge]);

  useEffect(() => {
    const bridge = window.browsup;
    if (!bridge?.isDesktop) {
      setKeyLine("");
      return undefined;
    }
    let stopped = false;
    void bridge
      .keyStatus()
      .then((result) => {
        if (stopped || !result?.ok) return;
        const typed = draftKey.trim().length > 0;
        const saved = result.hasSavedKey === true;
        const env = result.hasEnvKey === true;
        if (typed || saved || env) {
          setKeyLine("Key ready");
          return;
        }
        if (result.hasEnvKey === false && result.hasSavedKey === false) {
          setKeyLine("No key yet");
          return;
        }
        setKeyLine("");
      })
      .catch(() => {
        if (!stopped) setKeyLine("");
      });
    return () => {
      stopped = true;
    };
  }, [draftKey]);

  return (
    <Screen tight wide>
      <AppHeader
        right={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ThemePicker value={theme} onChange={onTheme} compact />
            <button type="button" className={buttonClass("secondary")} onClick={onSettings}>
              Settings
            </button>
          </div>
        }
      />
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 ref={headingRef} tabIndex={-1} className="text-3xl text-ink">
            BrowsUp
          </h1>
          <p className="mt-1 text-sm leading-snug text-muted">
            A webcam practice mirror for learning American Sign Language and Ethiopian Sign Language
            that reads only the face.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-md border border-line-subtle bg-panel px-2 py-1 text-xs font-medium text-ink">
            {calibrated ? "Calibration ready" : "Not calibrated yet"}
          </span>
          {keyLine ? (
            <span className="rounded-md border border-line-subtle bg-panel px-2 py-1 text-xs font-medium text-ink">
              {keyLine}
            </span>
          ) : null}
        </div>
      </div>
      <p className="mt-2 text-sm text-muted">New here? Start with Camera test, then Live mirror.</p>
      <nav className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6" aria-label="Screens">
        <button
          type="button"
          className="rounded-xl border border-accent/60 bg-panel p-4 text-left transition hover:border-line hover:bg-raised lg:col-span-2"
          onClick={onLiveMirror}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-base font-semibold text-ink">Live mirror</span>
            <span className="flex items-center gap-2">
              <span className="rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-ink">
                Primary
              </span>
              <Kbd>L</Kbd>
            </span>
          </span>
          <span className="mt-2 block text-sm text-muted">Watch the sentence change with your face.</span>
        </button>
        <button
          type="button"
          className="rounded-xl border border-line-subtle bg-panel p-4 text-left transition hover:border-line hover:bg-raised lg:col-span-2"
          onClick={onPractice}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-base font-semibold text-ink">Practice</span>
            <Kbd>P</Kbd>
          </span>
          <span className="mt-2 block text-sm text-muted">Sign one card at a time.</span>
        </button>
        <button
          type="button"
          className="rounded-xl border border-line-subtle bg-panel p-4 text-left transition hover:border-line hover:bg-raised lg:col-span-2"
          onClick={onSelfTest}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-base font-semibold text-ink">Self test</span>
            <Kbd>T</Kbd>
          </span>
          <span className="mt-2 block text-sm text-muted">After calibration, 24 face prompts.</span>
        </button>
        <button
          type="button"
          className="rounded-xl border border-line-subtle bg-panel p-4 text-left transition hover:border-line hover:bg-raised lg:col-span-3"
          onClick={onCameraTest}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-base font-semibold text-ink">Camera test</span>
            <Kbd>C</Kbd>
          </span>
          <span className="mt-2 block text-sm text-muted">Check the camera, the light, and the face points.</span>
        </button>
        <button
          type="button"
          className="rounded-xl border border-line-subtle bg-panel p-4 text-left transition hover:border-line hover:bg-raised lg:col-span-3"
          onClick={onJudge}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-base font-semibold text-ink">Judge mode (no camera)</span>
            <Kbd>J</Kbd>
          </span>
          <span className="mt-2 block text-sm text-muted">No camera and no API key.</span>
        </button>
      </nav>
      <CameraMirror
        compact
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
      />
    </Screen>
  );
}
