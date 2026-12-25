import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession, fpsFromStamps } from "@/camera/face-session.mjs";
import { readStartKey } from "@/camera/start-key.mjs";
import { kindibWords } from "@/cups/flow.mjs";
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
import { AwayNotice } from "./away-notice";
import { useSilenceWatch } from "./silence-watch";
import { useSlow } from "./use-slow";
import { useAway } from "./use-away";
import { FacePortrait } from "./cup-scene";
import { FaceGuide } from "./face-guide";
import { mayShortcut } from "@/design/comfort.mjs";
import { useComfort } from "./use-comfort";
import { focusTitle, useFocusHeading } from "./focus-heading";
import { NextButton } from "./next-button";
import { readLargePicture } from "./prefs";
import { StatusLine, Wordmark, SignalMeter, buttonClass } from "./screen";
import { PREVIEW_GAP_MS, fitCanvas } from "./fit-canvas";
import { saveOnDesktop } from "./bridge";
import { useScreenOpen } from "./use-screen-open";

const MARKS = meterMarks();

type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;
const REUSED_NOTE = "Using your calibration from earlier in this session.";

const AWAY_WORDS = kindibWords("The test waits, and goes on when your face is back.");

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
  lowered: "Frown: pull your eyebrows down and together, and hold.",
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
  onSettings,
  calibration,
  onCalibration,
}: {
  cameraId: string;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  source?: "camera" | "simulated";
  onBack: () => void;
  onSettings: () => void;
  calibration: SavedProfile;
  onCalibration: (profile: SavedProfile) => void;
}) {
  const label = selfTestLabel(source);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const isOpen = useScreenOpen();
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
  const missing = useAway(AWAY_WORDS, videoRef);
  /** Where an unfinished test goes on after Restart Camera. The answers so far are kept. */
  const unfinishedRef = useRef<"run" | "repeat" | null>(null);
  const [resuming, setResuming] = useState(false);
  const [repeatCount, setRepeatCount] = useState(0);
  const [scoredCount, setScoredCount] = useState(0);
  const [report, setReport] = useState<Report | null>(null);
  const [savedPath, setSavedPath] = useState("");
  const [reused, setReused] = useState(false);
  const calibrationRef = useRef(calibration);
  const headingRef = useFocusHeading();
  const { shortcutsOn } = useComfort();
  const desktop = Boolean(window.kindib?.isDesktop);

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  function setPhase(next: Mode) {
    if (next === "run" || next === "repeat") unfinishedRef.current = next;
    else if (next !== "idle") unfinishedRef.current = null;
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

  function startPromptClock() {
    const item = promptsRef.current[indexRef.current];
    clockRef.current = startRoundClock(performance.now());
    scoreRef.current = freshCardScore();
    answerRef.current = null;
    detectionRef.current = null;
    originRef.current = null;
    committedRef.current = false;
    setLiveMeters(null);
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
    missing.clear();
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
    focusTitle(headingRef.current);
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
    stepped: { status?: string; reason?: string; codeName?: string },
    wallNow: number,
    frame: { tMs: number; points?: unknown; stable?: boolean; reset?: boolean } | null,
    usable: boolean,
  ) {
    const phase = modeRef.current;
    const scoring = phase === "run" && !pausedRef.current;
    const wasAway = missing.isAway();
    if (phase !== "idle" && phase !== "retry" && phase !== "result") missing.step(stepped, wallNow);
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
      // The face was away for most of the calibration, so it starts again.
      if (wasAway && phase === "calibrate") {
        resetCalibration();
        return;
      }
    }
    if (!frame || !usable || missing.isAway()) return;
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
  const slowLine = useSlow(running, sessionRef);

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
      if (event.key !== " " || modeRef.current !== "run" || !mayShortcut(shortcutsOn, event)) return;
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
  }, [shortcutsOn]);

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
  }, [running]);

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

  /** Back into the test after the camera was started again. */
  function resumeTest(at: "run" | "repeat") {
    setPhase(at);
    if (at === "repeat") return;
    pausedRef.current = false;
    setPaused(false);
    // A prompt that lost the face stays not scored. Any other starts again.
    if (scoreRef.current.notScored) advanceRef.current();
    else startPromptClock();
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
    const unfinished = forceNew ? null : unfinishedRef.current;
    setResuming(unfinished !== null);
    // Restart Camera can be pressed while a silent camera is still on.
    runningRef.current = false;
    setRunning(false);
    missing.clear();
    clearBlock();
    setPhase("idle");
    setBusy(true);
    setNote("");
    setSavedPath("");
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
      // The time without a camera is not part of the frame rate.
      stampsRef.current = [];
      if (!unfinished) {
        trialsRef.current = [];
        repeatingRef.current = false;
      }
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
          missing.reading(wall);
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
        unfinishedRef.current = unfinished;
        return;
      }
      rearm();
      missing.open(performance.now());
      runningRef.current = true;
      setRunning(true);
      if (unfinished && modeRef.current === "intro") resumeTest(unfinished);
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
      unfinishedRef.current = unfinished;
    } finally {
      setResuming(false);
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
    // Begin is about to go. On the title, Space still pauses.
    focusTitle(headingRef.current);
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
      const saved = await saveOnDesktop(body);
      if (!saved) return;
      if (saved.ok && saved.path) {
        setSavedPath(saved.path);
        setNote("");
        return;
      }
      setNote(saved.message === "cancelled" ? "Not saved." : "The result was not saved.");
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

  /** Between prompts no face is needed, and a message would move the buttons. */
  const away = missing.away?.id === "no-face" && (mode === "intro" || mode === "repeat") ? null : missing.away;
  const said =
    busy && !running
      ? "Opening the camera."
      : mode === "calibrate" && running
        ? prompt
        : mode === "retry"
          ? note
          : mode === "repeat"
            ? `${scoredCount} scored, ${repeatCount} not scored. You can repeat those once.`
            : mode === "run"
              ? paused
                ? "Paused."
                : cue === "Get ready"
                  ? `Next: ${instruction}`
                  : cue === "Now"
                    ? "Now."
                    : ""
              : mode === "result" && report
                ? `Result: ${report.summary}. Not scored: ${report.notScored}.`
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
      {label ? (
        <p className="bg-accent px-4 py-2 text-center text-lg font-bold tracking-wide text-accent-ink">{label}</p>
      ) : null}
      <header className="cup-bar">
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
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      <div className={running && mode !== "result" ? "practice-grid" : "mt-2.5"}>
        <div className="min-w-0">
          {resuming && !running ? (
            <p className="cup-quote">Opening the camera. The test goes on where it stopped.</p>
          ) : null}
          {!running && !failure && !resuming && mode === "idle" ? (
            <FaceGuide title="How well can Kindib read your face?" note="24 prompts in a random order. You see the result only at the end." />
          ) : null}
          <AwayNotice away={running ? away : null} onRestart={() => void start()} />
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
          {mode === "intro" && !resuming ? (
            <div className="max-w-xl">
              <h2 className="cup-quote">Ready for 24 prompts</h2>
              <ol className="mt-2 grid list-decimal gap-1 pl-5 text-base text-ink">
                <li>Get ready when the prompt appears.</li>
                <li>Hold the face for 3 seconds.</li>
                <li>See what Kindib read, after the last prompt.</li>
              </ol>
              {reused ? <p className="mt-3 text-sm text-muted">{REUSED_NOTE}</p> : null}
            </div>
          ) : null}
          {mode === "run" ? (
            <div>
              <p className={away ? "mt-3 text-base text-ink" : "text-base text-ink"}>
                Prompt {promptNo} of {promptTotal}
              </p>
              {away ? null : (
                <>
                  <p className="instruction">{instruction}</p>
                  <p className="round-cue mt-3" aria-hidden="true">
                    {paused ? "Paused" : cue}
                  </p>
                  {blockText ? <p className="mt-2 text-lg font-semibold text-ink">{blockText}</p> : null}
                  <div className="meter-grid">
                    <SignalMeter label="Brows up" value={liveMeters?.up ?? 0} mark={MARKS.up} />
                    <SignalMeter label="Brows lowered" value={liveMeters?.lowered ?? 0} mark={MARKS.lowered} />
                    <SignalMeter label="Head shake" value={liveMeters?.shake ?? 0} mark={MARKS.shake} />
                    <SignalMeter label="Nod" value={liveMeters?.nod ?? 0} mark={MARKS.nod} />
                    <p className="text-sm text-muted">The diamond is your mark.</p>
                  </div>
                </>
              )}
            </div>
          ) : null}
          {mode === "repeat" ? (
            <div>
              <h2 className="cup-quote">
                {scoredCount} scored, {repeatCount} not scored
              </h2>
              <p className="mt-2 text-base text-muted">You can repeat the ones that were not scored, once.</p>
            </div>
          ) : null}
          {mode === "result" && report ? (
            <section>
              <h2 className="cup-quote">{report.result === "no result" ? "No result" : report.summary}</h2>
              <p className="mt-1 text-base text-ink">
                Correct means Kindib read the face the prompt asked for. Not scored: {report.notScored}.
                {report.incomplete ? ` ${INCOMPLETE_TEXT}` : ""}
              </p>
              <div className="overflow-x-auto" role="region" aria-label="Confusion table" tabIndex={0}>
                <table className="read-table">
                  <caption>Rows are the prompt. Columns are what Kindib read.</caption>
                  <thead>
                    <tr>
                      <th scope="col">Prompt</th>
                      {PROMPT_SIGNALS.map((name) => (
                        <th key={name} scope="col">
                          {SIGNAL_LABEL[name]}
                        </th>
                      ))}
                      <th scope="col">Not scored</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PROMPT_SIGNALS.map((row) => (
                      <tr key={row}>
                        <th scope="row">{SIGNAL_LABEL[row]}</th>
                        {PROMPT_SIGNALS.map((column) => (
                          <td key={column} className={row === column ? "read-match" : undefined}>
                            {report.confusion[row][column]}
                          </td>
                        ))}
                        <td>{report.perSignal[row].notScored}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-base text-ink">
                Median time to detection:{" "}
                {report.medianDetectionMs == null ? "not measured" : `${(report.medianDetectionMs / 1000).toFixed(1)} s`}.
              </p>
              <StatusLine text={savedPath ? `Saved: ${savedPath}` : ""} className="text-sm text-muted" />
            </section>
          ) : null}

          <div className="action-row mt-4">
            {mode === "intro" && running ? (
              <NextButton onClick={beginFirst}>Begin</NextButton>
            ) : null}
            {mode === "run" && !away ? (
              <button type="button" className={buttonClass("primary")} onClick={togglePause}>
                {paused ? "Resume" : "Pause"}
              </button>
            ) : null}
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
              <NextButton onClick={resetCalibration}>Try again</NextButton>
            ) : null}
            {!running && !failure && !resuming ? (
              <button
                type="button"
                className={buttonClass(mode === "result" ? "secondary" : "primary")}
                onClick={() => void start()}
                disabled={busy}
              >
                {mode === "result" ? "Run again" : "Start"}
              </button>
            ) : null}
            {running && !away && mode !== "calibrate" && mode !== "retry" ? (
              <button type="button" className={buttonClass("secondary")} onClick={recalibrate} disabled={busy}>
                Recalibrate
              </button>
            ) : null}
          </div>
          {failure && promptNo > 1 && unfinishedRef.current ? (
            <p className="mt-3 text-base font-semibold text-ink">Your answers are kept. The test goes on where it stopped.</p>
          ) : null}
          <CameraProblem failure={failure} onRestart={() => void start()} onSettings={() => void leave(onSettings)} />
          <StatusLine text={running && !away ? slowLine : ""} />
          <StatusLine text={mode === "retry" ? "" : note} />
        </div>
        {running && mode !== "result" ? (
          <canvas
            ref={canvasRef}
            width={640}
            height={480}
            className="preview-canvas"
            role="img"
            aria-label="Mirrored camera preview. Not a saved photo."
          />
        ) : null}
      </div>
      <p className="mt-6 max-w-4xl text-sm leading-snug text-muted">
        {SELF_TEST_DISCLAIMER} Esc stops and turns the camera off.{shortcutsOn ? " Space pauses." : ""}
      </p>
    </main>
  );
}
