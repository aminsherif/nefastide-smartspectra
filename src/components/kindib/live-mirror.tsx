import { useEffect, useRef, useState } from "react";
import { USED_LANDMARKS } from "@/camera/brow-test.mjs";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { readStartKey } from "@/camera/start-key.mjs";
import { kindibWords } from "@/cups/flow.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { readCanvasColors } from "@/design/themes.mjs";
import { FACE_FOUND, trackingLiveLine } from "@/design/a11y.mjs";
import { buildRecordedSample, compactFrame } from "@/judge/sample.mjs";
import { ETHSL_NEUTRAL, GRAMMAR_CONTRAST, LOOKING_TEXT, announceLine, calibrationCue, calibrationSummary, grammarSignalForSentence, meterMarks, mirrorAfterCalibration, sentenceFor, poseForPrompt, spokenSentence } from "@/mirror/sentence.mjs";
import { createRecentSentences } from "@/mirror/history.mjs";
import { cardsFor } from "@/practice/cards.mjs";
import { coffeePair, facePair } from "@/practice/pairs.mjs";
import { cueFromValidation, cueLabel } from "@/quality-cues.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import { landmarksUsable } from "@/tracking/guard.mjs";
import { armWatch, observeReading, tickWatch } from "@/tracking/watchdog.mjs";
import { CameraProblem, type CameraFailure } from "./camera-problem";
import { AwayNotice } from "./away-notice";
import { useSilenceWatch } from "./silence-watch";
import { useSlow } from "./use-slow";
import { useAway } from "./use-away";
import { FacePortrait } from "./cup-scene";
import { FaceGuide } from "./face-guide";
import { DraftMark, FacePair } from "./face-pair";
import type { FaceSaid } from "@/cups/story.mjs";
import { focusTitle, useFocusHeading } from "./focus-heading";
import { NextButton } from "./next-button";
import { readLargePicture } from "./prefs";
import { SignalMeter, StatusLine, Wordmark, buttonClass } from "./screen";
import { useCalm } from "./use-calm";
import { PREVIEW_GAP_MS, fitCanvas } from "./fit-canvas";
import { useScreenOpen } from "./use-screen-open";

const USED = new Set<number>(USED_LANDMARKS);
const MARKS = meterMarks();
const REUSED_NOTE = "Using your calibration from earlier in this session.";
const AWAY_WORDS = kindibWords("The mirror goes on when your face is back.");
const ETHIOPIC_FONT =
  '"Noto Sans Ethiopic", "Ebrima", "Nyala", "Abyssinica SIL", "Kefa", sans-serif';
/** The mirror's own five lines, one for each face. */
const LINES = Object.fromEntries(GRAMMAR_CONTRAST.map((row) => [row.signal, row.sentence])) as Record<FaceSaid, string>;

const RECORD_LIMIT_MS = 120_000;
type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;

type Point = { x: number; y: number } | null;
type Mode = "idle" | "calibrate" | "live" | "retry";
type Linger = { sentence: string; untilMs: number };
type Meters = { up: number; lowered: number; shake: number; nod: number };
type Deck = "ASL" | "EthSL";
type RecentLine = { text: string; amharic: string; gloss: string; label: string; atMs: number; draft: boolean };

type VideoFrame = {
  tMs: number;
  points?: Point[];
  stable?: boolean;
  reset?: boolean;
  talking?: boolean;
};

const CLEARED_NOTE = "Recent sentences cleared.";

export function LiveMirrorScreen({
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
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const isOpen = useScreenOpen();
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
  const missing = useAway(AWAY_WORDS, videoRef);
  const [reused, setReused] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordMs, setRecordMs] = useState(0);
  const calibrationRef = useRef(calibration);
  const recordingRef = useRef(false);
  const framesRef = useRef<ReturnType<typeof compactFrame>[]>([]);
  const recordOriginRef = useRef<number | null>(null);
  const recordShownRef = useRef(-1);
  const savingRef = useRef(false);
  const [recentLines] = useState(createRecentSentences);
  const [recent, setRecent] = useState<RecentLine[]>([]);
  const [language, setLanguage] = useState<Deck>("ASL");
  const [cue, setCue] = useState("");
  const calmCue = useCalm(cue, 1500);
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
    recentLines.clear();
    setRecent([]);
  }, [cameraId, recentLines]);

  function clearRecent() {
    recentLines.clear();
    setRecent([]);
  }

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
    focusTitle(headingRef.current);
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
    const wasAway = missing.isAway();
    if (modeRef.current === "calibrate" || modeRef.current === "live") missing.step(stepped, wallMs);
    // Until the first reading there is no face to lose.
    if (stepped.status === "blocked" && !missing.heard()) return;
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
    // The face was away for most of the calibration, so it starts again.
    if (wasAway && modeRef.current === "calibrate") {
      beginCalibration();
      return;
    }
    if (modeRef.current === "retry" || modeRef.current === "idle") return;
    const sample = {
      tMs: frame.tMs,
      points: Array.isArray(frame.points) ? frame.points : [],
      stable: frame.stable === true,
      reset: frame.reset === true,
    };
    if (modeRef.current === "calibrate") {
      // Only a reading with a face can start, fill, or end the calibration.
      if (!landmarksUsable(sample.points, sample.reset)) return;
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
      focusTitle(headingRef.current);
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
    recentLines.frame(frame.tMs);
    const output = engineRef.current.push(sample);
    const spoken = sentenceFor(output.state, frame.tMs, heldRef.current, languageRef.current);
    heldRef.current = spoken.held;
    setSentence(spoken.text);
    setAmharic(spoken.amharic);
    setGloss(spoken.gloss);
    setMeters(output.meters);
    if (spoken.sentence) {
      const line = { text: spoken.text, amharic: spoken.amharic, gloss: spoken.gloss, draft: spoken.draft };
      if (recentLines.push(line)) {
        setRecent(recentLines.list());
        // So the next Clear is a change, and is heard again.
        setNote((now) => (now === CLEARED_NOTE ? "" : now));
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
  const slowLine = useSlow(running, sessionRef);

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
      if (time - last < PREVIEW_GAP_MS) return;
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
      const colors = readCanvasColors(canvas);
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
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

  async function leave(next = onBack) {
    recordingRef.current = false;
    framesRef.current = [];
    recordOriginRef.current = null;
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
      // The sentences so far stay, and their clock waits for the camera.
      recentLines.restart();
      if (forceNew || !beginReused()) beginCalibration();
      const session = createFaceSession({
        talking: true,
        onStream: attachStream,
        onFrame(frame) {
          if (!runningRef.current) return;
          setTalking(frame.talking === true);
          missing.reading(performance.now());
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
          // An answer without a face is an answer too.
          if (runningRef.current) missing.reading(performance.now());
          const key = cueFromValidation(code, "");
          setCue(key ? cueLabel(key) : "");
        },
        onError(info) {
          missing.clear();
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
        largePicture: readLargePicture(),
        adultConfirmed: true,
        cameraConsent: true,
      });
      if (!opened.ok) {
        // The error, or leaving the screen, has already been shown.
        return;
      }
      watchRef.current = armWatch(performance.now());
      setWatchGen((value) => value + 1);
      missing.open(performance.now());
      runningRef.current = true;
      setRunning(true);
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
    } finally {
      setBusy(false);
    }
  }

  function chooseLanguage(next: Deck) {
    languageRef.current = next;
    heldRef.current = null;
    // The old line belongs to the other language. The next frame brings the new one.
    setSentence("");
    setAmharic("");
    setGloss("");
    setLanguage(next);
  }

  function recalibrate() {
    if (!runningRef.current) {
      void start(true);
      return;
    }
    calibrationRef.current = null;
    onCalibration(null);
    recentLines.restart();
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

  const away = running ? missing.away : null;
  const headline = blockText
    ? blockText
    : mode === "live"
      ? sentence || LOOKING_TEXT
      : mode === "retry"
        ? LOOKING_TEXT
        : prompt;
  const secondsLeft = Math.max(0, Math.ceil(leftMs / 1000));
  const showAmharic = mode === "live" && !blockText && Boolean(amharic);
  const seen = blockText || mode !== "live" ? "" : grammarSignalForSentence(sentence);
  // With a neutral face, the other side keeps the last face that changed the line.
  const lastFace = recent.map((item) => grammarSignalForSentence(item.text)).find((name) => name && name !== "neutral");
  const pairFace = (seen && seen !== "neutral" ? seen : (lastFace ?? "up")) as FaceSaid;
  const draftCard = language === "EthSL" && amharic ? cardsFor("EthSL").find((item) => item.prompt === amharic) : undefined;
  const announcedDraft = cardsFor("EthSL").find((item) => announced === `${item.prompt} ${item.meaning}`);
  const calibrating = mode === "calibrate" && running && !away;

  return (
    <main className="cup-page">
      <header className="cup-bar">
        <div className="flex min-w-0 items-center gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl text-ink">
            Live mirror
          </h1>
        </div>
        <div className="action-row">
          {running ? (
            <p
              role="status"
              className="inline-flex items-center gap-2 border-b-2 border-accent bg-raised px-3 py-2 text-sm font-semibold text-ink"
            >
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              Camera on
            </p>
          ) : null}
          <button type="button" className={buttonClass("secondary")} onClick={() => void leave()}>
            Home
          </button>
        </div>
      </header>
      <p className="sr-only" aria-live="polite">
        {announcedDraft ? (
          <>
            Draft. <span lang="am">{announcedDraft.prompt}</span> {announcedDraft.meaning}
          </>
        ) : (
          spokenSentence(announced)
        )}
      </p>
      <p className="sr-only" aria-live="polite">
        {busy && !running ? "Opening the camera." : calibrating ? prompt : mode === "retry" && running ? note : ""}
      </p>
      {!running && !failure ? (
        <div className="mt-2.5">
          <FaceGuide title="One idea, five faces" note="Press Start, copy a face, and watch the sentence change." lines={LINES} />
        </div>
      ) : null}
      <CameraProblem failure={failure} onRestart={() => void start()} onSettings={() => void leave(onSettings)} />
      <div className={running ? "practice-grid" : "hidden"}>
        <div className="min-w-0">
          {running ? (
            <div className="flex" role="group" aria-label="Sentence language">
              {(["ASL", "EthSL"] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={language === name}
                  className="deck-choice"
                  onClick={() => chooseLanguage(name)}
                >
                  {name}
                  <span className="sr-only">{name === "EthSL" ? ", Ethiopian Sign Language" : ", American Sign Language"}</span>
                </button>
              ))}
            </div>
          ) : null}
          <AwayNotice away={away} onRestart={() => void start()} />
          {running && !calibrating && !away ? (
            <>
              <p className="round-prompt mt-4">
                {showAmharic ? (
                  <span lang="am" style={{ fontFamily: ETHIOPIC_FONT }}>
                    {amharic}
                  </span>
                ) : (
                  headline
                )}
              </p>
              {showAmharic && gloss ? <p className="mt-1 text-lg text-ink">{gloss}</p> : null}
              {language === "EthSL" ? <DraftMark /> : null}
            </>
          ) : null}
          {calibrating ? (
            <div className="mt-4 flex items-center gap-4">
              <FacePortrait face={poseForPrompt(prompt)} className="face-portrait-small" />
              <div>
                <p className="cup-quote">{blockText || prompt}</p>
                <p className="mt-2 text-lg font-semibold text-ink">{secondsLeft} seconds left</p>
              </div>
            </div>
          ) : null}
          {mode === "retry" && running ? <p className="mt-2 text-lg font-semibold text-ink">{note}</p> : null}
          {mode === "live" && running && !away && language === "ASL" ? (
            <FacePair pair={coffeePair(pairFace)} mark={seen ? (seen as FaceSaid) : null} markText="Your face now" />
          ) : null}
          {mode === "live" && running && language === "EthSL" && !blockText ? (
            <FacePair
              pair={
                draftCard
                  ? { ...facePair(draftCard), sides: [{ face: draftCard.signal, line: "", meaning: "" }] }
                  : { sides: [{ face: "neutral", line: "", meaning: "" }], sameSigns: false, change: "" }
              }
              mark={sentence && !blockText ? (draftCard?.signal ?? (sentence === ETHSL_NEUTRAL ? "neutral" : null)) : null}
              markText="Your face now"
            />
          ) : null}
          {mode === "live" && meters && running && !away ? (
            <div className="meter-grid">
              <SignalMeter label="Brows up" value={meters.up} mark={MARKS.up} />
              <SignalMeter label="Brows lowered" value={meters.lowered} mark={MARKS.lowered} />
              <SignalMeter label="Head shake" value={meters.shake} mark={MARKS.shake} />
              <SignalMeter label="Nod" value={meters.nod} mark={MARKS.nod} />
              <p className="text-sm text-muted">The diamond is your mark.</p>
            </div>
          ) : null}
        </div>
        <div className="min-w-0">
          <div className="relative">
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
              aria-label={
                showDots
                  ? showNumbers
                    ? "Mirrored camera preview with face dots and landmark numbers. Not a saved photo."
                    : "Mirrored camera preview with face dots. Not a saved photo."
                  : "Mirrored camera preview. Not a saved photo."
              }
            />
          </div>
          <div className="mt-2 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1">
            <button type="button" className="text-link" onClick={() => setShowDots((value) => !value)}>
              {showDots ? "Hide dots" : "Show dots"}
            </button>
            {showDots ? (
              <button type="button" className="text-link" onClick={() => setShowNumbers((value) => !value)}>
                {showNumbers ? "Hide numbers" : "Show numbers"}
              </button>
            ) : null}
            <button type="button" className="text-link" onClick={() => setHintOn((value) => !value)}>
              {hintOn ? "Turn the voice hint off" : "Turn the voice hint on"}
            </button>
          </div>
          <p className="text-sm font-semibold text-ink" role="status">
            {(mode === "calibrate" || mode === "live") && !away ? calmCue : ""}
          </p>
          {talking && hintOn ? (
            <p className="mt-1 text-sm font-semibold text-ink">Voice off: try it with your face only.</p>
          ) : null}
          {recent.length > 0 ? (
            <section className="mt-3" aria-label="Recent sentences">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-base text-ink">Recent sentences</h2>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    clearRecent();
                    setNote(CLEARED_NOTE);
                    // This button goes away with the list, so the focus waits on the title.
                    focusTitle(headingRef.current);
                  }}
                >
                  Clear
                </button>
              </div>
              <ul className="mt-1 grid gap-1 text-sm leading-snug text-muted">
                {recent.map((item) => (
                  <li key={`${item.atMs}-${item.text}`}>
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
                    {item.draft ? <DraftMark className="ml-2" /> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
      <div className="action-row mt-4">
        {!running && !failure ? (
          <button type="button" className={buttonClass("primary")} onClick={() => void start()} disabled={busy}>
            Start
          </button>
        ) : null}
        {mode === "retry" && running ? (
          <NextButton onClick={recalibrate}>Try again</NextButton>
        ) : null}
        {running && mode === "live" ? (
          <>
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={() => {
                if (recordingRef.current) void stopAndSave();
                else startRecording();
              }}
              disabled={busy}
            >
              {recording ? "Stop & save sample" : "Record sample"}
            </button>
            <button type="button" className={buttonClass("secondary")} onClick={recalibrate} disabled={busy || away !== null}>
              Recalibrate
            </button>
          </>
        ) : null}
      </div>
      {recording ? (
        <p className="mt-2 text-sm text-ink">Recording points only ({Math.floor(recordMs / 1000)} s). No video. Judge mode will label it Recorded.</p>
      ) : null}
      <StatusLine text={running && !away ? slowLine : ""} />
      <StatusLine text={mode === "live" || !running ? note : ""} />
      {mode === "live" && running && (reused || calLine) ? (
        <p className="mt-2 text-sm text-muted">{reused ? REUSED_NOTE : calLine}</p>
      ) : null}
      <p className="mt-6 max-w-4xl text-sm leading-snug text-muted">
        The face changes the sentence. This does not judge hands, emotion, or health. Esc goes home and turns the camera off.
      </p>
    </main>
  );
}
