import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { mayShortcut } from "@/design/comfort.mjs";
import { USED_LANDMARKS } from "@/camera/brow-test.mjs";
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
import { DraftMark } from "./face-pair";
import { ShortcutSwitch } from "./comfort";
import { useComfort, useTheme, useThemePick } from "./use-comfort";
import { useFocusHeading } from "./focus-heading";
import { writeThemePref } from "./prefs";
import { SignalMeter, ThemePicker, Wordmark, buttonClass } from "./screen";
import { SignalChart } from "./signal-chart";
import { useCalm } from "./use-calm";
import { readCanvasColors } from "@/design/themes.mjs";

const MARKS = meterMarks();
const LOADING_LINE = "Loading the sample.";
const EMPTY_LINE = "Nothing to play.";
const USED = new Set<number>(USED_LANDMARKS);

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

const OUTLINE = [10, 454, 152, 234];
const LEFT_EYE = [33, 159, 133];
const RIGHT_EYE = [362, 386, 263];
const LEFT_BROW = [105, 55];
const RIGHT_BROW = [334, 285];
const METER_ROWS = [
  ["up", "Brows up"],
  ["lowered", "Brows lowered"],
  ["shake", "Head shake"],
  ["nod", "Nod"],
] as const;

const SECTION_BANDS = [14, 26, 18, 32, 22, 38].map(
  (amount) => `color-mix(in srgb, var(--color-accent) ${amount}%, var(--color-track))`,
);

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

function drawFace(canvas: HTMLCanvasElement, points: View["points"], showNumbers = false) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const colors = readCanvasColors(canvas);
  const width = canvas.width;
  const height = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, width, height);
  const at = (index: number) => points[index] ?? null;
  const outline = OUTLINE.map(at);
  if (outline.some((point) => !point)) {
    ctx.fillStyle = colors.ink;
    ctx.font = "600 48px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("No face", width / 2, height / 2);
    return;
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of outline) {
    if (!point) continue;
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const pad = 36;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const originX = (width - spanX * scale) / 2;
  const originY = (height - spanY * scale) / 2;
  const map = (point: { x: number; y: number }) => [
    originX + (point.x - minX) * scale,
    originY + (point.y - minY) * scale,
  ];
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const mapped = outline.map((point) => (point ? map(point) : [0, 0]));
  const topP = mapped[0] ?? [0, 0];
  const rightP = mapped[1] ?? [0, 0];
  const bottomP = mapped[2] ?? [0, 0];
  const leftP = mapped[3] ?? [0, 0];
  const cx = (leftP[0] + rightP[0]) / 2;
  const cy = (topP[1] + bottomP[1]) / 2;
  const rx = Math.max(1, Math.abs(rightP[0] - leftP[0]) / 2);
  const ry = Math.max(1, Math.abs(bottomP[1] - topP[1]) / 2);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  for (const eye of [LEFT_EYE, RIGHT_EYE]) {
    const pts = eye.map(at);
    if (pts.some((point) => !point)) continue;
    const [outer, lid, inner] = pts;
    if (!outer || !lid || !inner) continue;
    const [x0, y0] = map(outer);
    const [x1, y1] = map(lid);
    const [x2, y2] = map(inner);
    const midX = (x0 + x2) / 2;
    const midY = (y0 + y2) / 2;
    const eyeW = Math.hypot(x2 - x0, y2 - y0) || 1;
    let liftX = x1 - midX;
    let liftY = y1 - midY;
    const lift = Math.hypot(liftX, liftY);
    const minLift = eyeW * 0.42;
    if (lift < minLift) {
      if (lift < 0.01) {
        liftX = 0;
        liftY = -minLift;
      } else {
        liftX = (liftX / lift) * minLift;
        liftY = (liftY / lift) * minLift;
      }
    }
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(midX + liftX, midY + liftY, x2, y2);
    ctx.quadraticCurveTo(midX - liftX * 0.35, midY - liftY * 0.35, x0, y0);
    ctx.fillStyle = colors.ink;
    ctx.fill();
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(midX, midY + liftY * 0.15, Math.max(2.5, eyeW * 0.14), 0, Math.PI * 2);
    ctx.fillStyle = colors.bg;
    ctx.fill();
  }
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 8;
  for (const brow of [LEFT_BROW, RIGHT_BROW]) {
    const [a, b] = brow.map(at);
    if (!a || !b) continue;
    const [x0, y0] = map(a);
    const [x1, y1] = map(b);
    const dx = x1 - x0;
    const dy = y1 - y0;
    ctx.beginPath();
    ctx.moveTo(x0 - dx * 0.25, y0 - dy * 0.25);
    ctx.lineTo(x1 + dx * 0.25, y1 + dy * 0.25);
    ctx.stroke();
  }
  const nose = at(1);
  if (nose) {
    const [x, y] = map(nose);
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.quadraticCurveTo(x + 8, y + 6, x, y + 16);
    ctx.quadraticCurveTo(x - 8, y + 6, x, y - 10);
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.fillStyle = colors.accent;
  for (const point of points) {
    if (!point) continue;
    const [x, y] = map(point);
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!showNumbers) return;
  // The points around the eyes are too close for readable numbers, so the numbers stand at the sides, each with a line to its point.
  const size = (14 * width) / (canvas.clientWidth || width);
  const row = size * 1.25;
  ctx.font = `${size}px sans-serif`;
  ctx.textBaseline = "middle";
  ctx.lineWidth = 1.5;
  const marks = [...USED].flatMap((index) => {
    const point = points[index];
    if (!point) return [];
    const [x, y] = map(point);
    return [{ index, x, y }];
  });
  for (const side of ["left", "right"] as const) {
    const column = marks.filter((mark) => mark.x < cx === (side === "left")).sort((a, b) => a.y - b.y);
    const edge = side === "left" ? size * 2.2 : width - size * 2.2;
    ctx.textAlign = side === "left" ? "right" : "left";
    let next = row / 2;
    column.forEach((mark, at) => {
      const last = height - row * (column.length - at - 0.5);
      const y = Math.min(last, Math.max(next, mark.y - (row * (column.length - 1)) / 4));
      next = y + row;
      ctx.fillStyle = colors.ink;
      ctx.fillText(String(mark.index), edge, y);
      ctx.strokeStyle = colors.muted;
      ctx.beginPath();
      ctx.moveTo(edge + (side === "left" ? 6 : -6), y);
      ctx.lineTo(mark.x, mark.y);
      ctx.stroke();
    });
  }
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
  const rowClass = (current: boolean) =>
    current
      ? "grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-2 bg-raised px-2 py-1 text-sm leading-snug"
      : "grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-2 px-2 py-1 text-sm leading-snug";
  return (
    <section className="mt-3 min-w-0" aria-labelledby="grammar-contrast-title">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <h2 id="grammar-contrast-title" className="text-base text-ink">
            How the face changes the sentence
          </h2>
        </div>
        <div
          className="flex gap-1 sm:-mt-3 sm:-mb-1"
          role="group"
          aria-label="Grammar language"
        >
          {(["ASL", "EthSL"] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={language === name}
              className={
                language === name
                  ? "min-h-11 whitespace-nowrap rounded-md bg-accent px-2.5 py-1 text-sm font-medium text-accent-ink"
                  : "min-h-11 whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-medium text-ink hover:bg-raised"
              }
              onClick={() => setLanguage(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      {language === "ASL" ? (
        <ul className="mt-1 divide-y divide-line-subtle">
          {GRAMMAR_CONTRAST.map((row) => {
            const current = row.signal === active;
            return (
              <li key={row.signal} className={rowClass(current)} aria-current={current ? "true" : undefined}>
                <span className="font-medium text-ink">{current ? `Now: ${row.face}` : row.face}</span>
                <span className="min-w-0 text-muted">
                  {row.sentence}
                  {row.meaning ? ` (${row.meaning})` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="mt-1 divide-y divide-line-subtle">
            {eth.map((card) => {
              const current = card.signal === active;
              const face = SIGNAL_FACE[card.signal] ?? card.signal;
              return (
                <li key={card.id} className={rowClass(current)} aria-current={current ? "true" : undefined}>
                  <span className="font-medium text-ink">{current ? `Now: ${face}` : face}</span>
                  <span className="min-w-0 text-balance text-muted">
                    <span lang="am">{card.prompt}</span>
                    {` — ${card.meaning}`}
                    {card.draft ? <DraftMark className="ml-2" /> : null}
                  </span>
                </li>
              );
            })}
          </ul>
      )}
      <p className="mt-1 text-sm leading-snug text-muted">{language === "ASL" ? ASL_NOTE : FACE_ONLY_NOTE}</p>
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
  const themePick = useThemePick();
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
    drawFace(canvas, view.points, showNumbers);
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
    <main className="mx-auto flex w-full max-w-[1200px] flex-col px-5 py-1.5">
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
          <ThemePicker value={themePick} onChange={writeThemePref} />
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
            className="mx-auto aspect-[4/3] w-full max-w-[300px] lg:h-[250px] lg:w-auto lg:max-w-none"
            aria-label={
              faceOn
                ? showNumbers
                  ? "Line face drawn from face points with landmark numbers. Not a photo."
                  : "Line face drawn from face points. Not a photo."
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
      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-3 text-sm text-ink">
          <p>
            {section ? `${sectionIndex + 1}. ${section.title}` : "Judge mode"}
            <span className="ml-3 text-sm text-muted max-sm:ml-0 max-sm:block">
              {sample ? `${sampleOrigin((sample as { source?: unknown }).source, builtin)} · ` : null}
              {frameCount} frames · {profileNote}
            </span>
          </p>
          <p className="whitespace-nowrap">
            {clock(view?.tMs ?? 0)} of {clock(duration)}
          </p>
        </div>
        <div
          className="own-colors pointer-events-none relative mt-1 h-1.5 w-full overflow-hidden bg-track"
          aria-hidden="true"
        >
          {sections.map((item, number) => {
            const left = duration > 0 ? (item.startMs / duration) * 100 : 0;
            const width = duration > 0 ? (Math.max(0, item.endMs - item.startMs) / duration) * 100 : 0;
            return (
              <div
                key={item.id}
                className="absolute top-0 h-full"
                style={{
                  left: `${left}%`,
                  width: `${width}%`,
                  background: SECTION_BANDS[number % SECTION_BANDS.length],
                  boxShadow: "inset -1px 0 0 var(--color-panel)",
                }}
              />
            );
          })}
          {duration > 0
            ? lostSpans.map((span) => (
                <span
                  key={`${span.start}-${span.end}`}
                  className="absolute top-0 h-full"
                  style={{
                    left: `${(span.start / duration) * 100}%`,
                    width: `${Math.max(0, ((span.end - span.start) / duration) * 100)}%`,
                    backgroundImage:
                      "repeating-linear-gradient(90deg, transparent 0 2px, var(--paper) 2px 4px)",
                  }}
                />
              ))
            : null}
        </div>
        {/* 44 px to press. The box starts at the top of the colored bar, so the bar can be pressed too, and the track stays thin. */}
        <input
          type="range"
          className="-mt-1.5 block h-11 w-full accent-accent"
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
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 sm:mt-1">
        <div className="flex items-center gap-1 max-sm:w-full" role="group" aria-label="Playback speed">
          {PLAYBACK_SPEEDS.map((rate) => (
            <button
              key={rate}
              type="button"
              aria-pressed={speed === rate}
              className={toolClass(speed === rate)}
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
      <nav className="mt-2 sm:mt-1" aria-label="Sample sections">
        <span className="sr-only">Sections</span>
        {/* Nine in a row are 44 px wide only from 500 px. Below that they stand in two rows, all in view. */}
        <div className="grid grid-cols-5 gap-1 min-[500px]:grid-cols-9">
        {sections.map((item, number) => {
          const current = item.id === view?.sectionId;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={current ? "true" : undefined}
              aria-label={`${number + 1}. ${item.title}`}
              title={`${number + 1}. ${item.title}`}
              className={
                current
                  ? "min-h-11 whitespace-nowrap border-b-2 border-accent bg-accent px-1 py-1 text-sm font-semibold text-accent-ink"
                  : "min-h-11 whitespace-nowrap border-b-2 border-line px-1 py-1 text-sm text-ink hover:bg-raised"
              }
              onClick={() => jump(item.id)}
            >
              {number + 1}
            </button>
          );
        })}
        </div>
      </nav>
      <p className="mt-2 text-sm text-muted sm:mt-1">
        {shortcutsOn ? "Space plays or pauses. Comma or period changes speed. ? lists shortcuts. " : "Single-key shortcuts are off. "}
        {onBack ? "Esc goes home. " : ""}
        <a className="inline-flex min-h-6 items-center underline" href={REPO_URL} rel="noreferrer">
          Source repository
        </a>
      </p>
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
