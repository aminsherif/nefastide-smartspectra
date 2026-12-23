import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { USED_LANDMARKS } from "@/camera/brow-test.mjs";
import { spaceAction } from "@/judge/controls.mjs";
import { frameIndexAtTime, runSample } from "@/judge/play.mjs";
import sampleDataUrl from "@/judge/sample-data.json?url";
import { MAX_SAMPLE_BYTES, loadSample, profileSummary, toSavedSample } from "@/judge/sample.mjs";
import { meterMarks } from "@/mirror/sentence.mjs";
import type { shapeSignalChart } from "@/practice/signal-chart.mjs";
import { useFocusHeading } from "./focus-heading";
import { SignalMeter } from "./screen";
import { SignalChart } from "./signal-chart";

const REPO_URL = "https://github.com/aminsherif/nefastide-smartspectra";
const INTRO =
  "BrowsUp is a practice mirror for American and Ethiopian Sign Language, because eyebrows and head movement change what a sentence means.";
const MARKS = meterMarks();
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

function clock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function drawFace(canvas: HTMLCanvasElement, points: View["points"], showNumbers = false) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.width;
  const height = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#1c1814";
  ctx.fillRect(0, 0, width, height);
  const at = (index: number) => points[index] ?? null;
  const outline = OUTLINE.map(at);
  if (outline.some((point) => !point)) {
    ctx.fillStyle = "#f4efe6";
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
  ctx.strokeStyle = "#f4efe6";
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
    ctx.fillStyle = "#f4efe6";
    ctx.fill();
    ctx.strokeStyle = "#f4efe6";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(midX, midY + liftY * 0.15, Math.max(2.5, eyeW * 0.14), 0, Math.PI * 2);
    ctx.fillStyle = "#1c1814";
    ctx.fill();
  }
  ctx.strokeStyle = "#e7c27a";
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
    ctx.strokeStyle = "#f4efe6";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.fillStyle = "#e7c27a";
  for (const point of points) {
    if (!point) continue;
    const [x, y] = map(point);
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!showNumbers) return;
  ctx.font = "12px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "#f4efe6";
  for (const index of USED) {
    const point = points[index];
    if (!point) continue;
    const [x, y] = map(point);
    ctx.fillText(String(index), x + 5, y - 4);
  }
}

function Meters({ meters }: { meters: Meters }) {
  return (
    <div className="grid gap-1">
      {METER_ROWS.map(([key, label]) => (
        <SignalMeter key={key} label={label} value={meters[key]} mark={MARKS[key]} />
      ))}
      <p className="text-xs text-muted">The diamond is your mark.</p>
    </div>
  );
}

export function JudgeScreen({ onBack }: { onBack?: () => void }) {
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
      if (typeof id !== "string" || typeof title !== "string") return [];
      return [{ id, title }];
    });
  }, [sample]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showNumbers, setShowNumbers] = useState(false);
  const [liveLine, setLiveLine] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const view = views[Math.min(index, Math.max(0, views.length - 1))];
  const label = played.label || "SIMULATED SAMPLE";
  const duration = played.ok ? played.durationMs : 0;
  const sectionIndex = sections.findIndex((section) => section.id === view?.sectionId);
  const section = sectionIndex >= 0 ? sections[sectionIndex] : null;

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
      const next = frameIndexAtTime(times, startMs + (now - startedAt));
      if (next > startIndex) {
        const last = times.length - 1;
        const endMs = times[last] ?? startMs;
        if (next >= last && endMs <= startMs + (now - startedAt)) {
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
  }, [playing, index, views]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    drawFace(canvas, view.points, showNumbers);
  }, [view, showNumbers]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!onBack) return;
        event.preventDefault();
        onBack();
        return;
      }
      const tag = (event.target as HTMLElement | null)?.tagName ?? "";
      if (event.key === " ") {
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
  }, [sections, views, onBack]);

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
    link.download = "browsup-sample.json";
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
  const hero = view?.hero || "Nothing to play.";
  const sectionId = view?.sectionId ?? "";
  const sectionTitle = section?.title ?? "";
  useEffect(() => {
    const sectionName = sectionTitle ? `${sectionIndex + 1}. ${sectionTitle}` : "";
    const next = [sectionName, hero].filter(Boolean).join(". ");
    setLiveLine((current) => (current === next ? current : next));
  }, [sectionId, hero, sectionTitle, sectionIndex]);
  const faceOn = Boolean(view?.points.some((point) => point));
  const frames = sample && typeof sample === "object" && "frames" in sample ? sample.frames : null;
  const frameCount = Array.isArray(frames) ? frames.length : 0;
  const profileNote = profileSummary(sample);
  const showStartCue = builtin && !playing && index === 0 && views.length > 0;
  const heroClass =
    hero.length > 48
      ? "font-serif text-3xl leading-tight text-[#f4efe6]"
      : "font-serif text-4xl leading-tight text-[#f4efe6] sm:text-5xl";

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col px-4 py-2 lg:h-[100dvh] lg:max-h-[720px] lg:overflow-hidden">
      <p className="sticky top-0 z-30 -mx-4 flex items-center justify-center gap-3 bg-ink px-4 py-2 text-center text-lg font-bold tracking-wide text-accent-ink">
        <span>BrowsUp</span>
        <span aria-hidden="true">·</span>
        <span>{label}</span>
      </p>
      <p className="mt-2 max-w-4xl text-sm leading-snug text-muted">{INTRO}</p>
      <h1 ref={headingRef} tabIndex={-1} className={`mt-1 ${heroClass}`}>
        {hero}
      </h1>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {liveLine}
      </p>
      {view?.why && view.why !== hero ? (
        <p className="mt-1 max-w-4xl text-base leading-snug text-[#f4efe6]">{view.why}</p>
      ) : null}
      <div className="mt-2 grid min-h-0 flex-1 grid-cols-1 items-start gap-3 lg:grid-cols-2">
        <div>
          <canvas
            ref={canvasRef}
            width={640}
            height={480}
            className="mx-auto aspect-[4/3] w-full max-h-[300px] rounded-2xl bg-[#1c1814]"
            aria-label={
              faceOn
                ? showNumbers
                  ? "Line face drawn from face points with landmark numbers. Not a photo."
                  : "Line face drawn from face points. Not a photo."
                : "No face"
            }
          />
          <p className="mt-1 text-center text-xs text-[#c9c3b6]">Drawn from the face points BrowsUp uses.</p>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col">
          {view ? <Meters meters={view.meters} /> : null}
          {view?.chart ? (
            <div className="mt-1">
              <SignalChart chart={view.chart} compact />
            </div>
          ) : null}
        </div>
      </div>
      <div className="mt-2">
        <div className="flex items-baseline justify-between gap-3 text-sm text-[#f4efe6]">
          <p>
            {section ? `${sectionIndex + 1}. ${section.title}` : "Judge mode"}
          </p>
          <p>
            {clock(view?.tMs ?? 0)} of {clock(duration)}
          </p>
        </div>
        {showStartCue ? (
          <p className="text-sm text-[#e7c27a]">Press Play to watch the sentence change.</p>
        ) : null}
        <p className="text-xs leading-tight text-[#c9c3b6]">
          {clock(duration)} · {frameCount} frames · {profileNote}
        </p>
        <div
          className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#2a261f]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={view?.tMs ?? 0}
          aria-label="Sample time"
        >
          <div
            className="h-full bg-[#e7c27a]"
            style={{ width: duration > 0 ? `${Math.min(100, ((view?.tMs ?? 0) / duration) * 100)}%` : "0%" }}
          />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded-full bg-[#e7c27a] px-6 py-2.5 text-base font-semibold text-[#141820] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4efe6]"
          onClick={() => setPlaying((value) => !value)}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-3 py-2 text-sm text-[#f4efe6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e7c27a]"
          onClick={() => setIndex(0)}
        >
          Restart
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-3 py-2 text-sm text-[#f4efe6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e7c27a]"
          onClick={() => {
            setPlaying(false);
            setIndex((current) => Math.min(views.length - 1, current + 1));
          }}
        >
          Step
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-3 py-2 text-sm text-[#f4efe6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e7c27a]"
          onClick={() => setShowNumbers((value) => !value)}
          aria-pressed={showNumbers}
        >
          {showNumbers ? "Hide numbers" : "Show numbers"}
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-3 py-2 text-sm text-[#f4efe6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e7c27a]"
          onClick={download}
        >
          Save sample
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-3 py-2 text-sm text-[#f4efe6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e7c27a]"
          onClick={() => fileRef.current?.click()}
        >
          Load sample
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(event) => void onPick(event)}
        />
        {builtin ? null : (
          <button
            type="button"
            className="rounded-full border border-[#f4efe6] px-3 py-2 text-sm text-[#f4efe6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e7c27a]"
            onClick={useBuiltin}
          >
            Built-in sample
          </button>
        )}
        {onBack ? (
          <button
            type="button"
            className="rounded-full border border-[#3a3428] px-3 py-2 text-sm text-[#f4efe6]"
            onClick={onBack}
          >
            Back
          </button>
        ) : null}
      </div>
      {builtin && builtinPhase === "loading" ? (
        <p role="status" className="mt-2 text-sm text-[#c9c3b6]">
          Loading simulated sample…
        </p>
      ) : null}
      {builtin && builtinPhase === "error" ? (
        <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#e7c27a]">
          <p>{builtinError}</p>
          <button
            type="button"
            className="rounded-full border border-[#e7c27a] px-3 py-1 font-semibold text-[#e7c27a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e7c27a]"
            onClick={useBuiltin}
          >
            Retry
          </button>
        </div>
      ) : null}
      {loadError ? (
        <p role="alert" className="mt-2 text-sm text-[#e7c27a]">
          {loadError}
        </p>
      ) : null}
      <nav className="mt-2 flex flex-wrap gap-1" aria-label="Sample sections">
        <span className="sr-only">Sections</span>
        {sections.map((item, number) => {
          const current = item.id === view?.sectionId;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={current ? "true" : undefined}
              aria-label={`${number + 1}. ${item.title}`}
              className={
                current
                  ? "rounded-full bg-[#e7c27a] px-2.5 py-1 text-sm font-semibold text-[#141820]"
                  : "rounded-full border border-[#3a3428] px-2.5 py-1 text-sm text-[#f4efe6]"
              }
              onClick={() => jump(item.id)}
            >
              {number + 1}
            </button>
          );
        })}
      </nav>
      <p className="mt-1 text-xs text-[#c9c3b6]">
        {`Space plays or pauses when no button is focused.${onBack ? " Esc goes home." : ""} R restarts. S or Right steps. 1 to 9 jump. `}
        <a className="underline" href={REPO_URL} rel="noreferrer">
          Source repository
        </a>
      </p>
    </main>
  );
}
