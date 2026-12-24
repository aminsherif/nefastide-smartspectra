import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession, fpsFromStamps } from "@/camera/face-session.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { calibrationCue, meterMarks, mirrorAfterCalibration, poseForPrompt } from "@/mirror/sentence.mjs";
import {
  INCOMPLETE_TEXT,
  PROMPT_SIGNALS,
  SELF_TEST_DISCLAIMER,
  applyRepeat,
  buildPromptList,
  canRepeat,
  isHeldSignal,
  promptCue,
  repeatQueue,
  scoreTrials,
  selfTestLabel,
  shufflePrompts,
  toSelfTestExport,
} from "@/self-test/score.mjs";
import { FACE_FOUND, trackingLiveLine } from "@/design/a11y.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import {
  freshCardScore,
  landmarksUsable,
  roundElapsed,
  startRoundClock,
  stepRoundClock,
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
import { FacePortrait } from "./cup-scene";
import { FaceGuide } from "./face-guide";
import { useFocusHeading } from "./focus-heading";
import { Wordmark, SignalMeter, buttonClass } from "./screen";
import { fitCanvas } from "./fit-canvas";

const MARKS = meterMarks();

type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;
const REUSED_NOTE = "Using your calibration from earlier in this session.";

type Mode = "idle" | "calibrate" | "retry" | "intro" | "run" | "repeat" | "result";
type PromptSignal = "up" | "lowered" | "shake" | "nod" | "neutral";
type Trial = {
  id: string;
  prompt: PromptSignal;
  detected: PromptSignal | null;
  notScored: boolean;
  detectionMs: number | null;
};
type Report = ReturnType<typeof scoreTrials>;
type Thresholds = {
  upEnter: number;
  upExit: number;
  lowRaiseEnter: number;
  lowRaiseExit: number;
  lowInnerEnter: number;
  lowInnerExit: number;
};

const INSTRUCTION: Record<PromptSignal, string> = {
  up: "Raise your eyebrows and hold.",
  lowered: "Lower your eyebrows and hold.",
  shake: "Shake your head.",
  nod: "Nod your head.",
  neutral: "Neutral face. Hold still.",
};

const SIGNAL_LABEL: Record<PromptSignal, string> = {
  up: "Brows up",
  lowered: "Brows lowered",
  shake: "Head shake",
  nod: "Nod",
  neutral: "Neutral",
};

function trackPhase(elapsed: number) {
  const cue = promptCue(elapsed);
  if (cue?.phase === "respond") return "sign";
  if (cue?.phase === "rest") return "rest";
  return "count";
}

export function SelfTestScreen({
  cameraId,
  draftKey,
  adultConfirmed,
  cameraConsent,
  source = "camera",
  onBack,
  calibration,
  onCalibration,
}: {
  cameraId: string;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  source?: "camera" | "simulated";
  onBack: () => void;
  calibration: SavedProfile;
  onCalibration: (profile: SavedProfile) => void;
}) {
  const label = selfTestLabel(source);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const unbindRef = useRef<(() => void) | null>(null);
  const engineRef = useRef(createFaceEngine());
  const modeRef = useRef<Mode>("idle");
  const watchRef = useRef(armWatch(0));
  const calStartRef = useRef<number | null>(null);
  const clockRef = useRef(startRoundClock(0));
  const scoreRef = useRef(freshCardScore());
  const promptsRef = useRef<{ id: string; signal: PromptSignal }[]>([]);
  const indexRef = useRef(0);
  const trialsRef = useRef<Trial[]>([]);
  const repeatTrialsRef = useRef<Trial[]>([]);
  const repeatingRef = useRef(false);
  const committedRef = useRef(false);
  const answerRef = useRef<PromptSignal | null>(null);
  const detectionRef = useRef<number | null>(null);
  const originRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const blockRef = useRef("");
  const spokenRef = useRef("");
  const qualityRef = useRef<unknown>(null);
  const stampsRef = useRef<number[]>([]);
  const thresholdsRef = useRef<Thresholds | null>(null);
  const runningRef = useRef(false);
  const leaveRef = useRef<() => Promise<void>>(async () => undefined);
  const versionsRef = useRef({ app: "1.0.0", sdk: "" });
  const [watchGen, setWatchGen] = useState(0);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [prompt, setPrompt] = useState("Neutral face. Look straight ahead and hold still.");
  const [instruction, setInstruction] = useState("");
  const [cue, setCue] = useState("Get ready");
  const [promptNo, setPromptNo] = useState(1);
  const [liveMeters, setLiveMeters] = useState<{ up: number; lowered: number; shake: number; nod: number } | null>(null);
  const [promptTotal, setPromptTotal] = useState(24);
  const [leftMs, setLeftMs] = useState(CALIBRATION_MS);
  const [paused, setPaused] = useState(false);
  const [blockText, setBlockText] = useState("");
  const [spoken, setSpoken] = useState("");
  const [note, setNote] = useState("");
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const [repeatCount, setRepeatCount] = useState(0);
  const [scoredCount, setScoredCount] = useState(0);
  const [report, setReport] = useState<Report | null>(null);
  const [savedPath, setSavedPath] = useState("");
  const [reused, setReused] = useState(false);
  const calibrationRef = useRef(calibration);
  const headingRef = useFocusHeading();
  const desktop = Boolean(window.kindib?.isDesktop);

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  function setPhase(next: Mode) {
    modeRef.current = next;
    setMode(next);
  }

  function rearm(now = performance.now()) {
    watchRef.current = armWatch(now);
    setWatchGen((value) => value + 1);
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

  function attachStream(stream: unknown) {
    streamRef.current = stream instanceof MediaStream ? stream : null;
    bindVideo();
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

  function startPromptClock() {
    const item = promptsRef.current[indexRef.current];
    clockRef.current = startRoundClock(performance.now());
    scoreRef.current = freshCardScore();
    answerRef.current = null;
    detectionRef.current = null;
    originRef.current = null;
    committedRef.current = false;
    setCue("Get ready");
    setPromptNo(indexRef.current + 1);
    setInstruction(item ? INSTRUCTION[item.signal] : "");
  }

  function commitTrial() {
    if (committedRef.current) return;
    committedRef.current = true;
    const item = promptsRef.current[indexRef.current];
    if (!item) return;
    const notScored = scoreRef.current.notScored;
    const detected = answerRef.current;
    const trial: Trial = {
      id: item.id,
      prompt: item.signal,
      detected: notScored ? null : detected ?? "neutral",
      notScored,
      detectionMs: notScored ? null : detectionRef.current,
    };
    if (repeatingRef.current) repeatTrialsRef.current.push(trial);
    else trialsRef.current.push(trial);
  }

  function releaseCamera() {
    runningRef.current = false;
    setRunning(false);
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
    void sessionRef.current?.stop();
  }

  function showResults(trials: Trial[]) {
    setReport(scoreTrials(trials));
    setPhase("result");
    releaseCamera();
  }

  function finishPass() {
    commitTrial();
    if (repeatingRef.current) {
      trialsRef.current = applyRepeat(trialsRef.current, repeatTrialsRef.current);
      showResults(trialsRef.current);
      return;
    }
    if (canRepeat(trialsRef.current, false)) {
      setRepeatCount(trialsRef.current.filter((trial) => trial.notScored).length);
      setScoredCount(trialsRef.current.filter((trial) => !trial.notScored).length);
      setPhase("repeat");
      return;
    }
    showResults(trialsRef.current);
  }

  function advance() {
    commitTrial();
    const next = indexRef.current + 1;
    if (next >= promptsRef.current.length) {
      finishPass();
      return;
    }
    indexRef.current = next;
    startPromptClock();
  }
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  function applyStep(
    previous: "ok" | "blocked",
    stepped: { status?: string; reason?: string },
    wallNow: number,
    frame: { tMs: number; points?: unknown; stable?: boolean; reset?: boolean } | null,
    usable: boolean,
  ) {
    const phase = modeRef.current;
    const scoring = phase === "run" && !pausedRef.current;
    if (scoring) {
      const elapsed = roundElapsed(clockRef.current, wallNow);
      const effect = applyRoundTracking(
        trackPhase(elapsed),
        scoreRef.current,
        stepped,
        previous === "blocked",
      );
      scoreRef.current = effect.score;
      clockRef.current = nextRoundClock(
        clockRef.current,
        wallNow,
        effect.blocked,
        effect.restartCountdown,
      );
      if (effect.restartCountdown) {
        answerRef.current = null;
        detectionRef.current = null;
        originRef.current = null;
        setCue("Get ready");
      }
    }
    if (stepped.status === "blocked") {
      showBlock(stepped.reason || "", phase === "run");
      if (phase !== "calibrate") return;
    } else if (phase !== "result") {
      clearBlock();
    }
    if (!frame || !usable) return;
    if (phase === "calibrate") {
      const sample = {
        tMs: frame.tMs,
        points: frame.points,
        stable: frame.stable === true,
        reset: frame.reset === true,
      };
      if (!sample.reset && calStartRef.current == null) calStartRef.current = sample.tMs;
      if (calStartRef.current == null) return;
      const elapsed = sample.tMs - calStartRef.current;
      const cal = calibrationCue(Math.min(Math.max(elapsed, 0), CALIBRATION_MS));
      if (cal) {
        engineRef.current.calibrate(sample, cal.phase);
        setPrompt(cal.text);
        setLeftMs(cal.leftMs);
      }
      if (elapsed < CALIBRATION_MS) return;
      const finished = engineRef.current.finishCalibration();
      const view = mirrorAfterCalibration(finished);
      if (!view.calibrated || !finished.ok) {
        setPhase("retry");
        setNote(view.message);
        setReused(false);
        return;
      }
      const profile = engineRef.current.getProfile();
      if (profile) onCalibration(profile);
      thresholdsRef.current = finished.thresholds;
      setNote("");
      setReused(false);
      setPhase("intro");
      return;
    }
    if (!scoring) return;
    const elapsed = roundElapsed(clockRef.current, wallNow);
    if (promptCue(elapsed)?.phase !== "respond") return;
    if (originRef.current == null) {
      engineRef.current.reset();
      originRef.current = frame.tMs;
    }
    const output = engineRef.current.push({
      tMs: frame.tMs,
      points: frame.points,
      stable: frame.stable === true,
      reset: frame.reset === true,
    });
    setLiveMeters(output.meters);
    const origin = originRef.current ?? frame.tMs;
    if (!answerRef.current && isHeldSignal(output.state)) {
      const state = output.state;
      if (state === "up" || state === "lowered" || state === "shake" || state === "nod") {
        answerRef.current = state;
        detectionRef.current = Math.max(0, frame.tMs - origin);
      }
    }
  }
  const applyRef = useRef(applyStep);
  applyRef.current = applyStep;

  function onTick(wallNow: number) {
    if (!runningRef.current) return;
    const previous = watchRef.current.status;
    const result = tickWatch(watchRef.current, wallNow);
    watchRef.current = result.watch;
    if (!result.fed || !result.stepped) return;
    if (modeRef.current === "idle" || modeRef.current === "result") return;
    applyRef.current(previous, result.stepped, wallNow, null, false);
  }

  useSilenceWatch(running, watchGen, watchRef, onTick);

  useEffect(() => {
    bindVideo();
  });

  useEffect(() => {
    let cancel = false;
    void window.kindib?.versions?.().then((value) => {
      if (cancel || !value?.ok) return;
      versionsRef.current = { app: value.app || "1.0.0", sdk: value.sdk || "" };
    });
    return () => {
      cancel = true;
      unbindRef.current?.();
      unbindRef.current = null;
      void sessionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        void leaveRef.current();
        return;
      }
      if (event.key !== " " || modeRef.current !== "run") return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON") return;
      event.preventDefault();
      const next = !pausedRef.current;
      pausedRef.current = next;
      clockRef.current = stepRoundClock(clockRef.current, performance.now(), next);
      setPaused(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (mode !== "run") return undefined;
    const timer = window.setInterval(() => {
      if (modeRef.current !== "run") return;
      const now = performance.now();
      if (pausedRef.current) {
        clockRef.current = stepRoundClock(clockRef.current, now, true);
        return;
      }
      const elapsed = roundElapsed(clockRef.current, now);
      const next = promptCue(elapsed);
      if (!next || next.phase === "done") {
        advanceRef.current();
        return;
      }
      setCue(next.text);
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

  function resetCalibration() {
    engineRef.current = createFaceEngine();
    calStartRef.current = null;
    thresholdsRef.current = null;
    rearm();
    setPhase("calibrate");
    setPrompt("Neutral face. Look straight ahead and hold still.");
    setLeftMs(CALIBRATION_MS);
    setNote("");
    setReused(false);
    clearBlock();
  }

  function beginReused() {
    const saved = calibrationRef.current;
    if (!saved) return false;
    engineRef.current = createFaceEngine();
    calStartRef.current = null;
    if (!engineRef.current.loadProfile(saved).ok) return false;
    thresholdsRef.current = saved.thresholds;
    rearm();
    setNote("");
    setReused(true);
    clearBlock();
    setPhase("intro");
    return true;
  }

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
      stampsRef.current = [];
      trialsRef.current = [];
      repeatingRef.current = false;
      if (forceNew) {
        calibrationRef.current = null;
        onCalibration(null);
      }
      if (forceNew || !beginReused()) resetCalibration();
      const session = createFaceSession({
        onStream: attachStream,
        onFrame(frame) {
          if (!runningRef.current) return;
          const wall = performance.now();
          stampsRef.current.push(wall);
          if (stampsRef.current.length > 8000) {
            stampsRef.current.splice(0, stampsRef.current.length - 8000);
          }
          const previous = watchRef.current.status;
          const usable = landmarksUsable(frame.points, frame.reset);
          const result = observeReading(watchRef.current, wall, {
            usable,
            code: qualityRef.current,
          });
          watchRef.current = result.watch;
          if (!result.stepped) return;
          applyRef.current(previous, result.stepped, wall, frame, usable);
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

  function recalibrate() {
    if (!runningRef.current) {
      void start(true);
      return;
    }
    calibrationRef.current = null;
    onCalibration(null);
    trialsRef.current = [];
    repeatingRef.current = false;
    resetCalibration();
  }

  function begin(list: { id: string; signal: PromptSignal }[]) {
    promptsRef.current = list;
    indexRef.current = 0;
    setPromptTotal(list.length);
    pausedRef.current = false;
    setPaused(false);
    startPromptClock();
    setPhase("run");
  }

  function beginFirst() {
    repeatingRef.current = false;
    repeatTrialsRef.current = [];
    trialsRef.current = [];
    begin(shufflePrompts(buildPromptList()));
  }

  function beginRepeat() {
    repeatingRef.current = true;
    repeatTrialsRef.current = [];
    begin(repeatQueue(trialsRef.current));
  }

  function togglePause() {
    const next = !pausedRef.current;
    pausedRef.current = next;
    clockRef.current = stepRoundClock(clockRef.current, performance.now(), next);
    setPaused(next);
  }

  async function saveExport() {
    const stamps = stampsRef.current;
    const averageFps = stamps.length >= 2 ? fpsFromStamps(stamps) : null;
    const body = toSelfTestExport({
      source,
      trials: trialsRef.current,
      thresholds: thresholdsRef.current,
      averageFps,
      appVersion: versionsRef.current.app,
      sdkVersion: versionsRef.current.sdk,
      date: new Date().toISOString(),
    });
    if (window.kindib?.saveResult) {
      const saved = await window.kindib.saveResult(body);
      if (saved?.ok && saved.path) {
        setSavedPath(saved.path);
        setNote("");
        return;
      }
      setNote(saved?.message === "cancelled" ? "Not saved." : "The result was not saved.");
      return;
    }
    const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "kindib-self-test.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main
      className={
        mode === "result"
          ? "mx-auto flex min-h-screen w-full max-w-[1100px] flex-col px-5 py-4"
          : "relative mx-auto flex min-h-dvh w-full max-w-[1280px] flex-col overflow-y-auto px-4 py-3 lg:h-dvh lg:max-h-[100dvh] lg:overflow-hidden"
      }
    >
      <video
        ref={videoRef}
        className="pointer-events-none absolute h-px w-px opacity-0"
        muted
        playsInline
        autoPlay
        aria-hidden="true"
      />
      {label ? (
        <p className="rounded-xl bg-accent px-4 py-2 text-center text-lg font-bold tracking-wide text-accent-ink">
          {label}
        </p>
      ) : null}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-2">
        <div className="flex min-w-0 items-center gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl text-ink">
            Self test
          </h1>
        </div>
        <button type="button" className={buttonClass("secondary")} onClick={() => void leave()}>
          Home
        </button>
      </header>
      <div
        className={
          mode === "result" ? "mt-3" : running ? "mt-2 grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(340px,460px)]" : "mt-3"
        }
      >
        <div className={mode === "result" ? "" : "lg:-mx-1 lg:min-h-0 lg:overflow-y-auto lg:px-1 lg:pb-1"}>
          {!running && !failure && mode === "idle" ? (
            <FaceGuide title="How well can Kindib read your face?" note="24 prompts in a random order. You see the result only at the end." />
          ) : null}
          {mode === "calibrate" && running ? (
            <div>
              <FacePortrait face={poseForPrompt(prompt)} className="face-portrait-small mb-3" />
              <p className="text-3xl text-ink">{prompt}</p>
              <p className="mt-2 text-lg text-accent">
                {Math.max(0, Math.ceil(leftMs / 1000))} seconds left
              </p>
            </div>
          ) : null}
          {mode === "retry" ? <p className="text-lg text-accent">{note}</p> : null}
          {mode === "intro" ? (
            <div className="max-w-xl rounded-xl border border-line-subtle bg-panel p-5">
              {reused ? <p className="mb-2 text-sm text-muted">{REUSED_NOTE}</p> : null}
              <p className="text-sm text-muted">
                24 prompts, in a random order. You will not see whether each one was right until the end.
              </p>
              <ol className="mt-3 grid gap-1 text-sm text-ink">
                <li>1. Get ready</li>
                <li>2. Hold the face for ~3 s</li>
                <li>3. End-of-run report</li>
              </ol>
              <div className="mt-4 flex flex-wrap gap-2">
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
                <button type="button" className={buttonClass("primary")} onClick={beginFirst}>
                  Begin
                </button>
                <button
                  type="button"
                  className={buttonClass("secondary")}
                  onClick={recalibrate}
                  disabled={busy}
                >
                  Recalibrate
                </button>
              </div>
            </div>
          ) : null}
          {mode === "run" ? (
            <div>
              <p className="text-sm text-muted">
                Prompt {promptNo} of {promptTotal}
              </p>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-track" aria-hidden="true">
                <div
                  className="h-full bg-accent"
                  style={{ width: `${Math.max(0, Math.min(100, (promptNo / Math.max(promptTotal, 1)) * 100))}%` }}
                />
              </div>
              <p className="mt-2 text-sm text-muted">
                <span className={cue === "Get ready" ? "font-semibold text-ink" : ""}>Get ready</span>
                {" → "}
                <span className={cue === "Now" ? "font-semibold text-ink" : ""}>Do the face</span>
                {" → "}
                <span className={cue === "Rest" ? "font-semibold text-ink" : ""}>Rest</span>
              </p>
              <p className="instruction">{instruction}</p>
              <p className="mt-2 text-2xl text-accent" aria-live="polite">
                {paused ? "Paused" : cue}
              </p>
              <div className="mt-2 grid w-full max-w-md gap-1.5">
                <SignalMeter label="Brows up" value={liveMeters?.up ?? 0} mark={MARKS.up} />
                <SignalMeter label="Brows lowered" value={liveMeters?.lowered ?? 0} mark={MARKS.lowered} />
                <SignalMeter label="Head shake" value={liveMeters?.shake ?? 0} mark={MARKS.shake} />
                <SignalMeter label="Nod" value={liveMeters?.nod ?? 0} mark={MARKS.nod} />
                <p className="text-xs text-muted">The diamond is your mark.</p>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={buttonClass("primary")} onClick={togglePause}>
                  {paused ? "Resume" : "Pause"}
                </button>
                <button
                  type="button"
                  className={buttonClass("secondary")}
                  onClick={recalibrate}
                  disabled={busy}
                >
                  Recalibrate
                </button>
              </div>
              <p className="mt-2 max-w-md text-xs leading-snug text-muted">{SELF_TEST_DISCLAIMER}</p>
              {blockText ? <p className="mt-3 text-lg text-ink">{blockText}</p> : null}
              <p className="sr-only" aria-live="polite">
                {spoken}
              </p>
            </div>
          ) : null}
          {mode === "repeat" ? (
            <div>
              <p className="text-lg text-ink">
                {repeatCount} not scored. {scoredCount} scored.
              </p>
              <p className="mt-2 text-sm text-muted">
                You can repeat the ones that were not scored, once.
              </p>
            </div>
          ) : null}
          {mode === "result" && report ? (
            <section aria-live="polite">
              <p className="text-3xl text-ink">
                {report.result === "no result" ? "No result" : report.summary}
              </p>
              <p className="mt-2 text-sm text-ink">Scored: {report.scored}</p>
              <p className="text-sm text-ink">Not scored: {report.notScored}</p>
              {report.incomplete ? <p className="mt-2 text-lg text-accent">{INCOMPLETE_TEXT}</p> : null}
              <div className="mt-4 flex flex-col gap-1">
                {PROMPT_SIGNALS.map((name) => {
                  const row = report.perSignal[name];
                  const line =
                    row.scored === 0
                      ? `${SIGNAL_LABEL[name]}: no result. Not scored: ${row.notScored}.`
                      : `${SIGNAL_LABEL[name]}: ${row.correct} correct out of ${row.scored} scored. Not scored: ${row.notScored}.`;
                  return (
                    <p key={name} className="text-sm text-muted">
                      {line}
                    </p>
                  );
                })}
              </div>
              <table className="mt-4 w-full text-left text-sm text-muted">
                <caption className="mb-2 text-left text-ink">
                  Confusion table. Rows are the prompt. Columns are what Kindib read.
                </caption>
                <thead>
                  <tr>
                    <th className="py-1 pr-2 font-medium">Prompt</th>
                    {PROMPT_SIGNALS.map((name) => (
                      <th key={name} className="px-1 py-1 font-medium">
                        {SIGNAL_LABEL[name]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PROMPT_SIGNALS.map((row) => (
                    <tr key={row}>
                      <th className="py-1 pr-2 font-medium text-ink">{SIGNAL_LABEL[row]}</th>
                      {PROMPT_SIGNALS.map((column) => (
                        <td key={column} className="px-1 py-1">
                          {report.confusion[row][column]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-sm text-ink">
                Median time to detection:{" "}
                {report.medianDetectionMs == null
                  ? "not measured"
                  : `${(report.medianDetectionMs / 1000).toFixed(1)} s`}
                .
              </p>
              <p className="mt-3 text-sm text-ink">{SELF_TEST_DISCLAIMER}</p>
              {savedPath ? <p className="mt-2 text-sm text-muted">{savedPath}</p> : null}
            </section>
          ) : null}
        </div>
        {mode === "result" ? null : (
          <div className="min-h-0">
            {running ? (
              <div className="relative mx-auto aspect-[4/3] w-full max-w-[380px] lg:max-w-full overflow-hidden rounded-xl border border-line-subtle bg-raised">
                <canvas
                  ref={canvasRef}
                  width={640}
                  height={480}
                  className="absolute inset-0 h-full w-full object-contain"
                  aria-label="Mirrored camera preview. Not a saved photo."
                />
              </div>
            ) : mode === "intro" || (mode === "idle" && !failure) ? null : (
              <p className="rounded-xl border border-line-subtle bg-panel px-4 py-8 text-center text-sm text-muted">
                The preview appears when the camera is on.
              </p>
            )}
          </div>
        )}
      </div>
      {failure ? (
        <CameraProblem failure={failure} onRestart={() => void start()} onHome={() => void leave()} />
      ) : null}
      {note && mode !== "retry" ? <p className="mt-2 text-sm text-accent">{note}</p> : null}
      <div className="mt-2 flex flex-wrap gap-2">
        {mode === "repeat" ? (
          <>
            <button type="button" className={buttonClass("primary")} onClick={beginRepeat}>
              Repeat not scored
            </button>
            <button type="button" className={buttonClass("secondary")} onClick={() => showResults(trialsRef.current)}>
              Show results
            </button>
          </>
        ) : null}
        {mode === "result" ? (
          <button type="button" className={buttonClass("primary")} onClick={() => void saveExport()}>
            Save results
          </button>
        ) : null}
        {mode === "retry" ? (
          <button type="button" className={buttonClass("primary")} onClick={resetCalibration}>
            Try again
          </button>
        ) : null}
        {mode !== "intro" && !running && !failure ? (
          <button
            type="button"
            className={buttonClass("primary")}
            onClick={() => void start()}
            disabled={busy}
          >
            Start
          </button>
        ) : null}
        {mode !== "intro" && mode !== "run" ? (
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={recalibrate}
            disabled={busy}
          >
            Recalibrate
          </button>
        ) : null}
      </div>
      <p className="mt-2 text-balance text-sm text-muted lg:mt-auto">Esc stops and turns the camera off. Space pauses.</p>
    </main>
  );
}
