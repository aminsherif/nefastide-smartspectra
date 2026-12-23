import { useEffect } from "react";
import { useFocusHeading } from "./focus-heading";
import { Screen, Wordmark } from "./screen";

export function HomeScreen({
  onSettings,
  onCameraTest,
  onRead,
  onJudge,
}: {
  onSettings: () => void;
  onCameraTest: () => void;
  onRead: () => void;
  onJudge: () => void;
}) {
  const headingRef = useFocusHeading();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "r" || event.key === "R") onRead();
      if (event.key === "c" || event.key === "C") onCameraTest();
      if (event.key === "j" || event.key === "J") onJudge();
      if (event.key === "s" || event.key === "S") onSettings();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCameraTest, onJudge, onRead, onSettings]);

  return (
    <Screen>
      <Wordmark />
      <h1 ref={headingRef} tabIndex={-1} className="mt-3 font-serif text-5xl text-ink">
        SquintLens
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">
        A reading comfort tool. Text can grow when you squint or lean closer. It does not measure
        eyesight, diagnose vision, or suggest treatment.
      </p>
      <nav className="mt-8 flex flex-col gap-4" aria-label="Screens">
        <button
          type="button"
          className="w-fit rounded-full bg-[#e7c27a] px-5 py-2.5 text-sm font-medium text-[#141820]"
          onClick={onRead}
        >
          Read
        </button>
        <p className="text-sm text-muted">Or press R. This is the reading screen.</p>
        <button
          type="button"
          className="w-fit rounded-full border border-[#3a3428] px-5 py-2.5 text-sm text-[#f4efe6]"
          onClick={onCameraTest}
        >
          Camera test
        </button>
        <p className="text-sm text-muted">Or press C.</p>
        <button
          type="button"
          className="w-fit rounded-full border border-[#f4efe6] px-5 py-2.5 text-sm font-medium text-[#f4efe6]"
          onClick={onJudge}
        >
          Judge mode (no camera)
        </button>
        <p className="text-sm text-muted">Or press J. No camera and no API key.</p>
        <button
          type="button"
          className="w-fit rounded-full bg-[#f4efe6] px-5 py-2.5 text-sm font-medium text-[#141820]"
          onClick={onSettings}
        >
          Settings
        </button>
        <p className="text-sm text-muted">Or press S.</p>
      </nav>
    </Screen>
  );
}
