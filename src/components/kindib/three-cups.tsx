import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { FACE_NAME, currentCup, faceSaid, guestMood, liveMood, nextCup, speak, startStory, type FaceSaid, type Reaction } from "@/cups/story.mjs";
import { RUN_REPORT_FORMAT, createFrameMeter, type ErrorLog, type LineLog } from "@/cups/run-report.mjs";
import { clothSource, weavePanel, type Panel, type Reading } from "@/cups/weave.mjs";
import { FACE_FOUND, trackingLiveLine } from "@/design/a11y.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { calibrationCue, meterMarks, mirrorAfterCalibration } from "@/mirror/sentence.mjs";
import { SIGN_MS, roundCue } from "@/practice/round.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import { freshCardScore, landmarksUsable, roundElapsed, startRoundClock } from "@/tracking/guard.mjs";
import { applyRoundTracking, armWatch, nextRoundClock, observeReading, tickWatch } from "@/tracking/watchdog.mjs";
import { CameraProblem, type CameraFailure } from "./camera-problem";
import { CupEnding, CupHeading, CupNote, CupScene, FaceIcon, GuestReply, SameSigns } from "./cup-scene";
import { fitCanvas } from "./fit-canvas";
import { CeremonyRecord } from "./cloth";
import { useFocusHeading } from "./focus-heading";
import { SoundCaption, SoundSwitch } from "./sound-switch";
import { useTableSound } from "./use-table-sound";
import { NextButton } from "./next-button";
import { Wordmark, buttonClass } from "./screen";
import { useSilenceWatch } from "./silence-watch";
import { TableMeter } from "./table-meter";

type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;
type Mode = "idle" | "calibrate" | "retry" | "ready" | "count" | "sign" | "reply" | "over";
type Meters = { up: number; lowered: number; shake: number; nod: number };
type LineEvent = { name: string; phase: string; startMs: number; endMs: number | null };

const MARKS = meterMarks();
const NO_METERS: Meters = { up: 0, lowered: 0, shake: 0, nod: 0 };
const NO_CLOTH: Panel[] = [[], [], []];
/** With no usable face for this long, the rail on the table rests. */
const REST_MS = 500;
const FIRST_PROMPT = "Neutral face. Look straight ahead and hold still.";

export function ThreeCupsScreen({
  cameraId,
  draftKey,
  adultConfirmed,
  cameraConsent,
  onBack,
  onPreview,
  calibration,
  onCalibration,
}: {
  cameraId: string;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  onBack: () => void;
  onPreview: () => void;
  calibration: SavedProfile;
  onCalibration: (profile: SavedProfile) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const unbindRef = useRef<(() => void) | null>(null);
  const engineRef = useRef(createFaceEngine());
  const modeRef = useRef<Mode>("idle");
  const runningRef = useRef(false);
  const calStartRef = useRef<number | null>(null);
  const originRef = useRef<number | null>(null);
  const eventsRef = useRef<LineEvent[]>([]);
  const framesRef = useRef(0);
  const watchRef = useRef(armWatch(0));
  const scoreRef = useRef(freshCardScore());
  const clockRef = useRef(startRoundClock(0));
  const blockRef = useRef("");
  const spokenRef = useRef("");
  const qualityRef = useRef<unknown>(null);
  const calibrationRef = useRef(calibration);
  const storyRef = useRef(startStory());
  const readingsRef = useRef<Reading[]>([]);
  const linesRef = useRef<LineLog[]>([]);
  const errorsRef = useRef<ErrorLog[]>([]);
  const meterRef = useRef(createFrameMeter());
  const cameraRef = useRef<unknown>(null);
  const openRef = useRef(true);
  const [savedLine, setSavedLine] = useState("");
  const [cloth, setCloth] = useState(NO_CLOTH);
  const { play, caption, soundOn, toggle } = useTableSound();
  const [shows, setShows] = useState<FaceSaid | null>(null);
  const [pose, setPose] = useState<FaceSaid>("neutral");
  const headingRef = useFocusHeading();
  const [story, setStory] = useState(storyRef.current);
  const [mode, setMode] = useState<Mode>("idle");
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [watchGen, setWatchGen] = useState(0);
  const [prompt, setPrompt] = useState(FIRST_PROMPT);
  const [leftMs, setLeftMs] = useState(CALIBRATION_MS);
  const [cueText, setCueText] = useState("3");
  const [note, setNote] = useState("");
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const [blockText, setBlockText] = useState("");
  const [spoken, setSpoken] = useState("");
  const [meters, setMeters] = useState<Meters>(NO_METERS);
  const [seenNow, setSeenNow] = useState<FaceSaid>("neutral");
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [unseen, setUnseen] = useState("");
  const seenAtRef = useRef(-Infinity);
  const [faceHere, setFaceHere] = useState(false);
  const desktop = Boolean(window.kindib?.isDesktop);

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  function setPhase(next: Mode) {
    modeRef.current = next;
    setMode(next);
  }

  function keepStory(next: typeof story) {
    storyRef.current = next;
    setStory(next);
  }

  function clearReply() {
    setReaction(null);
    setUnseen("");
    setMeters(NO_METERS);
    setSeenNow("neutral");
  }

  function clearBlockNow() {
    blockRef.current = "";
    setBlockText("");
  }

  function resetCalibration() {
    engineRef.current = createFaceEngine();
    calStartRef.current = null;
    clearReply();
    clearBlockNow();
    setNote("");
    setPrompt(FIRST_PROMPT);
    setLeftMs(CALIBRATION_MS);
    setPhase("calibrate");
  }

  function reuseCalibration() {
    const saved = calibrationRef.current;
    if (!saved) return false;
    engineRef.current = createFaceEngine();
    if (!engineRef.current.loadProfile(saved).ok) return false;
    clearReply();
    clearBlockNow();
    setNote("");
    setPhase(storyRef.current.over ? "over" : "ready");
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

  /** Weave what has been read so far into the panel for this cup. */
  function weave() {
    const at = storyRef.current.index;
    const panel = weavePanel(readingsRef.current, SIGN_MS - 100);
    setCloth((now) => (now[at].length === panel.length ? now : now.map((old, index) => (index === at ? panel : old))));
  }

  function beginLine() {
    readingsRef.current = [];
    setShows(null);
    weave();
    eventsRef.current = [];
    framesRef.current = 0;
    originRef.current = null;
    scoreRef.current = freshCardScore();
    watchRef.current = armWatch(performance.now());
    setWatchGen((value) => value + 1);
    clockRef.current = startRoundClock(performance.now());
    spokenRef.current = "";
    setSpoken("");
    clearBlockNow();
    clearReply();
    setCueText("3");
    setPhase("count");
  }

  function finishLine() {
    if (modeRef.current !== "count" && modeRef.current !== "sign") return;
    const cup = currentCup(storyRef.current);
    const said = faceSaid({
      reads: cup.reads,
      events: eventsRef.current,
      frames: framesRef.current,
      lineMs: SIGN_MS,
      lost: scoreRef.current.notScored,
    });
    linesRef.current.push({
      cup: storyRef.current.index,
      said,
      lost: scoreRef.current.notScored,
      reason: said == null ? scoreRef.current.reason || "There were too few face readings." : "",
      readings: framesRef.current,
    });
    const next = speak(storyRef.current, said);
    keepStory(next.story);
    setReaction(next.reaction);
    if (said != null) play(next.served ? "pour" : "wrong");
    setUnseen(said == null ? scoreRef.current.reason || "There were too few face readings." : "");
    clearBlockNow();
    setPhase("reply");
  }
  const finishRef = useRef(finishLine);
  finishRef.current = finishLine;

  function goOn() {
    setShows(null);
    keepStory(nextCup(storyRef.current));
    clearReply();
    setPhase(storyRef.current.over ? "over" : "ready");
    // At the end the focus rests on the title. On a button, a second Enter would clear the run.
    if (storyRef.current.over) headingRef.current?.focus({ preventScroll: true });
  }

  async function saveReport() {
    const run = {
      source: "camera",
      finished: storyRef.current.over,
      reached: storyRef.current.index,
      soundOn,
      camera: cameraRef.current,
      averageFps: meterRef.current.average(),
      lines: linesRef.current,
      errors: errorsRef.current,
    };
    // The desktop side picks the fields that go into the file, and adds the versions and the time.
    const saved = await window.kindib?.saveResult?.({ format: RUN_REPORT_FORMAT, run }).catch(() => null);
    if (saved?.ok && saved.path) setSavedLine(`Saved: ${saved.path}`);
    else setSavedLine(saved?.message === "cancelled" ? "Not saved." : "The report was not saved.");
  }

  function startOver() {
    linesRef.current = [];
    errorsRef.current = [];
    meterRef.current.clear();
    setSavedLine("");
    keepStory(startStory());
    setCloth(NO_CLOTH);
    clearReply();
    setPhase(runningRef.current ? "ready" : "idle");
  }

  function applyTracking(previous: "ok" | "blocked", stepped: { status?: string; reason?: string }, wallNow: number) {
    const phase = modeRef.current;
    if (phase === "count" || phase === "sign") {
      const effect = applyRoundTracking(phase, scoreRef.current, stepped, previous === "blocked");
      scoreRef.current = effect.score;
      clockRef.current = nextRoundClock(clockRef.current, wallNow, effect.blocked, effect.restartCountdown);
      if (effect.restartCountdown) setCueText("3");
      // A face lost in the middle of a line ends it. The guest did not see the whole line.
      if (effect.score.notScored) {
        finishRef.current();
        return true;
      }
    } else if (phase !== "calibrate" && phase !== "ready") {
      return false;
    }
    if (stepped.status === "blocked") {
      const reason = stepped.reason || "";
      if (blockRef.current !== reason) {
        blockRef.current = reason;
        setBlockText(reason);
        const say = trackingLiveLine(spokenRef.current, true, reason);
        if (say.speak) {
          spokenRef.current = say.text;
          setSpoken(say.text);
        }
      }
      return true;
    }
    if (blockRef.current) {
      clearBlockNow();
      const say = trackingLiveLine(spokenRef.current, false, "");
      spokenRef.current = say.text;
      if (say.speak) setSpoken(FACE_FOUND);
    }
    return false;
  }

  function onFrame(frame: { tMs: number; points?: unknown; stable?: boolean; reset?: boolean }) {
    const wall = performance.now();
    const previous = watchRef.current.status;
    const usable = landmarksUsable(frame.points, frame.reset);
    const result = observeReading(watchRef.current, wall, { usable, code: qualityRef.current });
    watchRef.current = result.watch;
    const blocked = result.stepped ? applyTracking(previous, result.stepped, wall) : false;
    const sample = { tMs: frame.tMs, points: frame.points, stable: frame.stable === true, reset: frame.reset === true };
    if (modeRef.current === "calibrate") {
      if (!sample.reset && calStartRef.current == null) calStartRef.current = sample.tMs;
      if (calStartRef.current == null) return;
      const elapsed = sample.tMs - calStartRef.current;
      const cue = calibrationCue(Math.min(Math.max(elapsed, 0), CALIBRATION_MS));
      if (cue) {
        engineRef.current.calibrate(sample, cue.phase);
        setPrompt(cue.text);
        setPose(cue.phase as FaceSaid);
        setLeftMs(cue.leftMs);
      }
      if (elapsed < CALIBRATION_MS) return;
      const view = mirrorAfterCalibration(engineRef.current.finishCalibration());
      if (!view.calibrated) {
        setNote(view.message);
        setPhase("retry");
        return;
      }
      const profile = engineRef.current.getProfile();
      if (profile) onCalibration(profile);
      setPhase(storyRef.current.over ? "over" : "ready");
      return;
    }
    if (usable) seenAtRef.current = wall;
    setFaceHere(wall - seenAtRef.current < REST_MS);
    if (blocked) return;
    if (modeRef.current === "ready" || modeRef.current === "count" || modeRef.current === "reply") {
      // Between lines the readings only move the rail on the table. Each line starts the engine afresh.
      if (usable) setMeters(engineRef.current.push(sample).meters);
      return;
    }
    if (modeRef.current !== "sign") return;
    if (originRef.current == null) {
      engineRef.current.reset();
      originRef.current = frame.tMs;
    }
    const origin = originRef.current;
    const output = engineRef.current.push(sample);
    if (usable && output.state !== "unknown") {
      framesRef.current += 1;
      setSeenNow(output.state);
      readingsRef.current.push({ tMs: frame.tMs - origin, up: output.meters.up, lowered: output.meters.lowered, face: output.state });
      weave();
    }
    setMeters(output.meters);
    for (const event of output.events) {
      eventsRef.current.push({
        name: event.name,
        phase: event.phase,
        startMs: event.startMs - origin,
        endMs: event.endMs == null ? null : event.endMs - origin,
      });
    }
  }
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useSilenceWatch(running, watchGen, watchRef, (wallNow) => {
    if (!runningRef.current) return;
    if (wallNow - seenAtRef.current >= REST_MS) setFaceHere(false);
    const previous = watchRef.current.status;
    const result = tickWatch(watchRef.current, wallNow);
    watchRef.current = result.watch;
    if (result.fed && result.stepped) applyTracking(previous, result.stepped, wallNow);
  });

  useEffect(() => {
    openRef.current = true;
    return () => {
      openRef.current = false;
      unbindRef.current?.();
      unbindRef.current = null;
      void sessionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (mode !== "count" && mode !== "sign") return undefined;
    const timer = window.setInterval(() => {
      const cue = roundCue(roundElapsed(clockRef.current, performance.now()));
      if (!cue || cue.phase === "done") {
        finishRef.current();
        return;
      }
      setCueText(cue.text);
      const next = cue.signNow ? "sign" : "count";
      if (modeRef.current !== next) setPhase(next);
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
      ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    frameId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frameId);
  }, [running]);

  async function release() {
    runningRef.current = false;
    try {
      await sessionRef.current?.stop();
    } catch {
      /* already stopped */
    }
  }

  async function leave() {
    await release();
    onBack();
  }
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      void leaveRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Remember the code and the moment for the report. The message is not kept. */
  function logError(code: unknown) {
    const phase = modeRef.current;
    const during = !runningRef.current
      ? "start"
      : phase === "calibrate"
        ? "calibration"
        : phase === "count" || phase === "sign"
          ? "line"
          : "between lines";
    errorsRef.current.push({ code, during });
  }

  function stopped(info: Parameters<typeof describeCameraFailure>[0]) {
    setFailure(describeCameraFailure(info));
    setNote("");
    runningRef.current = false;
    setRunning(false);
    setPhase("idle");
  }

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
    setSavedLine("");
    setFailure(null);
    const errorsBefore = errorsRef.current.length;
    try {
      let apiKey = draftKey.trim();
      if (!apiKey) {
        const loaded = await window.kindib?.sessionKey?.({ adultConfirmed: true, cameraConsent: true });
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
      // Esc can close this screen while the key is read. The camera must stay off then.
      if (!openRef.current) return;
      if (!apiKey) {
        logError("key-missing");
        setFailure(describeCameraFailure({ code: "key-missing" }));
        return;
      }
      await sessionRef.current?.stop();
      unbindRef.current?.();
      if (!openRef.current) return;
      qualityRef.current = null;
      meterRef.current.restart();
      const session = createFaceSession({
        onStream: attachStream,
        onCamera(report) {
          cameraRef.current = report;
        },
        onSent(tMs) {
          meterRef.current.add(tMs);
        },
        onFrame(frame) {
          if (runningRef.current) onFrameRef.current(frame);
        },
        onQuality(code) {
          qualityRef.current = code;
        },
        onError(info) {
          logError(info.code);
          stopped(info);
        },
      });
      sessionRef.current = session;
      unbindRef.current = bindPageRelease(session, window);
      const opened = await session.start({ apiKey, deviceId: cameraId, adultConfirmed: true, cameraConsent: true });
      if (!opened.ok) {
        setNote("The camera did not start.");
        return;
      }
      if (!reuseCalibration()) resetCalibration();
      watchRef.current = armWatch(performance.now());
      setWatchGen((value) => value + 1);
      runningRef.current = true;
      setRunning(true);
      headingRef.current?.focus({ preventScroll: true });
    } catch (error) {
      const record = error && typeof error === "object" ? (error as { code?: unknown; message?: unknown; name?: unknown }) : {};
      // The session has usually reported this already.
      if (errorsRef.current.length === errorsBefore) logError(record.code);
      stopped({
        code: record.code,
        message: typeof record.message === "string" ? record.message : "",
        name: typeof record.name === "string" ? record.name : "",
      });
    } finally {
      setBusy(false);
    }
  }

  function recalibrate() {
    calibrationRef.current = null;
    onCalibration(null);
    if (runningRef.current) resetCalibration();
    else void start();
  }

  const cup = currentCup(story);
  const inLine = mode === "count" || mode === "sign";
  const served = !story.over && story.served[story.index];
  const tried = !story.over && story.said[story.index].length > 0;
  const mood = mode === "sign" ? liveMood(story, seenNow) : guestMood(story, reaction);
  const pouring = mode === "reply" && reaction !== null && reaction === cup.reactions[cup.wants];

  return (
    <main className="cup-page relative">
      <video ref={videoRef} className="pointer-events-none absolute h-px w-px opacity-0" muted playsInline autoPlay aria-hidden="true" />
      <header className="cup-bar">
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-xl text-ink sm:text-2xl">
            Three Cups
          </h1>
          {running || mode === "over" ? (
            <p className="whitespace-nowrap text-xs font-semibold uppercase text-accent">{clothSource(false).label}</p>
          ) : null}
        </div>
        <div className="action-row">
          <SoundSwitch soundOn={soundOn} onToggle={toggle} />
          {running ? (
            <button type="button" className={buttonClass("ghost")} onClick={recalibrate} disabled={busy || inLine}>
              Recalibrate
            </button>
          ) : null}
          <button type="button" className={buttonClass("secondary")} onClick={() => void leave()}>
            Home
          </button>
        </div>
      </header>

      <section className={`cup-stage cup-time-${story.index}${story.over ? " cup-stage-end" : ""}`}>
        <CupScene story={story} mood={mood} lift={mode === "sign" ? meters[cup.wants] : 0} pouring={pouring} cloth={cloth} shows={mode === "calibrate" ? pose : shows} />
        <div className="cup-bubble">
          {mode === "idle" ? (
            <>
              <p className="cup-quote">Host a coffee ceremony in sign language.</p>
              <p className="mt-2 text-sm leading-snug text-muted">
                Sign one short line for each cup. Your guest answers your face.
              </p>
            </>
          ) : null}
          {mode === "calibrate" ? (
            <>
              <p className="text-sm text-muted">First, Kindib learns your face. Copy your guest.</p>
              <p className="cup-quote mt-1">{prompt}</p>
              <p className="mt-2 text-lg font-semibold text-accent">{Math.max(0, Math.ceil(leftMs / 1000))} seconds left</p>
            </>
          ) : null}
          {mode === "retry" ? <p className="text-lg font-semibold leading-snug text-ink">{note}</p> : null}
          <div id="cup-line">{mode === "ready" || inLine ? <CupHeading story={story} /> : null}</div>
          {inLine ? (
            <p className="cup-cue" aria-hidden="true">
              {cueText}
            </p>
          ) : null}
          <div aria-live="polite">
            {mode === "reply" && reaction ? <GuestReply story={story} reaction={reaction} /> : null}
            {mode === "reply" && reaction ? <SameSigns story={story} /> : null}
            {mode === "reply" && !reaction ? (
              <>
                <p className="cup-quote">Your guest could not see your face.</p>
                <p className="mt-2 text-sm text-muted">{unseen}</p>
              </>
            ) : null}
            {mode === "over" ? <CupEnding story={story} /> : null}
          </div>
        </div>
        <SoundCaption text={caption} />
        <div className={running && mode !== "over" ? "cup-camera" : "hidden"}>
          <canvas ref={canvasRef} width={640} height={480} aria-label="Mirrored camera preview. Not a saved photo." />
          <p className={mode === "sign" ? "cup-sees cup-sees-live" : "cup-sees"}>
            {blockText ||
              (mode === "sign" ? (
                <>
                  <FaceIcon face={seenNow} />
                  Guest sees: {FACE_NAME[seenNow]}
                </>
              ) : (
                "You"
              ))}
          </p>
        </div>
      </section>
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
      {/* The countdown is spoken as two short lines, so it is done before the signing starts. */}
      <p className="sr-only" aria-live="polite">
        {mode === "calibrate" ? prompt : mode === "count" ? "Get ready." : mode === "sign" ? "Sign now." : ""}
      </p>
      {running && !story.over && mode !== "calibrate" && mode !== "retry" ? (
        <TableMeter
          seen={faceHere}
          left={cup.reads === "brows" ? { face: "lowered", value: meters.lowered, mark: MARKS.lowered } : { face: "shake", value: meters.shake, mark: MARKS.shake }}
          right={cup.reads === "brows" ? { face: "up", value: meters.up, mark: MARKS.up } : { face: "nod", value: meters.nod, mark: MARKS.nod }}
        />
      ) : null}

      {mode === "over" ? <CeremonyRecord story={story} panels={cloth} picked={false} /> : null}
      <div className="mt-3">
          {mode === "reply" && reaction ? <p id="cup-why" className="text-lg font-semibold leading-snug text-ink">{reaction.why}</p> : null}
          {mode === "ready" || inLine ? (
            <p className="text-lg font-semibold leading-snug text-ink">
              {inLine ? "Your face weaves the cloth while you sign." : `The table edge follows your ${cup.reads === "brows" ? "brows" : "head"}. The diamonds are your marks.`}
            </p>
          ) : null}
      <div className="action-row mt-3">
        {!running && !failure ? (
          <button type="button" className={buttonClass("primary")} onClick={() => void start()} disabled={busy}>
            Start
          </button>
        ) : null}
        {!running ? (
          <button type="button" className={buttonClass("secondary")} onClick={() => void release().then(onPreview)} disabled={busy}>
            Try it without a camera
          </button>
        ) : null}
        {mode === "retry" ? (
          <button type="button" className={buttonClass("primary")} onClick={resetCalibration}>
            Try again
          </button>
        ) : null}
        {mode === "ready" ? (
          <NextButton key={`ready-${story.index}`} describedBy="cup-line" onClick={beginLine}>
            Sign the line
          </NextButton>
        ) : null}
        {mode === "ready" || (mode === "reply" && !served) ? (
          <button
            type="button"
            className={buttonClass("secondary")}
            aria-pressed={shows !== null}
            onClick={() => setShows(shows ? null : cup.wants)}
          >
            {shows ? "Stop showing" : "Show me the face"}
          </button>
        ) : null}
        {mode === "reply" && !served ? (
          <NextButton describedBy={reaction ? "cup-why" : undefined} onClick={beginLine}>
            {reaction ? cup.retry : "Try again"}
          </NextButton>
        ) : null}
        {mode === "reply" && served ? (
          <NextButton describedBy="cup-why" onClick={goOn}>
            {story.index === 2 ? "Finish" : "Next cup"}
          </NextButton>
        ) : null}
        {mode === "reply" && served ? (
          <button type="button" className={buttonClass("secondary")} onClick={beginLine}>
            Try another face
          </button>
        ) : null}
        {mode === "reply" && !served && tried ? (
          <button type="button" className={buttonClass("secondary")} onClick={goOn}>
            {story.index === 2 ? "Finish" : "Skip this cup"}
          </button>
        ) : null}
        {mode === "over" ? (
          <button type="button" className={buttonClass("primary")} onClick={startOver}>
            Start over
          </button>
        ) : null}
        {mode === "over" || failure ? (
          <button type="button" className={buttonClass("secondary")} onClick={() => void saveReport()}>
            Save run report
          </button>
        ) : null}
      </div>
          <p className="break-all text-sm text-muted [&:not(:empty)]:mt-2" role="status">
            {savedLine}
          </p>
      </div>
      {failure ? <CameraProblem failure={failure} onRestart={() => void start()} onHome={() => void leave()} /> : null}
      {note && mode !== "retry" ? <p className="mt-3 text-sm text-accent">{note}</p> : null}

      <CupNote>Esc goes home and turns the camera off.</CupNote>
    </main>
  );
}
