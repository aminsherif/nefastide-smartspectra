import { useEffect, useRef, useState } from "react";
import {
  FPS_DEFINITION,
  TEST_MS,
  USED_LANDMARKS,
  errorMeaning,
  faceReadingNote,
  faceShare,
  fpsStats,
  judgeCameraTest,
  measureBrows,
  promptAt,
  stampsFromPlayback,
  summarizeBrows,
  toSavedResult,
} from "@/camera/brow-test.mjs";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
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
import { useSilenceWatch } from "./silence-watch";
import { useFocusHeading } from "./focus-heading";
import { Wordmark, buttonClass } from "./screen";

const USED = new Set<number>(USED_LANDMARKS);

type Ended = "finished" | "stopped" | "error";

type Point = { x: number; y: number } | null;

type Samples = {
  cameraStamps: number[];
  faceStamps: number[];
  quality: { tMs: number; totalFrames: number }[];
  neutralRaise: number[];
  neutralLower: number[];
  raise: number[];
  lower: number[];
  lowerEyelid: number[];
  faceFrames: number;
  steadyFrames: number;
  totalFrames: number;
  errors: { code: unknown; meaning: string }[];
  tracking: { code: string; reason: string }[];
};

type Saved = ReturnType<typeof toSavedResult>;

function emptySamples(): Samples {
  return {
    cameraStamps: [],
    faceStamps: [],
    quality: [],
    neutralRaise: [],
    neutralLower: [],
    raise: [],
    lower: [],
    lowerEyelid: [],
    faceFrames: 0,
    steadyFrames: 0,
    totalFrames: 0,
    errors: [],
    tracking: [],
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

function rateText(value: number | null) {
  return value == null ? "not measured" : value.toFixed(1);
}

function pushCap(list: number[], value: number) {
  list.push(value);
  if (list.length > 8000) list.splice(0, list.length - 8000);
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
  const versionsRef = useRef({ app: "1.0.0", sdk: "" });
  const [running, setRunning] = useState(false);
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
  const [errors, setErrors] = useState<{ code: unknown; meaning: string }[]>([]);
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
  const desktop = Boolean(window.browsup?.isDesktop);
  const headingRef = useFocusHeading();
  const showNumbersRef = useRef(showNumbers);
  const highlightRef = useRef(highlightUsed);
  showNumbersRef.current = showNumbers;
  highlightRef.current = highlightUsed;
  recordRef.current = recordSample;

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
    setRecordedCount(recordedRef.current.length);
    try {
      await sessionRef.current?.stop();
    } catch {
      /* already stopped */
    }
    const samples = samplesRef.current;
    const brows = summarizeBrows(samples);
    const { camera, face } = ratesOf(samples);
    const hadError14 = samples.errors.some((error) => Number(error.code) === 14);
    const judgment = judgeCameraTest({
      ended,
      averageFps: camera.average,
      error14: hadError14,
      browRaisePct: brows.raisePct,
      browLowerPct: brows.lowerPct,
    });
    const durationMs = startedAtRef.current > 0 ? performance.now() - startedAtRef.current : 0;
    const saved = toSavedResult({
      appVersion: versionsRef.current.app,
      sdkVersion: versionsRef.current.sdk,
      date: new Date().toISOString(),
      ended,
      durationMs,
      fps: { average: camera.average, lowest: camera.lowest },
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

  useEffect(() => {
    let cancel = false;
    void window.browsup?.versions?.().then((value) => {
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
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - startedAtRef.current;
      setLeftMs(Math.max(0, TEST_MS - elapsed));
      const step = promptAt(elapsed);
      setPrompt(step?.text ?? "Hold still");
      setSettle(Boolean(step && !step.sampling));
      const { camera, face } = ratesOf(samplesRef.current);
      const brows = summarizeBrows(samplesRef.current);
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
      if (elapsed >= TEST_MS) void finishRef.current("finished");
    }, 200);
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
      const width = canvas.width;
      const height = canvas.height;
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
      const points = pointsRef.current;
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
        const colors = readCanvasColors(canvas);
        const used = USED.has(index);
        if (highlightRef.current && !used) continue;
        const x = width - point.x;
        const y = point.y;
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
    return () => window.cancelAnimationFrame(frame);
  }, [running]);

  useEffect(() => {
    if (!running) return undefined;
    const video = videoRef.current;
    if (!video) return undefined;
    let stop = false;
    const preview = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (callback: (now: number) => void) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    };
    if (typeof preview.requestVideoFrameCallback === "function") {
      let id = 0;
      const onVideo = () => {
        if (stop) return;
        const stamps = samplesRef.current.cameraStamps;
        stamps.push(performance.now());
        if (stamps.length > 8000) stamps.splice(0, stamps.length - 8000);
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
    setSavedPath("");
    setResult(null);
    setErrors([]);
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
      samplesRef.current = emptySamples();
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
        onFrame(frame) {
          if (!runningRef.current || endedRef.current) return;
          const samples = samplesRef.current;
          samples.totalFrames += 1;
          const points = Array.isArray(frame.points) ? frame.points : [];
          const hasFace = points.some(
            (point) => point != null && Number.isFinite(point.x) && Number.isFinite(point.y),
          );
          if (hasFace || frame.stable || frame.reset) {
            samples.faceStamps.push(frame.tMs);
            if (samples.faceStamps.length > 8000) {
              samples.faceStamps.splice(0, samples.faceStamps.length - 8000);
            }
          }
          pointsRef.current = points;
          if (hasFace) {
            samples.faceFrames += 1;
            if (frame.stable) samples.steadyFrames += 1;
          }
          noteRef.current(performance.now(), {
            usable: landmarksUsable(points, frame.reset),
            code: qualityCodeRef.current,
          });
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
          const elapsed = performance.now() - startedAtRef.current;
          const step = promptAt(elapsed);
          if (!step?.sampling) return;
          const measured = measureBrows(points);
          if (!measured) return;
          if (step.kind === "neutral") {
            pushCap(samples.neutralRaise, measured.raiseRatio);
            pushCap(samples.neutralLower, measured.lowerRatio);
          } else if (step.kind === "raise") {
            pushCap(samples.raise, measured.raiseRatio);
          } else {
            pushCap(samples.lower, measured.lowerRatio);
            pushCap(samples.lowerEyelid, measured.raiseRatio);
          }
        },
        onStatus(status) {
          if (status === "idle" && runningRef.current && !endedRef.current) {
            void finishRef.current("stopped");
          }
        },
        onError(info) {
          const samples = samplesRef.current;
          samples.errors.push({ code: info.code, meaning: errorMeaning(info.code) });
          if (samples.errors.length > 20) samples.errors.splice(0, samples.errors.length - 20);
          setErrors(samples.errors.slice());
          showFailure(info);
          setNote("");
          if (!endedRef.current) void finishRef.current("error");
        },
        onQuality(code) {
          qualityCodeRef.current = code;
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
        showFailure({ message: "The camera did not start." });
        return;
      }
      const now = performance.now();
      watchRef.current = armWatch(now);
      setWatchGen((value) => value + 1);
      startedAtRef.current = now;
      runningRef.current = true;
      setRunning(true);
    } catch (error) {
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

  async function save() {
    if (!result) return;
    const saved = await window.browsup?.saveResult?.(result);
    if (saved?.ok && saved.path) {
      setSavedPath(saved.path);
      setNote("");
      return;
    }
    setNote(saved?.message === "cancelled" ? "Not saved." : "The result was not saved.");
  }

  async function saveSample() {
    const body = buildRecordedSample({ frames: recordedRef.current, title: "Camera test" });
    const saved = await window.browsup?.saveResult?.(body);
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
  const promptText = running ? prompt : result ? "Test ended" : "Ready when you are";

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
              <p className="text-2xl leading-tight text-ink">{promptText}</p>
              <p className="text-2xl text-accent tabular">{clock(leftMs)}</p>
            </div>
            {!running && !result ? (
              <p className="mt-1 text-sm leading-snug text-muted">
                Sit about an arm's length from the webcam, with the light in front of your face, and keep
                your eyes in the upper half of the frame.
              </p>
            ) : null}
            {running && settle ? (
              <p className="mt-1 text-xs text-muted">Settle, then hold. Samples start after that.</p>
            ) : null}
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm leading-tight text-muted tabular">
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
          {judgment ? (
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
          {result?.tracking && result.tracking.length > 0 ? (
            <ul className="mt-1 text-xs text-muted">
              {result.tracking.map((item, index) => (
                <li key={`${item.code}-${index}`}>Tracking block: {item.reason || item.code}</li>
              ))}
            </ul>
          ) : null}
          {savedPath ? <p className="text-xs text-muted">Saved: {savedPath}</p> : null}
          {note ? <p className="text-sm text-accent">{note}</p> : null}
          <label className="mt-2 flex items-start gap-2 text-xs text-ink">
            <input
              type="checkbox"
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
      <div className="mt-2 flex flex-wrap gap-2">
        {failure ? null : (
          <button
            type="button"
            className={`${buttonClass("primary")} disabled:opacity-50`}
            onClick={() => void start()}
            disabled={busy || running}
          >
            {result ? "Run again" : "Start camera test"}
          </button>
        )}
        <button
          type="button"
          className={`${buttonClass("secondary")} disabled:opacity-50`}
          onClick={() => void finish("stopped")}
          disabled={!running}
        >
          Stop
        </button>
        <button
          type="button"
          className={`${buttonClass("secondary")} disabled:opacity-50`}
          onClick={() => void save()}
          disabled={!result || running}
        >
          Save results
        </button>
        <button
          type="button"
          className={`${buttonClass("secondary")} disabled:opacity-50`}
          onClick={() => void saveSample()}
          disabled={recordedCount === 0 || running}
        >
          Save sample
        </button>
        <button
          type="button"
          className={buttonClass("secondary")}
          onClick={() => void back()}
        >
          Back
        </button>
      </div>
    </main>
  );
}
