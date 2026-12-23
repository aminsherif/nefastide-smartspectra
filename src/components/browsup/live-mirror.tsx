import { useEffect, useRef, useState } from "react";
import { USED_LANDMARKS } from "@/camera/brow-test.mjs";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { LOOKING_TEXT, announceLine, calibrationCue, meterMarks, mirrorAfterCalibration, sentenceFor } from "@/mirror/sentence.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import {
  landmarksUsable,
  problemAnnouncement,
} from "@/tracking/guard.mjs";
import { armWatch, observeReading, tickWatch } from "@/tracking/watchdog.mjs";
import { CameraProblem, type CameraFailure } from "./camera-problem";
import { useSilenceWatch } from "./silence-watch";
import { Wordmark } from "./screen";

const USED = new Set<number>(USED_LANDMARKS);
const MARKS = meterMarks();

type Point = { x: number; y: number } | null;
type Mode = "idle" | "calibrate" | "live" | "retry";
type Linger = { sentence: string; untilMs: number };
type Meters = { up: number; lowered: number; shake: number; nod: number };

type VideoFrame = {
  tMs: number;
  points?: Point[];
  stable?: boolean;
  reset?: boolean;
  talking?: boolean;
};

function Meter({
  label,
  value,
  mark,
  markLabel,
}: {
  label: string;
  value: number;
  mark: number;
  markLabel: string;
}) {
  const shown = Number.isFinite(value) ? value.toFixed(2) : "0.00";
  const markText = mark.toFixed(2);
  const width = `${Math.max(0, Math.min(1, value)) * 100}%`;
  const tick = `${Math.max(0, Math.min(1, mark)) * 100}%`;
  return (
    <div>
      <p className="text-sm text-[#f4efe6]">
        {label}: {shown}. {markLabel}: {markText}.
      </p>
      <div className="relative mt-1 h-2 rounded-full bg-[#2a261f]" aria-hidden="true">
        <div className="h-2 rounded-full bg-[#d9d3c7]" style={{ width }} />
        <div className="absolute top-[-3px] h-3.5 w-0.5 bg-[#e7c27a]" style={{ left: tick }} />
      </div>
    </div>
  );
}

export function LiveMirrorScreen({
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
  const heldRef = useRef<Linger | null>(null);
  const announcedRef = useRef<{ text: string; atMs: number } | null>(null);
  const watchRef = useRef(armWatch(0));
  const qualityRef = useRef<unknown>(null);
  const blockRef = useRef("");
  const blockSpokenRef = useRef("");
  const pointsRef = useRef<Point[]>([]);
  const runningRef = useRef(false);
  const [watchGen, setWatchGen] = useState(0);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [prompt, setPrompt] = useState("Neutral face. Look straight ahead and hold still.");
  const [leftMs, setLeftMs] = useState(CALIBRATION_MS);
  const [sentence, setSentence] = useState("");
  const [announced, setAnnounced] = useState("");
  const [meters, setMeters] = useState<Meters | null>(null);
  const [talking, setTalking] = useState(false);
  const [hintOn, setHintOn] = useState(true);
  const [showDots, setShowDots] = useState(true);
  const [note, setNote] = useState("");
  const [blockText, setBlockText] = useState("");
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const desktop = Boolean(window.browsup?.isDesktop);
  const showDotsRef = useRef(showDots);
  showDotsRef.current = showDots;

  function resetPractice() {
    engineRef.current = createFaceEngine();
    calStartRef.current = null;
    heldRef.current = null;
    announcedRef.current = null;
    modeRef.current = "calibrate";
    setMode("calibrate");
    setPrompt("Neutral face. Look straight ahead and hold still.");
    setLeftMs(CALIBRATION_MS);
    setSentence("");
    setAnnounced("");
    setMeters(null);
    setNote("");
    setBlockText("");
    watchRef.current = armWatch(performance.now());
    setWatchGen((value) => value + 1);
    qualityRef.current = null;
    blockRef.current = "";
    blockSpokenRef.current = "";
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

  function applyReading(
    wallMs: number,
    reading: { usable: boolean; code: unknown } | null,
    frame: VideoFrame | null,
  ) {
    const previous = watchRef.current.status;
    const result = reading
      ? observeReading(watchRef.current, wallMs, reading)
      : tickWatch(watchRef.current, wallMs);
    watchRef.current = result.watch;
    if (!result.stepped || (!reading && !result.fed)) return;
    const stepped = result.stepped;
    if (stepped.status === "blocked") {
      if (previous !== "blocked") {
        engineRef.current.reset();
        heldRef.current = null;
        setSentence("");
        setMeters({ up: 0, lowered: 0, shake: 0, nod: 0 });
      }
      if (blockRef.current !== stepped.reason) {
        blockRef.current = stepped.reason;
        setBlockText(stepped.reason);
      }
      const say = problemAnnouncement(blockSpokenRef.current, stepped.reason);
      if (say.speak) {
        blockSpokenRef.current = say.previous;
        setAnnounced(say.text);
      }
      return;
    }
    if (blockRef.current) {
      blockRef.current = "";
      setBlockText("");
    }
    blockSpokenRef.current = "";
    if (!frame) return;
    if (modeRef.current === "retry" || modeRef.current === "idle") return;
    const sample = {
      tMs: frame.tMs,
      points: Array.isArray(frame.points) ? frame.points : [],
      stable: frame.stable === true,
      reset: frame.reset === true,
    };
    if (modeRef.current === "calibrate") {
      if (!sample.reset && calStartRef.current == null) {
        calStartRef.current = sample.tMs;
      }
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
        modeRef.current = "retry";
        setMode("retry");
        setNote(view.message);
        setSentence("");
        return;
      }
      modeRef.current = "live";
      setMode("live");
      setNote("");
      setPrompt("");
      return;
    }
    const output = engineRef.current.push(sample);
    const spoken = sentenceFor(output.state, frame.tMs, heldRef.current);
    heldRef.current = spoken.held;
    setSentence(spoken.text);
    setMeters(output.meters);
    const next = announceLine(announcedRef.current, spoken.text, frame.tMs);
    if (next.speak) {
      announcedRef.current = { text: next.text, atMs: next.atMs };
      setAnnounced(next.text);
    }
  }

  const applyRef = useRef(applyReading);
  applyRef.current = applyReading;

  function onTick(wallMs: number) {
    if (!runningRef.current) return;
    applyRef.current(wallMs, null, null);
  }

  useSilenceWatch(running, watchGen, watchRef, onTick);

  useEffect(() => {
    return () => {
      unbindRef.current?.();
      unbindRef.current = null;
      void sessionRef.current?.stop();
    };
  }, []);

  const leaveRef = useRef<() => Promise<void>>(async () => undefined);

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
      if (!showDotsRef.current) return;
      const points = pointsRef.current;
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
        const used = USED.has(index);
        ctx.beginPath();
        ctx.fillStyle = used ? "#e7c27a" : "rgba(244,239,230,0.75)";
        ctx.arc(width - point.x, point.y, used ? 3.5 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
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
    setFailure(null);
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
      resetPractice();
      const session = createFaceSession({
        onStream: attachStream,
        onFrame(frame) {
          if (!runningRef.current) return;
          setTalking(frame.talking === true);
          const points = Array.isArray(frame.points) ? frame.points : [];
          pointsRef.current = points;
          applyRef.current(
            performance.now(),
            { usable: landmarksUsable(points, frame.reset), code: qualityRef.current },
            frame,
          );
        },
        onQuality(code) {
          qualityRef.current = code;
        },
        onError(info) {
          setFailure(describeCameraFailure(info));
          setNote("");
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
        return;
      }
      watchRef.current = armWatch(performance.now());
      setWatchGen((value) => value + 1);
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
    } finally {
      setBusy(false);
    }
  }

  function recalibrate() {
    if (!runningRef.current) return;
    resetPractice();
  }

  const headline = blockText
    ? blockText
    : mode === "live"
      ? sentence || LOOKING_TEXT
      : mode === "retry"
        ? LOOKING_TEXT
        : prompt;
  const secondsLeft = Math.max(0, Math.ceil(leftMs / 1000));

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-6 py-10">
      <Wordmark />
      <h1 className="mt-3 font-serif text-4xl tracking-tight text-[#f4efe6]">Live mirror</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#c9c3b6]">
        The face changes the sentence. This does not judge hands, emotion, or health.
      </p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <div>
          <p className="font-serif text-5xl leading-tight text-[#f4efe6] sm:text-6xl">{headline}</p>
          <p className="sr-only" aria-live="polite">
            {announced}
          </p>
          {mode === "calibrate" && running ? (
            <p className="mt-4 text-lg text-[#e7c27a]">{secondsLeft} seconds left</p>
          ) : null}
          {mode === "retry" ? (
            <p className="mt-4 text-lg text-[#e7c27a]">{note}</p>
          ) : null}
          {mode === "live" && meters ? (
            <div className="mt-6 flex flex-col gap-3">
              <Meter label="Brows up" value={meters.up} mark={MARKS.up} markLabel="Your mark" />
              <Meter
                label="Brows lowered"
                value={meters.lowered}
                mark={MARKS.lowered}
                markLabel="Your mark"
              />
              <Meter
                label="Head shake"
                value={meters.shake}
                mark={MARKS.shake}
                markLabel="Movement mark"
              />
              <Meter label="Nod" value={meters.nod} mark={MARKS.nod} markLabel="Movement mark" />
            </div>
          ) : null}
          {talking && hintOn ? (
            <p className="mt-4 text-sm text-[#e7c27a]">Voice off: try it with your face only.</p>
          ) : null}
          <button
            type="button"
            className="mt-3 text-sm text-[#c9c3b6] underline"
            onClick={() => setHintOn((value) => !value)}
          >
            {hintOn ? "Turn the voice hint off" : "Turn the voice hint on"}
          </button>
        </div>
        <div>
          <div className="relative overflow-hidden rounded-2xl bg-black">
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
          <button
            type="button"
            className="mt-3 rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6]"
            onClick={() => setShowDots((value) => !value)}
          >
            {showDots ? "Hide dots" : "Show dots"}
          </button>
        </div>
      </div>
      {failure ? (
        <CameraProblem failure={failure} onRestart={() => void start()} onHome={() => void leave()} />
      ) : null}
      <div className="mt-6 flex flex-wrap gap-3">
        {failure ? null : (
          <button
            type="button"
            className="rounded-full bg-[#e7c27a] px-4 py-2 text-sm font-medium text-[#141820] disabled:opacity-50"
            onClick={() => void start()}
            disabled={busy || running}
          >
            {running ? "Camera on" : "Start"}
          </button>
        )}
        <button
          type="button"
          className="rounded-full border border-[#3a3428] px-4 py-2 text-sm text-[#f4efe6] disabled:opacity-50"
          onClick={recalibrate}
          disabled={!running || busy}
        >
          Recalibrate
        </button>
        {mode === "retry" ? (
          <button
            type="button"
            className="rounded-full bg-[#f4efe6] px-4 py-2 text-sm font-medium text-[#141820]"
            onClick={recalibrate}
          >
            Try again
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
