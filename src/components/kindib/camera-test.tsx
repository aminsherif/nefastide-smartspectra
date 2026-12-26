import { useEffect, useRef, useState } from "react";
import {
  PASS_MARKS,
  PROMPT_MS,
  TEST_MS,
  USED_LANDMARKS,
  errorMeaning,
  failReasons,
  faceReadingNote,
  faceShare,
  fpsStats,
  judgeCameraTest,
  onlyTheFrown,
  promptAt,
  stampsFromPlayback,
  summarizeBrows,
  toSavedResult,
} from "@/camera/brow-test.mjs";
import { SDK_RUNNING, bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { readStartKey } from "@/camera/start-key.mjs";
import {
  RETRY_MS,
  addBrowFrame,
  captureElapsed,
  createBrowReader,
  eyesShutNow,
  faceWidthShare,
  forgetHeadPosition,
  holdNumbers,
  narrowFrowns,
  noisyReadings,
  pooledSamples,
  readingNoise,
  readingSteps,
} from "@/camera/brow-reading.mjs";
import {
  ADVICE_FPS_MS,
  CHECK_MS,
  CONNECT_MS,
  judgePrecheck,
  latestCheck,
  needsSettings,
  nextAfterCheck,
  preflightRows,
  slowStartLine,
  testAdvice,
} from "@/camera/precheck.mjs";
import { POINTS_WHY, createPointCheck, createPointMap, pointFaultText, pointRow } from "@/camera/point-check.mjs";
import { kindibWords } from "@/cups/flow.mjs";
import { buildRecordedSample, compactFrame } from "@/judge/sample.mjs";
import { FACE_FOUND, trackingLiveLine } from "@/design/a11y.mjs";
import { readCanvasColors } from "@/design/themes.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import {
  landmarksUsable,
  trackBlocks,
} from "@/tracking/guard.mjs";
import { armWatch, observeReading, tickWatch } from "@/tracking/watchdog.mjs";
import { CameraProblem, type CameraFailure } from "./camera-problem";
import { PREVIEW_GAP_MS, fitCanvas } from "./fit-canvas";
import { AwayNotice } from "./away-notice";
import { useSilenceWatch } from "./silence-watch";
import { useAway } from "./use-away";
import { CameraChoice, type CameraInUse } from "./camera-choice";
import { lookAt } from "./look-at";
import { faceSeat, type FaceSeat } from "@/camera/face-place.mjs";
import { lensCovered, type PictureLight } from "@/camera/picture.mjs";
import { useFocusHeading } from "./focus-heading";
import { FacePortrait } from "./cup-scene";
import { readLargePicture } from "./prefs";
import { StatusLine, Wordmark, buttonClass } from "./screen";
import { saveOnDesktop } from "./bridge";
import { useScreenOpen } from "./use-screen-open";

const USED = new Set<number>(USED_LANDMARKS);

const NOISY_NOTE = "A brow reading was noisy. One extra round will read it again.";
const RETRY_LABEL = "Stop and start again";
const AWAY_WORDS = kindibWords("The clock keeps running, and no brow reading is taken without a face.", RETRY_LABEL);

/** The extra round uses its own hold numbers, starting on a neutral prompt. */
const RETRY_HOLD = 24;

/** How long one line of advice stays. */
const ADVICE_HOLD_MS = 4_000;

/** Session errors that a fresh start can clear. After Error 14 the next start would be as slow, so the person is told first. */
const RESTARTABLE = new Set([5, 6, 7, 8, 9, 10, 11]);

type Ended = "finished" | "stopped" | "error" | "check";

type Phase = "idle" | "connect" | "check" | "test";

type CheckResult = ReturnType<typeof judgePrecheck>;

type LiveCheck = NonNullable<NonNullable<Parameters<typeof preflightRows>[0]>["live"]>;

type Reading = "raise" | "lower";

/** `during` keeps an error in the check apart from one in the 3 minutes. */
type SessionError = {
  code: unknown;
  meaning: string;
  during: "check" | "test";
  atSecond: number;
  cameraFps?: number | null;
  offeredFps?: number | null;
  takenFps?: number | null;
};

type CheckSeen = {
  startMs: number;
  answered: boolean;
  lights: { at: number; value: PictureLight }[];
  codes: { at: number; value: unknown }[];
  faceTimes: number[];
  faceShares: { at: number; value: number }[];
  seats: { at: number; value: FaceSeat }[];
};

type Point = { x: number; y: number } | null;

type Samples = {
  cameraStamps: number[];
  faceStamps: number[];
  sentStamps: number[];
  quality: { tMs: number; totalFrames: number }[];
  reader: ReturnType<typeof createBrowReader>;
  faceFrames: number;
  steadyFrames: number;
  totalFrames: number;
  errors: SessionError[];
  tracking: { code: string; reason: string }[];
};

type Saved = ReturnType<typeof toSavedResult>;

function emptySamples(): Samples {
  return {
    cameraStamps: [],
    faceStamps: [],
    sentStamps: [],
    quality: [],
    reader: createBrowReader(),
    faceFrames: 0,
    steadyFrames: 0,
    totalFrames: 0,
    errors: [],
    tracking: [],
  };
}

function emptyCheck(startMs: number): CheckSeen {
  return { startMs, answered: false, lights: [], codes: [], faceTimes: [], faceShares: [], seats: [] };
}

/**
 * The main test decides the numbers. A reading that was noisy uses the extra
 * round instead, whether that comes out higher or lower.
 */
function browResult(samples: Samples, retry: Reading[]) {
  const reader = samples.reader;
  const main = { to: RETRY_HOLD };
  const extra = { from: RETRY_HOLD };
  const first = summarizeBrows(pooledSamples(reader, main));
  const second = retry.length > 0 ? summarizeBrows(pooledSamples(reader, extra)) : null;
  const rows = retry.map((reading) => ({
    reading,
    reason: readingNoise(reader, reading, main).reason,
    firstPct: reading === "raise" ? first.raisePct : first.lowerPct,
    retryPct: (reading === "raise" ? second?.raisePct : second?.lowerPct) ?? null,
    stillNoisy: readingNoise(reader, reading, extra).noisy,
  }));
  let framesLeftOut = 0;
  for (const hold of reader.holds.values()) framesLeftOut += hold.moved;
  return {
    raisePct: retry.includes("raise") && second ? second.raisePct : first.raisePct,
    lowerPct: retry.includes("lower") && second ? second.lowerPct : first.lowerPct,
    eyelidDropPct: first.eyelidDropPct,
    raiseSpreadPct: readingNoise(reader, "raise", main).spreadPct,
    lowerSpreadPct: readingNoise(reader, "lower", main).spreadPct,
    framesLeftOut,
    eyeSteps: readingSteps(reader),
    frowns: narrowFrowns(reader),
    holds: holdNumbers(reader),
    retry: rows,
  };
}

function clock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function percentText(value: number | null) {
  return value == null ? "not measured" : `${value.toFixed(1)}%`;
}

function statusWord(status: string) {
  if (status === "pass") return "PASS";
  if (status === "fail") return "FAIL";
  return "Not measured";
}

function overallWord(overall: string) {
  if (overall === "pass") return "PASS";
  if (overall === "fail") return "FAIL";
  return "Not complete";
}

function ratesOf(samples: Samples) {
  const camera =
    samples.cameraStamps.length > 0
      ? fpsStats(samples.cameraStamps)
      : fpsStats(stampsFromPlayback(samples.quality));
  return { camera, face: fpsStats(samples.faceStamps) };
}

function cameraTimes(samples: Samples) {
  return samples.cameraStamps.length > 0
    ? samples.cameraStamps
    : stampsFromPlayback(samples.quality);
}

function rateText(value: number | null) {
  return value == null ? "not measured" : value.toFixed(1);
}

function pushCap(list: number[], value: number) {
  list.push(value);
  if (list.length > 20_000) list.splice(0, list.length - 20_000);
}

export function CameraTestScreen({
  cameraId,
  onCameraId,
  draftKey,
  adultConfirmed,
  cameraConsent,
  onBack,
  onSettings,
}: {
  cameraId: string;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  onCameraId: (cameraId: string) => void;
  onBack: () => void;
  onSettings: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inUse, setInUse] = useState<CameraInUse | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const isOpen = useScreenOpen();
  const unbindRef = useRef<(() => void) | null>(null);
  const samplesRef = useRef<Samples>(emptySamples());
  const pointsRef = useRef<Point[]>([]);
  const startedAtRef = useRef(0);
  const endedRef = useRef<Ended | "">("");
  const runningRef = useRef(false);
  const watchRef = useRef(armWatch(0));
  const qualityCodeRef = useRef<unknown>(null);
  const spokenRef = useRef("");
  const recordRef = useRef(false);
  const recordedRef = useRef<ReturnType<typeof compactFrame>[]>([]);
  const recordOriginRef = useRef<number | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const checkRef = useRef<CheckSeen>(emptyCheck(0));
  const checkResultRef = useRef<CheckResult | null>(null);
  const startEpochRef = useRef(0);
  const retryRef = useRef<Reading[]>([]);
  const extraRef = useRef(false);
  const restartsRef = useRef(0);
  /** An error may restart the check once. Opening the shutter has a restart of its own. */
  const errorRestartRef = useRef(false);
  const coveredRef = useRef(false);
  const judgedAtRef = useRef(0);
  const keyFromRef = useRef("");
  const lastFrameMovedRef = useRef(0);
  const adviceAtRef = useRef(0);
  const cameraRef = useRef<{ phone?: boolean } | null>(null);
  const cameraOnAtRef = useRef(0);
  const usedDefaultRef = useRef(false);
  const frameSizeRef = useRef({ width: 640, height: 480 });
  const pointCheckRef = useRef(createPointCheck());
  const pointMapRef = useRef(createPointMap());
  const versionsRef = useRef({ app: "1.0.0", sdk: "" });
  const [running, setRunning] = useState(false);
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [live, setLive] = useState<LiveCheck | null>(null);
  const [watchGen, setWatchGen] = useState(0);
  const [busy, setBusy] = useState(false);
  const [leftMs, setLeftMs] = useState(TEST_MS);
  const [prompt, setPrompt] = useState("Neutral face");
  const [settle, setSettle] = useState(false);
  const [note, setNote] = useState("");
  /** What to do now, while the check waits or the test still runs. */
  const [advice, setAdvice] = useState("");
  const [slowLine, setSlowLine] = useState("");
  const [liveFps, setLiveFps] = useState("not measured");
  const [liveLow, setLiveLow] = useState("not measured");
  const [liveFaceRate, setLiveFaceRate] = useState("not measured");
  const [faceNote, setFaceNote] = useState("");
  const [liveFace, setLiveFace] = useState("not measured");
  const [liveSteady, setLiveSteady] = useState("not measured");
  const [liveRaise, setLiveRaise] = useState<number | null>(null);
  const [liveLower, setLiveLower] = useState<number | null>(null);
  const [liveDrop, setLiveDrop] = useState<number | null>(null);
  const [errors, setErrors] = useState<SessionError[]>([]);
  const [showNumbers, setShowNumbers] = useState(false);
  const [highlightUsed, setHighlightUsed] = useState(true);
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const missing = useAway(AWAY_WORDS, videoRef);
  const [liveBlocks, setLiveBlocks] = useState(0);
  const [blockReason, setBlockReason] = useState("");
  const [spoken, setSpoken] = useState("");
  const [recordSample, setRecordSample] = useState(false);
  const [recordedCount, setRecordedCount] = useState(0);
  const [result, setResult] = useState<Saved | null>(null);
  const [savedPath, setSavedPath] = useState("");
  const [points, setPoints] = useState(() => pointCheckRef.current.now());
  const [dots, setDots] = useState<"" | "yes" | "no">("");
  const [addMap, setAddMap] = useState(false);
  const desktop = Boolean(window.kindib?.isDesktop);
  const headingRef = useFocusHeading();
  const showNumbersRef = useRef(showNumbers);
  const highlightRef = useRef(highlightUsed);
  const backRef = useRef<() => Promise<void>>(async () => undefined);
  showNumbersRef.current = showNumbers;
  highlightRef.current = highlightUsed;
  recordRef.current = recordSample;

  function setPhase(next: Phase) {
    phaseRef.current = next;
    setPhaseState(next);
  }

  function attachStream(stream: unknown) {
    const video = videoRef.current;
    if (!video) return;
    if (stream instanceof MediaStream) {
      video.srcObject = stream;
      void video.play().catch(() => undefined);
      setInUse({ name: stream.getVideoTracks()[0]?.label ?? "", usedDefault: usedDefaultRef.current });
      return;
    }
    video.pause();
    video.srcObject = null;
    setInUse(null);
  }

  function noteReading(wallMs: number, reading: { usable: boolean; code: unknown } | null) {
    // The check has its own sentence for a missing face.
    if (phaseRef.current !== "test") return;
    const previous = watchRef.current.status;
    const result = reading
      ? observeReading(watchRef.current, wallMs, reading)
      : tickWatch(watchRef.current, wallMs);
    watchRef.current = result.watch;
    if (!result.stepped || (!reading && !result.fed)) return;
    missing.step(result.stepped, wallMs);
    const edge = trackBlocks(samplesRef.current.tracking, previous, result.stepped);
    samplesRef.current.tracking = edge.log;
    if (!edge.opened) {
      if (result.stepped.status !== "blocked") {
        const say = trackingLiveLine(spokenRef.current, false, "");
        if (say.speak) {
          spokenRef.current = say.text;
          setSpoken(FACE_FOUND);
          setBlockReason("");
        }
      }
      return;
    }
    setLiveBlocks(edge.log.length);
    setBlockReason(result.stepped.reason);
    const say = trackingLiveLine(spokenRef.current, true, result.stepped.reason);
    if (say.speak) {
      spokenRef.current = say.text;
      setSpoken(say.text);
    }
  }
  const noteRef = useRef(noteReading);
  noteRef.current = noteReading;

  useSilenceWatch(running, watchGen, watchRef, (wallMs) => {
    if (!runningRef.current || endedRef.current) return;
    noteRef.current(wallMs, null);
  });

  function showFailure(info: { code?: unknown; message?: unknown; name?: unknown; cameraFps?: unknown; phone?: unknown }) {
    setFailure(
      describeCameraFailure({
        code: info.code,
        message: typeof info.message === "string" ? info.message : "",
        name: typeof info.name === "string" ? info.name : "",
        cameraFps: info.cameraFps,
        phone: info.phone,
      }),
    );
  }

  async function finish(ended: Ended) {
    if (endedRef.current) return;
    endedRef.current = ended;
    runningRef.current = false;
    missing.clear();
    setAdvice("");
    setNote((now) => (now === NOISY_NOTE ? "" : now));
    setLive(null);
    setRunning(false);
    setPhase("idle");
    const atEnd = sessionRef.current?.cameraNow?.() ?? null;
    setRecordedCount(recordedRef.current.length);
    try {
      await sessionRef.current?.stop();
    } catch {
      /* already stopped */
    }
    const samples = samplesRef.current;
    const brows = browResult(samples, retryRef.current);
    const { camera, face } = ratesOf(samples);
    // A restart during the check begins a new run, so only its own errors count.
    const ownErrors =
      ended === "error" || ended === "check" ? samples.errors : samples.errors.filter((error) => error.during === "test");
    const hadError14 = ownErrors.some((error) => Number(error.code) === 14);
    const judgment = judgeCameraTest({
      ended,
      averageFps: camera.average,
      error14: hadError14,
      phone: cameraRef.current?.phone,
      browRaisePct: brows.raisePct,
      browLowerPct: brows.lowerPct,
      frowns: brows.frowns,
      eyeSteps: brows.eyeSteps,
      points: pointCheckRef.current.now(),
    });
    const durationMs = startedAtRef.current > 0 ? performance.now() - startedAtRef.current : 0;
    const checked = checkResultRef.current;
    const saved = toSavedResult({
      appVersion: versionsRef.current.app,
      sdkVersion: versionsRef.current.sdk,
      date: new Date().toISOString(),
      ended,
      failReasons: failReasons({
        judgment,
        problems: checked?.problems ?? [],
        errors: ownErrors,
        ended,
      }),
      camera:
        cameraRef.current && typeof cameraRef.current === "object"
          ? { ...cameraRef.current, atEnd }
          : null,
      check: checked,
      restarts: restartsRef.current,
      durationMs,
      fps: {
        average: camera.average,
        lowest: camera.lowest,
        sdkPerSecond: fpsStats(samples.sentStamps).average,
      },
      speed: sessionRef.current?.speedReport?.(),
      faceReadings: { perSecond: face.average },
      errors: samples.errors,
      brows,
      pointCheck: pointCheckRef.current.report(),
      faceShare: faceShare(samples.faceFrames, samples.totalFrames),
      steadyShare: faceShare(samples.steadyFrames, samples.faceFrames),
      tracking: samples.tracking,
      judgment,
    });
    setPoints(pointCheckRef.current.now());
    setErrors(samples.errors.slice());
    setLiveRaise(brows.raisePct);
    setLiveLower(brows.lowerPct);
    setLiveDrop(brows.eyelidDropPct);
    setResult(saved);
    setLiveFps(rateText(camera.average));
    setLiveLow(camera.lowest == null ? "not measured" : String(camera.lowest));
    setLiveFaceRate(rateText(face.average));
    setFaceNote(faceReadingNote(face.average));
    const share = faceShare(samples.faceFrames, samples.totalFrames);
    const steady = faceShare(samples.steadyFrames, samples.faceFrames);
    setLiveFace(share == null ? "not measured" : `${Math.round(share * 100)}%`);
    setLiveSteady(steady == null ? "not measured" : `${Math.round(steady * 100)}%`);
  }

  const finishRef = useRef(finish);
  finishRef.current = finish;

  /** The camera starts again without a press. The check begins from the start. */
  function restartAlone(why: string) {
    restartsRef.current += 1;
    coveredRef.current = false;
    runningRef.current = false;
    endedRef.current = "error";
    setAdvice("");
    setRunning(false);
    setPhase("idle");
    setNote(why);
    void sessionRef.current?.stop().then(() => startRef.current(true));
  }

  /** End the 15 second check, or wait for the person to fix what is wrong. Go straight into the test when nothing blocks it. */
  function concludeCheck() {
    const seen = checkRef.current;
    const now = performance.now();
    const outcome = judgePrecheck({
      ...latestCheck({ ...seen, cameraStamps: cameraTimes(samplesRef.current) }, now),
      takenFps: sessionRef.current?.speedNow?.().takenFps,
      phone: cameraRef.current?.phone,
    });
    if (phaseRef.current === "check") {
      const next = nextAfterCheck(outcome, { checkedMs: now - seen.startMs, wasCovered: coveredRef.current });
      if (outcome.items.some((item) => item.id === "picture" && item.status === "fail")) coveredRef.current = true;
      if (next === "wait") {
        const seat = outcome.ready ? outcome.items.find((item) => item.id === "seat")?.text : "";
        setAdvice(seat ? `${seat} The test starts when that is good, or in a few seconds without it.` : `${outcome.problems.join(" ")} The test starts by itself after that.`);
        return;
      }
      if (next === "reopen") {
        restartAlone("The shutter is open. Starting the camera again for this light.");
        return;
      }
    }
    setAdvice("");
    checkResultRef.current = outcome;
    setCheck(outcome);
    if (!outcome.ready) {
      void finishRef.current("check");
      return;
    }
    pointMapRef.current = createPointMap();
    const errorsSoFar = samplesRef.current.errors;
    samplesRef.current = { ...emptySamples(), errors: errorsSoFar };
    recordedRef.current = [];
    recordOriginRef.current = null;
    startedAtRef.current = performance.now();
    startEpochRef.current = Date.now();
    watchRef.current = armWatch(startedAtRef.current);
    missing.open(startedAtRef.current);
    setWatchGen((value) => value + 1);
    setLeftMs(TEST_MS);
    setNote("");
    setPhase("test");
  }
  const concludeRef = useRef(concludeCheck);
  concludeRef.current = concludeCheck;

  useEffect(() => {
    let cancel = false;
    void window.kindib?.versions?.().then((value) => {
      if (cancel || !value?.ok) return;
      versionsRef.current = {
        app: value.app || "1.0.0",
        sdk: value.sdk || "",
      };
    });
    return () => {
      cancel = true;
      unbindRef.current?.();
      unbindRef.current = null;
      void sessionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!running) return undefined;
    let tick = 0;
    const timer = window.setInterval(() => {
      tick += 1;
      const wall = performance.now();
      const seen = checkRef.current;
      if (tick % 2 === 0) {
        const found = pointCheckRef.current.now();
        setPoints((old) => (old.verdict === found.verdict && old.faults.join() === found.faults.join() ? old : found));
      }
      if (phaseRef.current !== "test" && tick % 2 === 0) {
        setLive({
          nowMs: wall,
          opened: cameraTimes(samplesRef.current).length > 0,
          answered: seen.answered,
          lights: seen.lights.slice(-1).map((item) => item.value),
          codes: seen.codes.slice(-1).map((item) => item.value),
          faceTimes: seen.faceTimes.slice(-1),
          seats: seen.seats.slice(-12).map((item) => item.value),
        });
      }
      if (phaseRef.current === "connect") {
        if (seen.answered) {
          samplesRef.current = { ...emptySamples(), errors: samplesRef.current.errors };
          checkRef.current = { ...emptyCheck(wall), answered: true };
          setSlowLine("");
          judgedAtRef.current = 0;
          setPhase("check");
        } else {
          setSlowLine(slowStartLine("connect", wall - seen.startMs, cameraTimes(samplesRef.current).length > 0));
        }
        if (!seen.answered && wall - seen.startMs >= CONNECT_MS) {
          setSlowLine("");
          concludeRef.current();
        }
        return;
      }
      if (phaseRef.current === "check") {
        if (tick % 2 === 0) {
          // How sharp the picture is only matters while nobody is found in it.
          const read = lookAt(videoRef.current, wall - (seen.faceTimes.at(-1) ?? 0) > 1000);
          if (read) seen.lights.push({ at: wall, value: read });
        }
        setLeftMs(Math.max(0, CHECK_MS - (wall - seen.startMs)));
        // Once the 15 seconds are over, look again every second.
        if (wall - seen.startMs >= CHECK_MS && wall - judgedAtRef.current >= 1000) {
          judgedAtRef.current = wall;
          concludeRef.current();
        }
        return;
      }
      if (phaseRef.current !== "test") return;
      const elapsed = wall - startedAtRef.current;
      if (elapsed >= TEST_MS && !extraRef.current) {
        extraRef.current = true;
        retryRef.current = noisyReadings(samplesRef.current.reader);
        if (retryRef.current.length > 0) forgetHeadPosition(samplesRef.current.reader);
        if (retryRef.current.length > 0) setNote(NOISY_NOTE);
      }
      const extra = retryRef.current.length > 0;
      const total = extra ? TEST_MS + RETRY_MS : TEST_MS;
      setLeftMs(Math.max(0, total - elapsed));
      const step = promptAt(elapsed >= TEST_MS && extra ? elapsed - TEST_MS : elapsed);
      setPrompt(step?.text ?? "Hold still");
      setSettle(Boolean(step && !step.sampling));
      if (elapsed >= total) {
        void finishRef.current("finished");
        return;
      }
      // The numbers need sorting. Twice a second keeps the camera loop free.
      if (tick % 2 !== 0) return;
      const { camera, face } = ratesOf(samplesRef.current);
      const brows = summarizeBrows(pooledSamples(samplesRef.current.reader, { to: RETRY_HOLD }));
      setLiveFps(rateText(camera.average));
      setLiveLow(camera.lowest == null ? "not measured" : String(camera.lowest));
      setLiveFaceRate(rateText(face.average));
      setFaceNote(faceReadingNote(face.average));
      setLiveRaise(brows.raisePct);
      setLiveLower(brows.lowerPct);
      setLiveDrop(brows.eyelidDropPct);
      const recent = cameraTimes(samplesRef.current).filter((at) => at >= wall - ADVICE_FPS_MS);
      const spanMs = recent.length > 1 ? recent[recent.length - 1] - recent[0] : 0;
      // A line that changes twice a second cannot be read, or heard.
      if (wall - adviceAtRef.current >= ADVICE_HOLD_MS) {
        const help = testAdvice({
          elapsedMs: elapsed,
          kind: step?.kind ?? "",
          recentFps: elapsed > ADVICE_FPS_MS && spanMs > ADVICE_FPS_MS / 2 ? ((recent.length - 1) * 1000) / spanMs : null,
          takenFps: sessionRef.current?.speedNow?.().takenFps,
          phone: cameraRef.current?.phone,
          moved: wall - lastFrameMovedRef.current < 700,
          eyesShut: eyesShutNow(samplesRef.current.reader),
          raisePct: brows.raisePct,
          lowerPct: brows.lowerPct,
        });
        if (help) adviceAtRef.current = wall;
        setAdvice(help);
      }
      const share = faceShare(samplesRef.current.faceFrames, samplesRef.current.totalFrames);
      const steady = faceShare(samplesRef.current.steadyFrames, samplesRef.current.faceFrames);
      setLiveFace(share == null ? "not measured" : `${Math.round(share * 100)}%`);
      setLiveSteady(steady == null ? "not measured" : `${Math.round(steady * 100)}%`);
    }, 250);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (runningRef.current) void finishRef.current("stopped");
      else void backRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!running || !canvas || !video) return undefined;
    let frame = 0;
    let last = 0;
    const draw = (time: number) => {
      frame = window.requestAnimationFrame(draw);
      if (time - last < PREVIEW_GAP_MS) return;
      last = time;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      fitCanvas(canvas, video);
      const width = canvas.width;
      const height = canvas.height;
      const scaleX = width / frameSizeRef.current.width;
      const scaleY = height / frameSizeRef.current.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      if (video.readyState >= 2) {
        ctx.setTransform(-1, 0, 0, 1, width, 0);
        ctx.drawImage(video, 0, 0, width, height);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      ctx.font = "12px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      const colors = readCanvasColors(canvas);
      const points = pointsRef.current;
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
        const used = USED.has(index);
        if (highlightRef.current && !used) continue;
        const x = width - point.x * scaleX;
        const y = point.y * scaleY;
        ctx.beginPath();
        ctx.fillStyle = used ? colors.accent : colors.muted;
        ctx.arc(x, y, used ? 3.5 : 1.6, 0, Math.PI * 2);
        ctx.fill();
        if (showNumbersRef.current && used) {
          ctx.fillStyle = colors.ink;
          ctx.fillText(String(index), x + 5, y - 4);
        }
      }
    };
    frame = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(frame);
      // Do not leave the last picture of the person on the screen.
      canvas.width = canvas.width || 640;
    };
  }, [running]);

  useEffect(() => {
    if (!running) return undefined;
    const video = videoRef.current;
    if (!video) return undefined;
    let stop = false;
    const preview = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (
        callback: (now: number, meta?: { presentedFrames?: number }) => void,
      ) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    };
    if (typeof preview.requestVideoFrameCallback === "function") {
      let id = 0;
      let previous: { tMs: number; totalFrames: number } | null = null;
      const onVideo = (_now: number, meta?: { presentedFrames?: number }) => {
        if (stop) return;
        const stamps = samplesRef.current.cameraStamps;
        const total = meta?.presentedFrames;
        const current =
          typeof total === "number" ? { tMs: performance.now(), totalFrames: total } : null;
        // A busy page can miss a callback. The browser's own frame counter
        // still has that camera frame.
        const added = previous && current ? stampsFromPlayback([previous, current]) : [];
        previous = current;
        if (added.length === 0) added.push(performance.now());
        for (const stamp of added) pushCap(stamps, stamp);
        id = preview.requestVideoFrameCallback?.(onVideo) ?? 0;
      };
      id = preview.requestVideoFrameCallback(onVideo);
      return () => {
        stop = true;
        preview.cancelVideoFrameCallback?.(id);
      };
    }
    const timer = window.setInterval(() => {
      const quality = video.getVideoPlaybackQuality?.();
      if (!quality) return;
      const list = samplesRef.current.quality;
      list.push({ tMs: performance.now(), totalFrames: quality.totalVideoFrames });
      if (list.length > 4000) list.splice(0, list.length - 4000);
    }, 200);
    return () => window.clearInterval(timer);
  }, [running]);

  async function start(automatic = false) {
    if (!desktop) {
      setNote("Open the desktop app to use the camera.");
      return;
    }
    if (adultConfirmed !== true || cameraConsent !== true) {
      setNote("Confirm the age and camera agreements first.");
      return;
    }
    setBusy(true);
    // A start without a press keeps the line that says why.
    if (!automatic) setNote("");
    setAdvice("");
    setSlowLine("");
    coveredRef.current = false;
    lastFrameMovedRef.current = -Infinity;
    const pressedAt = performance.now();
    const slowTimer = window.setInterval(() => setSlowLine(slowStartLine("opening", performance.now() - pressedAt)), 1000);
    setSavedPath("");
    setResult(null);
    setDots("");
    setAddMap(false);
    pointCheckRef.current = createPointCheck();
    pointMapRef.current = createPointMap();
    setPoints(pointCheckRef.current.now());
    if (!automatic) {
      setErrors([]);
      restartsRef.current = 0;
      errorRestartRef.current = false;
    }
    setCheck(null);
    setLive(null);
    checkResultRef.current = null;
    retryRef.current = [];
    extraRef.current = false;
    cameraRef.current = null;
    setLiveRaise(null);
    setLiveLower(null);
    setLiveDrop(null);
    setLiveFps("not measured");
    setLiveLow("not measured");
    setLiveFaceRate("not measured");
    setFaceNote("");
    setLiveFace("not measured");
    setLiveSteady("not measured");
    try {
      const { apiKey, problem, from } = await readStartKey({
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
      keyFromRef.current = from;
      await sessionRef.current?.stop();
      unbindRef.current?.();
      if (!isOpen()) return;
      const earlier = automatic ? samplesRef.current.errors : [];
      samplesRef.current = { ...emptySamples(), errors: earlier };
      checkRef.current = emptyCheck(performance.now());
      startedAtRef.current = 0;
      pointsRef.current = [];
      endedRef.current = "";
      watchRef.current = armWatch(performance.now());
      setWatchGen((value) => value + 1);
      qualityCodeRef.current = null;
      spokenRef.current = "";
      recordedRef.current = [];
      recordOriginRef.current = null;
      setRecordedCount(0);
      setFailure(null);
      setLiveBlocks(0);
      setBlockReason("");
      setSpoken("");
      setLeftMs(TEST_MS);
      setPrompt("Neutral face");
      setSettle(true);
      const session = createFaceSession({
        onStream: attachStream,
        onCamera(report) {
          cameraRef.current = report;
          usedDefaultRef.current = report.usedDefaultCamera;
          cameraOnAtRef.current = performance.now();
        },
        onProcessing(status) {
          if (status === SDK_RUNNING) checkRef.current.answered = true;
        },
        onSent(tMs) {
          pushCap(samplesRef.current.sentStamps, tMs);
        },
        onFrame(frame) {
          if (!runningRef.current || endedRef.current) return;
          checkRef.current.answered = true;
          missing.reading(performance.now());
          const samples = samplesRef.current;
          samples.totalFrames += 1;
          const points = Array.isArray(frame.points) ? frame.points : [];
          const hasFace = points.some(
            (point) => point != null && Number.isFinite(point.x) && Number.isFinite(point.y),
          );
          if (hasFace || frame.stable || frame.reset) {
            pushCap(samples.faceStamps, frame.tMs);
          }
          frameSizeRef.current = { width: frame.width || 640, height: frame.height || 480 };
          pointsRef.current = points;
          if (hasFace) {
            pointCheckRef.current.add(frame);
            if (phaseRef.current === "check") {
              pointMapRef.current.add("neutral", points, frameSizeRef.current);
              checkRef.current.faceTimes.push(performance.now());
              const share = faceWidthShare(points, frame.width);
              if (share != null) checkRef.current.faceShares.push({ at: performance.now(), value: share });
              const seat = faceSeat(points, frame.width, frame.height);
              if (seat) checkRef.current.seats.push({ at: performance.now(), value: seat });
            }
            samples.faceFrames += 1;
            if (frame.stable) samples.steadyFrames += 1;
          }
          noteRef.current(performance.now(), {
            usable: landmarksUsable(points, frame.reset),
            code: qualityCodeRef.current,
          });
          if (phaseRef.current !== "test") return;
          if (
            recordRef.current &&
            typeof frame.tMs === "number" &&
            Number.isFinite(frame.tMs)
          ) {
            if (recordOriginRef.current == null) recordOriginRef.current = frame.tMs;
            const clipMs = Math.max(0, frame.tMs - recordOriginRef.current);
            recordedRef.current.push(compactFrame(clipMs, points));
            if (recordedRef.current.length > 4000) {
              recordedRef.current.splice(0, recordedRef.current.length - 4000);
            }
            if (recordedRef.current.length % 30 === 0) setRecordedCount(recordedRef.current.length);
          }
          const elapsed = captureElapsed(
            frame.tMs,
            startEpochRef.current,
            performance.now() - startedAtRef.current,
          );
          const extra = elapsed >= TEST_MS;
          if (extra && retryRef.current.length === 0) return;
          const at = extra ? elapsed - TEST_MS : elapsed;
          const step = promptAt(at);
          if (!step?.sampling) return;
          if (hasFace) pointMapRef.current.add(step.kind, points, frameSizeRef.current);
          const kept = addBrowFrame(
            samples.reader,
            extra ? RETRY_HOLD * PROMPT_MS + at : at,
            step.kind,
            points,
          );
          if (kept === "moved") lastFrameMovedRef.current = performance.now();
        },
        onStatus(status) {
          if (status === "idle" && runningRef.current && !endedRef.current) {
            void finishRef.current("stopped");
          }
        },
        onError(info) {
          const samples = samplesRef.current;
          samples.errors.push({
            code: info.code,
            meaning: errorMeaning(info.code, info.cameraFps),
            during: phaseRef.current === "test" ? "test" : "check",
            atSecond: cameraOnAtRef.current > 0 ? Math.round((performance.now() - cameraOnAtRef.current) / 1000) : 0,
            cameraFps: info.cameraFps,
            offeredFps: info.offeredFps,
            takenFps: info.takenFps,
          });
          if (samples.errors.length > 20) samples.errors.splice(0, samples.errors.length - 20);
          setErrors(samples.errors.slice());
          setNote("");
          const checking = phaseRef.current === "connect" || phaseRef.current === "check";
          if (checking && !errorRestartRef.current && RESTARTABLE.has(Number(info.code))) {
            errorRestartRef.current = true;
            restartAlone("The camera stopped during the check. Starting it again.");
            return;
          }
          const described = describeCameraFailure({ code: info.code, cameraFps: info.cameraFps, phone: info.phone });
          if (phaseRef.current !== "test") {
            const outcome = judgePrecheck({
              failureId: described.id,
              failureCode: info.code,
              keyFrom: keyFromRef.current,
              cameraFps: info.cameraFps,
              phone: info.phone,
              covered: checkRef.current.lights.slice(-1).some((item) => lensCovered(item.value)),
            });
            checkResultRef.current = outcome;
            setCheck(outcome);
            if (!endedRef.current) void finishRef.current("check");
            return;
          }
          showFailure(info);
          if (!endedRef.current) void finishRef.current("error");
        },
        onQuality(code) {
          qualityCodeRef.current = code;
          missing.reading(performance.now());
          checkRef.current.answered = true;
          if (phaseRef.current === "check") checkRef.current.codes.push({ at: performance.now(), value: code });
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
        freshCamera: true,
      });
      // An error or Esc during the start has already been reported.
      if (endedRef.current) return;
      if (!opened.ok) {
        showFailure({ message: "The camera did not start." });
        return;
      }
      const now = performance.now();
      watchRef.current = armWatch(now);
      setWatchGen((value) => value + 1);
      checkRef.current.startMs = now;
      runningRef.current = true;
      setPhase("connect");
      setRunning(true);
    } catch (error) {
      // The session has already reported it, in the check or as a failure.
      if (endedRef.current) return;
      const record =
        error && typeof error === "object"
          ? (error as { code?: unknown; message?: unknown; name?: unknown })
          : {};
      showFailure({
        code: record.code,
        message: typeof record.message === "string" ? record.message : "",
        name: typeof record.name === "string" ? record.name : "",
      });
      setNote("");
      runningRef.current = false;
      setRunning(false);
    } finally {
      window.clearInterval(slowTimer);
      if (phaseRef.current !== "connect") setSlowLine("");
      setBusy(false);
    }
  }

  const startRef = useRef(start);
  startRef.current = start;

  /** The run that is left counts as stopped: no pass and no fail. */
  async function startAgain() {
    await finishRef.current("stopped");
    await startRef.current();
  }

  async function save() {
    if (!result) return;
    // The box and the question come after the run, so they join the file here.
    const saved = await saveOnDesktop({ ...result, dotsOnFace: dots, pointCheck: pointCheckRef.current.report(), ...(addMap ? { pointMap: pointMapRef.current.read() } : {}) });
    if (!saved) return;
    if (saved.ok && saved.path) {
      setSavedPath(saved.path);
      setNote("");
      return;
    }
    setNote(saved.message === "cancelled" ? "Not saved." : "The result was not saved.");
  }

  async function saveSample() {
    const body = buildRecordedSample({ frames: recordedRef.current, title: "Camera test" });
    const saved = await saveOnDesktop(body);
    if (!saved) return;
    if (saved.ok && saved.path) {
      setSavedPath(saved.path);
      setNote("");
      return;
    }
    setNote(saved.message === "cancelled" ? "Not saved." : "The sample was not saved.");
  }

  async function back(next = onBack) {
    if (runningRef.current) await finishRef.current("stopped");
    else await sessionRef.current?.stop();
    next();
  }

  backRef.current = back;

  const judgment = result?.judgment;
  const promptText =
    phase === "connect"
      ? "Checking the key"
      : phase === "check"
        ? advice
          ? "Waiting for you"
          : "Checking the camera"
        : running
          ? prompt
          : busy
            ? "Starting the camera"
            : result?.ended === "check"
              ? "Fix this first"
              : result
                ? "Test ended"
                : "Ready when you are";
  const showReasons = result != null && result.ended !== "check" && result.failReasons.length > 0;

  /** The verdict and what failed, for a screen reader. The whole list is on the page. */
  const spokenResult =
    judgment && (result?.ended === "finished" || result?.ended === "error")
      ? [
          judgment.overall === "pass" ? "The camera test passed" : judgment.overall === "fail" ? "The camera test failed" : "The camera test is not complete",
          ...judgment.items.filter((item) => item.status !== "pass" || item.fix).map((item) => [`${item.label}: ${item.detail}`, item.fix].filter(Boolean).join(" ")),
          ...[onlyTheFrown(judgment)].filter(Boolean),
          "Press Save results to keep the numbers",
        ].join(". ").replaceAll("..", ".")
      : "";

  const checking = phase === "connect" || phase === "check";
  // The numbers belong to the 3 minutes. Before that there is nothing to show.
  const tested = phase === "test" || (result?.durationMs ?? 0) > 0;
  const showPreview = busy || running;
  const rows = [
    ...preflightRows({ check, live: checking ? live : null }),
    pointRow(points, running ? "live" : result ? "done" : "idle"),
  ];
  const wrongPoints = (running || result) && !missing.away ? pointFaultText(points) : "";
  const facesSeen = result != null && !running && points.verdict !== "unsure";

  return (
    <main className="cup-page">
      <header className="cup-bar">
        <div className="flex min-w-0 items-center gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl text-ink">
            Camera test
          </h1>
        </div>
        <button type="button" className={buttonClass("secondary")} onClick={() => void back()}>
          Home
        </button>
      </header>
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
      <p className="sr-only" aria-live="polite">
        {running || busy || result
          ? [promptText, spokenResult, ...(phase === "test" || spokenResult ? [] : (check?.problems ?? []))].filter(Boolean).join(". ")
          : ""}
      </p>
      <div className="camera-grid">
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="cup-quote">{promptText}</h2>
            {(phase === "check" && !advice) || phase === "test" ? <p className="cup-quote">{clock(leftMs)}</p> : null}
          </div>
          {!running && !result ? (
            <p className="mt-1 text-base leading-snug text-muted">
              {desktop
                ? "A 15 second check of your setup, then 3 minutes of brow movements."
                : "This is the web version. The camera opens only in the desktop app, so nothing is tested here."}
            </p>
          ) : null}
          {checking ? (
            <p className="mt-1 text-base leading-snug text-muted">Look at the camera with a relaxed face. The words below are live.</p>
          ) : null}
          <p role="status" className="max-w-xl text-base font-semibold leading-snug text-ink [&:not(:empty)]:mt-2">
            {missing.away ? "" : advice || slowLine}
          </p>
          <div role="status">
            {wrongPoints ? (
              <div className="points-wrong">
                <p className="text-lg font-semibold leading-snug">{wrongPoints}</p>
                <p className="mt-1 text-base leading-snug">
                  {POINTS_WHY}{" "}
                  {result
                    ? "Tick the face map box below, then press Save results. The file shows which numbers to change."
                    : "Let the test run to the end. It records which points move with your brows."}
                </p>
              </div>
            ) : null}
          </div>
          {phase === "test" && !missing.away ? (
            <p className="mt-1 text-base text-muted">{settle ? "Settle, then hold." : "Hold. Kindib is measuring."}</p>
          ) : null}
          <AwayNotice away={phase === "test" ? missing.away : null} label={RETRY_LABEL} onRestart={() => void startAgain()} />
          {blockReason && phase === "test" && !missing.away ? <p className="mt-1 text-base font-semibold text-ink">{blockReason}</p> : null}

          {result?.ended === "check" ? <p className="mt-1 text-base text-ink">The test did not start</p> : null}
          {/* Advice such as "move closer" comes from the same points, so it waits until they make sense. */}
          {check && check.problems.length > 0 && (!wrongPoints || result?.ended === "check") ? (
            <ul className="mt-1 grid gap-1 text-base font-semibold leading-snug text-ink">
              {check.problems.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          ) : null}
          {result?.ended === "stopped" ? (
            <p className="mt-1 text-base text-ink">You stopped before the 3 minutes ended, so there is no pass and no fail.</p>
          ) : null}
          {judgment && result?.ended !== "check" && result?.ended !== "stopped" ? (
            <section className="mt-3">
              <p className="cup-quote">{overallWord(judgment.overall)}</p>
              <ul className="mt-1 grid gap-1 text-sm leading-snug text-ink">
                {judgment.items.map((item) => (
                  <li key={item.id}>
                    <strong>{statusWord(item.status)}</strong> {item.label}. {item.detail} {item.fix ? item.fix : ""}
                  </li>
                ))}
              </ul>
              {onlyTheFrown(judgment) ? <p className="mt-2 text-sm font-semibold leading-snug text-ink">{onlyTheFrown(judgment)}</p> : null}
            </section>
          ) : null}

          {tested ? <p className="mt-3 text-sm text-muted">From the 15 second check:</p> : null}
          <dl className="preflight" aria-label={check ? "Result of the 15 second check" : "The 15 second check"}>
            {rows.map((row) => (
              <div key={row.id} className={`preflight-${row.state}`}>
                <span className="preflight-mark" aria-hidden="true" />
                <dt>{row.label}</dt>
                <dd>{row.word}</dd>
              </div>
            ))}
          </dl>

          {facesSeen ? (
            <div className="mt-3 grid gap-1 text-base leading-snug text-ink">
              <fieldset className="flex flex-wrap items-center gap-x-5">
                <legend className="float-left mr-5 py-2">Did the dots sit on your brows, eyes, nose, and the edge of your face?</legend>
                {(["yes", "no"] as const).map((answer) => (
                  <label key={answer} className="flex min-h-11 items-center gap-2">
                    <input type="radio" name="dots" checked={dots === answer} onChange={() => setDots(answer)} />
                    {answer === "yes" ? "Yes" : "No"}
                  </label>
                ))}
              </fieldset>
              <label className="flex min-h-11 items-start gap-2">
                <input type="checkbox" className="mt-1 shrink-0" checked={addMap} onChange={(event) => setAddMap(event.target.checked)} />
                <span>
                  Add a map of my face points to the file. It is a dot outline of my face, with no picture. It is needed only when the dots are in
                  the wrong place.
                </span>
              </label>
            </div>
          ) : null}

          <div className="action-grid mt-3">
            {result?.ended === "check" && needsSettings(check) ? (
              <button type="button" className={buttonClass("primary")} onClick={() => void back(onSettings)}>
                Open Settings
              </button>
            ) : null}
            <button
              type="button"
              className={buttonClass(result?.ended === "check" && needsSettings(check) ? "secondary" : "primary")}
              onClick={() => void start()}
              disabled={busy || running}
            >
              {result?.ended === "check" ? "Check again" : result ? "Run again" : "Start camera test"}
            </button>
            <button type="button" className={buttonClass("secondary")} onClick={() => void finish("stopped")} disabled={!running}>
              Stop
            </button>
            <button type="button" className={buttonClass("secondary")} onClick={() => void save()} disabled={!result || running}>
              Save results
            </button>
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={() => void saveSample()}
              disabled={recordedCount === 0 || running}
            >
              Save sample
            </button>
          </div>
          <CameraChoice
            cameraId={cameraId}
            onChange={onCameraId}
            inUse={inUse}
            onStop={() => finish("stopped")}
            busy={busy}
          />
          <StatusLine text={savedPath ? `Saved: ${savedPath}` : ""} className="text-sm text-ink" />
          <StatusLine text={note} />
          <CameraProblem failure={failure} onRestart={() => void start()} onSettings={() => void back(onSettings)} />
          <label className="mt-3 flex min-h-11 items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              className="shrink-0"
              checked={recordSample}
              onChange={(event) => setRecordSample(event.target.checked)}
            />
            <span>
              Record sample: face points only, kept on this computer. No video.
              {recordedCount > 0 ? ` ${recordedCount} frames kept.` : ""}
            </span>
          </label>
        </div>

        <div className="min-w-0">
          <div className={showPreview ? "relative" : "hidden"}>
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
              className="preview-canvas"
              role="img"
              aria-label="Mirrored camera preview with face dots. Not a saved photo."
            />
            <div className="flex gap-4">
              <button type="button" className="text-link" onClick={() => setShowNumbers((value) => !value)}>
                {showNumbers ? "Hide numbers" : "Show numbers"}
              </button>
              <button type="button" className="text-link" onClick={() => setHighlightUsed((value) => !value)}>
                {highlightUsed ? "Show all points" : "Highlight used points"}
              </button>
            </div>
          </div>
          {!showPreview && !tested ? (
            <div className="camera-seat">
              <FacePortrait face="neutral" />
              <ol>
                <li>Slide the privacy shutter open.</li>
                <li>Put a light in front of your face, not behind you.</li>
                <li>Sit about an arm's length away, eyes in the upper half of the picture.</li>
              </ol>
            </div>
          ) : null}
          {tested ? (
            <>
              <dl className="camera-numbers">
                {(
                  [
                    ["Average frame rate", liveFps],
                    ["Lowest frame rate", liveLow],
                    ["Face readings per second", liveFaceRate],
                    ["Brow raise", percentText(liveRaise)],
                    ["Brow lowering", percentText(liveLower)],
                    ["Eyelid drop", percentText(liveDrop)],
                    ["Frames with a face", liveFace],
                    ["Steady readings", liveSteady],
                    ["Tracking blocks", String(liveBlocks)],
                  ] as const
                ).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {faceNote ? <p className="mt-2 text-sm text-ink">{faceNote}</p> : null}
            </>
          ) : null}
          {errors.length > 0 && result?.ended !== "check" ? (
            <ul className="mt-2 text-sm text-ink">
              {errors.map((error, index) => (
                <li key={`${String(error.code)}-${index}`}>
                  Error {String(error.code)}: {error.meaning}
                </li>
              ))}
            </ul>
          ) : null}
          {showReasons && result.brows.retry.length > 0 ? (
            <p className="mt-2 text-sm text-muted">
              {result.brows.retry.map((row) => `Read again: ${row.reading}. ${row.reason}`).join(" ")}
            </p>
          ) : null}
          {result?.tracking && result.tracking.length > 0 ? (
            <ul className="mt-2 text-sm text-muted">
              {result.tracking.map((item, index) => (
                <li key={`${item.code}-${index}`}>Tracking block: {item.reason || item.code}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      <p className="mt-6 max-w-4xl text-sm leading-snug text-muted">
        {PASS_MARKS} This tests the camera, not your signing. Esc stops the test. Press it again to go home.
      </p>
    </main>
  );
}
