import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { calibrationCue, meterMarks, mirrorAfterCalibration, poseForPrompt } from "@/mirror/sentence.mjs";
import { ASL_NOTE, DRAFT_BADGE, ETHSL_DISCLAIMER, cardsFor, ruleLabel } from "@/practice/cards.mjs";
import { contrastDrill } from "@/practice/contrast.mjs";
import { missedCardIds, noteResult, resultStatus, sessionCounts, sessionLine } from "@/practice/progress.mjs";
import { SIGN_MS, roundCue, summarizeRound } from "@/practice/round.mjs";
import { shapeSignalChart } from "@/practice/signal-chart.mjs";
import { FACE_FOUND, trackingLiveLine } from "@/design/a11y.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import {
  freshCardScore,
  landmarksUsable,
  practiceOutcome,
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
import { FacePortrait } from "./cup-scene";
import { FaceGuide } from "./face-guide";
import { useFocusHeading } from "./focus-heading";
import { SignalMeter, Wordmark, buttonClass } from "./screen";
import { fitCanvas } from "./fit-canvas";

const ETHIOPIC_FONT =
  '"Noto Sans Ethiopic", "Ebrima", "Nyala", "Abyssinica SIL", "Kefa", sans-serif';
const MARKS = meterMarks();
const REUSED_NOTE = "Using your calibration from earlier in this session.";
type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;

type Deck = "ASL" | "EthSL" | "contrast-ASL" | "contrast-EthSL";
type SignalName = "up" | "lowered" | "shake" | "nod";
type Card = {
  id: string;
  language: "ASL" | "EthSL";
  prompt: string;
  meaning: string;
  signal: SignalName | "neutral";
  instruction: string;
  draft: boolean;
};
type CardStatus = "seen" | "unseen" | "not-scored";
type Mode = "idle" | "calibrate" | "retry" | "pick" | "count" | "sign" | "result" | "summary";
type Summary = ReturnType<typeof summarizeRound> & {
  notScored?: boolean;
  chart?: ReturnType<typeof shapeSignalChart> | null;
};
type MeterSample = { tMs: number; up: number; lowered: number; shake: number; nod: number };
type RoundEvent = {
  name: SignalName;
  phase: "start" | "drop" | "end";
  tMs: number;
  startMs: number;
  dropMs: number | null;
  endMs: number | null;
};

export function PracticeScreen({
  cameraId,
  draftKey,
  adultConfirmed,
  cameraConsent,
  onBack,
  calibration,
  onCalibration,
}: {
  cameraId: string;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  onBack: () => void;
  calibration: SavedProfile;
  onCalibration: (profile: SavedProfile) => void;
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
  const headingRef = useFocusHeading();
  const [spoken, setSpoken] = useState("");
  const [liveMeters, setLiveMeters] = useState<{ up: number; lowered: number; shake: number; nod: number } | null>(null);
  const [reused, setReused] = useState(false);
  const [results, setResults] = useState<Record<string, Record<string, CardStatus>>>({});
  const [queue, setQueue] = useState<string[] | null>(null);
  const calibrationRef = useRef(calibration);
  const deckRef = useRef<Deck | null>(null);
  const queueRef = useRef<string[] | null>(null);
  const desktop = Boolean(window.kindib?.isDesktop);
  const cards = cardsForDeck(deck);
  deckRef.current = deck;
  queueRef.current = queue;

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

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
    setReused(false);
    blockRef.current = "";
    setBlockText("");
  }

  function beginReused() {
    const saved = calibrationRef.current;
    if (!saved) return false;
    engineRef.current = createFaceEngine();
    calStartRef.current = null;
    if (!engineRef.current.loadProfile(saved).ok) return false;
    setResult(null);
    setNote("");
    setReused(true);
    blockRef.current = "";
    setBlockText("");
    setPhase("pick");
    headingRef.current?.focus({ preventScroll: true });
    return true;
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
    const neutral = current.signal === "neutral";
    const started = eventsRef.current.some((event) => event.phase === "start");
    const summary = neutral
      ? null
      : summarizeRound({ target: current.signal, events: eventsRef.current, signMs: SIGN_MS });
    const mark = summary?.marks.find((item) => item.name === current.signal) ?? null;
    const signal = current.signal === "neutral" ? null : current.signal;
    const chart =
      !signal || !summary
        ? null
        : shapeSignalChart({
            signal,
            samples: metersRef.current,
            threshold: meterMarks()[signal],
            marks: mark,
            returned: summary.kind === "returned",
          });
    const status =
      outcome.counted === "not scored"
        ? "not-scored"
        : resultStatus(summary?.kind, neutral ? !started : null);
    const deckKey = deckRef.current;
    if (deckKey) {
      setResults((prev) => ({ ...prev, [deckKey]: noteResult(prev[deckKey], current.id, status) }));
    }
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
    } else if (neutral) {
      setResult({
        kind: started ? "wrong" : "seen",
        text: started
          ? "A brow or head signal showed up. Hold a neutral face."
          : "Neutral face held. No brow or head signal showed up.",
        other: "",
        tip: started
          ? "Keep the brows and head still."
          : "The neutral face held. You can try the next card.",
        marks: [],
        chart: null,
      });
    } else if (summary) {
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
    const say = trackingLiveLine(spokenRef.current, true, reason);
    if (say.speak) {
      spokenRef.current = say.text;
      setSpoken(say.text);
    }
  }

  function clearBlock() {
    if (!blockRef.current) return;
    blockRef.current = "";
    setBlockText("");
    const next = trackingLiveLine(spokenRef.current, false, "");
    spokenRef.current = next.text;
    if (next.speak) setSpoken(FACE_FOUND);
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
        setReused(false);
        return;
      }
      const profile = engineRef.current.getProfile();
      if (profile) onCalibration(profile);
      setNote("");
      setReused(false);
      setPhase("pick");
      headingRef.current?.focus({ preventScroll: true });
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
    setLiveMeters(output.meters);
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
      fitCanvas(canvas, video);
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

  async function start(forceNew = false) {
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
        const loaded = await window.kindib?.sessionKey?.({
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
      if (forceNew) {
        calibrationRef.current = null;
        onCalibration(null);
      }
      if (forceNew || !beginReused()) resetCalibration();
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
      headingRef.current?.focus({ preventScroll: true });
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

  function recalibrate() {
    if (!runningRef.current) {
      void start(true);
      return;
    }
    calibrationRef.current = null;
    onCalibration(null);
    resetCalibration();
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
    setQueue(null);
    queueRef.current = null;
    setPhase("pick");
  }

  function nextCard() {
    if (!deck || !card) return;
    const list = queuedCards(cards, queueRef.current);
    const index = list.findIndex((item) => item.id === card.id);
    if (index >= 0 && index === list.length - 1) {
      if (queueRef.current) {
        showAllCards();
        return;
      }
      if (deck.startsWith("contrast")) {
        setPhase("summary");
        return;
      }
      const first = list[0];
      if (first) beginRound(first);
      return;
    }
    const following = list[index + 1];
    if (following) beginRound(following);
  }

  function retryMissed() {
    if (!deck) return;
    const ids = missedCardIds(
      results[deck],
      cards.map((item) => item.id),
    );
    const first = cards.find((item) => item.id === ids[0]);
    if (!first) return;
    setQueue(ids);
    queueRef.current = ids;
    beginRound(first);
  }

  function chooseDeck(next: Deck) {
    setQueue(null);
    queueRef.current = null;
    setDeck(next);
    if (modeRef.current === "summary") setPhase("pick");
  }

  const tallDeck = deck == null;
  const deckChoice = (selected: boolean) =>
    `${
      tallDeck
        ? "flex min-h-36 flex-col p-4"
        : "inline-flex min-h-10 items-center px-3 py-1 sm:flex sm:flex-col sm:items-stretch sm:px-3 sm:py-2"
    } deck-choice rounded-xl border text-left hover:border-accent hover:bg-raised ${selected ? "border-accent bg-raised" : "border-line bg-panel"}`;
  const showPreview = running && mode !== "idle";
  const activePrompt = card?.prompt ?? "";

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-[1280px] flex-col px-4 py-2">
      <video
        ref={videoRef}
        className="pointer-events-none absolute h-px w-px opacity-0"
        muted
        playsInline
        autoPlay
        aria-hidden="true"
      />
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-2">
        <div className="flex min-w-0 items-center gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl text-ink">
            Practice
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={recalibrate}
            disabled={busy}
          >
            Recalibrate
          </button>
          <button type="button" className={buttonClass("secondary")} onClick={() => void leave()}>
            Home
          </button>
        </div>
      </header>
      <div className={`mt-2 grid items-start gap-3 ${mode === "idle" && !running && !failure ? "" : "lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]"}`}>
        <div className="min-w-0">
          {!running && !failure && mode === "idle" ? (
            <FaceGuide title="Practise one face at a time" note="Pick a card, sign it, and see when your face started and when it dropped." />
          ) : null}
          {mode === "calibrate" && running ? (
            <div>
              <FacePortrait face={poseForPrompt(prompt)} className="face-portrait-small mb-3" />
              <p className="text-3xl text-ink">{prompt}</p>
              <p className="mt-2 text-lg text-accent">{Math.max(0, Math.ceil(leftMs / 1000))} seconds left</p>
            </div>
          ) : null}
          {mode === "retry" ? <p className="text-lg text-accent">{note}</p> : null}

          {mode === "pick" || mode === "summary" ? (
            <div>
              {reused ? <p className="mb-2 text-sm text-muted">{REUSED_NOTE}</p> : null}
              <div
                className={
                  tallDeck
                    ? "grid items-stretch gap-2 sm:grid-cols-3"
                    : "flex flex-wrap gap-1.5 sm:grid sm:grid-cols-3 sm:gap-2"
                }
                role="group"
                aria-label="Practice deck"
              >
                <button
                  type="button"
                  aria-pressed={deck === "ASL"}
                  className={deckChoice(deck === "ASL")}
                  onClick={() => chooseDeck("ASL")}
                >
                  <span className="text-sm font-semibold text-ink sm:text-base">ASL</span>
                  {tallDeck ? <span className="mt-1 block text-sm text-muted">Coffee sentences, one signal each.</span> : null}
                  <span className={tallDeck ? "mt-auto block pt-3 text-xs text-muted" : "mt-1 hidden text-xs text-muted sm:block"}>{cardsFor("ASL").length} cards</span>
                </button>
                <button
                  type="button"
                  aria-pressed={deck === "EthSL"}
                  className={deckChoice(deck === "EthSL")}
                  onClick={() => chooseDeck("EthSL")}
                >
                  <span className="text-sm font-semibold text-ink sm:text-base">
                    {tallDeck ? (
                      "Ethiopian Sign Language"
                    ) : (
                      <>
                        <span className="sm:hidden">EthSL</span>
                        <span className="hidden sm:inline">Ethiopian Sign Language</span>
                      </>
                    )}
                  </span>
                  {tallDeck ? <span className="mt-1 block text-sm text-muted">Draft cards for a signer to check.</span> : null}
                  <span className={tallDeck ? "mt-auto block pt-3 text-xs text-muted" : "mt-1 hidden text-xs text-muted sm:block"}>{cardsFor("EthSL").length} cards</span>
                </button>
                <button
                  type="button"
                  aria-pressed={deck === "contrast-ASL" || deck === "contrast-EthSL"}
                  className={deckChoice(deck === "contrast-ASL" || deck === "contrast-EthSL")}
                  onClick={() => chooseDeck(deck === "EthSL" || deck === "contrast-EthSL" ? "contrast-EthSL" : "contrast-ASL")}
                >
                  <span className="text-sm font-semibold text-ink sm:text-base">
                    {tallDeck ? (
                      "Grammar contrast"
                    ) : (
                      <>
                        <span className="sm:hidden">Contrast</span>
                        <span className="hidden sm:inline">Grammar contrast</span>
                      </>
                    )}
                  </span>
                  {tallDeck ? <span className="mt-1 block text-sm text-muted">One idea through each face signal.</span> : null}
                  <span className={tallDeck ? "mt-auto block pt-3 text-xs text-muted" : "mt-1 hidden text-xs text-muted sm:block"}>{contrastDrill("ASL").length} rounds</span>
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
                <p className="max-w-xl text-sm text-muted">{ASL_NOTE}</p>
                {deck ? (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <p className="flex flex-wrap gap-1.5 text-xs text-muted">
                      <span className="rounded-md border border-line-subtle bg-panel px-2 py-1">
                        Tried {sessionCounts(results[deck]).tried}
                      </span>
                      <span className="rounded-md border border-line-subtle bg-panel px-2 py-1">
                        Seen {sessionCounts(results[deck]).seen}
                      </span>
                      <span className="rounded-md border border-line-subtle bg-panel px-2 py-1">
                        Not scored {sessionCounts(results[deck]).notScored}
                      </span>
                      <span className="sr-only">{sessionLine(results[deck])}</span>
                    </p>
                    {missedCardIds(results[deck], cards.map((item) => item.id)).length > 0 ? (
                      <button type="button" className={buttonClass("secondary")} onClick={retryMissed}>
                        Retry missed
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <p className="flex flex-wrap gap-1.5 text-xs text-muted">
                    <span className="rounded-md border border-line-subtle bg-panel px-2 py-1">Tried 0</span>
                    <span className="rounded-md border border-line-subtle bg-panel px-2 py-1">Seen 0</span>
                    <span className="rounded-md border border-line-subtle bg-panel px-2 py-1">Not scored 0</span>
                  </p>
                )}
              </div>
              {deck === "contrast-ASL" || deck === "contrast-EthSL" ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-sm text-muted">Language:</span>
                  <div className="flex gap-2" role="group" aria-label="Contrast language">
                    <button type="button" aria-pressed={deck === "contrast-ASL"} className={deckButton(deck === "contrast-ASL")} onClick={() => chooseDeck("contrast-ASL")}>
                      ASL
                    </button>
                    <button type="button" aria-pressed={deck === "contrast-EthSL"} className={deckButton(deck === "contrast-EthSL")} onClick={() => chooseDeck("contrast-EthSL")}>
                      EthSL
                    </button>
                  </div>
                </div>
              ) : null}
              {deck === "EthSL" || deck === "contrast-EthSL" ? (
                <p className="mt-1 max-w-xl text-sm text-accent">{ETHSL_DISCLAIMER}</p>
              ) : null}
              {mode === "summary" && deck ? (
                <section className="mt-3" aria-label="Contrast summary">
                  <h2 className="text-sm font-semibold text-ink">Contrast summary</h2>
                  <ul className="mt-2 grid gap-1 text-sm text-muted">
                    {cards.map((item) => (
                      <li key={item.id}>
                        {item.prompt} — {plainResult(results[deck]?.[item.id])}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {mode === "pick" ? (
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  {cards.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="flex flex-col gap-1 rounded-xl border border-line bg-panel p-3 text-left hover:border-accent hover:bg-raised"
                      onClick={() => {
                        setQueue(null);
                        queueRef.current = null;
                        beginRound(item);
                      }}
                    >
                      <span
                        className="text-base font-semibold leading-tight text-ink"
                        lang={cardLang(item)}
                        style={cardLang(item) === "am" ? { fontFamily: ETHIOPIC_FONT } : undefined}
                      >
                        {item.prompt}
                      </span>
                      <span className="text-sm text-muted">{item.meaning}</span>
                      <span className="flex flex-wrap gap-1.5">
                        <span className="rounded-md border border-line-subtle bg-raised px-2 py-0.5 text-xs text-ink">
                          {ruleLabel(item.signal)}
                        </span>
                        {item.draft ? (
                          <span className="rounded-md border border-line-subtle bg-raised px-2 py-0.5 text-xs text-accent">
                            {DRAFT_BADGE}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {card && (mode === "count" || mode === "sign" || mode === "result") ? (
            <>
              <div>
                <p
                  className={blockText ? "font-serif text-3xl font-bold leading-tight text-muted" : "font-serif text-3xl font-bold leading-tight text-ink"}
                  lang={cardLang(card)}
                  style={cardLang(card) === "am" ? { fontFamily: ETHIOPIC_FONT } : undefined}
                >
                  {activePrompt}
                </p>
                {deck?.startsWith("contrast") ? (
                  <p className="mt-2 text-sm text-accent">
                    Contrast {Math.max(1, cards.findIndex((item) => item.id === card.id) + 1)} of {cards.length}
                  </p>
                ) : null}
                <p className="mt-2 text-lg text-muted">{card.meaning}</p>
                <p className="mt-1 text-sm text-muted">{card.instruction}</p>
                <p className="mt-2 w-fit rounded-md border border-line-subtle bg-raised px-2 py-0.5 text-xs text-ink">
                  {ruleLabel(card.signal)}
                </p>
                {card.draft ? (
                  <p className="mt-2 w-fit rounded-md border border-line-subtle bg-raised px-2 py-0.5 text-xs text-accent">
                    {DRAFT_BADGE}
                  </p>
                ) : null}
                {deck === "ASL" || deck === "contrast-ASL" ? <p className="mt-3 text-sm text-muted">{ASL_NOTE}</p> : null}
                {deck === "EthSL" || deck === "contrast-EthSL" ? (
                  <p className="mt-3 text-sm text-accent">{ETHSL_DISCLAIMER}</p>
                ) : null}
                {blockText ? <p className="mt-3 text-lg text-ink">{blockText}</p> : null}
                <p className="sr-only" aria-live="polite">
                  {spoken}
                </p>
                {mode !== "result" ? (
                  <p className="mt-3 text-2xl text-accent" aria-live="polite">
                    {cueText}
                  </p>
                ) : null}
                {mode === "count" || mode === "sign" ? (
                  <div className="mt-3 grid max-w-md gap-1.5">
                    <SignalMeter label="Brows up" value={liveMeters?.up ?? 0} mark={MARKS.up} />
                    <SignalMeter label="Brows lowered" value={liveMeters?.lowered ?? 0} mark={MARKS.lowered} />
                    <SignalMeter label="Head shake" value={liveMeters?.shake ?? 0} mark={MARKS.shake} />
                    <SignalMeter label="Nod" value={liveMeters?.nod ?? 0} mark={MARKS.nod} />
                    <p className="text-xs text-muted">The diamond is your mark.</p>
                  </div>
                ) : null}
              </div>
              {mode === "result" && result ? (
                <section className="mt-3" aria-live="polite">
                  {result.notScored ? <p className="text-2xl text-ink">Not scored</p> : null}
                  <p className="mt-2 text-base text-ink">{result.text}</p>
                  {result.other ? <p className="mt-1 text-sm text-muted">{result.other}</p> : null}
                  <p className="mt-1 text-sm text-accent">{result.tip}</p>
                  {result.chart ? (
                    <div className="mt-3 rounded-xl border border-line-subtle bg-panel p-4">
                      <SignalChart chart={result.chart} />
                    </div>
                  ) : null}
                </section>
              ) : null}
            </>
          ) : null}
        </div>
        <div className={mode === "idle" && !running && !failure ? "hidden" : "flex flex-col gap-2 lg:sticky lg:top-2"}>
          <div
            className={`relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-line-subtle bg-raised ${failure ? "lg:max-h-60" : ""}`}
          >
            {showPreview ? (
              <canvas
                ref={canvasRef}
                width={640}
                height={480}
                className="absolute inset-0 h-full w-full object-contain"
                aria-label="Mirrored camera preview. Not a saved photo."
              />
            ) : (
              <p className="absolute inset-0 flex items-center justify-center px-3 text-center text-sm text-muted">
                The preview appears when the camera is on.
              </p>
            )}
          </div>
          {!deck && (mode === "pick" || mode === "idle") ? (
            <section className="rounded-xl border border-line-subtle bg-panel p-3">
              <h2 className="text-sm font-semibold text-ink">How a round works</h2>
              <p className="mt-1 text-sm leading-snug text-muted">
                1. Pick a card · 2. Hold the face cue · 3. Review your timing trace
              </p>
            </section>
          ) : null}
        </div>
      </div>

      {failure ? (
        <CameraProblem failure={failure} onRestart={() => void start()} onHome={() => void leave()} />
      ) : null}
      {note && mode !== "retry" ? <p className="mt-3 text-sm text-accent">{note}</p> : null}

      <div className="mt-3 flex flex-wrap gap-2 border-t border-line-subtle pt-3">
        {blockText && card ? (
          <button type="button" className={buttonClass("primary")} onClick={() => beginRound(card)}>
            Try again
          </button>
        ) : null}
        {mode === "result" && card ? (
          <button type="button" className={buttonClass("primary")} onClick={() => beginRound(card)}>
            Try again
          </button>
        ) : null}
        {mode === "count" || mode === "sign" || mode === "result" ? (
          <button type="button" className={buttonClass("secondary")} onClick={showAllCards}>
            All cards
          </button>
        ) : null}
        {mode === "result" ? (
          <button type="button" className={buttonClass("secondary")} onClick={nextCard}>
            Next card
          </button>
        ) : null}
        {mode === "retry" ? (
          <button type="button" className={buttonClass("primary")} onClick={resetCalibration}>
            Try again
          </button>
        ) : null}
        {!running && !failure ? (
          <button
            type="button"
            className={buttonClass("primary")}
            onClick={() => void start()}
            disabled={busy}
          >
            Start
          </button>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-muted">Esc goes home and turns the camera off.</p>
    </main>
  );
}

function cardsForDeck(deck: Deck | null): Card[] {
  if (deck === "contrast-ASL") return contrastDrill("ASL");
  if (deck === "contrast-EthSL") return contrastDrill("EthSL");
  if (deck === "ASL" || deck === "EthSL") return cardsFor(deck);
  return [];
}

function queuedCards(cards: Card[], queue: string[] | null) {
  if (!queue || queue.length === 0) return cards;
  return queue.flatMap((id) => {
    const card = cards.find((item) => item.id === id);
    return card ? [card] : [];
  });
}

function cardLang(card: Card) {
  return card.language === "EthSL" && card.signal !== "neutral" ? "am" : "en";
}

function deckButton(selected: boolean) {
  return selected
    ? buttonClass("primary")
    : buttonClass("secondary");
}

function plainResult(status: CardStatus | undefined) {
  if (status === "seen") return "Seen";
  if (status === "not-scored") return "Not scored.";
  if (status === "unseen") return "Not seen";
  return "Not tried";
}
