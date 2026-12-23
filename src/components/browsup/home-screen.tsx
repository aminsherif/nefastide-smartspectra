import { useEffect } from "react";
import { CameraMirror } from "./camera-mirror";
import type { Prefs } from "./prefs";
import { useFocusHeading } from "./focus-heading";
import { Screen, Wordmark } from "./screen";

export function HomeScreen({
  prefs,
  draftKey,
  onSettings,
  onCameraTest,
  onLiveMirror,
  onPractice,
  onSelfTest,
  onJudge,
}: {
  prefs: Prefs;
  draftKey: string;
  onSettings: () => void;
  onCameraTest: () => void;
  onLiveMirror: () => void;
  onPractice: () => void;
  onSelfTest: () => void;
  onJudge: () => void;
}) {
  const headingRef = useFocusHeading();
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

  return (
    <Screen tight>
      <Wordmark />
      <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-serif text-4xl text-ink">
        BrowsUp
      </h1>
      <p className="mt-2 text-base leading-snug text-muted">
        A webcam practice mirror for learning American Sign Language and Ethiopian Sign Language
        that reads only the face.
      </p>
      <nav className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Screens">
        <div>
          <button
            type="button"
            className="w-fit rounded-full bg-[#e7c27a] px-5 py-2.5 text-sm font-medium text-[#141820]"
            onClick={onLiveMirror}
          >
            Live mirror
          </button>
          <p className="mt-1 text-sm text-[#c9c3b6]">Or press L.</p>
        </div>
        <div>
          <button
            type="button"
            className="w-fit rounded-full bg-[#f4efe6] px-5 py-2.5 text-sm font-medium text-[#141820]"
            onClick={onPractice}
          >
            Practice
          </button>
          <p className="mt-1 text-sm text-[#c9c3b6]">Or press P.</p>
        </div>
        <div>
          <button
            type="button"
            className="w-fit rounded-full border border-[#e7c27a] px-5 py-2.5 text-sm text-[#f4efe6]"
            onClick={onSelfTest}
          >
            Self test
          </button>
          <p className="mt-1 text-sm text-[#c9c3b6]">Or press T. After calibration, 24 face prompts.</p>
        </div>
        <div>
          <button
            type="button"
            className="w-fit rounded-full border border-[#3a3428] px-5 py-2.5 text-sm text-[#f4efe6]"
            onClick={onCameraTest}
          >
            Camera test
          </button>
          <p className="mt-1 text-sm text-[#c9c3b6]">Or press C.</p>
        </div>
        <div>
          <button
            type="button"
            className="w-fit rounded-full border border-[#f4efe6] px-5 py-2.5 text-sm font-medium text-[#f4efe6]"
            onClick={onJudge}
          >
            Judge mode (no camera)
          </button>
          <p className="mt-1 text-sm text-muted">Or press J. No camera and no API key.</p>
        </div>
      </nav>
      <CameraMirror
        compact
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
      />
      <button
        type="button"
        className="mt-4 w-fit rounded-full bg-[#f4efe6] px-5 py-2.5 text-sm font-medium text-[#141820]"
        onClick={onSettings}
      >
        Settings
      </button>
    </Screen>
  );
}
