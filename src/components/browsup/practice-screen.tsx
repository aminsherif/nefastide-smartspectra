import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { calibrationCue, meterMarks, mirrorAfterCalibration } from "@/mirror/sentence.mjs";
import { ASL_NOTE, DRAFT_BADGE, cardsFor } from "@/practice/cards.mjs";
import { SIGN_MS, roundCue, summarizeRound } from "@/practice/round.mjs";
import { shapeSignalChart } from "@/practice/signal-chart.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import {
  freshCardScore,
  landmarksUsable,
  practiceOutcome,
  problemAnnouncement,
  roundElapsed,
  startRoundClock,
} from "@/tracking/guard.mjs";
import {
  applyRoundTracking,
  armWatch,
  nextRoundClock,
  observeReading,
  tickWatch,
} from "@/tracking/watchdog.mjs";
import { CameraProblem, type CameraFailure } from "./camera-problem";
import { useSilenceWatch } from "./silence-watch";
import { SignalChart } from "./signal-chart";
import { Wordmark } from "./screen";

const ETHIOPIC_FONT =
  '"Nyala", "Noto Sans Ethiopic", "Abyssinica SIL", "Ebrima", "Segoe UI", sans-serif';

type Deck = "ASL" | "EthSL";
type Card = ReturnType<typeof cardsFor>[number];
type Mode = "idle" | "calibrate" | "retry" | "pick" | "count" | "sign" | "result";
type Summary = ReturnType<typeof summarizeRound> & {
  notScored?: boolean;
  chart?: ReturnType<typeof shapeSignalChart> | null;
};
type MeterSample = { tMs: number; up: number; lowered: number; shake: number; nod: number };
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
  const streamRef = useRef<MediaStream | null>(null);
  const metersRef = useRef<MeterSample[]>([]);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const unbindRef = useRef<(() => void) | null>(null);
  const engineRef = useRef(createFaceEngine());
  const modeRef = useRef<Mode>("idle");
  const calStartRef = useRef<number | null>(null);
  const wallRef = useRef(0);
  const originRef = useRef<number | null>(null);
  const eventsRef = useRef<RoundEvent[]>([]);
  const watchRef = useRef(armWatch(0));
  const scoreRef = useRef(freshCardScore());
  const clockRef = useRef(startRoundClock(0));
  const blockRef = useRef("");
  const spokenRef = useRef("");
  const qualityRef = useRef<unknown>(null);
  const cardRef = useRef<Card | null>(null);
  const runningRef = useRef(false);
  const leaveRef = useRef<() => Promise<void>>(async () => undefined);
  const [running, setRunning] = useState(false);
  const [watchGen, setWatchGen] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [deck, setDeck] = useState<Deck | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [cueText, setCueText] = useState("3");
  const [leftMs, setLeftMs] = useState(CALIBRATION_MS);
  const [prompt, setPrompt] = useState("Neutral face. Look straight ahead and hold still.");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<Summary | null>(null);
  const [blockText, setBlockText] = useState("");
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const [spoken, setSpoken] = useState("");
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
    streamRef.current = stream instanceof MediaStream ? stream : null;
    bindVideo();
  }

  function bindVideo() {
    const video = videoRef.current;
    if (!video) return;
    const stream = streamRef.current;
    if (stream) {
      if (video.srcObject !== stream) video.srcObject = stream;
      void video.play().catch(() => undefined);
      return;
    }
    if (video.srcObject) {
      video.pause();
      video.srcObject = null;
    }
  }

  function finishRound() {
    if (modeRef.current !== "count" && modeRef.current !== "sign") return;
    const current = cardRef.current;
    if (!current) return;
    const outcome = practiceOutcome(scoreRef.current);
    const summary = summarizeRound({ target: current.signal, events: eventsRef.current, signMs: SIGN_MS });
    const mark = summary.marks.find((item) => item.name === current.signal) ?? null;
    const chart = shapeSignalChart({
      signal: current.signal,
      samples: metersRef.current,
      threshold: meterMarks()[current.signal],
      marks: mark,
    });
    if (outcome.counted === "not scored") {
      setResult({
        kind: "none",
        text: "Not scored.",
        other: outcome.reason,
        tip: "This card is not counted as right or wrong.",
        marks: [],
        notScored: true,
        chart,
      });
    } else {
      setResult({ ...summary, chart });
    }
    setBlockText("");
    blockRef.current = "";
    setPhase("result");
  }
  const finishRef = useRef(finishRound);
  finishRef.current = finishRound;

  function rearm(now = performance.now()) {
    watchRef.current = armWatch(now);
    setWatchGen((value) => value + 1);
  }

  function showBlock(reason: string, resetEngine: boolean) {
    if (blockRef.current === reason) return;
    blockRef.current = reason;
    setBlockText(reason);
    if (resetEngine) engineRef.current.reset();
    const say = problemAnnouncement(spokenRef.current, reason);
    if (say.speak) {
      spokenRef.current = say.previous;
      setSpoken(say.text);
    }
  }

  function clearBlock() {
    if (!blockRef.current) return;
    blockRef.current = "";
    setBlockText("");
    spokenRef.current = "";
  }

  function applyTracking(
    previous: "ok" | "blocked",
    stepped: { status?: string; reason?: string },
    wallNow: number,
  ) {
    const phase = modeRef.current;
    if (phase === "count" || phase === "sign") {
      const effect = applyRoundTracking(phase, scoreRef.current, stepped, previous === "blocked");
      scoreRef.current = effect.score;
      clockRef.current = nextRoundClock(
        clockRef.current,
        wallNow,
        effect.blocked,
        effect.restartCountdown,
      );
      if (effect.restartCountdown) setCueText("3");
      if (effect.blocked) {
        showBlock(stepped.reason || "", true);
        return true;
      }
      clearBlock();
      return false;
    }
    if (phase === "result" || phase === "idle" || phase === "retry") return false;
    if (stepped.status === "blocked") showBlock(stepped.reason || "", false);
    else clearBlock();
    return false;
  }
  const applyRef = useRef(applyTracking);
  applyRef.current = applyTracking;

  function onFrame(frame: {
    tMs: number;
    points?: unknown;
    stable?: boolean;
    reset?: boolean;
  }) {
    const wall = performance.now();
    const previous = watchRef.current.status;
    const result = observeReading(watchRef.current, wall, {
      usable: landmarksUsable(frame.points, frame.reset),
      code: qualityRef.current,
    });
    watchRef.current = result.watch;
    const blocked = result.stepped ? applyRef.current(previous, result.stepped, wall) : false;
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
    if (blocked || modeRef.current !== "sign") return;
    if (originRef.current == null) {
      engineRef.current.reset();
      originRef.current = frame.tMs;
    }
    const output = engineRef.current.push(sample);
    const origin = originRef.current ?? frame.tMs;
    metersRef.current.push({ tMs: frame.tMs - origin, ...output.meters });
    if (metersRef.current.length > 400) metersRef.current.splice(0, metersRef.current.length - 400);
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

  function onTick(wallNow: number) {
    if (!runningRef.current) return;
    const previous = watchRef.current.status;
    const result = tickWatch(watchRef.current, wallNow);
    watchRef.current = result.watch;
    if (!result.fed || !result.stepped) return;
    applyRef.current(previous, result.stepped, wallNow);
  }

  useSilenceWatch(running, watchGen, watchRef, onTick);

  useEffect(() => {
    bindVideo();
  });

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
      const elapsed = roundElapsed(clockRef.current, performance.now());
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
  }, [running, mode]);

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
    setFailure(null);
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
        setFailure(describeCameraFailure({ code: "key-missing" }));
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
        onQuality(code) {
          qualityRef.current = code;
        },
        onError(info) {
          setFailure(describeCameraFailure(info));
          setNote("");
          runningRef.current = false;
          setRunning(false);
          setPhase("idle");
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
      rearm();
      runningRef.current = true;
      setRunning(true);
    } catch (error) {
      const record =
        error && typeof error === "object"
          ? (error as { code?: unknown; message?: unknown; name?: unknown })
          : {};
      setFailure(
        describeCameraFailure({
          code: record.code,
          message: typeof record.message === "string" ? record.message : "",
          name: typeof record.name === "string" ? record.name : "",
        }),
      );
      setNote("");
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
    metersRef.current = [];
    originRef.current = null;
    rearm();
    scoreRef.current = freshCardScore();
    clockRef.current = startRoundClock(performance.now());
    blockRef.current = "";
    spokenRef.current = "";
    wallRef.current = performance.now();
    setResult(null);
    setBlockText("");
    setSpoken("");
    setCueText("3");
    setLeftMs(3000 + SIGN_MS);
    setPhase("count");
  }

  function showAllCards() {
    cardRef.current = null;
    eventsRef.current = [];
    metersRef.current = [];
    originRef.current = null;
    scoreRef.current = freshCardScore();
    blockRef.current = "";
    spokenRef.current = "";
    setCard(null);
    setResult(null);
    setBlockText("");
    setSpoken("");
    setPhase("pick");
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
    <main className="relative mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-[1024px] flex-col overflow-hidden px-4 py-3">
      <video
        ref={videoRef}
        className="pointer-events-none absolute h-px w-px opacity-0"
        muted
        playsInline
        autoPlay
        aria-hidden="true"
      />
      <Wordmark />
      <h1 className="font-serif text-2xl tracking-tight text-[#f4efe6]">Practice</h1>
      <div className="mt-2 grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="min-h-0 overflow-y-auto pr-1">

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
        <>
        <div className="mt-3">
          <p
            className={
              blockText
                ? "font-serif text-4xl leading-tight text-[#f4efe6] opacity-40"
                : "font-serif text-4xl leading-tight text-[#f4efe6]"
            }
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
          {blockText ? <p className="mt-4 text-lg text-[#f4efe6]">{blockText}</p> : null}
          <p className="sr-only" aria-live="polite">
            {spoken}
          </p>
          {mode !== "result" ? (
            <p className="mt-3 font-serif text-4xl text-[#e7c27a]" aria-live="polite">
              {cueText}
            </p>
          ) : null}
        </div>
        {mode === "result" && result ? (
          <section className="mt-3" aria-live="polite">
            {result.notScored ? (
              <p className="font-serif text-2xl text-[#f4efe6]">Not scored</p>
            ) : (
              <Timeline marks={result.marks} />
            )}
            <p className="mt-2 text-base text-[#f4efe6]">{result.text}</p>
            {result.other ? <p className="mt-1 text-sm text-[#d9d3c7]">{result.other}</p> : null}
            <p className="mt-1 text-sm text-[#e7c27a]">{result.tip}</p>
            {result.chart ? <SignalChart chart={result.chart} /> : null}
          </section>
        ) : null}
        </>
      ) : null}
        </div>
        <div className="min-h-0">
          {showPreview ? (
            <canvas
              ref={canvasRef}
              width={640}
              height={480}
              className="block max-h-[420px] w-full rounded-2xl bg-black object-contain"
              aria-label="Mirrored camera preview"
            />
          ) : (
            <p className="text-sm text-[#c9c3b6]">The preview appears when the camera is on.</p>
          )}
        </div>
      </div>

      {failure ? (
        <CameraProblem failure={failure} onRestart={() => void start()} onHome={() => void leave()} />
      ) : null}
      {note && mode !== "retry" ? <p className="mt-4 text-sm text-[#e7c27a]">{note}</p> : null}

      <div className="mt-2 flex flex-wrap gap-2">
        {blockText && card ? (
          <button
            type="button"
            className="rounded-full bg-[#f4efe6] px-4 py-2 text-sm font-medium text-[#141820]"
            onClick={() => beginRound(card)}
          >
            Try again
          </button>
        ) : null}
        {mode === "result" && card ? (
          <button
            type="button"
            className="rounded-full bg-[#f4efe6] px-4 py-2 text-sm font-medium text-[#141820]"
            onClick={() => beginRound(card)}
          >
            Try again
          </button>
        ) : null}
        {mode === "count" || mode === "sign" || mode === "result" ? (
          <button
            type="button"
            className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
            onClick={showAllCards}
          >
            All cards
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
        {!running && !failure ? (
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
