import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { mayShortcut } from "@/design/comfort.mjs";
import { spaceAction, timelineDirection } from "@/judge/controls.mjs";
import {
  PLAYBACK_SPEEDS,
  frameIndexAtTime,
  nearestFrameIndex,
  runSample,
  scaledPlaybackMs,
  stepPlaybackSpeed,
  stepTimeline,
} from "@/judge/play.mjs";
import sampleDataUrl from "@/judge/sample-data.json?url";
import { MAX_SAMPLE_BYTES, REPO_URL, loadSample, profileSummary, sampleFileName, sampleOrigin, toSavedSample } from "@/judge/sample.mjs";
import { GRAMMAR_CONTRAST, grammarSignalForSentence, meterMarks, spokenSentence } from "@/mirror/sentence.mjs";
import { ASL_NOTE, FACE_ONLY_NOTE, cardsFor } from "@/practice/cards.mjs";
import type { shapeSignalChart } from "@/practice/signal-chart.mjs";
import { FACES, type FaceSaid } from "@/cups/story.mjs";
import { CLOTH_ROWS, PANEL_COLUMNS, pickedPanel, type Panel } from "@/cups/weave.mjs";
import { ClothPanel } from "./cloth";
import { FaceTile } from "./cup-scene";
import { DraftMark } from "./face-pair";
import { drawGuestFace } from "./guest-canvas";
import { ShortcutSwitch } from "./comfort";
import { ComfortDetails } from "./comfort";
import { useComfort, useTheme } from "./use-comfort";
import { useFocusHeading } from "./focus-heading";
import { SignalMeter, Wordmark, buttonClass } from "./screen";
import { SignalChart } from "./signal-chart";
import { useCalm } from "./use-calm";

const MARKS = meterMarks();
const LOADING_LINE = "Loading the sample.";
const EMPTY_LINE = "Nothing to play.";

type Chart = ReturnType<typeof shapeSignalChart>;
type Meters = { up: number; lowered: number; shake: number; nod: number };
type View = {
  tMs: number;
  sectionId: string;
  hero: string;
  why: string;
  holding: boolean;
  points: ({ x: number; y: number } | null)[];
  chart: Chart | null;
  meters: Meters;
};

const METER_ROWS = [
  ["up", "Brows up"],
  ["lowered", "Brows lowered"],
  ["shake", "Head shake"],
  ["nod", "Nod"],
] as const;

/** What each part of the built-in sample weaves into the timeline. The other parts stay bare cloth. */
const SECTION_PANEL: Record<string, Panel> = {
  neutral: pickedPanel("neutral"),
  "brows-up": pickedPanel("up"),
  "brows-lowered": pickedPanel("lowered"),
  shake: pickedPanel("shake"),
  nod: pickedPanel("nod"),
};
const BARE: Panel = [];

/** The list is about sentences already, so a short name is enough to see. */
const shortTitle = (title: string) => title.replace(/ sentence$/, "");

const isFace = (signal: string): signal is FaceSaid => (FACES as string[]).includes(signal);

const SIGNAL_FACE: Record<string, string> = {
  up: "Brows up",
  lowered: "Brows lowered",
  shake: "Head shake",
  nod: "Nod",
};

function toolClass(active = false) {
  const base = "whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-medium min-h-11 min-w-11 max-sm:flex-1";
  return active
    ? `${base} border border-accent bg-accent text-accent-ink`
    : `${base} border border-line text-ink hover:bg-raised`;
}

function speedClass(active: boolean) {
  const base = "min-h-11 min-w-11 whitespace-nowrap px-3 py-1 text-sm font-semibold max-sm:flex-1";
  return active ? `${base} bg-accent text-accent-ink` : `${base} text-ink hover:bg-raised`;
}

function utilClass(active = false) {
  const base = "whitespace-nowrap rounded-md border px-2.5 py-1 text-sm font-medium min-h-11 max-sm:px-0";
  return active
    ? `${base} border-accent bg-accent text-accent-ink`
    : `${base} border-transparent text-ink underline underline-offset-4 hover:bg-raised`;
}

function speedLabel(rate: number) {
  if (rate === 0.5) return "0.5×";
  if (rate === 2) return "2×";
  return "1×";
}

function clock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function Meters({ meters }: { meters: Meters }) {
  return (
    <div className="grid gap-1.5">
      {METER_ROWS.map(([key, label]) => (
        <SignalMeter key={key} label={label} value={meters[key]} mark={MARKS[key]} />
      ))}
      <p className="text-sm text-muted">The diamond is your mark.</p>
    </div>
  );
}

function GrammarContrast({ sentence }: { sentence: string }) {
  const [language, setLanguage] = useState<"ASL" | "EthSL">("ASL");
  const active = grammarSignalForSentence(sentence);
  const eth = cardsFor("EthSL");
  const rows =
    language === "ASL"
      ? GRAMMAR_CONTRAST.map((row) => ({ key: row.signal, signal: row.signal, face: row.face, line: row.sentence, meaning: row.meaning || "statement", draft: false }))
      : eth.map((card) => ({ key: card.id, signal: card.signal as string, face: SIGNAL_FACE[card.signal] ?? card.signal, line: card.prompt, meaning: card.meaning, draft: card.draft }));
  return (
    <section className="contrast" aria-labelledby="grammar-contrast-title">
      <div className="contrast-head">
        <h2 id="grammar-contrast-title" className="cup-quote">
          How the face changes the sentence
        </h2>
        <div className="flex gap-1" role="group" aria-label="Grammar language">
          {(["ASL", "EthSL"] as const).map((name) => (
            <button key={name} type="button" aria-pressed={language === name} className="deck-choice" onClick={() => setLanguage(name)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <ul className="cup-colors contrast-cast">
        {rows.map((card) => {
          const current = card.signal === active;
          return (
            <li key={card.key} aria-current={current ? "true" : undefined}>
              {isFace(card.signal) ? <FaceTile face={card.signal} /> : null}
              <div>
                <p className="contrast-line">
                  {language === "EthSL" ? <span lang="am">{card.line}</span> : card.line}
                </p>
                <p className="contrast-face">
                  <strong>{current ? `Now: ${card.face}` : card.face}</strong> {card.meaning}
                </p>
                {card.draft ? <DraftMark className="mt-1" /> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm leading-snug text-muted">{language === "ASL" ? ASL_NOTE : FACE_ONLY_NOTE}</p>
    </section>
  );
}

export function JudgeScreen({
  onBack,
  onThreeCups,
}: {
  onBack?: () => void;
  onThreeCups?: () => void;
}) {
  const shownTheme = useTheme();
  const [sample, setSample] = useState<unknown>(null);
  const [builtin, setBuiltin] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [builtinPhase, setBuiltinPhase] = useState<"loading" | "ready" | "error">("loading");
  const [builtinError, setBuiltinError] = useState("");
  const [builtinTick, setBuiltinTick] = useState(0);
  const builtinCache = useRef<unknown>(null);
  const inflightRef = useRef(false);
  const activeRef = useRef(true);
  const played = useMemo(() => runSample(sample), [sample]);
  const views = useMemo(() => (played.ok ? (played.views as View[]) : []), [played]);
  const sections = useMemo(() => {
    if (!sample || typeof sample !== "object" || !("sections" in sample)) return [];
    const list = (sample as { sections?: unknown }).sections;
    if (!Array.isArray(list)) return [];
    return list.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const id = (item as { id?: unknown }).id;
      const title = (item as { title?: unknown }).title;
      const startMs = (item as { startMs?: unknown }).startMs;
      const endMs = (item as { endMs?: unknown }).endMs;
      if (typeof id !== "string" || typeof title !== "string") return [];
      return [
        {
          id,
          title,
          startMs: typeof startMs === "number" ? startMs : 0,
          endMs: typeof endMs === "number" ? endMs : 0,
        },
      ];
    });
  }, [sample]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showNumbers, setShowNumbers] = useState(false);
  const [liveLine, setLiveLine] = useState("");
  /** Dragging the timeline runs through many sentences. Only where it stops needs saying. */
  const calmLine = useCalm(liveLine, 1500);
  const [speed, setSpeed] = useState<(typeof PLAYBACK_SPEEDS)[number]>(1);
  const [helpOpen, setHelpOpen] = useState(false);
  const { shortcutsOn } = useComfort();
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const helpCloseRef = useRef<HTMLButtonElement>(null);
  const wasHelpOpenRef = useRef(false);
  const [seekGen, setSeekGen] = useState(0);
  const seekingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const view = views[Math.min(index, Math.max(0, views.length - 1))];
  const label = played.label || "SIMULATED SAMPLE";
  const duration = played.ok ? played.durationMs : 0;
  const sectionIndex = sections.findIndex((section) => section.id === view?.sectionId);
  const section = sectionIndex >= 0 ? sections[sectionIndex] : null;
  const lostSpans = useMemo(() => {
    const spans: { start: number; end: number }[] = [];
    let open: number | null = null;
    for (const item of views) {
      const lost = !item.points.some(Boolean);
      if (lost && open == null) open = item.tMs;
      if (!lost && open != null) {
        spans.push({ start: open, end: item.tMs });
        open = null;
      }
    }
    if (open != null) spans.push({ start: open, end: duration });
    return spans;
  }, [views, duration]);

  function seekTo(timeMs: number) {
    const times = views.map((item) => item.tMs);
    const next = nearestFrameIndex(times, timeMs);
    setIndex((current) => (current === next ? current : next));
  }

  function endSeek() {
    if (!seekingRef.current) return;
    seekingRef.current = false;
    setSeekGen((value) => value + 1);
  }

  useEffect(() => {
    if (!playing || views.length === 0) return undefined;
    const times = views.map((item) => item.tMs);
    const startIndex = Math.min(Math.max(index, 0), times.length - 1);
    if (startIndex >= times.length - 1) {
      setPlaying(false);
      return undefined;
    }
    const startMs = times[startIndex] ?? 0;
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      if (seekingRef.current) {
        frame = window.requestAnimationFrame(tick);
        return;
      }
      const elapsed = scaledPlaybackMs(now - startedAt, speed);
      const next = frameIndexAtTime(times, startMs + elapsed);
      if (next > startIndex) {
        const last = times.length - 1;
        const endMs = times[last] ?? startMs;
        if (next >= last && endMs <= startMs + elapsed) {
          setIndex(last);
          setPlaying(false);
          return;
        }
        setIndex(next);
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, index, views, speed, seekGen]);

  useLayoutEffect(() => {
    if (helpOpen) helpCloseRef.current?.focus();
  }, [helpOpen]);

  // Before the title would take the focus that the closed dialog had.
  useLayoutEffect(() => {
    if (wasHelpOpenRef.current && !helpOpen) helpButtonRef.current?.focus();
    wasHelpOpenRef.current = helpOpen;
  }, [helpOpen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    drawGuestFace(canvas, view.points, showNumbers);
  }, [view, showNumbers, shownTheme]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (helpOpen) {
        if (event.key === "Escape" || (event.key === "?" && shortcutsOn)) {
          event.preventDefault();
          setHelpOpen(false);
          return;
        }
        const dialog = document.getElementById("keyboard-shortcuts-dialog");
        const items = dialog
          ? Array.from(dialog.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea")).filter(
              (el) => !el.hasAttribute("disabled"),
            )
          : [];
        if (event.key === "Tab") {
          event.preventDefault();
          if (items.length === 0) return;
          const first = items[0];
          const last = items[items.length - 1];
          const active = document.activeElement;
          if (!dialog?.contains(active) || items.length === 1) {
            (event.shiftKey ? last : first)?.focus();
            return;
          }
          const index = items.indexOf(active as HTMLElement);
          const next = event.shiftKey
            ? items[(index - 1 + items.length) % items.length]
            : items[(index + 1) % items.length];
          next?.focus();
          return;
        }
        if (!dialog?.contains(document.activeElement)) event.preventDefault();
        return;
      }
      if (event.key === "Escape") {
        if (!onBack) return;
        event.preventDefault();
        onBack();
        return;
      }
      // Ctrl+R and the like belong to the browser.
      if (!mayShortcut(shortcutsOn, event)) return;
      const tag = (event.target as HTMLElement | null)?.tagName ?? "";
      if (spaceAction(tag) === "ignore") return;
      if (event.key === "?") {
        event.preventDefault();
        setHelpOpen((value) => !value);
      } else if (event.key === ",") {
        event.preventDefault();
        setSpeed((value) => stepPlaybackSpeed(value, -1));
      } else if (event.key === ".") {
        event.preventDefault();
        setSpeed((value) => stepPlaybackSpeed(value, 1));
      } else if (event.key === " ") {
        if (spaceAction(tag) !== "play") return;
        event.preventDefault();
        setPlaying((value) => !value);
      } else if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        setIndex(0);
      } else if (event.key === "ArrowRight" || event.key === "s" || event.key === "S") {
        event.preventDefault();
        setPlaying(false);
        setIndex((current) => Math.min(views.length - 1, current + 1));
      } else if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
        event.preventDefault();
        setPlaying(false);
        setIndex((current) => Math.max(0, current - 1));
      } else if (/^[1-9]$/.test(event.key)) {
        const nextSection = sections[Number(event.key) - 1];
        if (!nextSection) return;
        event.preventDefault();
        const next = views.findIndex((item) => item.sectionId === nextSection.id);
        if (next >= 0) setIndex(next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sections, views, onBack, helpOpen, shortcutsOn]);

  useEffect(() => {
    if (builtinCache.current) {
      if (activeRef.current) {
        setSample(builtinCache.current);
        setBuiltinPhase("ready");
        setBuiltinError("");
      }
      return undefined;
    }
    const controller = new AbortController();
    const { signal } = controller;
    inflightRef.current = true;
    let stopped = false;
    if (activeRef.current) {
      setBuiltinPhase("loading");
      setBuiltinError("");
    }
    void (async () => {
      try {
        const response = await fetch(sampleDataUrl, { signal });
        if (!response.ok) throw new Error("The simulated sample could not be loaded.");
        let parsed: unknown;
        try {
          parsed = await response.json();
        } catch {
          throw new Error("The simulated sample is not valid JSON.");
        }
        const loaded = loadSample(parsed);
        if (!loaded.ok) throw new Error(loaded.reason);
        const prepared = runSample(loaded.sample);
        if (!prepared.ok) {
          throw new Error(prepared.reason || "The simulated sample could not be played.");
        }
        builtinCache.current = loaded.sample;
        if (stopped || !activeRef.current) return;
        setSample(loaded.sample);
        setBuiltin(true);
        setPlaying(false);
        setIndex(0);
        setBuiltinPhase("ready");
        setBuiltinError("");
      } catch (error) {
        if (stopped || signal.aborted) return;
        if (!activeRef.current) return;
        const message =
          error instanceof Error && error.message
            ? error.message
            : "The simulated sample could not be loaded.";
        setBuiltinPhase("error");
        setBuiltinError(message);
      } finally {
        if (!stopped) inflightRef.current = false;
      }
    })();
    return () => {
      stopped = true;
      inflightRef.current = false;
      controller.abort();
    };
  }, [builtinTick]);

  function jump(id: string) {
    const next = views.findIndex((item) => item.sectionId === id);
    if (next >= 0) setIndex(next);
  }

  function download() {
    const body = toSavedSample(sample);
    const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${sampleFileName(body.source)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function useBuiltin() {
    setLoadError("");
    setPlaying(false);
    setIndex(0);
    activeRef.current = true;
    setBuiltin(true);
    if (builtinCache.current) {
      setSample(builtinCache.current);
      setBuiltinPhase("ready");
      setBuiltinError("");
      return;
    }
    setSample(null);
    setBuiltinPhase("loading");
    setBuiltinError("");
    if (!inflightRef.current) setBuiltinTick((tick) => tick + 1);
  }

  async function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_SAMPLE_BYTES) {
      setLoadError("The sample file is too large (max 25 MB).");
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setLoadError("The file is not valid JSON.");
      return;
    }
    const loaded = loadSample(parsed);
    if (!loaded.ok) {
      setLoadError(loaded.reason);
      return;
    }
    setLoadError("");
    setPlaying(false);
    setIndex(0);
    activeRef.current = false;
    setBuiltin(false);
    setSample(loaded.sample);
  }

  const headingRef = useFocusHeading();
  const hero = view?.hero || (builtin && builtinPhase === "loading" ? LOADING_LINE : EMPTY_LINE);
  const sectionId = view?.sectionId ?? "";
  const sectionTitle = section?.title ?? "";
  useEffect(() => {
    const sectionName = sectionTitle ? `${sectionIndex + 1}. ${sectionTitle}` : "";
    // With no sample, the loading or error line below says so.
    const empty = hero === LOADING_LINE || hero === EMPTY_LINE;
    const next = empty ? "" : [sectionName, spokenSentence(hero)].filter(Boolean).join(". ");
    setLiveLine((current) => (current === next ? current : next));
  }, [sectionId, hero, sectionTitle, sectionIndex]);
  const faceOn = Boolean(view?.points.some((point) => point));
  const frames = sample && typeof sample === "object" && "frames" in sample ? sample.frames : null;
  const frameCount = Array.isArray(frames) ? frames.length : 0;
  const profileNote = profileSummary(sample);
  const showStartCue = builtin && !playing && index === 0 && views.length > 0;
  const heroClass =
    hero.length > 48
      ? "text-xl leading-tight text-ink"
      : "text-2xl leading-tight text-ink lg:text-3xl";

  return (
    <main className="mx-auto judge-page flex w-full max-w-[1200px] flex-col px-5 py-1.5">
      <div inert={helpOpen} className="flex flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* On a narrow phone the logo stands without its name, so the label and Back fit beside it. */}
        <div className={`flex w-full min-w-0 items-center gap-3 sm:w-auto ${onBack ? "max-[400px]:[&_.wordmark_span]:sr-only" : ""}`}>
          <Wordmark />
          <span className="whitespace-nowrap text-sm font-semibold text-accent">
            {label}
          </span>
          {onBack ? (
            <button type="button" className={`${buttonClass("secondary")} ml-auto sm:hidden`} onClick={onBack}>
              Back
            </button>
          ) : null}
        </div>
        <div className="flex w-full min-w-0 items-center justify-between gap-x-5 gap-y-2 max-sm:flex-wrap sm:ml-auto sm:w-auto">
          {onBack ? (
            <button type="button" className={`${buttonClass("secondary")} hidden sm:block`} onClick={onBack}>
              Back
            </button>
          ) : null}
          {onThreeCups ? (
            <button type="button" className={buttonClass("secondary")} onClick={onThreeCups}>
              Three Cups
            </button>
          ) : null}
        </div>
      </header>
      <h1 ref={headingRef} tabIndex={-1} className={`mt-3 sm:mt-2 ${heroClass}`}>
        {showStartCue ? "Press Play to watch the sentence change." : hero}
      </h1>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {calmLine}
      </p>
      {showStartCue || (view?.why && view.why !== hero) ? (
        <p className="mt-1 max-w-4xl text-sm leading-tight text-ink">
          {showStartCue ? "A drawn face, moved by a script. It calibrates first, then its brows and head change the line." : view?.why}
        </p>
      ) : null}
      <div className="mt-3 grid grid-cols-1 items-start gap-x-8 gap-y-3 lg:grid-cols-[auto_minmax(0,1fr)]">
        <div>
          <canvas
            ref={canvasRef}
            width={640}
            height={480}
            role="img"
            className="cup-colors mx-auto aspect-[4/3] w-full max-w-[300px] lg:h-[250px] lg:w-auto lg:max-w-none"
            aria-label={
              faceOn
                ? showNumbers
                  ? "Drawing of a face, moved by face points, with landmark numbers. Not a photo."
                  : "Drawing of a face, moved by face points. Not a photo."
                : "No face"
            }
          />
          {/* Under the face, so a phone shows the sentence, the face, and Play together. */}
          <div className="mx-auto mt-2 flex max-w-[300px] items-center gap-1 lg:max-w-none" role="group" aria-label="Playback">
            <button type="button" className={toolClass(playing || showStartCue)} onClick={() => setPlaying((value) => !value)}>
              {playing ? "Pause" : "Play"}
            </button>
            <button type="button" className={toolClass(false)} onClick={() => setIndex(0)}>
              Restart
            </button>
            <button
              type="button"
              className={toolClass(false)}
              onClick={() => {
                setPlaying(false);
                setIndex((current) => Math.min(views.length - 1, current + 1));
              }}
            >
              Step
            </button>
          </div>
        </div>
        <div className="min-w-0">
          {view ? <Meters meters={view.meters} /> : null}
          {view?.chart ? (
            <div className="mt-1">
              <SignalChart chart={view.chart} compact />
            </div>
          ) : null}
          <GrammarContrast sentence={hero} />
        </div>
      </div>
      <div className="cup-colors deck">
      <div>
        <div className="flex items-baseline justify-between gap-3 text-sm text-ink">
          <p>
            <span className="deck-title">{section ? `${sectionIndex + 1}. ${section.title}` : "Judge mode"}</span>
            <span className="text-sm text-muted max-sm:block">
              {sample ? `${sampleOrigin((sample as { source?: unknown }).source, builtin)} · ` : null}
              {frameCount} frames · {profileNote}
            </span>
          </p>
          <p className="whitespace-nowrap">
            {clock(view?.tMs ?? 0)} of {clock(duration)}
          </p>
        </div>
        {/* The cloth is the track. The slider lies on it, 44 px high, and only its needle shows. */}
        <div className="cloth-track">
          <div className="own-colors cloth-track-cloth" aria-hidden="true">
            {sections.map((item) => {
              const left = duration > 0 ? (item.startMs / duration) * 100 : 0;
              const width = duration > 0 ? (Math.max(0, item.endMs - item.startMs) / duration) * 100 : 0;
              return (
                <svg
                  key={item.id}
                  viewBox={`${PANEL_COLUMNS / 4} 0 ${PANEL_COLUMNS / 2} ${CLOTH_ROWS}`}
                  preserveAspectRatio="none"
                  style={{ left: `${left}%`, width: `${width}%` }}
                >
                  <ClothPanel panel={(builtin ? SECTION_PANEL[item.id] : null) ?? BARE} at={0} />
                </svg>
              );
            })}
            {duration > 0
              ? lostSpans.map((span) => (
                  <span
                    key={`${span.start}-${span.end}`}
                    className="cloth-lost"
                    style={{
                      left: `${(span.start / duration) * 100}%`,
                      width: `${Math.max(0, ((span.end - span.start) / duration) * 100)}%`,
                    }}
                  />
                ))
              : null}
          </div>
        <input
          type="range"
          className="cloth-range block h-11 w-full"
          min={0}
          max={Math.max(duration, 1)}
          step={1}
          value={Math.min(Math.max(duration, 1), Math.max(0, Math.round(view?.tMs ?? 0)))}
          aria-label="Sample timeline"
          aria-valuetext={
            section && playing
              ? `${sectionIndex + 1}. ${section.title}`
              : section
                ? `${clock(view?.tMs ?? 0)} of ${clock(duration)}, ${sectionIndex + 1}. ${section.title}`
                : `${clock(view?.tMs ?? 0)} of ${clock(duration)}`
          }
          onPointerDown={(event) => {
            seekingRef.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const direction = timelineDirection(event.key);
            if (direction === 0) return;
            event.preventDefault();
            setPlaying(false);
            setIndex((current) => stepTimeline(views.map((item) => item.tMs), current, direction));
          }}
          onPointerUp={endSeek}
          onPointerCancel={endSeek}
          onChange={(event) => seekTo(Number(event.target.value))}
        />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="deck-speeds" role="group" aria-label="Playback speed">
          {PLAYBACK_SPEEDS.map((rate) => (
            <button
              key={rate}
              type="button"
              aria-pressed={speed === rate}
              className={speedClass(speed === rate)}
              onClick={() => setSpeed(rate)}
            >
              {speedLabel(rate)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
          <button
            type="button"
            className={utilClass(showNumbers)}
            onClick={() => setShowNumbers((value) => !value)}
          >
            {showNumbers ? "Hide numbers" : "Show numbers"}
          </button>
          <button type="button" className={utilClass(false)} onClick={() => fileRef.current?.click()}>
            Load sample
          </button>
          {builtin ? (
            <button type="button" className={utilClass(false)} onClick={download}>
              Save sample
            </button>
          ) : (
            <button type="button" className={utilClass(false)} onClick={useBuiltin}>
              Built-in sample
            </button>
          )}
          <button
            ref={helpButtonRef}
            type="button"
            className={utilClass(helpOpen)}
            aria-expanded={helpOpen}
            aria-controls="keyboard-shortcuts-dialog"
            onClick={() => setHelpOpen((value) => !value)}
          >
            Shortcuts
          </button>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(event) => void onPick(event)}
      />
      {builtin && builtinPhase === "loading" ? (
        <p role="status" className="mt-2 text-sm text-muted">
          Loading simulated sample…
        </p>
      ) : null}
      {builtin && builtinPhase === "error" ? (
        <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-sm text-accent">
          <p>{builtinError}</p>
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={useBuiltin}
          >
            Retry
          </button>
        </div>
      ) : null}
      {loadError ? (
        <p role="alert" className="mt-2 text-sm text-accent">
          {loadError}
        </p>
      ) : null}
      <nav className="mt-3" aria-label="Sample sections">
        <span className="sr-only">Sections</span>
        {/* Each part by its name. A phone has room for two side by side. */}
        <div className="deck-parts">
        {sections.map((item, number) => {
          const current = item.id === view?.sectionId;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={current ? "true" : undefined}
              aria-label={`${number + 1}. ${item.title}`}
              title={`${number + 1}. ${item.title}`}
              className="deck-part"
              onClick={() => jump(item.id)}
            >
              <b>{number + 1}</b> {shortTitle(item.title)}
            </button>
          );
        })}
        </div>
      </nav>
      </div>
      <p className="mt-2 text-sm text-muted sm:mt-1">
        {shortcutsOn ? "Space plays or pauses. Comma or period changes speed. ? lists shortcuts. " : "Single-key shortcuts are off. "}
        {onBack ? "Esc goes home. " : ""}
        <a className="inline-flex min-h-6 items-center underline" href={REPO_URL} rel="noreferrer">
          Source repository
        </a>
      </p>
      {/* The public page has no Settings, and neither does this screen for someone who has not agreed to the camera. */}
      {onThreeCups ? <ComfortDetails /> : null}
      </div>
      {helpOpen ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-3"
          onClick={() => setHelpOpen(false)}
        >
          <section
            id="keyboard-shortcuts-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="keyboard-shortcuts-title"
            className="w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-line bg-panel px-5 py-4 text-sm leading-snug text-ink"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="keyboard-shortcuts-title" className="text-xl">
                Keyboard shortcuts
              </h2>
              <button ref={helpCloseRef} type="button" className={buttonClass("secondary")} onClick={() => setHelpOpen(false)}>
                Close
              </button>
            </div>
            <ShortcutSwitch />
            <ul className="mt-2 list-disc pl-4">
              <li>Space plays or pauses when no button is focused.</li>
              {onBack ? <li>Esc goes home. Esc closes this panel first.</li> : <li>Esc closes this panel.</li>}
              <li>R restarts.</li>
              <li>S or Right steps forward one frame.</li>
              <li>A or Left steps back one frame.</li>
              <li>On the timeline, Left and Right move one second.</li>
              <li>1 to 9 jump to a section.</li>
              <li>Comma slows down. Period speeds up.</li>
              <li>? opens or closes this list.</li>
            </ul>
          </section>
        </div>
      ) : null}
    </main>
  );
}
