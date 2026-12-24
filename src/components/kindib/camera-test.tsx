import { useEffect, useRef, useState } from "react";
import {
  FPS_DEFINITION,
  PROMPT_MS,
  TEST_MS,
  USED_LANDMARKS,
  errorMeaning,
  failReasons,
  faceReadingNote,
  faceShare,
  fpsStats,
  judgeCameraTest,
  promptAt,
  stampsFromPlayback,
  summarizeBrows,
  toSavedResult,
} from "@/camera/brow-test.mjs";
import { SDK_RUNNING, bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import {
  RETRY_MS,
  addBrowFrame,
  captureElapsed,
  createBrowReader,
  faceWidthShare,
  noisyReadings,
  pooledSamples,
  readingNoise,
} from "@/camera/brow-reading.mjs";
import { CHECK_MS, CONNECT_MS, judgePrecheck, pictureLight } from "@/camera/precheck.mjs";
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
import { fitCanvas } from "./fit-canvas";
import { useSilenceWatch } from "./silence-watch";
import { useFocusHeading } from "./focus-heading";
import { Wordmark, buttonClass } from "./screen";

const USED = new Set<number>(USED_LANDMARKS);

/** The extra round uses its own hold numbers, starting on a neutral prompt. */
const RETRY_HOLD = 24;

/** Session errors that a fresh start can clear. Error 14 is one of them. */
const RESTARTABLE = new Set([5, 6, 7, 8, 9, 10, 11, 14]);

type Ended = "finished" | "stopped" | "error" | "check";

type Phase = "idle" | "connect" | "check" | "test";

type CheckResult = ReturnType<typeof judgePrecheck>;

type Reading = "raise" | "lower";

/** `during` keeps an error in the check apart from one in the 3 minutes. */
type SessionError = { code: unknown; meaning: string; during: "check" | "test" };

type CheckSeen = {
  startMs: number;
  answered: boolean;
  lights: { mean: number; spread: number }[];
  codes: unknown[];
  faceTimes: number[];
  faceShares: number[];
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
  return { startMs, answered: false, lights: [], codes: [], faceTimes: [], faceShares: [] };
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
  const cameraRef = useRef<unknown>(null);
  const frameSizeRef = useRef({ width: 640, height: 480 });
  const versionsRef = useRef({ app: "1.0.0", sdk: "" });
  const [running, setRunning] = useState(false);
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [watchGen, setWatchGen] = useState(0);
  const [busy, setBusy] = useState(false);
  const [leftMs, setLeftMs] = useState(TEST_MS);
  const [prompt, setPrompt] = useState("Neutral face");
  const [settle, setSettle] = useState(false);
  const [note, setNote] = useState("");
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
  const [liveBlocks, setLiveBlocks] = useState(0);
  const [blockReason, setBlockReason] = useState("");
  const [spoken, setSpoken] = useState("");
  const [recordSample, setRecordSample] = useState(false);
  const [recordedCount, setRecordedCount] = useState(0);
  const [result, setResult] = useState<Saved | null>(null);
  const [savedPath, setSavedPath] = useState("");
  const desktop = Boolean(window.kindib?.isDesktop);
  const headingRef = useFocusHeading();
  const showNumbersRef = useRef(showNumbers);
  const highlightRef = useRef(highlightUsed);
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
      return;
    }
    video.pause();
    video.srcObject = null;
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

  function showFailure(info: { code?: unknown; message?: unknown; name?: unknown }) {
    setFailure(
      describeCameraFailure({
        code: info.code,
        message: typeof info.message === "string" ? info.message : "",
        name: typeof info.name === "string" ? info.name : "",
      }),
    );
  }

  async function finish(ended: Ended) {
    if (endedRef.current) return;
    endedRef.current = ended;
    runningRef.current = false;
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
      browRaisePct: brows.raisePct,
      browLowerPct: brows.lowerPct,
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
      faceReadings: { perSecond: face.average },
      errors: samples.errors,
      brows,
      faceShare: faceShare(samples.faceFrames, samples.totalFrames),
      steadyShare: faceShare(samples.steadyFrames, samples.faceFrames),
      tracking: samples.tracking,
      judgment,
    });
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

  /** End the 15 second check. Go straight into the test when nothing blocks it. */
  function concludeCheck() {
    const seen = checkRef.current;
    const outcome = judgePrecheck({
      ...seen,
      endMs: performance.now(),
      cameraStamps: cameraTimes(samplesRef.current),
    });
    checkResultRef.current = outcome;
    setCheck(outcome);
    if (!outcome.ready) {
      void finishRef.current("check");
      return;
    }
    const errorsSoFar = samplesRef.current.errors;
    samplesRef.current = { ...emptySamples(), errors: errorsSoFar };
    recordedRef.current = [];
    recordOriginRef.current = null;
    startedAtRef.current = performance.now();
    startEpochRef.current = Date.now();
    watchRef.current = armWatch(startedAtRef.current);
    setWatchGen((value) => value + 1);
    setLeftMs(TEST_MS);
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
    const tiny = document.createElement("canvas");
    tiny.width = 32;
    tiny.height = 24;
    const light = tiny.getContext("2d", { willReadFrequently: true });
    let tick = 0;
    const timer = window.setInterval(() => {
      tick += 1;
      const wall = performance.now();
      const seen = checkRef.current;
      if (phaseRef.current === "connect") {
        if (seen.answered) {
          samplesRef.current = { ...emptySamples(), errors: samplesRef.current.errors };
          checkRef.current = { ...emptyCheck(wall), answered: true };
          setPhase("check");
        } else if (wall - seen.startMs >= CONNECT_MS) concludeRef.current();
        return;
      }
      if (phaseRef.current === "check") {
        const video = videoRef.current;
        if (tick % 2 === 0 && light && video && video.readyState >= 2) {
          light.drawImage(video, 0, 0, tiny.width, tiny.height);
          const read = pictureLight(light.getImageData(0, 0, tiny.width, tiny.height).data);
          if (read) seen.lights.push(read);
        }
        setLeftMs(Math.max(0, CHECK_MS - (wall - seen.startMs)));
        if (wall - seen.startMs >= CHECK_MS) concludeRef.current();
        return;
      }
      if (phaseRef.current !== "test") return;
      const elapsed = wall - startedAtRef.current;
      if (elapsed >= TEST_MS && !extraRef.current) {
        extraRef.current = true;
        retryRef.current = noisyReadings(samplesRef.current.reader);
        if (retryRef.current.length > 0) setNote("A brow reading was noisy. One extra round will read it again.");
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
      const share = faceShare(samplesRef.current.faceFrames, samplesRef.current.totalFrames);
      const steady = faceShare(samplesRef.current.steadyFrames, samplesRef.current.faceFrames);
      setLiveFace(share == null ? "not measured" : `${Math.round(share * 100)}%`);
      setLiveSteady(steady == null ? "not measured" : `${Math.round(steady * 100)}%`);
    }, 250);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && runningRef.current) {
        event.preventDefault();
        void finishRef.current("stopped");
      }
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
      if (time - last < 1000 / 30) return;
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
    setNote("");
    setSavedPath("");
    setResult(null);
    if (!automatic) {
      setErrors([]);
      restartsRef.current = 0;
    }
    setCheck(null);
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
      const typed = draftKey.trim();
      let apiKey = typed;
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
            if (phaseRef.current === "check") {
              checkRef.current.faceTimes.push(performance.now());
              const share = faceWidthShare(points, frame.width);
              if (share != null) checkRef.current.faceShares.push(share);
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
          addBrowFrame(
            samples.reader,
            extra ? RETRY_HOLD * PROMPT_MS + at : at,
            step.kind,
            points,
          );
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
            meaning: errorMeaning(info.code),
            during: phaseRef.current === "test" ? "test" : "check",
          });
          if (samples.errors.length > 20) samples.errors.splice(0, samples.errors.length - 20);
          setErrors(samples.errors.slice());
          setNote("");
          const checking = phaseRef.current === "connect" || phaseRef.current === "check";
          if (checking && restartsRef.current === 0 && RESTARTABLE.has(Number(info.code))) {
            restartsRef.current = 1;
            runningRef.current = false;
            endedRef.current = "error";
            setRunning(false);
            setPhase("idle");
            setNote("The camera stopped during the check. Starting it again.");
            void sessionRef.current?.stop().then(() => startRef.current(true));
            return;
          }
          const described = describeCameraFailure({ code: info.code });
          if (phaseRef.current !== "test") {
            const outcome = judgePrecheck({ failureId: described.id, failureCode: info.code });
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
          checkRef.current.answered = true;
          if (phaseRef.current === "check") checkRef.current.codes.push(code);
        },
      });
      sessionRef.current = session;
      unbindRef.current = bindPageRelease(session, window);
      const opened = await session.start({
        apiKey,
        deviceId: cameraId,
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
      setBusy(false);
    }
  }

  const startRef = useRef(start);
  startRef.current = start;

  async function save() {
    if (!result) return;
    const saved = await window.kindib?.saveResult?.(result);
    if (saved?.ok && saved.path) {
      setSavedPath(saved.path);
      setNote("");
      return;
    }
    setNote(saved?.message === "cancelled" ? "Not saved." : "The result was not saved.");
  }

  async function saveSample() {
    const body = buildRecordedSample({ frames: recordedRef.current, title: "Camera test" });
    const saved = await window.kindib?.saveResult?.(body);
    if (saved?.ok && saved.path) {
      setSavedPath(saved.path);
      setNote("");
      return;
    }
    setNote(saved?.message === "cancelled" ? "Not saved." : "The sample was not saved.");
  }

  async function back() {
    if (runningRef.current) await finishRef.current("stopped");
    else await sessionRef.current?.stop();
    onBack();
  }

  const judgment = result?.judgment;
  const promptText =
    phase === "connect"
      ? "Checking the key"
      : phase === "check"
        ? "Checking the camera"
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

  return (
    <main className="camera-screen">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-2">
        <div className="flex min-w-0 items-center gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl text-ink">
            Camera test
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-muted">Esc stops the test and releases the camera.</p>
          <button type="button" className={buttonClass("secondary")} onClick={() => void back()}>
            Home
          </button>
        </div>
      </header>
      <div className="mt-2 grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(16rem,0.95fr)]">
        <div className="flex min-h-0 flex-col">
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-line-subtle bg-raised">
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
              className="h-full w-full object-contain"
              aria-label="Mirrored camera preview with face dots. Not a saved photo."
            />
            {!running ? (
              <p className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-muted">
                The preview appears here when the test is running.
              </p>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-muted">
            Text is not mirrored. Check landmark numbers on a real face.
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={() => setShowNumbers((value) => !value)}
            >
              {showNumbers ? "Hide numbers" : "Show numbers"}
            </button>
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={() => setHighlightUsed((value) => !value)}
            >
              {highlightUsed ? "Show all points" : "Highlight used points"}
            </button>
          </div>
        </div>
        <div className="flex min-h-0 flex-col">
          <div className="mt-2 rounded-xl border border-line-subtle bg-panel p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-serif text-2xl font-bold leading-tight text-ink">{promptText}</p>
              <p className="font-serif text-2xl font-bold text-accent">{phase === "connect" ? "" : clock(leftMs)}</p>
            </div>
            {!running && !result ? (
              <p className="mt-1 text-sm leading-snug text-muted">
                Sit about an arm's length from the webcam, with the light in front of your face, and keep
                your eyes in the upper half of the frame.
              </p>
            ) : null}
            {phase === "connect" || phase === "check" ? (
              <p className="mt-1 text-sm leading-snug text-muted">
                A 15 second check runs first. Look at the camera with a relaxed face.
              </p>
            ) : null}
            {phase === "test" && settle ? (
              <p className="mt-1 text-xs text-muted">Settle, then hold. Samples start after that.</p>
            ) : null}
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm leading-tight text-muted [&>p]:text-balance">
              <p>Average frame rate: {liveFps}</p>
              <p>Lowest frame rate: {liveLow}</p>
              <p>Face readings: {liveFaceRate}</p>
              <p>Brow raise: {percentText(liveRaise)}</p>
              <p>Brow lowering: {percentText(liveLower)}</p>
              <p>Eyelid drop: {percentText(liveDrop)}</p>
              <p>Frames with a face: {liveFace}</p>
              <p>Steady readings: {liveSteady}</p>
              <p>Tracking blocks: {liveBlocks}</p>
            </div>
          </div>
          {blockReason ? <p className="mt-1 text-sm text-accent">{blockReason}</p> : null}
          {faceNote ? <p className="text-sm text-accent">{faceNote}</p> : null}
          <p className="mt-1 text-xs leading-snug text-muted">{FPS_DEFINITION}</p>
          {errors.length > 0 ? (
            <ul className="mt-1 text-xs text-accent">
              {errors.map((error, index) => (
                <li key={`${String(error.code)}-${index}`}>
                  Error {String(error.code)}: {error.meaning}
                </li>
              ))}
            </ul>
          ) : null}
          {check && (check.problems.length > 0 || phase === "test") ? (
            <section className="mt-2" aria-live="polite">
              <p className="text-base text-ink">
                {check.ready ? "Check passed" : "The test did not start"}
              </p>
              <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-sm leading-snug text-accent">
                {check.problems.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {judgment && result?.ended !== "check" ? (
            <section className="mt-2 min-h-0">
              <p className="text-2xl text-ink">{overallWord(judgment.overall)}</p>
              <ul className="mt-1 flex flex-col gap-0.5 text-xs leading-snug text-muted">
                {judgment.items.map((item) => (
                  <li key={item.id}>
                    {statusWord(item.status)} — {item.label}. {item.detail} {item.fix ? item.fix : ""}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {showReasons && result.brows.retry.length > 0 ? (
            <p className="mt-1 text-xs text-muted">
              {result.brows.retry.map((row) => `Read again: ${row.reading}. ${row.reason}`).join(" ")}
            </p>
          ) : null}
          {result?.tracking && result.tracking.length > 0 ? (
            <ul className="mt-1 text-xs text-muted">
              {result.tracking.map((item, index) => (
                <li key={`${item.code}-${index}`}>Tracking block: {item.reason || item.code}</li>
              ))}
            </ul>
          ) : null}
          {savedPath ? <p className="text-xs text-muted">Saved: {savedPath}</p> : null}
          {note ? <p className="text-sm text-accent">{note}</p> : null}
          <label className="mt-2 flex min-h-10 items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              className="shrink-0"
              checked={recordSample}
              onChange={(event) => setRecordSample(event.target.checked)}
            />
            <span>
              Record sample. Off unless you tick this. Face points stay on this computer. No video.
              {recordedCount > 0 ? ` ${recordedCount} frames kept.` : ""}
            </span>
          </label>
        </div>
      </div>
      {failure ? (
        <CameraProblem failure={failure} onRestart={() => void start()} onHome={() => void back()} />
      ) : null}
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:flex">
        {failure ? null : (
          <button
            type="button"
            className={buttonClass("primary")}
            onClick={() => void start()}
            disabled={busy || running}
          >
            {result?.ended === "check" ? "Check again" : result ? "Run again" : "Start camera test"}
          </button>
        )}
        <button
          type="button"
          className={buttonClass("secondary")}
          onClick={() => void finish("stopped")}
          disabled={!running}
        >
          Stop
        </button>
        <button
          type="button"
          className={buttonClass("secondary")}
          onClick={() => void save()}
          disabled={!result || running}
        >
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
    </main>
  );
}
