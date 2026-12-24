import { useEffect, useRef, useState } from "react";
import { PANEL_COLUMNS, SAMPLE_CLOTH, clothSource, pickedPanel, type Panel } from "@/cups/weave.mjs";
import { FinishedCloth } from "./cloth";
import { FACES, FACE_NAME, currentCup, guestMood, nextCup, speak, startStory, type FaceSaid } from "@/cups/story.mjs";
import { CupEnding, CupHeading, CupNote, CupScene, FaceIcon, GuestReply, SameSigns } from "./cup-scene";
import { useFocusHeading } from "./focus-heading";
import { SoundSwitch } from "./sound-switch";
import { useTableSound } from "./use-table-sound";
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
  /** A finished cloth lies on the table until the first face starts a new one. */
  const [example, setExample] = useState(true);
  const { sound, soundOn, toggle } = useTableSound();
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
    return () => {
      window.clearInterval(weaveRef.current);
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
    setExample(false);
    weave(face);
    if (face === cup.wants) sound.pour();
    else sound.wrong();
    setStory(speak(story, face).story);
    setSaid(face);
  }

  function goOn() {
    setExample(false);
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
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-xl text-ink sm:text-2xl">
            Three Cups
          </h1>
          <p className="whitespace-nowrap text-xs font-semibold uppercase text-accent">{clothSource(true).label}</p>
        </div>
        <div className="action-row">
          <SoundSwitch soundOn={soundOn} onToggle={toggle} />
          <button type="button" className={buttonClass("secondary")} onClick={onBack}>
            {backLabel}
          </button>
        </div>
      </header>
      {story.over ? null : <p className="cup-caption">In sign language, your eyebrows ask the question.</p>}
      <section className={`cup-stage cup-time-${story.index}${story.over ? " cup-stage-end" : ""}`}>
        <CupScene story={story} mood={mood} pouring={!story.over && said === cup.wants} cloth={example ? SAMPLE_CLOTH : cloth} />
        <div className="cup-bubble" aria-live="polite">
          {story.over ? <CupEnding story={story} /> : null}
          {!story.over && !reaction ? <CupHeading story={story} /> : null}
          {!story.over && reaction ? <GuestReply story={story} reaction={reaction} /> : null}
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
              headingRef.current?.focus({ preventScroll: true });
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
          <div className="face-row">
            <div className="face-choices" role="group" aria-label="Pick a face">
              {FACES.map((face) => (
                <button
                  key={face}
                  type="button"
                  aria-pressed={said === face}
                  className="face-choice"
                  onClick={() => choose(face)}
                >
                  <FaceIcon face={face} />
                  {FACE_NAME[face][0].toUpperCase() + FACE_NAME[face].slice(1)}
                </button>
              ))}
            </div>
            <button type="button" className={`${buttonClass(served ? "primary" : "ghost")} min-h-[50px]`} onClick={goOn}>
              {!served ? "Skip this cup" : story.index === 2 ? "Finish" : "Next cup"}
            </button>
          </div>
        </div>
      )}
      <CupNote>
        <strong className="font-semibold text-ink">No camera here: you pick the face.</strong>
      </CupNote>
    </main>
  );
}
