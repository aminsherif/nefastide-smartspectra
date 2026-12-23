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
import { compactFrame, toSavedSample } from "@/judge/sample.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import {
  landmarksUsable,
  problemAnnouncement,
  trackBlocks,
} from "@/tracking/guard.mjs";
import { armWatch, observeReading, tickWatch } from "@/tracking/watchdog.mjs";
import { CameraProblem, type CameraFailure } from "./camera-problem";
import { useSilenceWatch } from "./silence-watch";
import { Wordmark } from "./screen";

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
      if (result.stepped.status !== "blocked") spokenRef.current = "";
      return;
    }
    setLiveBlocks(edge.log.length);
    setBlockReason(result.stepped.reason);
    const say = problemAnnouncement(spokenRef.current, result.stepped.reason);
    if (say.speak) {
      spokenRef.current = say.previous;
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
        const used = USED.has(index);
        if (highlightRef.current && !used) continue;
        const x = width - point.x;
        const y = point.y;
        ctx.beginPath();
        ctx.fillStyle = used ? "#e7c27a" : "rgba(244,239,230,0.8)";
        ctx.arc(x, y, used ? 3.5 : 1.6, 0, Math.PI * 2);
        ctx.fill();
        if (showNumbersRef.current && used) {
          ctx.fillStyle = "#f4efe6";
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
          if (recordRef.current) {
            recordedRef.current.push(compactFrame(frame.tMs, points));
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
    const frames = recordedRef.current;
    const last = frames.at(-1)?.tMs ?? 0;
    const body = toSavedSample({
      format: "browsup-sample-v1",
      source: "recorded",
      note: "These are face points and stay on this computer until shared. No video.",
      sections: [
        { id: "camera-test", title: "Camera test", kind: "mirror", startMs: 0, endMs: last + 1 },
      ],
      frames,
    });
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

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-6 py-10">
      <Wordmark />
      <h1 className="mt-3 font-serif text-4xl tracking-tight text-[#f4efe6]">Camera test</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#c9c3b6]">
        Three minutes. Follow the prompt. This checks the camera and brow movement only. It does not
        judge hands, emotion, or health.
      </p>
      <p className="mt-6 font-serif text-6xl text-[#f4efe6]" aria-live="polite">
        {clock(leftMs)}
      </p>
      <p className="mt-2 text-2xl text-[#e7c27a]" aria-live="polite">
        {running ? prompt : result ? "Test ended" : "Ready when you are"}
      </p>
      {running && settle ? (
        <p className="mt-1 text-sm text-[#c9c3b6]">Settle, then hold. Samples start after that.</p>
      ) : null}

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
          aria-label="Mirrored camera preview with face dots"
        />
      </div>
      <p className="mt-2 text-sm text-[#c9c3b6]">
        Landmark numbers must be checked on a real face. Text is not mirrored.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
          onClick={() => setShowNumbers((value) => !value)}
        >
          {showNumbers ? "Hide numbers" : "Show numbers"}
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
          onClick={() => setHighlightUsed((value) => !value)}
        >
          {highlightUsed ? "Show all points" : "Highlight used points"}
        </button>
      </div>

      <div className="mt-6 grid gap-2 text-sm text-[#d9d3c7] sm:grid-cols-2">
        <p>Average camera frame rate: {liveFps}</p>
        <p>Lowest camera frame rate: {liveLow}</p>
        <p>Face readings per second: {liveFaceRate}</p>
        <p>Brow raise: {percentText(liveRaise)}</p>
        <p>Brow lowering: {percentText(liveLower)}</p>
        <p>Brow to eyelid drop: {percentText(liveDrop)}</p>
        <p>Frames with a face: {liveFace}</p>
        <p>Steady face readings: {liveSteady}</p>
        <p>Tracking blocks: {liveBlocks}</p>
      </div>
      {blockReason ? <p className="mt-2 text-sm text-[#e7c27a]">{blockReason}</p> : null}
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
      {faceNote ? <p className="mt-2 text-sm text-[#e7c27a]">{faceNote}</p> : null}
      <p className="mt-2 text-sm leading-relaxed text-[#c9c3b6]">{FPS_DEFINITION}</p>
      {errors.length > 0 ? (
        <ul className="mt-3 text-sm text-[#e7c27a]">
          {errors.map((error, index) => (
            <li key={`${String(error.code)}-${index}`}>
              Error {String(error.code)}: {error.meaning}
            </li>
          ))}
        </ul>
      ) : null}

      {judgment ? (
        <section className="mt-6 rounded-2xl border border-[#3a3428] bg-[#1c1814] px-5 py-4">
          <p className="font-serif text-3xl text-[#f4efe6]">{overallWord(judgment.overall)}</p>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-[#d9d3c7]">
            {judgment.items.map((item) => (
              <li key={item.id}>
                {statusWord(item.status)} — {item.label}. {item.detail} {item.fix ? item.fix : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {result?.tracking && result.tracking.length > 0 ? (
        <ul className="mt-3 text-sm text-[#d9d3c7]">
          {result.tracking.map((item, index) => (
            <li key={`${item.code}-${index}`}>
              Tracking block: {item.reason || item.code}
            </li>
          ))}
        </ul>
      ) : null}
      {savedPath ? <p className="mt-2 text-sm text-[#d9d3c7]">Saved: {savedPath}</p> : null}
      {failure ? <CameraProblem failure={failure} onRestart={() => void start()} onHome={() => void back()} /> : null}
      {note ? <p className="mt-3 text-sm text-[#e7c27a]">{note}</p> : null}

      <label className="mt-4 flex items-start gap-3 text-sm text-[#f4efe6]">
        <input
          type="checkbox"
          className="mt-1"
          checked={recordSample}
          onChange={(event) => setRecordSample(event.target.checked)}
        />
        <span>
          Record sample. Off unless you tick this. These are face points and stay on this computer
          until shared. No video.
          {recordedCount > 0 ? ` ${recordedCount} frames kept.` : ""}
        </span>
      </label>
      <div className="mt-4 flex flex-wrap gap-3">
        {failure ? null : (
          <button
            type="button"
            className="rounded-full bg-[#f4efe6] px-4 py-2 text-sm font-medium text-[#141820] disabled:opacity-50"
            onClick={() => void start()}
            disabled={busy || running}
          >
            {result ? "Run again" : "Start camera test"}
          </button>
        )}
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6] disabled:opacity-50"
          onClick={() => void finish("stopped")}
          disabled={!running}
        >
          Stop
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6] disabled:opacity-50"
          onClick={() => void save()}
          disabled={!result || running}
        >
          Save results
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6] disabled:opacity-50"
          onClick={() => void saveSample()}
          disabled={recordedCount === 0 || running}
        >
          Save sample
        </button>
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
          onClick={() => void back()}
        >
          Back
        </button>
      </div>
      <p className="mt-3 text-sm text-[#c9c3b6]">Esc stops the test and releases the camera.</p>
    </main>
  );
}
