import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { readStartKey } from "@/camera/start-key.mjs";
import { kindibWords } from "@/cups/flow.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { calibrationCue, meterMarks, mirrorAfterCalibration, poseForPrompt } from "@/mirror/sentence.mjs";
import { ASL_NOTE, FACE_ONLY_NOTE, cardStartLine, cardsFor, ruleLabel } from "@/practice/cards.mjs";
import { contrastDrill } from "@/practice/contrast.mjs";
import { facePair, sawFace } from "@/practice/pairs.mjs";
import { createCardPlace } from "@/practice/place.mjs";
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
import { AwayNotice } from "./away-notice";
import { useSilenceWatch } from "./silence-watch";
import { useSlow } from "./use-slow";
import { useAway } from "./use-away";
import { SignalChart } from "./signal-chart";
import { FaceIcon, FacePortrait } from "./cup-scene";
import { DraftMark, FacePair } from "./face-pair";
import { focusTitle, useFocusHeading } from "./focus-heading";
import { NextButton } from "./next-button";
import { readLargePicture } from "./prefs";
import { SignalMeter, StatusLine, Wordmark, buttonClass } from "./screen";
import { PREVIEW_GAP_MS, fitCanvas } from "./fit-canvas";
import { useScreenOpen } from "./use-screen-open";

const ETHIOPIC_FONT =
  '"Noto Sans Ethiopic", "Ebrima", "Nyala", "Abyssinica SIL", "Kefa", sans-serif';
const MARKS = meterMarks();
const REUSED_NOTE = "Using your calibration from earlier in this session.";
const AWAY_WORDS = kindibWords("Practice goes on when your face is back.");
type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;

/** One pair for each brow face, shown before the camera is on. */
const EXAMPLES = cardsFor("ASL").filter((item) => item.id === "asl-want-water" || item.id === "asl-bathroom");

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
  onSettings,
  calibration,
  onCalibration,
}: {
  cameraId: string;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  onBack: () => void;
  onSettings: () => void;
  calibration: SavedProfile;
  onCalibration: (profile: SavedProfile) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const metersRef = useRef<MeterSample[]>([]);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const isOpen = useScreenOpen();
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
  const [deck, setDeck] = useState<Deck>("ASL");
  const [card, setCard] = useState<Card | null>(null);
  /** The card to go back to when the camera starts again. */
  const [place] = useState(() => createCardPlace<Card>());
  const [resuming, setResuming] = useState<Card | null>(null);
  const [cueText, setCueText] = useState("3");
  const [leftMs, setLeftMs] = useState(CALIBRATION_MS);
  const [prompt, setPrompt] = useState("Neutral face. Look straight ahead and hold still.");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<Summary | null>(null);
  const [blockText, setBlockText] = useState("");
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const missing = useAway(AWAY_WORDS, videoRef);
  const headingRef = useFocusHeading();
  const [spoken, setSpoken] = useState("");
  const [liveMeters, setLiveMeters] = useState<{ up: number; lowered: number; shake: number; nod: number } | null>(null);
  const [reused, setReused] = useState(false);
  const [results, setResults] = useState<Record<string, Record<string, CardStatus>>>({});
  const [queue, setQueue] = useState<string[] | null>(null);
  const calibrationRef = useRef(calibration);
  const deckRef = useRef<Deck>("ASL");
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
    place.recalibrated();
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
    setNote("");
    setReused(true);
    blockRef.current = "";
    setBlockText("");
    // A card that was open waits for the camera.
    if (!place.resume()) setPhase("pick");
    focusTitle(headingRef.current);
    return true;
  }

  /** Back to the open card, or to the list when there is none. */
  function goToPlace() {
    const back = place.resume();
    if (back?.show === "round") beginRound(back.card);
    else setPhase(back ? "result" : "pick");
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
    setResults((prev) => ({ ...prev, [deckKey]: noteResult(prev[deckKey], current.id, status) }));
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
    missing.clear();
    place.finish();
    setPhase("result");
  }
  const finishRef = useRef(finishRound);
  finishRef.current = finishRound;

  function rearm(now = performance.now()) {
    watchRef.current = armWatch(now);
    setWatchGen((value) => value + 1);
  }

  function showBlock(reason: string, resetEngine: boolean) {
    // Until the first reading there is no face to lose.
    if (!missing.heard() || blockRef.current === reason) return;
    blockRef.current = reason;
    setBlockText(reason);
    setLiveMeters(null);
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
    stepped: { status?: string; reason?: string; codeName?: string },
    wallNow: number,
  ) {
    const phase = modeRef.current;
    if (phase === "result" || phase === "idle" || phase === "retry") return false;
    const wasAway = missing.isAway();
    missing.step(stepped, wallNow);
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
    if (stepped.status === "blocked") showBlock(stepped.reason || "", false);
    else {
      clearBlock();
      // The face was away for most of the calibration, so it starts again.
      if (wasAway && phase === "calibrate") resetCalibration();
    }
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
    missing.reading(wall);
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
      // Only a reading with a face can start, fill, or end the calibration.
      if (missing.isAway() || !landmarksUsable(sample.points, sample.reset)) return;
      calStartRef.current ??= sample.tMs;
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
      goToPlace();
      focusTitle(headingRef.current);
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
  const slowLine = useSlow(running, sessionRef);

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
      if (time - last < PREVIEW_GAP_MS) return;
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

  async function leave(next = onBack) {
    runningRef.current = false;
    try {
      await sessionRef.current?.stop();
    } catch {
      /* already stopped */
    }
    next();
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
    // Restart Camera can be pressed while a silent camera is still on.
    runningRef.current = false;
    setRunning(false);
    missing.clear();
    setPhase("idle");
    setResuming(place.resume()?.card ?? null);
    setBusy(true);
    setNote("");
    setFailure(null);
    try {
      const { apiKey, problem } = await readStartKey({
        typed: draftKey,
        load: () => window.kindib?.sessionKey?.({ adultConfirmed: true, cameraConsent: true }),
        isOpen,
      });
      if (problem === "closed") return;
      if (problem === "consent-required") {
        setNote("Confirm the age and camera agreements first.");
        return;
      }
      if (problem) {
        setFailure(describeCameraFailure({ code: problem }));
        return;
      }
      await sessionRef.current?.stop();
      unbindRef.current?.();
      if (!isOpen()) return;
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
          // An answer without a face is an answer too.
          if (runningRef.current) missing.reading(performance.now());
        },
        onError(info) {
          missing.clear();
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
        largePicture: readLargePicture(),
        adultConfirmed: true,
        cameraConsent: true,
      });
      if (!opened.ok) {
        // The error, or leaving the screen, has already been shown.
        setPhase("idle");
        return;
      }
      rearm();
      missing.open(performance.now());
      runningRef.current = true;
      setRunning(true);
      if (modeRef.current === "idle") goToPlace();
      focusTitle(headingRef.current);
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
      setResuming(null);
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
    place.begin(next);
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
    setLiveMeters(null);
    setBlockText("");
    setSpoken("");
    setCueText("3");
    setLeftMs(3000 + SIGN_MS);
    setPhase("count");
    // The button that started the round is about to go, so the focus waits on the title.
    focusTitle(headingRef.current);
  }

  function showAllCards() {
    cardRef.current = null;
    place.leave();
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
    focusTitle(headingRef.current);
  }

  function nextCard() {
    if (!card) return;
    const list = queuedCards(cards, queueRef.current);
    const index = list.findIndex((item) => item.id === card.id);
    if (index >= 0 && index === list.length - 1) {
      if (queueRef.current) {
        showAllCards();
        return;
      }
      if (deck.startsWith("contrast")) {
        place.leave();
        setPhase("summary");
        focusTitle(headingRef.current);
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

  const contrast = deck.startsWith("contrast");
  const language = deck === "EthSL" || deck === "contrast-EthSL" ? "EthSL" : "ASL";
  const counts = sessionCounts(results[deck]);
  /** While a card is being chosen no face is needed, and a message would move the cards. */
  const away = missing.away?.id === "no-face" && (mode === "pick" || mode === "summary") ? null : missing.away;
  const showPreview = running && mode !== "idle";
  const inRound = card !== null && (mode === "count" || mode === "sign" || mode === "result");
  const saw = card && mode === "result" && result ? sawFace(card.signal, result.kind, result.notScored === true) : null;
  // One polite line for each step. The countdown digits are only on the screen.
  const said =
    busy && !running
      ? "Opening the camera."
      : mode === "calibrate"
        ? running
          ? prompt
          : ""
        : mode === "retry"
          ? note
          : mode === "pick"
            ? "Choose a card."
            : mode === "count" && card
              ? cardStartLine(card)
              : mode === "sign"
                ? "Sign now."
                : mode === "result" && result
                  ? [result.text, result.other, result.tip].filter(Boolean).join(" ")
                  : "";

  return (
    <main className="cup-page relative">
      <video
        ref={videoRef}
        className="pointer-events-none absolute h-px w-px opacity-0"
        muted
        playsInline
        autoPlay
        aria-hidden="true"
      />
      <header className="cup-bar">
        <div className="flex min-w-0 items-center gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl text-ink">
            Practice
          </h1>
        </div>
        <div className="action-row">
          {running ? (
            <button type="button" className={buttonClass("ghost")} onClick={recalibrate} disabled={busy}>
              Recalibrate
            </button>
          ) : null}
          <button type="button" className={buttonClass("secondary")} onClick={() => void leave()}>
            Home
          </button>
        </div>
      </header>
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      <div className={showPreview ? "practice-grid" : "mt-2.5"}>
        <div className="min-w-0">
          {resuming && !running && !failure ? (
            <div>
              <p className="cup-quote">
                Opening the camera. Practice goes on with{" "}
                <span lang={cardLang(resuming)} style={cardLang(resuming) === "am" ? { fontFamily: ETHIOPIC_FONT } : undefined}>
                  {resuming.prompt}
                </span>
              </p>
              {resuming.draft ? <DraftMark /> : null}
            </div>
          ) : null}
          {!running && !failure && !resuming && mode === "idle" ? (
            <section>
              <h2 className="cup-quote">Same signs, another face, another meaning</h2>
              <p className="mt-1 max-w-2xl text-base text-muted">
                Sign one card at a time. Kindib shows which face it saw, when it started, and when it dropped.
              </p>
              <div className="mt-4 grid gap-x-12 gap-y-6 sm:grid-cols-2">
                {EXAMPLES.map((item) => (
                  <div key={item.id}>
                    {/* No question mark here: the signs are the same, and the face decides. */}
                    <p className="cup-line mb-3 mt-0">{item.prompt.replace(/\W+$/, "")}</p>
                    <FacePair pair={facePair(item)} />
                  </div>
                ))}
              </div>
            </section>
          ) : null}
          <AwayNotice away={away} onRestart={() => void start()} />
          {mode === "calibrate" && running && !away ? (
            <div className="flex items-center gap-4">
              <FacePortrait face={poseForPrompt(prompt)} className="face-portrait-small" />
              <div>
                <p className="cup-quote">{prompt}</p>
                <p className="mt-2 text-lg font-semibold text-ink">{Math.max(0, Math.ceil(leftMs / 1000))} seconds left</p>
              </div>
            </div>
          ) : null}
          {mode === "retry" ? <p className="text-lg font-semibold text-ink">{note}</p> : null}

          {mode === "pick" || mode === "summary" ? (
            <div>
              <div className="deck-row">
                <div className="flex" role="group" aria-label="Language">
                  {(["ASL", "EthSL"] as const).map((name) => (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={language === name}
                      className="deck-choice"
                      onClick={() => chooseDeck(contrast ? `contrast-${name}` : name)}
                    >
                      {name}
                      <span className="sr-only">{name === "EthSL" ? ", Ethiopian Sign Language" : ", American Sign Language"}</span>
                    </button>
                  ))}
                </div>
                <div className="flex" role="group" aria-label="Practice deck">
                  <button type="button" aria-pressed={!contrast} className="deck-choice" onClick={() => chooseDeck(language)}>
                    {cardsFor(language).length} cards
                  </button>
                  <button type="button" aria-pressed={contrast} className="deck-choice" onClick={() => chooseDeck(`contrast-${language}`)}>
                    Grammar contrast
                  </button>
                </div>
              </div>
              <div className="mt-3 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <p className="text-sm text-ink">
                  <span aria-hidden="true">
                    Tried {counts.tried} · Seen {counts.seen} · Not scored {counts.notScored}
                  </span>
                  <span className="sr-only">{sessionLine(results[deck])}</span>
                </p>
                {missedCardIds(results[deck], cards.map((item) => item.id)).length > 0 ? (
                  <button type="button" className={buttonClass("secondary")} onClick={retryMissed}>
                    Retry missed
                  </button>
                ) : null}
              </div>
              {mode === "summary" ? <h2 className="cup-quote mt-2">Contrast summary</h2> : null}
              <ul className="card-list">
                {cards.map((item) => {
                  const status = results[deck]?.[item.id];
                  const body = (
                    <>
                      <FaceIcon face={item.signal} />
                      <span className="min-w-0">
                        <span className="card-prompt" lang={cardLang(item)} style={cardLang(item) === "am" ? { fontFamily: ETHIOPIC_FONT } : undefined}>
                          {item.prompt}
                        </span>
                        <span className="block text-sm text-muted">{contrast && language === "ASL" ? facePair(item).change : item.meaning}</span>
                        <span className="block text-sm text-ink">{ruleLabel(item.signal)}</span>
                        {item.draft ? <DraftMark /> : null}
                      </span>
                      {status || mode === "summary" ? <span className="card-status">{plainResult(status)}</span> : null}
                    </>
                  );
                  return (
                    <li key={item.id}>
                      {mode === "summary" ? (
                        <div className="card-row">{body}</div>
                      ) : (
                        <button
                          type="button"
                          className="card-row card-button"
                          onClick={() => {
                            setQueue(null);
                            queueRef.current = null;
                            beginRound(item);
                          }}
                        >
                          {body}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {deck === "contrast-EthSL" ? (
                <p className="mt-3 text-sm text-muted">These are different sentences, so only the face cue is shown, not a comparison.</p>
              ) : null}
            </div>
          ) : null}

          {inRound && card && !away ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                <p
                  className={blockText ? "round-prompt text-muted" : "round-prompt"}
                  lang={cardLang(card)}
                  style={cardLang(card) === "am" ? { fontFamily: ETHIOPIC_FONT } : undefined}
                >
                  {card.prompt}
                </p>
                {mode !== "result" ? (
                  <p className="round-cue" aria-hidden="true">
                    {cueText}
                  </p>
                ) : null}
              </div>
              <p className="mt-1 text-base text-ink">
                {contrast ? `Contrast ${Math.max(1, cards.findIndex((item) => item.id === card.id) + 1)} of ${cards.length}. ` : ""}
                {mode === "result" ? ruleLabel(card.signal) : card.instruction}
              </p>
              {card.draft ? <DraftMark /> : null}
              {blockText ? <p className="mt-2 text-lg font-semibold text-ink">{blockText}</p> : null}
              <FacePair
                pair={facePair(card)}
                mark={mode === "result" ? saw : card.signal}
                markText={mode === "result" ? "Kindib saw this face" : "Make this face"}
              />
              {mode === "count" || mode === "sign" ? (
                <div className="meter-grid">
                  <SignalMeter label="Brows up" value={liveMeters?.up ?? 0} mark={MARKS.up} />
                  <SignalMeter label="Brows lowered" value={liveMeters?.lowered ?? 0} mark={MARKS.lowered} />
                  <SignalMeter label="Head shake" value={liveMeters?.shake ?? 0} mark={MARKS.shake} />
                  <SignalMeter label="Nod" value={liveMeters?.nod ?? 0} mark={MARKS.nod} />
                  <p className="text-sm text-muted">The diamond is your mark.</p>
                </div>
              ) : null}
              {mode === "result" && result ? (
                <section id="round-result" className="mt-4 max-w-3xl">
                  <p className="text-lg font-semibold leading-snug text-ink">{result.text}</p>
                  {result.other ? <p className="mt-1 text-base text-ink">{result.other}</p> : null}
                  <p className="mt-1 text-base text-muted">{result.tip}</p>
                  {result.chart ? (
                    <div className="mt-3">
                      <SignalChart chart={result.chart} quiet />
                    </div>
                  ) : null}
                </section>
              ) : null}
            </>
          ) : null}

          <div className="action-row mt-4">
            {blockText && !away && inRound && mode !== "result" && card ? (
              <button type="button" className={buttonClass("primary")} onClick={() => beginRound(card)}>
                Try again
              </button>
            ) : null}
            {mode === "result" && card && saw === card.signal ? (
              <>
                <NextButton key={card.id} describedBy="round-result" onClick={nextCard}>
                  Next card
                </NextButton>
                <button type="button" className={buttonClass("secondary")} onClick={() => beginRound(card)}>
                  Try again
                </button>
              </>
            ) : null}
            {mode === "result" && card && saw !== card.signal ? (
              <>
                <NextButton key={card.id} describedBy="round-result" onClick={() => beginRound(card)}>
                  Try again
                </NextButton>
                <button type="button" className={buttonClass("secondary")} onClick={nextCard}>
                  Next card
                </button>
              </>
            ) : null}
            {inRound || mode === "summary" ? (
              <button type="button" className={buttonClass("secondary")} onClick={showAllCards}>
                All cards
              </button>
            ) : null}
            {mode === "retry" ? (
              <NextButton onClick={resetCalibration}>Try again</NextButton>
            ) : null}
            {!running && !failure && !resuming ? (
              <button type="button" className={buttonClass("primary")} onClick={() => void start()} disabled={busy}>
                Start
              </button>
            ) : null}
          </div>
          <CameraProblem failure={failure} onRestart={() => void start()} onSettings={() => void leave(onSettings)} />
          <StatusLine text={running && !away ? slowLine : ""} />
          <StatusLine text={mode === "retry" ? "" : note} />
        </div>
        {showPreview ? (
          <div className="lg:sticky lg:top-2">
            <canvas
              ref={canvasRef}
              width={640}
              height={480}
              className="preview-canvas"
              role="img"
              aria-label="Mirrored camera preview. Not a saved photo."
            />
            {reused && mode === "pick" ? <p className="mt-2 text-sm text-muted">{REUSED_NOTE}</p> : null}
          </div>
        ) : null}
      </div>
      <p className="mt-6 max-w-4xl text-sm leading-snug text-muted">
        {language === "ASL" ? ASL_NOTE : FACE_ONLY_NOTE} Esc goes home and turns the camera off.
      </p>
    </main>
  );
}

function cardsForDeck(deck: Deck): Card[] {
  if (deck === "contrast-ASL") return contrastDrill("ASL");
  if (deck === "contrast-EthSL") return contrastDrill("EthSL");
  return cardsFor(deck);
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

function plainResult(status: CardStatus | undefined) {
  if (status === "seen") return "Seen";
  if (status === "not-scored") return "Not scored";
  if (status === "unseen") return "Not seen";
  return "Not tried";
}
