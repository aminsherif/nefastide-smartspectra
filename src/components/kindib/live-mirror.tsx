import { useEffect, useRef, useState } from "react";
import { USED_LANDMARKS } from "@/camera/brow-test.mjs";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { readCanvasColors } from "@/design/themes.mjs";
import { FACE_FOUND, trackingLiveLine } from "@/design/a11y.mjs";
import { buildRecordedSample, compactFrame } from "@/judge/sample.mjs";
import { whyForSentence } from "@/judge/play.mjs";
import { LOOKING_TEXT, announceLine, calibrationCue, calibrationSummary, meterMarks, mirrorAfterCalibration, sentenceFor, poseForPrompt } from "@/mirror/sentence.mjs";
import { pushRecentSentence } from "@/mirror/history.mjs";
import { DRAFT_BADGE } from "@/practice/cards.mjs";
import { cueFromValidation, cueLabel } from "@/quality-cues.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import { landmarksUsable } from "@/tracking/guard.mjs";
import { armWatch, observeReading, tickWatch } from "@/tracking/watchdog.mjs";
import { CameraProblem, type CameraFailure } from "./camera-problem";
import { useSilenceWatch } from "./silence-watch";
import { FacePortrait } from "./cup-scene";
import { FaceGuide } from "./face-guide";
import { useFocusHeading } from "./focus-heading";
import { SignalMeter, Wordmark, buttonClass } from "./screen";
import { fitCanvas } from "./fit-canvas";

const USED = new Set<number>(USED_LANDMARKS);
const MARKS = meterMarks();
const REUSED_NOTE = "Using your calibration from earlier in this session.";
const ETHIOPIC_FONT =
  '"Noto Sans Ethiopic", "Ebrima", "Nyala", "Abyssinica SIL", "Kefa", sans-serif';
const RECORD_LIMIT_MS = 120_000;
type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;

type Point = { x: number; y: number } | null;
type Mode = "idle" | "calibrate" | "live" | "retry";
type Linger = { sentence: string; untilMs: number };
type Meters = { up: number; lowered: number; shake: number; nod: number };
type Deck = "ASL" | "EthSL";
type RecentLine = { text: string; amharic: string; gloss: string; label: string; atMs: number };

type VideoFrame = {
  tMs: number;
  points?: Point[];
  stable?: boolean;
  reset?: boolean;
  talking?: boolean;
};

export function LiveMirrorScreen({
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
  const frameSizeRef = useRef({ width: 640, height: 480 });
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
  const [showNumbers, setShowNumbers] = useState(false);
  const [note, setNote] = useState("");
  const [blockText, setBlockText] = useState("");
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const [reused, setReused] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordMs, setRecordMs] = useState(0);
  const calibrationRef = useRef(calibration);
  const recordingRef = useRef(false);
  const framesRef = useRef<ReturnType<typeof compactFrame>[]>([]);
  const recordOriginRef = useRef<number | null>(null);
  const recordShownRef = useRef(-1);
  const savingRef = useRef(false);
  const liveStartRef = useRef<number | null>(null);
  const recentRef = useRef<RecentLine[]>([]);
  const [recent, setRecent] = useState<RecentLine[]>([]);
  const [language, setLanguage] = useState<Deck>("ASL");
  const [cue, setCue] = useState("");
  const [calLine, setCalLine] = useState("");
  const [amharic, setAmharic] = useState("");
  const [gloss, setGloss] = useState("");
  const headingRef = useFocusHeading();
  const desktop = Boolean(window.kindib?.isDesktop);
  const showDotsRef = useRef(showDots);
  const showNumbersRef = useRef(showNumbers);
  const languageRef = useRef<Deck>("ASL");
  showDotsRef.current = showDots;
  showNumbersRef.current = showNumbers;
  languageRef.current = language;

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  useEffect(() => {
    recentRef.current = [];
    liveStartRef.current = null;
    setRecent([]);
  }, [cameraId]);

  function clearMirror() {
    engineRef.current = createFaceEngine();
    calStartRef.current = null;
    heldRef.current = null;
    announcedRef.current = null;
    setSentence("");
    setAnnounced("");
    setMeters(null);
    setBlockText("");
    setAmharic("");
    setGloss("");
    setCalLine("");
    recentRef.current = [];
    liveStartRef.current = null;
    setRecent([]);
    watchRef.current = armWatch(performance.now());
    setWatchGen((value) => value + 1);
    qualityRef.current = null;
    blockRef.current = "";
    blockSpokenRef.current = "";
  }

  function clearClip() {
    recordingRef.current = false;
    framesRef.current = [];
    recordOriginRef.current = null;
    recordShownRef.current = -1;
    setRecording(false);
    setRecordMs(0);
  }

  function beginCalibration() {
    clearClip();
    clearMirror();
    modeRef.current = "calibrate";
    setMode("calibrate");
    setPrompt("Neutral face. Look straight ahead and hold still.");
    setLeftMs(CALIBRATION_MS);
    setReused(false);
    setNote("");
  }

  function beginReused() {
    const saved = calibrationRef.current;
    if (!saved) return false;
    clearMirror();
    if (!engineRef.current.loadProfile(saved).ok) return false;
    modeRef.current = "live";
    setMode("live");
    setPrompt("");
    setReused(true);
    setNote("");
    headingRef.current?.focus({ preventScroll: true });
    return true;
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
      const say = trackingLiveLine(blockSpokenRef.current, true, stepped.reason);
      if (say.speak) {
        blockSpokenRef.current = say.text;
        setAnnounced(say.text);
      }
      return;
    }
    let recovered = false;
    if (blockRef.current) {
      blockRef.current = "";
      setBlockText("");
      const say = trackingLiveLine(blockSpokenRef.current, false, "");
      blockSpokenRef.current = say.text;
      if (say.speak) {
        setAnnounced(FACE_FOUND);
        recovered = true;
      }
    }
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
        setAmharic("");
        setGloss("");
        setReused(false);
        return;
      }
      const profile = engineRef.current.getProfile();
      if (profile) onCalibration(profile);
      modeRef.current = "live";
      setMode("live");
      setReused(false);
      setCalLine(calibrationSummary(profile));
      setNote("");
      setPrompt("");
      headingRef.current?.focus({ preventScroll: true });
      return;
    }
    if (recordingRef.current && typeof frame.tMs === "number" && Number.isFinite(frame.tMs)) {
      if (recordOriginRef.current == null) recordOriginRef.current = frame.tMs;
      const clipMs = Math.max(0, frame.tMs - recordOriginRef.current);
      if (clipMs > RECORD_LIMIT_MS) {
        void stopAndSave();
      } else {
        framesRef.current.push(compactFrame(clipMs, Array.isArray(frame.points) ? frame.points : []));
        const shown = Math.floor(clipMs / 1000);
        if (shown !== recordShownRef.current) {
          recordShownRef.current = shown;
          setRecordMs(clipMs);
        }
        if (clipMs >= RECORD_LIMIT_MS) void stopAndSave();
      }
    }
    if (liveStartRef.current == null && Number.isFinite(frame.tMs)) liveStartRef.current = frame.tMs;
    const output = engineRef.current.push(sample);
    const spoken = sentenceFor(output.state, frame.tMs, heldRef.current, languageRef.current);
    heldRef.current = spoken.held;
    setSentence(spoken.text);
    setAmharic(spoken.amharic);
    setGloss(spoken.gloss);
    setMeters(output.meters);
    if (spoken.sentence) {
      const origin = liveStartRef.current ?? frame.tMs;
      const nextRecent = pushRecentSentence(
        recentRef.current,
        { text: spoken.text, amharic: spoken.amharic, gloss: spoken.gloss },
        frame.tMs - origin,
      );
      if (nextRecent !== recentRef.current) {
        recentRef.current = nextRecent;
        setRecent(nextRecent);
      }
    }
    const next = announceLine(announcedRef.current, spoken.text, frame.tMs);
    if (next.speak && !recovered) {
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
      recordingRef.current = false;
      framesRef.current = [];
      recordOriginRef.current = null;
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
      fitCanvas(canvas, video);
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
      ctx.font = "12px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      const points = pointsRef.current;
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
        const colors = readCanvasColors(canvas);
        const used = USED.has(index);
        const x = width - (point.x * width) / frameSizeRef.current.width;
        const y = (point.y * height) / frameSizeRef.current.height;
        ctx.beginPath();
        ctx.fillStyle = used ? colors.accent : colors.muted;
        ctx.arc(x, y, used ? 3.5 : 1.5, 0, Math.PI * 2);
        ctx.fill();
        if (showNumbersRef.current && used) {
          ctx.fillStyle = colors.ink;
          ctx.fillText(String(index), x + 5, y - 4);
        }
      }
    };
    frameId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frameId);
  }, [running]);

  async function leave() {
    recordingRef.current = false;
    framesRef.current = [];
    recordOriginRef.current = null;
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
      if (forceNew) {
        calibrationRef.current = null;
        onCalibration(null);
      }
      if (forceNew || !beginReused()) beginCalibration();
      const session = createFaceSession({
        onStream: attachStream,
        onFrame(frame) {
          if (!runningRef.current) return;
          setTalking(frame.talking === true);
          const points = Array.isArray(frame.points) ? frame.points : [];
          pointsRef.current = points;
          frameSizeRef.current = { width: frame.width || 640, height: frame.height || 480 };
          applyRef.current(
            performance.now(),
            { usable: landmarksUsable(points, frame.reset), code: qualityRef.current },
            frame,
          );
        },
        onQuality(code) {
          qualityRef.current = code;
          const key = cueFromValidation(code, "");
          setCue(key ? cueLabel(key) : "");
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
    } finally {
      setBusy(false);
    }
  }

  function chooseLanguage(next: Deck) {
    languageRef.current = next;
    heldRef.current = null;
    setLanguage(next);
  }

  function recalibrate() {
    if (!runningRef.current) {
      void start(true);
      return;
    }
    calibrationRef.current = null;
    onCalibration(null);
    beginCalibration();
  }

  function startRecording() {
    if (!runningRef.current || modeRef.current !== "live" || recordingRef.current) return;
    framesRef.current = [];
    recordOriginRef.current = null;
    recordShownRef.current = -1;
    recordingRef.current = true;
    setRecording(true);
    setRecordMs(0);
    setNote("");
  }

  async function stopAndSave() {
    if (savingRef.current) return;
    savingRef.current = true;
    const frames = framesRef.current.slice();
    clearClip();
    try {
      if (frames.length === 0) {
        setNote("No face points were recorded.");
        return;
      }
      const body = buildRecordedSample({
        frames,
        profile: engineRef.current.getProfile(),
      });
      if (window.kindib?.saveResult) {
        const saved = await window.kindib.saveResult(body);
        if (saved?.ok && saved.path) {
          setNote(`Saved. ${saved.path}`);
          return;
        }
        setNote(saved?.message === "cancelled" ? "Not saved." : "The sample was not saved.");
        return;
      }
      const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "kindib-recorded-sample.json";
      link.click();
      URL.revokeObjectURL(url);
      setNote("Saved kindib-recorded-sample.json on this computer.");
    } catch {
      setNote("The sample was not saved.");
    } finally {
      savingRef.current = false;
    }
  }

  const headline = blockText
    ? blockText
    : mode === "live"
      ? sentence || LOOKING_TEXT
      : mode === "retry"
        ? LOOKING_TEXT
        : prompt;
  const why = mode === "live" && language === "ASL" && sentence ? whyForSentence(sentence) : "";
  const secondsLeft = Math.max(0, Math.ceil(leftMs / 1000));
  const showAmharic = mode === "live" && !blockText && Boolean(amharic);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1280px] flex-col overflow-y-auto px-4 py-2 lg:h-dvh lg:max-h-[100dvh] lg:overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-line-subtle pb-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-xl text-ink">
            Live mirror
          </h1>
          <div className="flex gap-1" role="group" aria-label="Sentence language">
            {(["ASL", "EthSL"] as const).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={language === name}
                className={language === name ? buttonClass("primary") : buttonClass("secondary")}
                onClick={() => chooseLanguage(name)}
              >
                {name}
              </button>
            ))}
          </div>
          {language === "EthSL" ? <p className="text-xs font-semibold text-accent">{DRAFT_BADGE}</p> : null}
        </div>
        <div className="flex flex-wrap gap-x-2 gap-y-1">
          {failure ? null : running ? (
            <p
              role="status"
              className="inline-flex items-center gap-2 rounded-lg border border-accent bg-raised px-4 py-2 text-sm font-medium text-ink"
            >
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              Camera on
            </p>
          ) : (
            <button type="button" className={buttonClass("primary")} onClick={() => void start()} disabled={busy}>
              Start
            </button>
          )}
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={recalibrate}
            disabled={busy}
          >
            Recalibrate
          </button>
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={() => {
              if (recordingRef.current) void stopAndSave();
              else startRecording();
            }}
            disabled={busy || (!recording && !(running && mode === "live"))}
          >
            {recording ? "Stop & save sample" : "Record sample"}
          </button>
          {mode === "retry" ? (
            <button type="button" className={buttonClass("primary")} onClick={recalibrate}>
              Try again
            </button>
          ) : null}
          <button type="button" className={buttonClass("secondary")} onClick={() => void leave()}>
            Home
          </button>
        </div>
      </header>
      <p className="mt-1 text-sm leading-snug text-muted lg:mt-2">
        The face changes the sentence. This does not judge hands, emotion, or health.
      </p>
      {!running && !failure ? (
        <div className="mt-4">
          <FaceGuide title="One line, five faces" note="Press Start, copy a face, and watch the sentence change." />
        </div>
      ) : null}
      <div className={running || failure ? "mt-2 grid grid-cols-1 items-start gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(340px,460px)] lg:overflow-hidden" : "hidden"}>
        <div className="rounded-xl border border-line-subtle bg-panel p-4 lg:min-h-0 lg:overflow-y-auto">
          {showAmharic ? (
            <p className="text-balance text-3xl font-semibold leading-tight text-ink lg:text-[2.25rem]">
              <span lang="am" style={{ fontFamily: ETHIOPIC_FONT }}>
                {amharic}
              </span>
              {gloss ? <span>{` ${gloss}`}</span> : null}
            </p>
          ) : (
            <p className="text-balance text-3xl font-semibold leading-tight text-ink lg:text-[2.25rem]">{headline}</p>
          )}
          {why ? <p className="mt-1 text-sm text-muted">{why}</p> : null}
          {mode === "calibrate" && running ? (
            <div className="mt-3 flex items-center gap-4">
              <FacePortrait face={poseForPrompt(headline)} className="face-portrait-small" />
              <p className="text-lg text-accent">Copy your guest. {secondsLeft} seconds left</p>
            </div>
          ) : null}
          {mode === "retry" ? <p className="mt-2 text-lg text-accent">{note}</p> : null}
          {mode === "live" && !reused && calLine ? <p className="mt-2 text-sm text-muted">{calLine}</p> : null}
          {mode === "live" && reused ? <p className="mt-2 text-sm text-muted">{REUSED_NOTE}</p> : null}
          {recent.length > 0 ? (
            <section className="mt-2" aria-label="Recent sentences">
              <h2 className="text-sm font-semibold text-ink">Recent sentences</h2>
              <ul className="mt-1 grid gap-0.5 text-sm leading-5 text-muted">
                {recent.map((item) => (
                  <li key={`${item.atMs}-${item.text}`} className="truncate">
                    <span>{item.label}</span>{" "}
                    {item.amharic ? (
                      <>
                        <span lang="am" style={{ fontFamily: ETHIOPIC_FONT }}>
                          {item.amharic}
                        </span>
                        {item.gloss ? <span>{` ${item.gloss}`}</span> : null}
                      </>
                    ) : (
                      item.text
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <p className="sr-only" aria-live="polite">
            {announced}
          </p>
          {mode === "live" && meters ? (
            <div className="mt-3 grid gap-2">
              <SignalMeter label="Brows up" value={meters.up} mark={MARKS.up} />
              <SignalMeter label="Brows lowered" value={meters.lowered} mark={MARKS.lowered} />
              <SignalMeter label="Head shake" value={meters.shake} mark={MARKS.shake} />
              <SignalMeter label="Nod" value={meters.nod} mark={MARKS.nod} />
              <p className="text-xs text-muted">The diamond is your mark.</p>
            </div>
          ) : null}
          {talking && hintOn ? (
            <p className="mt-2 text-sm text-accent">Voice off: try it with your face only.</p>
          ) : null}
          <button
            type="button"
            className="mt-2 inline-flex min-h-6 items-center text-sm text-muted underline"
            onClick={() => setHintOn((value) => !value)}
          >
            {hintOn ? "Turn the voice hint off" : "Turn the voice hint on"}
          </button>
        </div>
        <div className="min-h-0 min-w-0">
          <div
            className={`relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-line-subtle bg-raised ${failure ? "lg:max-h-60" : ""}`}
          >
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
                className="absolute inset-0 h-full w-full object-contain"
                aria-label={
                  showDots
                    ? showNumbers
                      ? "Mirrored camera preview with face dots and landmark numbers. Not a saved photo."
                      : "Mirrored camera preview with face dots. Not a saved photo."
                    : "Mirrored camera preview. Not a saved photo."
                }
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" className={buttonClass("secondary")} onClick={() => setShowDots((value) => !value)}>
                {showDots ? "Hide dots" : "Show dots"}
              </button>
              <button
                type="button"
                className={buttonClass("secondary")}
                onClick={() => setShowNumbers((value) => !value)}
                disabled={!showDots}
                aria-label={
                  showDots
                    ? showNumbers
                      ? "Hide numbers"
                      : "Show numbers"
                    : "Show numbers. Turn the dots on first."
                }
              >
                {showNumbers && showDots ? "Hide numbers" : "Show numbers"}
              </button>
              {(mode === "calibrate" || mode === "live") && cue ? (
                <p className="rounded-md border border-line-subtle bg-raised px-2 py-1 text-sm text-accent" role="status">
                  {cue}
                </p>
              ) : null}
            </div>
        </div>
      </div>
      {failure ? (
        <CameraProblem failure={failure} onRestart={() => void start()} onHome={() => void leave()} />
      ) : null}
      {recording ? (
        <p className="mt-1 text-xs text-muted">
          Recording points only ({Math.floor(recordMs / 1000)} s). No video.
        </p>
      ) : null}
      {note && mode === "live" ? <p className="mt-1 text-xs text-muted">{note}</p> : null}
      <p className="mt-1 text-xs text-muted">Esc goes home and turns the camera off.</p>
    </main>
  );
}
