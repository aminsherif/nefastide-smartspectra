import { useEffect, useState } from "react";
import { FACES, FACE_NAME, currentCup, guestMood, nextCup, speak, startStory, type FaceSaid } from "@/cups/story.mjs";
import type { ThemeId } from "@/design/themes.mjs";
import { CupEnding, CupHeading, CupNote, CupScene, GuestReply, SameSigns } from "./cup-scene";
import { useFocusHeading } from "./focus-heading";
import { ThemePicker, Wordmark, buttonClass } from "./screen";

/** The same story and the same guest, with buttons in place of the camera. */
export function ThreeCupsPreview({
  onBack,
  backLabel = "Back",
  theme,
  onTheme,
}: {
  onBack: () => void;
  backLabel?: string;
  theme?: ThemeId;
  onTheme?: (theme: ThemeId) => void;
}) {
  const headingRef = useFocusHeading();
  const [story, setStory] = useState(startStory);
  const [said, setSaid] = useState<FaceSaid | null>(null);
  const cup = currentCup(story);
  const reaction = said ? cup.reactions[said] : null;
  const served = !story.over && story.served[story.index];
  const mood = guestMood(story, reaction);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);

  function choose(face: FaceSaid) {
    setStory(speak(story, face).story);
    setSaid(face);
  }

  function goOn() {
    setStory(nextCup(story));
    setSaid(null);
    headingRef.current?.focus({ preventScroll: true });
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1100px] flex-col px-4 py-2">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-2">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl text-ink">
            Three Cups
          </h1>
          <span className="rounded-md border border-line-subtle bg-raised px-2 py-1 text-xs font-semibold tracking-wide text-ink">
            NO CAMERA
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {theme && onTheme ? <ThemePicker value={theme} onChange={onTheme} compact /> : null}
          <button type="button" className={buttonClass("secondary")} onClick={onBack}>
            {backLabel}
          </button>
        </div>
      </header>
      <p className="mt-2 text-sm text-muted">
        Here you pick the face with a button. In the desktop app, the camera reads your real face.
      </p>
      <div className="mt-2 grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <CupScene story={story} mood={mood} pouring={!story.over && said === cup.wants} />
        <div className="min-w-0">
          {story.over ? (
            <CupEnding story={story} />
          ) : (
            <>
              <CupHeading story={story} />
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Pick a face">
                {FACES.map((face) => (
                  <button
                    key={face}
                    type="button"
                    aria-pressed={said === face}
                    className={buttonClass(said === face ? "primary" : "secondary")}
                    onClick={() => choose(face)}
                  >
                    {FACE_NAME[face][0].toUpperCase() + FACE_NAME[face].slice(1)}
                  </button>
                ))}
              </div>
              <div className="mt-4 min-h-32" aria-live="polite">
                {reaction ? <GuestReply reaction={reaction} /> : null}
                {reaction ? <SameSigns story={story} /> : null}
              </div>
            </>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {story.over ? (
              <button
                type="button"
                className={buttonClass("primary")}
                onClick={() => {
                  setStory(startStory());
                  setSaid(null);
                }}
              >
                Start over
              </button>
            ) : (
              <button type="button" className={buttonClass("secondary")} onClick={goOn}>
                {story.index === 2 ? "Finish" : served ? "Next cup" : "Skip this cup"}
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="mt-3 max-w-3xl">
        <CupNote />
      </div>
    </main>
  );
}
