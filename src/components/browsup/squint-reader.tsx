import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { PASSAGES } from "@/squint-engine/passages.mjs";
import { CALIBRATION_MS, calibrationCue, createSquintEngine } from "@/squint-engine/engine.mjs";
import { createZoomController } from "@/squint-engine/zoom.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import { landmarksUsable } from "@/tracking/guard.mjs";
import { armWatch, observeReading, tickWatch } from "@/tracking/watchdog.mjs";
import { CameraProblem, type CameraFailure } from "./camera-problem";
import { useSilenceWatch } from "./silence-watch";
import { useFocusHeading } from "./focus-heading";
import { Wordmark } from "./screen";

const USED = new Set([33, 133, 145, 159, 263, 362, 374, 386]);

type Point = { x: number; y: number } | null;
type Mode = "idle" | "calibrate" | "live" | "retry";
type ZoomReason = "Squinting" | "Leaning closer" | "Neutral" | "Locked" | "Paused";
type VideoFrame = {
  tMs: number;
  points?: Point[];
  stable?: boolean;
  reset?: boolean;
};

const THEMES = {
  dark: {
    paper: "#141820",
    ink: "#f7f3ea",
    muted: "#d5cdc1",
    accent: "#e8c37a",
    accentInk: "#1a1408",
    panel: "#1c1814",
    line: "#8d7f6c",
  },
  light: {
    paper: "#f4efe6",
    ink: "#141820",
    muted: "#3e3428",
    accent: "#8a5a12",
    accentInk: "#fffaf3",
    panel: "#fffaf3",
    line: "#5c5146",
  },
} as const;

export function SquintReaderScreen({
  cameraId,
  draftKey,
  adultConfirmed,
  cameraConsent,
  onHome,
}: {
  cameraId: string;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  onHome: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const unbindRef = useRef<(() => void) | null>(null);
  const engineRef = useRef(createSquintEngine());
  const zoomRef = useRef(createZoomController());
  const modeRef = useRef<Mode>("idle");
  const calStartRef = useRef<number | null>(null);
  const watchRef = useRef(armWatch(0));
  const qualityRef = useRef<unknown>(null);
  const pointsRef = useRef<Point[]>([]);
  const runningRef = useRef(false);
  const showNumbersRef = useRef(true);
  const publishedRef = useRef("");
  const lockedRef = useRef(false);
  const headingRef = useFocusHeading();
  const desktop = Boolean(window.browsup?.isDesktop);

  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [passage, setPassage] = useState(0);
  const [pasteOn, setPasteOn] = useState(false);
  const [paste, setPaste] = useState("");
  const [percent, setPercent] = useState(100);
  const [reason, setReason] = useState<ZoomReason>("Neutral");
  const [locked, setLocked] = useState(false);
  const [banner, setBanner] = useState("");
  const [mode, setMode] = useState<Mode>("idle");
  const [prompt, setPrompt] = useState("Sit back and look at the text. Hold still.");
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [note, setNote] = useState("");
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showNumbers, setShowNumbers] = useState(true);
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const [watchGen, setWatchGen] = useState(0);
  showNumbersRef.current = showNumbers;
  const colors = THEMES[theme];

  function publish(
    view: { percent: number; reason: ZoomReason; locked: boolean },
    nextBanner: string,
  ) {
    const key = `${view.percent}|${view.reason}|${view.locked}|${nextBanner}`;
    if (key === publishedRef.current) return;
    publishedRef.current = key;
    lockedRef.current = view.locked;
    setPercent(view.percent);
    setReason(view.reason);
    setLocked(view.locked);
    setBanner(nextBanner);
  }

  function resetCalibration() {
    engineRef.current = createSquintEngine();
    calStartRef.current = null;
    modeRef.current = "calibrate";
    setMode("calibrate");
    setPrompt("Sit back and look at the text. Hold still.");
    setSecondsLeft(10);
    setNote("");
    watchRef.current = armWatch(performance.now());
    setWatchGen((value) => value + 1);
    qualityRef.current = null;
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
    const result = reading
      ? observeReading(watchRef.current, wallMs, reading)
      : tickWatch(watchRef.current, wallMs);
    watchRef.current = result.watch;
    if (!result.stepped || (!reading && !result.fed)) return;
    const stepped = result.stepped;
    const usable = reading?.usable === true && stepped.status === "ok";
    const missingFace = reading ? reading.usable !== true : stepped.status === "blocked";
    if (!usable) {
      const view = zoomRef.current.push({
        tMs: wallMs,
        squinting: false,
        leaning: false,
        trackingOk: false,
      });
      const line = missingFace ? "No face" : stepped.reason || "No face";
      publish(view, line);
      return;
    }
    if (!frame || modeRef.current === "idle") return;
    const sample = {
      tMs: frame.tMs,
      points: Array.isArray(frame.points) ? frame.points : [],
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
        const left = Math.max(0, Math.ceil(cue.leftMs / 1000));
        setPrompt(cue.text);
        setSecondsLeft(left);
      }
      if (elapsed < CALIBRATION_MS) return;
      const done = engineRef.current.finishCalibration();
      if (!done.ok) {
        modeRef.current = "retry";
        setMode("retry");
        setNote(done.reason);
        return;
      }
      modeRef.current = "live";
      setMode("live");
      setNote("");
      setPrompt("");
      return;
    }
    if (modeRef.current !== "live") return;
    const output = engineRef.current.push(sample);
    const view = zoomRef.current.push({
      tMs: wallMs,
      squinting: output.squinting,
      leaning: output.leaning,
      trackingOk: true,
    });
    publish(view, "");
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
      if (event.key === "Escape") {
        event.preventDefault();
        void leaveRef.current();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        publish(zoomRef.current.command({ tMs: performance.now(), type: "decrease" }), "");
      } else if (event.key === "=" || event.key === "+") {
        event.preventDefault();
        publish(zoomRef.current.command({ tMs: performance.now(), type: "increase" }), "");
      } else if (event.key === "0") {
        event.preventDefault();
        publish(zoomRef.current.command({ tMs: performance.now(), type: "reset" }), "");
      } else if (event.key === "l" || event.key === "L") {
        event.preventDefault();
        const type = lockedRef.current ? "unlock" : "lock";
        publish(zoomRef.current.command({ tMs: performance.now(), type }), "");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!running || !showPreview || !canvas || !video) return undefined;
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
      ctx.font = "12px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      const points = pointsRef.current;
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
        const used = USED.has(index);
        const x = width - point.x;
        const y = point.y;
        ctx.beginPath();
        ctx.fillStyle = used ? "#e8c37a" : "rgba(244,239,230,0.75)";
        ctx.arc(x, y, used ? 3.5 : 1.5, 0, Math.PI * 2);
        ctx.fill();
        if (showNumbersRef.current && used) {
          ctx.fillStyle = "#f7f3ea";
          ctx.fillText(String(index), x + 5, y - 4);
        }
      }
    };
    frameId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frameId);
  }, [running, showPreview]);

  async function leave() {
    runningRef.current = false;
    try {
      await sessionRef.current?.stop();
    } catch {
      /* already stopped */
    }
    onHome();
  }
  leaveRef.current = leave;

  async function start() {
    if (!desktop) {
      setNote("Open the desktop app to use the camera. Text size still works with the buttons.");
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
      resetCalibration();
      const session = createFaceSession({
        onStream: attachStream,
        onFrame(frame) {
          if (!runningRef.current) return;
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
          const problem = describeCameraFailure(info);
          setFailure(problem);
          setNote("");
          runningRef.current = false;
          setRunning(false);
          const view = zoomRef.current.push({
            tMs: performance.now(),
            trackingOk: false,
          });
          publish(view, "");
        },
        onStatus(status) {
          if (status === "idle") attachStream(null);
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

  function adjust(type: "increase" | "decrease" | "reset" | "lock" | "unlock") {
    publish(zoomRef.current.command({ tMs: performance.now(), type }), banner);
  }

  const story = PASSAGES[passage] ?? PASSAGES[0];
  const status = `${percent}% · ${reason}`;

  return (
    <div className="min-h-dvh w-full" style={{ background: colors.paper, color: colors.ink }}>
      <main
        className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-5 py-5"
        style={{ fontSize: "1.25rem" }}
      >
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Wordmark />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-full border px-3 py-1.5 text-sm"
              style={{ borderColor: colors.line, color: colors.ink }}
              onClick={() => setTheme((value) => (value === "dark" ? "light" : "dark"))}
            >
              {theme === "dark" ? "Light background" : "Dark background"}
            </button>
            <button
              type="button"
              className="rounded-full px-3 py-1.5 text-sm font-medium"
              style={{ background: colors.ink, color: colors.paper }}
              onClick={() => void leave()}
            >
              Home
            </button>
          </div>
        </header>
        <h1 ref={headingRef} tabIndex={-1} className="mt-3 font-serif text-4xl">
          SquintLens
        </h1>
        <p className="mt-2 max-w-xl text-base leading-snug" style={{ color: colors.muted }}>
          Reading comfort only. Squinting or leaning closer can make this text larger. Nothing here
          measures eyesight or gives a diagnosis.
        </p>
        <p className="mt-4 text-sm" style={{ color: colors.muted }}>
          Esc releases the camera and returns home.
        </p>
        <p className="mt-3 font-serif text-3xl" aria-live="polite">
          {status}
          {banner ? `. ${banner}` : ""}
        </p>
        {mode === "calibrate" && running ? (
          <p className="mt-2 text-lg" style={{ color: colors.accent }}>
            {prompt} {secondsLeft} seconds left in the 10 second setup.
          </p>
        ) : null}
        {mode === "retry" ? (
          <p className="mt-2 text-lg" style={{ color: colors.accent }}>
            {note} The setup needs another try.
          </p>
        ) : null}
        {note && mode !== "retry" ? (
          <p className="mt-2 text-base" style={{ color: colors.accent }}>
            {note}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Text size">
          <button
            type="button"
            className="rounded-full border px-4 py-2 text-base"
            style={{ borderColor: colors.line, color: colors.ink }}
            onClick={() => adjust("decrease")}
            aria-label="Smaller text"
          >
            −
          </button>
          <button
            type="button"
            className="rounded-full border px-4 py-2 text-base"
            style={{ borderColor: colors.line, color: colors.ink }}
            onClick={() => adjust("increase")}
            aria-label="Larger text"
          >
            +
          </button>
          <button
            type="button"
            className="rounded-full border px-4 py-2 text-sm"
            style={{ borderColor: colors.line, color: colors.ink }}
            onClick={() => adjust("reset")}
          >
            Reset (100%)
          </button>
          <button
            type="button"
            className="rounded-full px-4 py-2 text-sm font-medium"
            style={{
              background: locked ? colors.accent : "transparent",
              color: locked ? colors.accentInk : colors.ink,
              border: `1px solid ${locked ? colors.accent : colors.line}`,
            }}
            aria-pressed={locked}
            onClick={() => adjust(locked ? "unlock" : "lock")}
          >
            {locked ? "Unlock size" : "Lock size"}
          </button>
        </div>
        <p className="mt-2 text-sm" style={{ color: colors.muted }}>
          Keys: minus, plus, 0 to reset, L to lock. Not while typing.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {PASSAGES.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className="rounded-full border px-3 py-1.5 text-sm"
              style={{
                borderColor: !pasteOn && passage === index ? colors.accent : colors.line,
                color: colors.ink,
              }}
              aria-pressed={!pasteOn && passage === index}
              onClick={() => {
                setPasteOn(false);
                setPassage(index);
              }}
            >
              {item.title}
            </button>
          ))}
          <button
            type="button"
            className="rounded-full border px-3 py-1.5 text-sm"
            style={{
              borderColor: pasteOn ? colors.accent : colors.line,
              color: colors.ink,
            }}
            aria-pressed={pasteOn}
            onClick={() => setPasteOn((value) => !value)}
          >
            {pasteOn ? "Use a sample passage" : "Paste your own text"}
          </button>
        </div>
        {pasteOn ? (
          <textarea
            className="mt-4 min-h-64 w-full rounded-2xl border p-5 leading-relaxed"
            style={{
              background: colors.panel,
              color: colors.ink,
              borderColor: colors.line,
              fontSize: `${percent}%`,
            }}
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
            aria-label="Your text"
            placeholder="Paste text to read"
          />
        ) : (
          <article
            className="mt-4 rounded-2xl border p-5"
            style={{
              background: colors.panel,
              borderColor: colors.line,
              fontSize: `${percent}%`,
              lineHeight: 1.5,
            }}
          >
            <h2 className="font-serif text-[1.3em]">{story.title}</h2>
            {story.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 24)} className="mt-4">
                {paragraph}
              </p>
            ))}
          </article>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-full px-4 py-2 text-sm font-medium disabled:opacity-40"
            style={{ background: colors.accent, color: colors.accentInk }}
            onClick={() => void start()}
            disabled={busy}
          >
            {running ? "Restart camera" : "Start camera"}
          </button>
          {mode === "retry" ? (
            <button
              type="button"
              className="rounded-full border px-4 py-2 text-sm"
              style={{ borderColor: colors.line, color: colors.ink }}
              onClick={resetCalibration}
            >
              Try the setup again
            </button>
          ) : null}
          {mode === "live" ? (
            <button
              type="button"
              className="rounded-full border px-4 py-2 text-sm"
              style={{ borderColor: colors.line, color: colors.ink }}
              onClick={resetCalibration}
            >
              Redo the 10 second setup
            </button>
          ) : null}
          <button
            type="button"
            className="rounded-full border px-4 py-2 text-sm"
            style={{ borderColor: colors.line, color: colors.ink }}
            aria-pressed={showPreview}
            onClick={() => setShowPreview((value) => !value)}
          >
            {showPreview ? "Hide camera preview" : "Show camera preview"}
          </button>
        </div>
        <CameraProblem
          failure={failure}
          onRestart={() => void start()}
          onHome={() => void leave()}
        />
        <video
          ref={videoRef}
          className="pointer-events-none absolute h-px w-px opacity-0"
          muted
          playsInline
          autoPlay
          aria-hidden="true"
        />
        {showPreview ? (
          <div className="mt-4">
            <canvas
              ref={canvasRef}
              width={640}
              height={480}
              className="block aspect-[4/3] w-full rounded-2xl bg-black"
              aria-label="Mirrored camera preview with face dots and landmark numbers. Not a saved photo."
            />
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="rounded-full border px-3 py-1 text-sm"
                style={{ borderColor: colors.line, color: colors.ink }}
                onClick={() => setShowNumbers((value) => !value)}
              >
                {showNumbers ? "Hide numbers" : "Show numbers"}
              </button>
              <p className="text-sm" style={{ color: colors.muted }}>
                Landmark numbers are not yet checked on a real face. Eyelids 159–145 and 386–374.
                Eye width 33–133 and 362–263. Outer eyes 33–263.
              </p>
            </div>
          </div>
        ) : null}
        <p className="mt-6 text-sm leading-relaxed" style={{ color: colors.muted }}>
          Camera results: not tested yet. A lost face freezes the text size. Error 14 stops the
          camera and does not start it again by itself.
        </p>
      </main>
    </div>
  );
}
