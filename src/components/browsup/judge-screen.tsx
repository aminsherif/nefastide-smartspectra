import { useEffect, useMemo, useRef, useState } from "react";
import { runSample } from "@/judge/play.mjs";
import sampleFile from "@/judge/sample-data.json";
import { toSavedSample } from "@/judge/sample.mjs";
import { SignalChart } from "./signal-chart";
import { Wordmark } from "./screen";

const REPO_URL = "https://github.com/aminsherif/nefastide-smartspectra";

type View = {
  tMs: number;
  sectionId: string;
  line: string;
  points: ({ x: number; y: number } | null)[];
  chart: Parameters<typeof SignalChart>[0]["chart"] | null;
};

function drawFace(canvas: HTMLCanvasElement, points: View["points"]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.width;
  const height = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#141820";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#e7c27a";
  for (const point of points) {
    if (!point) continue;
    const x = (point.x + 30) * 2.2;
    const y = (point.y + 70) * 2;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function JudgeScreen({ onBack }: { onBack?: () => void }) {
  const played = useMemo(() => runSample(sampleFile), []);
  const views = useMemo(() => (played.ok ? (played.views as View[]) : []), [played]);
  const sections = useMemo(
    () => (Array.isArray(sampleFile.sections) ? sampleFile.sections : []),
    [],
  );
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const view = views[Math.min(index, Math.max(0, views.length - 1))];
  const label = played.label || "SIMULATED SAMPLE";

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => {
      setIndex((current) => {
        if (current >= views.length - 1) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [playing, views.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    drawFace(canvas, view.points);
  }, [view]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === " ") {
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
        const section = sections[Number(event.key) - 1];
        if (!section) return;
        event.preventDefault();
        const next = views.findIndex((item) => item.sectionId === section.id);
        if (next >= 0) setIndex(next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sections, views]);

  function jump(id: string) {
    const next = views.findIndex((item) => item.sectionId === id);
    if (next >= 0) setIndex(next);
  }

  function download() {
    const body = toSavedSample(sampleFile);
    const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "browsup-sample.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-4">
      <p className="rounded-xl bg-[#f4efe6] px-4 py-3 text-center text-xl font-bold tracking-wide text-[#141820]">
        {label}
      </p>
      <Wordmark />
      <h1 className="mt-2 font-serif text-3xl text-[#f4efe6]">Judge mode</h1>
      <p className="mt-2 max-w-2xl text-sm text-[#d9d3c7]">
        No camera and no API key. This plays a generated face. Space plays or pauses, R restarts, S
        or Right arrow steps, and 1 to 9 jump to a section.
      </p>
      <p className="mt-3 text-lg text-[#f4efe6]">{view?.line || "Nothing to play."}</p>
      <div className="mt-3 grid items-start gap-4 lg:grid-cols-2">
        <canvas
          ref={canvasRef}
          width={320}
          height={240}
          className="w-full max-w-md rounded-2xl bg-[#141820]"
          aria-label="Dot face from the sample. Not a photo."
        />
        <div>
          {view?.chart ? <SignalChart chart={view.chart} /> : null}
          <p className="text-sm text-[#c9c3b6]">
            {view ? `${(view.tMs / 1000).toFixed(1)} seconds` : ""}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-full bg-[#e7c27a] px-4 py-2 text-sm font-medium text-[#141820]"
          onClick={() => setPlaying((value) => !value)}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
          onClick={() => setIndex(0)}
        >
          Restart
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
          onClick={() => {
            setPlaying(false);
            setIndex((current) => Math.min(views.length - 1, current + 1));
          }}
        >
          Step
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
          onClick={download}
        >
          Save sample
        </button>
        {onBack ? (
          <button
            type="button"
            className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
            onClick={onBack}
          >
            Back
          </button>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {sections.map((section, number) => (
          <button
            key={section.id}
            type="button"
            className="rounded-full border border-[#3a3428] px-3 py-1 text-sm text-[#f4efe6]"
            onClick={() => jump(section.id)}
          >
            {number + 1}. {section.title}
          </button>
        ))}
      </div>
      <p className="mt-4 text-sm text-[#c9c3b6]">
        <a className="underline" href={REPO_URL}>
          Source repository
        </a>
      </p>
    </main>
  );
}
