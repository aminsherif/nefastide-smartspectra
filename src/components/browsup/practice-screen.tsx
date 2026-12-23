import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { calibrationCue, mirrorAfterCalibration } from "@/mirror/sentence.mjs";
import { ASL_NOTE, DRAFT_BADGE, cardsFor } from "@/practice/cards.mjs";
import { SIGN_MS, roundCue, summarizeRound } from "@/practice/round.mjs";
import { Wordmark } from "./screen";

const ETHIOPIC_FONT =
  '"Nyala", "Noto Sans Ethiopic", "Abyssinica SIL", "Ebrima", "Segoe UI", sans-serif';

type Deck = "ASL" | "EthSL";
type Card = ReturnType<typeof cardsFor>[number];
type Mode = "idle" | "calibrate" | "retry" | "pick" | "count" | "sign" | "result";
type Summary = ReturnType<typeof summarizeRound>;
type RoundEvent = {
  name: Card["signal"];
  phase: "start" | "drop" | "end";
  tMs: number;
  startMs: number;
  dropMs: number | null;
  endMs: number | null;
};

const SIGNAL_LABEL: Record<Card["signal"], string> = {
  up: "Brows up",
  lowered: "Brows lowered",
  shake: "Head shake",
  nod: "Nod",
};

function seconds(ms: number | null) {
  return ms == null ? "none" : `${(ms / 1000).toFixed(1)} s`;
}

function Timeline({ marks }: { marks: Summary["marks"] }) {
  return (
    <div className="mt-4">
      {marks.length === 0 ? <p className="text-sm text-[#d9d3c7]">No signal on the timeline.</p> : null}
      {marks.map((mark) => {
        const start = Math.max(0, Math.min(SIGN_MS, mark.startMs));
        const endAt = mark.endMs == null ? SIGN_MS : Math.max(start, Math.min(SIGN_MS, mark.endMs));
        const left = (start / SIGN_MS) * 100;
        const width = ((endAt - start) / SIGN_MS) * 100;
        const dropLeft = mark.dropMs == null ? null : (Math.max(0, Math.min(SIGN_MS, mark.dropMs)) / SIGN_MS) * 100;
        return (
          <div key={mark.name} className="mt-3">
            <p className="text-sm text-[#f4efe6]">
              {SIGNAL_LABEL[mark.name]}: start {seconds(mark.startMs)}, drop {seconds(mark.dropMs)}, end{" "}
              {seconds(mark.endMs)}.
            </p>
            <div className="relative mt-1 h-6" aria-hidden="true">
              <div className="absolute inset-x-0 top-2.5 h-1 rounded-full bg-[#2a261f]" />
              <div
                className="absolute top-1.5 h-3 rounded-full bg-[#e7c27a]"
                style={{ left: `${left}%`, width: `${width}%` }}
              />
              {dropLeft == null ? null : (
                <div className="absolute top-0 h-6 w-0.5 bg-[#f4efe6]" style={{ left: `${dropLeft}%` }} />
              )}
            </div>
          </div>
        );
      })}
      <p className="mt-2 text-sm text-[#c9c3b6]">
        The bar starts when the face crosses your threshold. The mark is the drop. The end is when it
        does not come back.
      </p>
    </div>
  );
}

export function PracticeScreen({
  cameraId,
  draftKey,
  adultConfirmed,
  cameraConsent,
  onBack,
}: {
  cameraId: string;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  onBack: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const unbindRef = useRef<(() => void) | null>(null);
  const engineRef = useRef(createFaceEngine());
  const modeRef = useRef<Mode>("idle");
  const calStartRef = useRef<number | null>(null);
  const wallRef = useRef(0);
  const originRef = useRef<number | null>(null);
  const eventsRef = useRef<RoundEvent[]>([]);
  const cardRef = useRef<Card | null>(null);
  const runningRef = useRef(false);
  const leaveRef = useRef<() => Promise<void>>(async () => undefined);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [deck, setDeck] = useState<Deck | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [cueText, setCueText] = useState("3");
  const [leftMs, setLeftMs] = useState(CALIBRATION_MS);
  const [prompt, setPrompt] = useState("Neutral face. Look straight ahead and hold still.");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<Summary | null>(null);
  const desktop = Boolean(window.browsup?.isDesktop);
  const cards = deck ? cardsFor(deck) : [];

  function setPhase(next: Mode) {
    modeRef.current = next;
    setMode(next);
  }

  function resetCalibration() {
    engineRef.current = createFaceEngine();
    calStartRef.current = null;
    setPhase("calibrate");
    setPrompt("Neutral face. Look straight ahead and hold still.");
    setLeftMs(CALIBRATION_MS);
    setResult(null);
    setNote("");
  }

  function attachStream(stream: unknown) {
    const video = videoRef.current;
    if (!video) return;
    if (stream instanceof MediaStream) {
      video.srcObject = stream;
      void video.play().catch(() => undefined);
      return;
    }
    video.pause();
    video.srcObject = null;
  }

  function finishRound() {
    if (modeRef.current !== "count" && modeRef.current !== "sign") return;
    const current = cardRef.current;
    if (!current) return;
    setResult(summarizeRound({ target: current.signal, events: eventsRef.current, signMs: SIGN_MS }));
    setPhase("result");
  }
  const finishRef = useRef(finishRound);
  finishRef.current = finishRound;

  function onFrame(frame: {
    tMs: number;
    points?: unknown;
    stable?: boolean;
    reset?: boolean;
  }) {
    const sample = {
      tMs: frame.tMs,
      points: frame.points,
      stable: frame.stable === true,
      reset: frame.reset === true,
    };
    if (modeRef.current === "calibrate") {
      if (!sample.reset && calStartRef.current == null) calStartRef.current = sample.tMs;
      if (calStartRef.current == null) return;
      const elapsed = sample.tMs - calStartRef.current;
      const cue = calibrationCue(Math.min(Math.max(elapsed, 0), CALIBRATION_MS));
      if (cue) {
        engineRef.current.calibrate(sample, cue.phase);
        setPrompt(cue.text);
        setLeftMs(cue.leftMs);
      }
      if (elapsed < CALIBRATION_MS) return;
      const view = mirrorAfterCalibration(engineRef.current.finishCalibration());
      if (!view.calibrated) {
        setPhase("retry");
        setNote(view.message);
        return;
      }
      setNote("");
      setPhase("pick");
      return;
    }
    if (modeRef.current !== "sign") return;
    if (originRef.current == null) {
      engineRef.current.reset();
      originRef.current = frame.tMs;
    }
    const output = engineRef.current.push(sample);
    const origin = originRef.current ?? frame.tMs;
    for (const event of output.events) {
      eventsRef.current.push({
        name: event.name,
        phase: event.phase,
        tMs: event.tMs - origin,
        startMs: event.startMs - origin,
        dropMs: event.dropMs == null ? null : event.dropMs - origin,
        endMs: event.endMs == null ? null : event.endMs - origin,
      });
    }
  }
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useEffect(() => {
    return () => {
      unbindRef.current?.();
      unbindRef.current = null;
      void sessionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      void leaveRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (mode !== "count" && mode !== "sign") return undefined;
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - wallRef.current;
      const cue = roundCue(elapsed);
      if (!cue || cue.phase === "done") {
        finishRef.current();
        return;
      }
      setCueText(cue.text);
      setLeftMs(cue.leftMs);
      const next = cue.signNow ? "sign" : "count";
      if (modeRef.current !== next) setPhase(next);
    }, 100);
    return () => window.clearInterval(timer);
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!running || !canvas || !video) return undefined;
    let frameId = 0;
    let last = 0;
    const draw = (time: number) => {
      frameId = window.requestAnimationFrame(draw);
      if (time - last < 1000 / 30) return;
      last = time;
      const ctx = canvas.getContext("2d");
      if (!ctx || video.readyState < 2) return;
      const width = canvas.width;
      const height = canvas.height;
      ctx.setTransform(-1, 0, 0, 1, width, 0);
      ctx.drawImage(video, 0, 0, width, height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    frameId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frameId);
  }, [running]);

  async function leave() {
    runningRef.current = false;
    try {
      await sessionRef.current?.stop();
    } catch {
      /* already stopped */
    }
    onBack();
  }
  leaveRef.current = leave;

  async function start() {
    if (!desktop) {
      setNote("Open the desktop app to use the camera.");
      return;
    }
    if (adultConfirmed !== true || cameraConsent !== true) {
      setNote("Confirm the age and camera agreements first.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      let apiKey = draftKey.trim();
      if (!apiKey) {
        const loaded = await window.browsup?.sessionKey?.({
          adultConfirmed: true,
          cameraConsent: true,
        });
        if (!loaded?.ok) {
          setNote(
            loaded?.message === "consent-required"
              ? "Confirm the age and camera agreements first."
              : "The saved key could not be read.",
          );
          return;
        }
        apiKey = loaded.apiKey?.trim() ?? "";
      }
      if (!apiKey) {
        setNote("Add an API key before starting the camera.");
        return;
      }
      await sessionRef.current?.stop();
      unbindRef.current?.();
      resetCalibration();
      const session = createFaceSession({
        onStream: attachStream,
        onFrame(frame) {
          if (!runningRef.current) return;
          onFrameRef.current(frame);
        },
        onError(info) {
          setNote(info.message || "The camera stopped.");
          runningRef.current = false;
          setRunning(false);
        },
      });
      sessionRef.current = session;
      unbindRef.current = bindPageRelease(session, window);
      const opened = await session.start({
        apiKey,
        deviceId: cameraId,
        adultConfirmed: true,
        cameraConsent: true,
      });
      if (!opened.ok) {
        setNote("The camera did not start.");
        setPhase("idle");
        return;
      }
      runningRef.current = true;
      setRunning(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setNote(message || "The camera did not start.");
      runningRef.current = false;
      setRunning(false);
      setPhase("idle");
    } finally {
      setBusy(false);
    }
  }

  function beginRound(next: Card) {
    cardRef.current = next;
    setCard(next);
    eventsRef.current = [];
    originRef.current = null;
    wallRef.current = performance.now();
    setResult(null);
    setCueText("3");
    setLeftMs(3000 + SIGN_MS);
    setPhase("count");
  }

  function nextCard() {
    if (!deck || !card) return;
    const list = cardsFor(deck);
    const index = list.findIndex((item) => item.id === card.id);
    const following = list[(index + 1) % list.length];
    if (following) beginRound(following);
  }

  const showPreview = running && mode !== "idle";
  const activePrompt = card?.prompt ?? "";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-6 py-10">
      <Wordmark />
      <h1 className="mt-3 font-serif text-4xl tracking-tight text-[#f4efe6]">Practice</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#c9c3b6]">
        One card at a time. The face movement is the only thing this screen watches.
      </p>

      {mode === "calibrate" && running ? (
        <div className="mt-6">
          <p className="font-serif text-4xl text-[#f4efe6]">{prompt}</p>
          <p className="mt-2 text-lg text-[#e7c27a]">{Math.max(0, Math.ceil(leftMs / 1000))} seconds left</p>
        </div>
      ) : null}
      {mode === "retry" ? <p className="mt-6 text-lg text-[#e7c27a]">{note}</p> : null}

      {mode === "pick" ? (
        <div className="mt-6">
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="rounded-full bg-[#e7c27a] px-4 py-2 text-sm font-medium text-[#141820]"
              onClick={() => setDeck("ASL")}
            >
              ASL
            </button>
            <button
              type="button"
              className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
              onClick={() => setDeck("EthSL")}
            >
              Ethiopian Sign Language
            </button>
          </div>
          {deck === "ASL" ? <p className="mt-4 max-w-xl text-sm text-[#d9d3c7]">{ASL_NOTE}</p> : null}
          <div className="mt-4 flex flex-col gap-3">
            {cards.map((item) => (
              <button
                key={item.id}
                type="button"
                className="rounded-2xl border border-[#3a3428] px-4 py-3 text-left"
                onClick={() => beginRound(item)}
              >
                <span
                  className="block text-2xl text-[#f4efe6]"
                  lang={item.language === "EthSL" ? "am" : "en"}
                  style={item.language === "EthSL" ? { fontFamily: ETHIOPIC_FONT } : undefined}
                >
                  {item.prompt}
                </span>
                <span className="mt-1 block text-sm text-[#c9c3b6]">{item.meaning}</span>
                {item.draft ? (
                  <span className="mt-2 inline-block rounded-full border border-[#e7c27a] px-2 py-1 text-xs text-[#e7c27a]">
                    {DRAFT_BADGE}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {card && (mode === "count" || mode === "sign" || mode === "result") ? (
        <div className="mt-6">
          <p
            className="font-serif text-5xl leading-tight text-[#f4efe6]"
            lang={card.language === "EthSL" ? "am" : "en"}
            style={card.language === "EthSL" ? { fontFamily: ETHIOPIC_FONT } : undefined}
          >
            {activePrompt}
          </p>
          <p className="mt-2 text-lg text-[#d9d3c7]">{card.meaning}</p>
          <p className="mt-1 text-sm text-[#c9c3b6]">{card.instruction}</p>
          {card.draft ? (
            <p className="mt-3 w-fit rounded-full border border-[#e7c27a] px-3 py-1 text-sm text-[#e7c27a]">
              {DRAFT_BADGE}
            </p>
          ) : null}
          {deck === "ASL" ? <p className="mt-3 text-sm text-[#c9c3b6]">{ASL_NOTE}</p> : null}
          {mode !== "result" ? (
            <p className="mt-6 font-serif text-6xl text-[#e7c27a]" aria-live="polite">
              {cueText}
            </p>
          ) : null}
        </div>
      ) : null}

      {showPreview ? (
        <div className="relative mt-6 overflow-hidden rounded-2xl bg-black">
          <video
            ref={videoRef}
            className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
            muted
            playsInline
            autoPlay
            aria-hidden="true"
          />
          <canvas
            ref={canvasRef}
            width={640}
            height={480}
            className="block aspect-[4/3] w-full"
            aria-label="Mirrored camera preview"
          />
        </div>
      ) : null}

      {mode === "result" && result ? (
        <section className="mt-6" aria-live="polite">
          <Timeline marks={result.marks} />
          <p className="mt-4 text-lg text-[#f4efe6]">{result.text}</p>
          {result.other ? <p className="mt-2 text-sm text-[#d9d3c7]">{result.other}</p> : null}
          <p className="mt-2 text-sm text-[#e7c27a]">{result.tip}</p>
        </section>
      ) : null}

      {note && mode !== "retry" ? <p className="mt-4 text-sm text-[#e7c27a]">{note}</p> : null}

      <div className="mt-6 flex flex-wrap gap-3">
        {mode === "result" && card ? (
          <button
            type="button"
            className="rounded-full bg-[#f4efe6] px-4 py-2 text-sm font-medium text-[#141820]"
            onClick={() => beginRound(card)}
          >
            Try again
          </button>
        ) : null}
        {mode === "result" ? (
          <button
            type="button"
            className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
            onClick={nextCard}
          >
            Next card
          </button>
        ) : null}
        {mode === "retry" ? (
          <button
            type="button"
            className="rounded-full bg-[#f4efe6] px-4 py-2 text-sm font-medium text-[#141820]"
            onClick={resetCalibration}
          >
            Try again
          </button>
        ) : null}
        {!running ? (
          <button
            type="button"
            className="rounded-full bg-[#e7c27a] px-4 py-2 text-sm font-medium text-[#141820] disabled:opacity-50"
            onClick={() => void start()}
            disabled={busy}
          >
            Start
          </button>
        ) : null}
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
          onClick={() => void leave()}
        >
          Home
        </button>
      </div>
      <p className="mt-3 text-sm text-[#c9c3b6]">Esc goes home and turns the camera off.</p>
    </main>
  );
}
