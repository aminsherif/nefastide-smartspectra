import { useEffect, useState } from "react";
import { mayShortcut } from "@/design/comfort.mjs";
import { startStory } from "@/cups/story.mjs";
import { SAMPLE_CLOTH } from "@/cups/weave.mjs";
import { CupRounds, CupScene } from "./cup-scene";
import { useFocusHeading } from "./focus-heading";
import { useComfort } from "./use-comfort";
import { Kbd, Wordmark, buttonClass } from "./screen";

/** An untouched table, for the picture on this page. */
const STORY = startStory();

export function HomeScreen({
  draftKey,
  calibrated,
  onSettings,
  onCameraTest,
  onLiveMirror,
  onThreeCups,
  onPractice,
  onSelfTest,
  onJudge,
}: {
  draftKey: string;
  calibrated: boolean;
  onSettings: () => void;
  onCameraTest: () => void;
  onLiveMirror: () => void;
  onThreeCups: () => void;
  onPractice: () => void;
  onSelfTest: () => void;
  onJudge: () => void;
}) {
  const headingRef = useFocusHeading();
  const { shortcutsOn } = useComfort();
  const [keyLine, setKeyLine] = useState("");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || !mayShortcut(shortcutsOn, event)) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "c" || event.key === "C") onCameraTest();
      if (event.key === "l" || event.key === "L") onLiveMirror();
      if (event.key === "3") onThreeCups();
      if (event.key === "p" || event.key === "P") onPractice();
      if (event.key === "t" || event.key === "T") onSelfTest();
      if (event.key === "j" || event.key === "J") onJudge();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcutsOn, onCameraTest, onLiveMirror, onThreeCups, onPractice, onSelfTest, onJudge]);

  useEffect(() => {
    const bridge = window.kindib;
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

  const practise = [
    { name: "Live mirror", shortcut: "L", note: "See your face change the sentence.", go: onLiveMirror },
    { name: "Practice", shortcut: "P", note: "Sign one card at a time.", go: onPractice },
    { name: "Self test", shortcut: "T", note: "24 prompts, then a result.", go: onSelfTest },
  ];

  return (
    <main className="cup-page">
      <header className="cup-bar">
        <Wordmark />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="text-sm text-muted">
            {[calibrated ? "Calibration ready" : "", keyLine].filter(Boolean).join(" · ")}
          </p>
          <button type="button" className={buttonClass("secondary")} onClick={onSettings}>
            Settings
          </button>
        </div>
      </header>
      <section className="cup-stage cup-stage-home">
        <CupScene story={STORY} mood="asking" cloth={SAMPLE_CLOTH} />
        <div className="cup-hero">
          <h1 ref={headingRef} tabIndex={-1}>
            In sign language, your eyebrows ask the question.
          </h1>
          <p>A coffee game for people learning American Sign Language.</p>
          <button type="button" className="play-tag" aria-keyshortcuts={shortcutsOn ? "3" : undefined} onClick={onThreeCups}>
            Play Three Cups
            {/* The key is in aria-keyshortcuts, so the name stays "Play Three Cups". */}
            <span aria-hidden="true">{shortcutsOn ? <Kbd>3</Kbd> : null}</span>
          </button>
        </div>
        <CupRounds place="wall" />
      </section>
      <CupRounds place="below" />
      <nav aria-label="Screens" className="mt-5">
        <h2 className="cup-quote">Practice the same faces</h2>
        <div className="mt-2 grid gap-x-8 sm:grid-cols-3">
          {practise.map((item) => (
            <button key={item.name} type="button" className="home-row" onClick={item.go}>
              <span className="flex items-center justify-between gap-2 text-base font-semibold text-ink">
                {item.name} {shortcutsOn ? <Kbd>{item.shortcut}</Kbd> : null}
              </span>
              <span className="mt-0.5 block text-sm text-muted">{item.note}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-muted">
          <button type="button" className="home-link" onClick={onCameraTest}>
            Camera test {shortcutsOn ? <Kbd>C</Kbd> : null}
          </button>
          <button type="button" className="home-link" onClick={onJudge}>
            Judge mode (no camera) {shortcutsOn ? <Kbd>J</Kbd> : null}
          </button>
          <span className="sm:ml-auto">Presage SmartSpectra reads your eyebrows and head, never hands, emotions, or health. No video is saved.</span>
        </p>
      </nav>
    </main>
  );
}
