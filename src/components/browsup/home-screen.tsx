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
      <AppHeader right={<ThemePicker value={theme} onChange={onTheme} compact />} />
      <h1 ref={headingRef} tabIndex={-1} className="mt-4 text-4xl text-ink">
        BrowsUp
      </h1>
      <p className="mt-2 text-base leading-snug text-muted">
        A webcam practice mirror for learning American Sign Language and Ethiopian Sign Language
        that reads only the face.
      </p>
      <p className="mt-2 text-sm text-muted">
        {calibrated ? "Calibration ready" : "Not calibrated yet"}
        {keyLine ? ` · ${keyLine}` : ""}
      </p>
      <p className="mt-1 text-sm text-muted">New here? Start with Camera test, then Live mirror.</p>
      <nav className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Screens">
        <div>
          <button type="button" className={`w-fit ${buttonClass("primary")}`} onClick={onLiveMirror}>
            Live mirror
          </button>
          <p className="mt-1 text-sm text-muted">
            Or press <Kbd>L</Kbd>.
          </p>
        </div>
        <div>
          <button type="button" className={`w-fit ${buttonClass("secondary")}`} onClick={onPractice}>
            Practice
          </button>
          <p className="mt-1 text-sm text-muted">
            Or press <Kbd>P</Kbd>.
          </p>
        </div>
        <div>
          <button type="button" className={`w-fit ${buttonClass("secondary")}`} onClick={onSelfTest}>
            Self test
          </button>
          <p className="mt-1 text-sm text-muted">
            Or press <Kbd>T</Kbd>. After calibration, 24 face prompts.
          </p>
        </div>
        <div>
          <button type="button" className={`w-fit ${buttonClass("secondary")}`} onClick={onCameraTest}>
            Camera test
          </button>
          <p className="mt-1 text-sm text-muted">
            Or press <Kbd>C</Kbd>.
          </p>
        </div>
        <div>
          <button type="button" className={`w-fit ${buttonClass("ghost")}`} onClick={onJudge}>
            Judge mode (no camera)
          </button>
          <p className="mt-1 text-sm text-muted">
            Or press <Kbd>J</Kbd>. No camera and no API key.
          </p>
        </div>
      </nav>
      <CameraMirror
        compact
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
      />
      <button type="button" className={`mt-4 w-fit ${buttonClass("secondary")}`} onClick={onSettings}>
        Settings
      </button>
    </Screen>
  );
}
