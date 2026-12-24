import { useEffect, useRef, useState } from "react";
import { createTableSound } from "@/cups/sound.mjs";
import { PANEL_COLUMNS, pickedPanel, type Panel } from "@/cups/weave.mjs";
import { FinishedCloth } from "./cloth";
import { FACES, FACE_NAME, currentCup, guestMood, nextCup, speak, startStory, type FaceSaid } from "@/cups/story.mjs";
import { CupEnding, CupHeading, CupNote, CupScene, FaceIcon, GuestReply, SameSigns } from "./cup-scene";
import { useFocusHeading } from "./focus-heading";
import { Wordmark, buttonClass } from "./screen";

const NO_CLOTH: Panel[] = [[], [], []];

/** The same story and the same guest, with buttons in place of the camera. */
export function ThreeCupsPreview({
  onBack,
  backLabel = "Back",
}: {
  onBack: () => void;
  backLabel?: string;
}) {
  const headingRef = useFocusHeading();
  const [story, setStory] = useState(startStory);
  const [said, setSaid] = useState<FaceSaid | null>(null);
  const [cloth, setCloth] = useState(NO_CLOTH);
  const [soundOn, setSoundOn] = useState(true);
  const soundRef = useRef(createTableSound());
  const weaveRef = useRef(0);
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

  useEffect(() => {
    const sound = soundRef.current;
    return () => {
      window.clearInterval(weaveRef.current);
      sound.close();
    };
  }, []);

  /** Weave the made-up movement in, a few stitches at a time. */
  function weave(face: FaceSaid) {
    const at = story.index;
    const panel = pickedPanel(face);
    const put = (part: Panel) => setCloth((now) => now.map((old, index) => (index === at ? part : old)));
    window.clearInterval(weaveRef.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      put(panel);
      return;
    }
    let shown = 0;
    weaveRef.current = window.setInterval(() => {
      shown += 2;
      put(panel.slice(0, shown));
      if (shown >= PANEL_COLUMNS) window.clearInterval(weaveRef.current);
    }, 33);
  }

  function choose(face: FaceSaid) {
    weave(face);
    if (face === cup.wants) soundRef.current.pour();
    else soundRef.current.wrong();
    setStory(speak(story, face).story);
    setSaid(face);
  }

  function goOn() {
    if (cloth[story.index].length > 0 && said) {
      window.clearInterval(weaveRef.current);
      setCloth(cloth.map((old, index) => (index === story.index ? pickedPanel(said) : old)));
    }
    setStory(nextCup(story));
    setSaid(null);
    headingRef.current?.focus({ preventScroll: true });
  }

  return (
    <main className="cup-page">
      <header className="cup-bar">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl text-ink">
            Three Cups
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass("ghost")}
            aria-pressed={soundOn}
            onClick={() => {
              soundRef.current.setOn(!soundOn);
              setSoundOn(!soundOn);
            }}
          >
            {soundOn ? "Sound on" : "Sound off"}
          </button>
          <button type="button" className={buttonClass("secondary")} onClick={onBack}>
            {backLabel}
          </button>
        </div>
      </header>
      <section className={story.over ? "cup-stage cup-stage-end" : "cup-stage"}>
        <CupScene story={story} mood={mood} pouring={!story.over && said === cup.wants} cloth={cloth} />
        <div className={reaction ? "cup-bubble cup-bubble-says" : "cup-bubble"} aria-live="polite">
          {story.over ? <CupEnding story={story} /> : null}
          {!story.over && !reaction ? <CupHeading story={story} /> : null}
          {!story.over && reaction ? <GuestReply reaction={reaction} /> : null}
          {!story.over && reaction ? <SameSigns story={story} /> : null}
        </div>
      </section>
      {story.over ? (
        <div>
          <FinishedCloth panels={cloth} picked />
          <button
            type="button"
            className={`${buttonClass("primary")} mt-4`}
            onClick={() => {
              setCloth(NO_CLOTH);
              setStory(startStory());
              setSaid(null);
            }}
          >
            Start over
          </button>
        </div>
      ) : (
        <div className="mt-4">
          <p className="text-lg font-semibold leading-snug text-ink">
            {reaction ? reaction.why : `You sign ${cup.line}. What does your face do?`}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Pick a face">
              {FACES.map((face) => (
                <button
                  key={face}
                  type="button"
                  aria-pressed={said === face}
                  className={`${buttonClass(said === face ? "primary" : "secondary")} inline-flex items-center gap-2`}
                  onClick={() => choose(face)}
                >
                  <FaceIcon face={face} />
                  {FACE_NAME[face][0].toUpperCase() + FACE_NAME[face].slice(1)}
                </button>
              ))}
            </div>
            <button type="button" className={`${buttonClass(served ? "primary" : "ghost")} min-h-[50px] sm:ml-auto`} onClick={goOn}>
              {!served ? "Skip this cup" : story.index === 2 ? "Finish" : "Next cup"}
            </button>
          </div>
        </div>
      )}
      <div className="mt-4 border-t border-line-subtle pt-3">
        <p className="text-sm text-ink">
          <strong className="font-semibold">No camera here.</strong> You pick the face with a button. In the desktop app, the camera reads
          your real face.
        </p>
        <CupNote />
      </div>
    </main>
  );
}
