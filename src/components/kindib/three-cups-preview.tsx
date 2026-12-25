import { useEffect, useRef, useState } from "react";
import { PANEL_COLUMNS, SAMPLE_CLOTH, clothSource, pickedMeters, pickedPanel, type Panel } from "@/cups/weave.mjs";
import { createStepGate } from "@/cups/flow.mjs";
import { mayShortcut, motionIsCalm } from "@/design/comfort.mjs";
import { SCOPE_NOTE } from "@/practice/cards.mjs";
import { CeremonyRecord } from "./cloth";
import { ComfortDetails } from "./comfort";
import { CEREMONY_LINE, CUP_FACES, FACE_NAME, currentCup, guestMood, nextCup, speak, startStory, type CupFace } from "@/cups/story.mjs";
import { AnswerRoom, CupEnding, CupHeading, CupNote, CupRounds, CupScene, FaceIcon, FaceTile, GuestReply, SameSigns, WhyRoom } from "./cup-scene";
import { focusTitle, useFocusHeading } from "./focus-heading";
import { NextButton } from "./next-button";
import { SoundCaption, SoundSwitch } from "./sound-switch";
import { TableMeter } from "./table-meter";
import { systemIsCalm, useComfort } from "./use-comfort";
import { useTableSound } from "./use-table-sound";
import { Wordmark, buttonClass, noStraySelection } from "./screen";

/** The wrong face first shows the whole idea in two presses: the same signs, and another meaning. */
const FIRST_TRY = "Try a neutral face first, then raised brows.";
const NO_CLOTH: Panel[] = [[], [], []];

/** The same story and the same guest, with buttons in place of the camera. */
export function ThreeCupsPreview({
  onBack,
  backLabel = "Back",
  liveUrl = "",
}: {
  onBack: () => void;
  backLabel?: string;
  /** Where to get the camera version. The desktop app already is that version. */
  liveUrl?: string;
}) {
  const headingRef = useFocusHeading();
  const { shortcutsOn, calmMotion } = useComfort();
  const [story, setStory] = useState(startStory);
  const [said, setSaid] = useState<CupFace | null>(null);
  const [cloth, setCloth] = useState(NO_CLOTH);
  /** A finished cloth lies on the table until the first face starts a new one. */
  const [example, setExample] = useState(true);
  const { play, caption, soundOn, toggle } = useTableSound();
  /** How far the last picked face has been woven, for the table edge. */
  const [woven, setWoven] = useState(0);
  const weaveRef = useRef(0);
  const [step] = useState(() => createStepGate());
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
  function weave(face: CupFace) {
    const at = story.index;
    const panel = pickedPanel(face);
    const put = (part: Panel) => setCloth((now) => now.map((old, index) => (index === at ? part : old)));
    window.clearInterval(weaveRef.current);
    if (motionIsCalm(calmMotion, systemIsCalm())) {
      put(panel);
      setWoven(PANEL_COLUMNS);
      return;
    }
    let shown = 0;
    setWoven(0);
    weaveRef.current = window.setInterval(() => {
      shown += 2;
      put(panel.slice(0, shown));
      setWoven(shown);
      if (shown >= PANEL_COLUMNS) window.clearInterval(weaveRef.current);
    }, 33);
  }

  function choose(face: CupFace) {
    // The guest has already answered this face.
    if (face === said) return;
    setExample(false);
    weave(face);
    play(face === cup.wants ? "pour" : "wrong");
    setStory(speak(story, face).story);
    setSaid(face);
  }

  /** Keys 1 to 4 pick a face, in the order of the buttons. */
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  useEffect(() => {
    if (story.over) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || !mayShortcut(shortcutsOn, event)) return;
      const face = CUP_FACES[Number(event.key) - 1];
      if (!face) return;
      event.preventDefault();
      chooseRef.current(face);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [story.over, shortcutsOn]);

  function goOn() {
    if (!step(performance.now())) return;
    setExample(false);
    if (cloth[story.index].length > 0 && said) {
      window.clearInterval(weaveRef.current);
      setCloth(cloth.map((old, index) => (index === story.index ? pickedPanel(said) : old)));
    }
    setStory(nextCup(story));
    setSaid(null);
    focusTitle(headingRef.current);
  }

  // On a zoomed page the faces are further down than the guest. The answer must be in the window.
  const stageRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const stage = stageRef.current;
    if (said && stage && stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: "start" });
  }, [said]);

  return (
    <main className="cup-page cup-page-play" onMouseDown={noStraySelection}>
      <header className="cup-bar">
        <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-xl text-ink sm:text-2xl">
            Three Cups
          </h1>
          <p className="whitespace-nowrap text-sm font-semibold text-accent sm:uppercase">
            {clothSource(true).label}
            <span className="max-md:hidden"> · you pick the face</span>
          </p>
          {liveUrl ? (
            <p className="whitespace-nowrap text-sm leading-snug text-muted max-lg:hidden">
              Practice for sign language learners.
              <br />
              In the desktop app, SmartSpectra reads your face.
            </p>
          ) : null}
        </div>
        <div className="action-row">
          <SoundSwitch soundOn={soundOn} onToggle={toggle} />
          <button type="button" className={`${buttonClass("secondary")} max-sm:hidden`} onClick={onBack}>
            {backLabel}
          </button>
        </div>
      </header>
      {story.over ? null : (
        <div className="cup-claim">
          <p className="cup-caption">In sign language, <span>your eyebrows ask the question.</span></p>
          <p className="cup-scope">{SCOPE_NOTE}</p>
          <p className="cup-scope cup-scope-phone">{liveUrl ? "Practice for sign language learners. " : ""}{CEREMONY_LINE}</p>
        </div>
      )}
      <section ref={stageRef} className={`cup-stage cup-time-${story.index}${story.over ? " cup-stage-end" : ""}`}>
        <CupScene story={story} mood={mood} pouring={!story.over && said === cup.wants} cloth={example ? SAMPLE_CLOTH : cloth} />
        <div className="cup-bubble" aria-live="polite">
          <div>
            {story.over ? <CupEnding story={story} /> : null}
            {!story.over && !reaction ? <CupHeading story={story} /> : null}
            {!story.over && reaction ? <GuestReply story={story} reaction={reaction} /> : null}
            {!story.over && reaction ? <SameSigns story={story} /> : null}
          </div>
          {story.over ? null : <AnswerRoom />}
        </div>
        {story.over ? null : <CupRounds at={story.index} place="wall" />}
        <SoundCaption text={caption} />
      </section>
      {story.over ? null : <TableMeter cup={cup} meters={pickedMeters(said ?? "neutral", woven)} seen simulated />}
      {story.over ? (
        <div>
          <CeremonyRecord story={story} panels={cloth} picked />
          <div className="action-row mt-4">
            <button
              type="button"
              className={buttonClass("primary")}
              onClick={() => {
                if (!step(performance.now())) return;
                setCloth(NO_CLOTH);
                setStory(startStory());
                setSaid(null);
                focusTitle(headingRef.current);
              }}
            >
              Start over
            </button>
            {liveUrl ? (
              <a className={`${buttonClass("secondary")} inline-flex items-center`} href={liveUrl} rel="noreferrer">
                Run it with your own face
              </a>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="mt-3 sm:mt-4">
          <div className="cup-why">
            <p id="cup-why">{reaction ? reaction.why : story.index === 0 ? FIRST_TRY : "Which face do you make?"}</p>
            <WhyRoom />
          </div>
          <div className="face-row">
            <div className={`cup-colors cup-time-${story.index} face-choices`} role="group" aria-label="Pick a face">
              {CUP_FACES.map((face, at) => (
                <button
                  key={face}
                  type="button"
                  aria-pressed={said === face}
                  aria-keyshortcuts={shortcutsOn ? String(at + 1) : undefined}
                  className="face-choice"
                  onClick={() => choose(face)}
                >
                  <FaceTile face={face} />
                  {FACE_NAME[face][0].toUpperCase() + FACE_NAME[face].slice(1)}
                </button>
              ))}
            </div>
            {served ? (
              <NextButton describedBy="cup-why" className="min-h-[50px]" onClick={goOn}>
                {story.index === 2 ? "Finish" : "Next cup"}
              </NextButton>
            ) : (
              <button type="button" className={`${buttonClass("ghost")} min-h-[50px]`} onClick={goOn}>
                Skip this cup
              </button>
            )}
          </div>
        </div>
      )}
      {story.over ? null : <CupRounds at={story.index} place="below" />}
      {/* A phone has room for one button beside the title, so this one waits here. */}
      <button type="button" className="signals-door sm:hidden" onClick={onBack}>
        {backLabel}
        <span aria-hidden="true">
          <FaceIcon face="up" />
          <FaceIcon face="nod" />
          <FaceIcon face="shake" />
        </span>
      </button>
      <footer className="cup-colors cup-foot">
        {liveUrl ? (
          <p className="foot-word" lang="am" aria-hidden="true">
            ቅንድብ
          </p>
        ) : null}
        <CupNote>
        <strong className="mb-1 block text-sm font-semibold text-ink">
          No camera here: you pick the face{shortcutsOn ? ", or press 1 to 4" : ""}. In the desktop app, Presage SmartSpectra reads your webcam and your own brows and head move the table edge.
        </strong>
        {liveUrl ? <>Kindib (<span lang="am">ቅንድብ</span>) is Amharic for “eyebrow”. </> : null}
        </CupNote>
      </footer>
      {/* The desktop app has these in Settings. */}
      {liveUrl ? <ComfortDetails /> : null}
    </main>
  );
}
