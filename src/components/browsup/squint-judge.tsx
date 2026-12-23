import { useEffect, useMemo, useState } from "react";
import { spaceAction } from "@/judge/controls.mjs";
import { PASSAGES } from "@/squint-engine/passages.mjs";
import { runSquintSample } from "@/squint-engine/play.mjs";
import { useFocusHeading } from "./focus-heading";

const PHASE_LINE = {
  neutral: "Neutral reading",
  blink: "Blink ignored",
  squint: "Squinting",
  lean: "Leaning closer",
  lost: "No face",
  recovery: "Neutral again",
} as const;

type SamplePhase = keyof typeof PHASE_LINE;

type PlayView = {
  tMs: number;
  phase: SamplePhase;
  percent: number;
  reason: string;
  banner: string;
};

function viewAt(views: PlayView[], tMs: number) {
  let chosen: PlayView | null = null;
  for (const view of views) {
    if (view.tMs <= tMs) chosen = view;
    else break;
  }
  return chosen;
}

export function SquintJudgeScreen({ onBack }: { onBack?: () => void }) {
  const headingRef = useFocusHeading();
  const run = useMemo(() => runSquintSample(), []);
  const [tMs, setTMs] = useState(0);
  const [playing, setPlaying] = useState(true);
  const passage = PASSAGES[0];

  useEffect(() => {
    if (!playing || !run.ok) return undefined;
    const id = window.setInterval(() => {
      setTMs((value) => {
        const next = value + 100;
        if (next >= run.durationMs) return run.durationMs;
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [playing, run.durationMs, run.ok]);

  useEffect(() => {
    if (tMs >= run.durationMs) setPlaying(false);
  }, [tMs, run.durationMs]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && onBack) {
        event.preventDefault();
        onBack();
        return;
      }
      if (event.key !== " " && event.code !== "Space") return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      const action = spaceAction(tag);
      if (action !== "play") return;
      event.preventDefault();
      setPlaying((value) => !value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);

  const current = run.ok ? viewAt(run.views as PlayView[], tMs) : null;
  const percent = current?.percent ?? 100;
  const reason = current?.reason ?? "Neutral";
  const phase = current?.phase ?? "neutral";
  const banner = current?.banner ?? "";

  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col bg-[#141820] px-5 py-5 text-[#f7f3ea]"
      style={{ fontSize: "1.25rem" }}
    >
      <p className="w-fit rounded-full border border-[#e8c37a] px-3 py-1 text-sm font-semibold tracking-wide text-[#e8c37a]">
        SIMULATED SAMPLE
      </p>
      <h1 ref={headingRef} tabIndex={-1} className="mt-3 font-serif text-4xl">
        SquintLens
      </h1>
      <p className="mt-2 max-w-xl text-base leading-snug text-[#d5cdc1]">
        Judge mode plays a generated 60 second reading sample through the same text-size rules. It
        does not open a camera, ask for a key, or report a vision result.
      </p>
      <p className="mt-4 font-serif text-3xl" aria-live="polite">
        {percent}% · {reason}
        {banner ? `. ${banner}` : ""}
      </p>
      <p className="mt-1 text-lg text-[#e8c37a]">{PHASE_LINE[phase]}</p>
      <p className="mt-1 text-sm text-[#d5cdc1]">
        {Math.min(60, Math.floor(tMs / 1000))}s / 60s. {playing ? "Playing." : "Paused."} Space
        plays or pauses when focus is not on a button.
      </p>
      <article
        className="mt-4 rounded-2xl border border-[#8d7f6c] bg-[#1c1814] p-5 leading-relaxed"
        style={{ fontSize: `${percent}%` }}
      >
        <h2 className="font-serif text-[1.3em]">{passage.title}</h2>
        {passage.paragraphs.map((paragraph) => (
          <p key={paragraph.slice(0, 24)} className="mt-4">
            {paragraph}
          </p>
        ))}
      </article>
      {!run.ok ? (
        <p className="mt-4 text-[#e8c37a]">The sample could not be prepared. {run.reason}</p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-full bg-[#e8c37a] px-4 py-2 text-sm font-medium text-[#1a1408]"
          onClick={() => {
            if (!run.ok || tMs >= run.durationMs) {
              setTMs(0);
              setPlaying(true);
              return;
            }
            setPlaying((value) => !value);
          }}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          className="rounded-full border border-[#8d7f6c] px-4 py-2 text-sm text-[#f7f3ea]"
          onClick={() => {
            setTMs(0);
            setPlaying(true);
          }}
        >
          Replay
        </button>
        {onBack ? (
          <button
            type="button"
            className="rounded-full border border-[#f7f3ea] px-4 py-2 text-sm text-[#f7f3ea]"
            onClick={onBack}
          >
            Home
          </button>
        ) : null}
      </div>
      <p className="mt-6 text-sm leading-relaxed text-[#d5cdc1]">
        Order: neutral reading, a blink that does not grow the text, a squint that does, a lean
        closer that grows it more, a missing face that freezes the size, then neutral again. Camera
        results: not tested yet.
      </p>
    </main>
  );
}
