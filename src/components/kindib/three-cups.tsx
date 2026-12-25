import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession, preloadSdk } from "@/camera/face-session.mjs";
import { POINTS_WHY, createPointCheck, pointFaultText } from "@/camera/point-check.mjs";
import { readStartKey } from "@/camera/start-key.mjs";
import { AWAY_MS, LOOK_AGAIN_MS, LINE_COUNTDOWN_MS, awayNotice, createStepGate, resumeAt, waitingLine } from "@/cups/flow.mjs";
import { glance } from "@/cups/glance.mjs";
import { FACE_NAME, FROWN_CUP_AHEAD, FROWN_CUP_OUT, FROWN_OFFER, FROWN_TRIES, afterCalibration, currentCup, faceSaid, guestMood, leftOut, liveMood, nextCup, speak, startStory, type FaceSaid, type Reaction } from "@/cups/story.mjs";
import { RUN_REPORT_FORMAT, createFrameMeter, type ErrorLog, type LineLog } from "@/cups/run-report.mjs";
import { SEEN_MS, seenLines } from "@/cups/seen.mjs";
import { TONE_COLORS, clothSource, weavePanel, type Panel, type Reading } from "@/cups/weave.mjs";
import { FACE_FOUND, trackingLiveLine } from "@/design/a11y.mjs";
import { CALIBRATION_MS, createFaceEngine } from "@/face-engine/engine.mjs";
import { measurePose } from "@/face-engine/geometry.mjs";
import { EYES_OPEN, createEyeWatch, middle } from "@/face-engine/steady.mjs";
import { createSeatWatch, faceSeat } from "@/camera/face-place.mjs";
import { calibrationCue, mirrorAfterCalibration } from "@/mirror/sentence.mjs";
import { SIGN_MS, roundCue } from "@/practice/round.mjs";
import { describeCameraFailure } from "@/tracking/failures.mjs";
import { freshCardScore, landmarksUsable, roundElapsed, startRoundClock } from "@/tracking/guard.mjs";
import { applyRoundTracking, armWatch, nextRoundClock, observeReading, tickWatch } from "@/tracking/watchdog.mjs";
import type { CameraFailure } from "./camera-problem";
import { CupEnding, CupHeading, CupNote, CupRounds, CupScene, FaceIcon, GuestReply, SameSigns } from "./cup-scene";
import { PREVIEW_GAP_MS, fitCanvas } from "./fit-canvas";
import { CeremonyRecord } from "./cloth";
import { focusTitle, useFocusHeading } from "./focus-heading";
import { SoundCaption, SoundSwitch } from "./sound-switch";
import { useTableSound } from "./use-table-sound";
import { NextButton } from "./next-button";
import { readLargePicture } from "./prefs";
import { StatusLine, Wordmark, buttonClass, noStraySelection } from "./screen";
import { useSilenceWatch } from "./silence-watch";
import { useSlow } from "./use-slow";
import { CameraChoice, type CameraInUse } from "./camera-choice";
import { lookAt } from "./look-at";
import { pictureWords } from "@/camera/picture.mjs";
import { TableMeter } from "./table-meter";

type SavedProfile = ReturnType<ReturnType<typeof createFaceEngine>["getProfile"]>;
/** From the press to the end of the line. */
const LINE_MS = LINE_COUNTDOWN_MS + SIGN_MS;

/** Read while the camera opens, so the prompts that follow are no surprise. */
const CALIBRATION_PLAN = `Next, look at your own picture for ${CALIBRATION_MS / 1000} seconds: a still face, brows up, brows lowered. Kindib measures your own brows, so the marks fit your face.`;

type Refused = ReturnType<ReturnType<typeof createFaceEngine>["finishCalibration"]>;
type Mode = "idle" | "calibrate" | "retry" | "ready" | "count" | "sign" | "reply" | "over";
type Meters = { up: number; lowered: number; shake: number; nod: number };
type LineEvent = { name: string; phase: string; startMs: number; endMs: number | null };

/** What is kept when the screen closes, so leaving in the middle loses nothing. */
export type CupsRun = {
  story: ReturnType<typeof startStory>;
  cloth: Panel[];
  lines: LineLog[];
  errors: ErrorLog[];
  refused: Refused[];
  /** The calibration of this screen. One without a frown is not shared with the other screens. */
  calibration: SavedProfile;
  meter: ReturnType<typeof createFrameMeter>;
  camera: unknown;
  speed: unknown;
  points: unknown;
  unsaved: boolean;
};

const NO_METERS: Meters = { up: 0, lowered: 0, shake: 0, nod: 0 };
const NO_CLOTH: Panel[] = [[], [], []];
/** With no usable face for this long, the rail on the table rests. */
const REST_MS = 500;
/** A head tipped back looks like raised brows, so the brows rest until it is level again. */
const CHIN_UP = "Your chin is up, so your brows do not count now. Look straight at the camera.";
const SEAT_ANYWAY = "It goes on when that is good, or in a few seconds without it.";
const FIRST_PROMPT = "Neutral face. Look straight ahead and hold still.";

export function ThreeCupsScreen({
  cameraId,
  onCameraId,
  draftKey,
  adultConfirmed,
  cameraConsent,
  onBack,
  onSettings,
  keep,
  onPreview,
  calibration,
  onCalibration,
}: {
  cameraId: string;
  onCameraId: (cameraId: string) => void;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  onBack: () => void;
  onSettings: () => void;
  keep: { current: CupsRun | null };
  onPreview: () => void;
  calibration: SavedProfile;
  onCalibration: (profile: SavedProfile) => void;
}) {
  const [kept] = useState(() => keep.current);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const unbindRef = useRef<(() => void) | null>(null);
  const engineRef = useRef(createFaceEngine());
  const modeRef = useRef<Mode>(kept?.story.over ? "over" : "idle");
  const runningRef = useRef(false);
  const calStartRef = useRef<number | null>(null);
  /** Before the calibration: is the face large enough for a frown? */
  const seatRef = useRef(createSeatWatch());
  const [seatLine, setSeatLine] = useState("");
  const eyeWatchRef = useRef(createEyeWatch());
  const openingsRef = useRef<number[]>([]);
  const [eyesShut, setEyesShut] = useState(false);
  const originRef = useRef<number | null>(null);
  const eventsRef = useRef<LineEvent[]>([]);
  const framesRef = useRef(0);
  const watchRef = useRef(armWatch(0));
  const scoreRef = useRef(freshCardScore());
  const clockRef = useRef(startRoundClock(0));
  const blockRef = useRef("");
  const spokenRef = useRef("");
  const qualityRef = useRef<unknown>(null);
  const calibrationRef = useRef(calibration ?? kept?.calibration ?? null);
  const storyRef = useRef(kept?.story ?? startStory());
  const readingsRef = useRef<Reading[]>([]);
  const linesRef = useRef<LineLog[]>(kept?.lines ?? []);
  const errorsRef = useRef<ErrorLog[]>(kept?.errors ?? []);
  /** Every calibration that was refused, for the run report. */
  const refusedRef = useRef<Refused[]>(kept?.refused ?? []);
  const meterRef = useRef(kept?.meter ?? createFrameMeter());
  const cameraRef = useRef<unknown>(kept?.camera ?? null);
  /** Both speeds of the newest camera start. */
  const speedRef = useRef<unknown>(kept?.speed ?? null);
  const cameraOnAtRef = useRef(0);
  const [inUse, setInUse] = useState<CameraInUse | null>(null);
  const usedDefaultRef = useRef(false);
  /** What the camera picture showed when a face was looked for last. */
  const lookRef = useRef({ atMs: -Infinity, picture: true, cause: "" });
  /** Do the points SmartSpectra sends fit a face? One check for each camera start. */
  const pointCheckRef = useRef(createPointCheck());
  const pointReportRef = useRef<unknown>(kept?.points ?? null);
  const [wrongPoints, setWrongPoints] = useState("");
  const strongestRef = useRef<Meters>(NO_METERS);
  const [step] = useState(() => createStepGate());
  /** The time of the last reading of this camera start, with or without a face. */
  const lastFrameRef = useRef(0);
  const heardRef = useRef(false);
  const blockedSinceRef = useRef<number | null>(null);
  const awayRef = useRef("");
  const savingRef = useRef(false);
  const unsavedRef = useRef(kept?.unsaved ?? false);
  const [unsaved, setUnsaved] = useState(unsavedRef.current);
  const leavingRef = useRef(false);
  const openRef = useRef(true);
  const [savedLine, setSavedLine] = useState("");
  const [cloth, setCloth] = useState(kept?.cloth ?? NO_CLOTH);
  const clothRef = useRef(cloth);
  clothRef.current = cloth;
  const { play, caption, soundOn, toggle } = useTableSound();
  const [shows, setShows] = useState<FaceSaid | null>(null);
  const [pose, setPose] = useState<FaceSaid>("neutral");
  const headingRef = useFocusHeading();
  const [story, setStory] = useState(storyRef.current);
  const [mode, setMode] = useState<Mode>(modeRef.current);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [watchGen, setWatchGen] = useState(0);
  const [prompt, setPrompt] = useState(FIRST_PROMPT);
  const [leftMs, setLeftMs] = useState(CALIBRATION_MS);
  const [lineLeftMs, setLineLeftMs] = useState(LINE_MS);
  const [note, setNote] = useState("");
  const [failure, setFailure] = useState<CameraFailure | null>(null);
  const [blockText, setBlockText] = useState("");
  const [heard, setHeard] = useState(false);
  const [away, setAway] = useState<ReturnType<typeof awayNotice>>(null);
  const [leaving, setLeaving] = useState(false);
  /** The camera came back to a served cup. The coffee is already in it, so nothing is poured again. */
  const [resumed, setResumed] = useState(false);
  const [spoken, setSpoken] = useState("");
  const [meters, setMeters] = useState<Meters>(NO_METERS);
  const [seenNow, setSeenNow] = useState<FaceSaid>("neutral");
  const seenNowRef = useRef(seenNow);
  seenNowRef.current = seenNow;
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [unseen, setUnseen] = useState("");
  const seenAtRef = useRef(-Infinity);
  /** The newest usable reading, for the lines on the camera picture. */
  const sightRef = useRef({ atMs: -Infinity, points: null as unknown, width: 640, height: 480 });
  const [faceHere, setFaceHere] = useState(false);
  const [chinUp, setChinUp] = useState(false);
  const desktop = Boolean(window.kindib?.isDesktop);

  useEffect(() => {
    if (desktop) preloadSdk();
  }, [desktop]);

  useEffect(() => {
    if (calibration) calibrationRef.current = calibration;
  }, [calibration]);

  function setPhase(next: Mode) {
    modeRef.current = next;
    setMode(next);
  }

  function keepStory(next: typeof story) {
    storyRef.current = next;
    setStory(next);
  }

  /** The desktop app asks before it closes while a line is not in a saved report. */
  function noteUnsaved(on: boolean) {
    unsavedRef.current = on;
    setUnsaved(on);
    void window.kindib?.unsavedRun?.(on).catch(() => undefined);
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
    blockedSinceRef.current = null;
    lookRef.current = { atMs: -Infinity, picture: true, cause: "" };
    awayRef.current = "";
    setAway(null);
  }

  /** Back to the ceremony, where it was. */
  function resume() {
    const at = resumeAt(storyRef.current);
    setReaction(at.reaction);
    setResumed(at.mode === "reply");
    setPhase(at.mode);
  }

  function resetCalibration() {
    engineRef.current = createFaceEngine();
    calStartRef.current = null;
    seatRef.current = createSeatWatch();
    setSeatLine("");
    openingsRef.current = [];
    eyeWatchRef.current.clear();
    setEyesShut(false);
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
    includeFrown(!saved.noFrown);
    resume();
    return true;
  }

  /** The cup for the frown is in the ceremony only while the frown can be read. */
  function includeFrown(read: boolean) {
    const next = afterCalibration(storyRef.current, read);
    // What was woven on a cup that is now left out goes too.
    setCloth((now) => (now.some((panel, at) => panel.length > 0 && leftOut(next, at)) ? now.map((panel, at) => (leftOut(next, at) ? [] : panel)) : now));
    keepStory(next);
  }

  function goOnWithoutFrown() {
    if (!engineRef.current.goOnWithoutFrown()) return;
    calibrationRef.current = engineRef.current.getProfile();
    setNote("");
    includeFrown(false);
    setSpoken(storyRef.current.index === 0 ? FROWN_CUP_AHEAD : FROWN_CUP_OUT);
    resume();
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

  /** Weave what has been read so far into the panel for this cup. */
  function weave() {
    const at = storyRef.current.index;
    const panel = weavePanel(readingsRef.current, SIGN_MS - 100);
    setCloth((now) => (now[at].length === panel.length ? now : now.map((old, index) => (index === at ? panel : old))));
  }

  function beginLine() {
    readingsRef.current = [];
    setResumed(false);
    setShows(null);
    weave();
    eventsRef.current = [];
    framesRef.current = 0;
    strongestRef.current = NO_METERS;
    eyeWatchRef.current.clear();
    setEyesShut(false);
    originRef.current = null;
    scoreRef.current = freshCardScore();
    watchRef.current = armWatch(performance.now());
    setWatchGen((value) => value + 1);
    clockRef.current = startRoundClock(performance.now());
    spokenRef.current = "";
    setSpoken("");
    clearBlockNow();
    clearReply();
    setLineLeftMs(LINE_MS);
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
      strongest: strongestRef.current,
    });
    noteUnsaved(true);
    setSavedLine("");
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
    // A report saved before this step does not say that the ceremony ended here.
    if (linesRef.current.length > 0) {
      noteUnsaved(true);
      setSavedLine("");
    }
    clearReply();
    setSpoken(!storyRef.current.over && leftOut(storyRef.current, storyRef.current.index - 1) ? FROWN_CUP_OUT : "");
    setPhase(storyRef.current.over ? "over" : "ready");
    // At the end the focus rests on the title. On a button, a second Enter would clear the run.
    if (storyRef.current.over) focusTitle(headingRef.current);
  }

  async function saveReport() {
    // One save window at a time.
    if (savingRef.current) return;
    savingRef.current = true;
    const run = {
      source: "camera",
      finished: storyRef.current.over,
      noFrown: storyRef.current.noFrown,
      reached: storyRef.current.index,
      soundOn,
      camera: cameraRef.current,
      pointCheck: pointReportRef.current,
      calibration: calibrationRef.current,
      sdkPerSecond: meterRef.current.average(),
      speed: runningRef.current ? sessionRef.current?.speedReport?.() : speedRef.current,
      refused: refusedRef.current,
      lines: linesRef.current,
      errors: errorsRef.current,
    };
    // The desktop side picks the fields that go into the file, and adds the versions and the time.
    const saved = await window.kindib?.saveResult?.({ format: RUN_REPORT_FORMAT, run }).catch(() => null);
    savingRef.current = false;
    if (saved?.ok && saved.path) {
      setSavedLine(`Saved: ${saved.path}`);
      noteUnsaved(false);
    } else setSavedLine(saved?.message === "cancelled" ? "Not saved." : "The report was not saved. Press Save run report to try again.");
  }

  /** The frown was refused often enough, and nothing else was wrong with the last calibration. */
  function mayGoOn() {
    const frowns = refusedRef.current.filter((item) => !item.ok && item.onlyFrown);
    return frowns.length >= FROWN_TRIES && frowns.at(-1) === refusedRef.current.at(-1);
  }

  function startOver() {
    linesRef.current = [];
    errorsRef.current = [];
    refusedRef.current = [];
    meterRef.current.clear();
    setSavedLine("");
    noteUnsaved(false);
    keepStory(afterCalibration(startStory(), !calibrationRef.current?.noFrown));
    setSpoken(storyRef.current.noFrown ? FROWN_CUP_AHEAD : "");
    setCloth(NO_CLOTH);
    clearReply();
    setPhase(runningRef.current ? "ready" : "idle");
  }

  function applyTracking(previous: "ok" | "blocked", stepped: { status?: string; reason?: string; codeName?: string }, wallNow: number) {
    const phase = modeRef.current;
    if (phase === "count" || phase === "sign") {
      const effect = applyRoundTracking(phase, scoreRef.current, stepped, previous === "blocked");
      scoreRef.current = effect.score;
      clockRef.current = nextRoundClock(clockRef.current, wallNow, effect.blocked, effect.restartCountdown);
      if (effect.restartCountdown) setLineLeftMs(LINE_MS);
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
      const since = (blockedSinceRef.current ??= wallNow);
      if (wallNow - since >= AWAY_MS - 100 && wallNow - lookRef.current.atMs >= LOOK_AGAIN_MS) {
        const light = lookAt(videoRef.current);
        lookRef.current = { atMs: wallNow, picture: light != null, cause: pictureWords(light) };
      }
      const notice = awayNotice({
        ...lookRef.current,
        heard: heardRef.current,
        silentMs: wallNow - lastFrameRef.current,
        blockedMs: wallNow - since,
        reason,
        codeName: stepped.codeName || "",
      });
      const words = notice ? `${notice.id} ${notice.detail}` : "";
      if (notice && awayRef.current !== words) {
        awayRef.current = words;
        setAway(notice);
        setShows(null);
        // A countdown cannot wait for ever. The line starts again when the face is back.
        if (phase === "count") setPhase("ready");
      }
      // Until the first reading there is no face to lose.
      if (heardRef.current && blockRef.current !== reason) {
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
    // The face was away for most of the calibration, so it starts again.
    if (awayRef.current && phase === "calibrate") resetCalibration();
    if (blockRef.current) {
      clearBlockNow();
      const say = trackingLiveLine(spokenRef.current, false, "");
      spokenRef.current = say.text;
      if (say.speak) setSpoken(FACE_FOUND);
    } else if (blockedSinceRef.current != null) clearBlockNow();
    return false;
  }

  function answered(wall: number) {
    lastFrameRef.current = wall;
    if (heardRef.current) return;
    heardRef.current = true;
    clearBlockNow();
    setHeard(true);
  }

  function onFrame(frame: { tMs: number; points?: unknown; width?: number; height?: number; stable?: boolean; reset?: boolean }) {
    const wall = performance.now();
    answered(wall);
    const previous = watchRef.current.status;
    const usable = landmarksUsable(frame.points, frame.reset);
    const result = observeReading(watchRef.current, wall, { usable, code: qualityRef.current });
    watchRef.current = result.watch;
    if (usable) {
      // A line with the wrong points in it cannot be read, so the screen says so.
      setWrongPoints(pointFaultText(pointCheckRef.current.add(frame)));
      pointReportRef.current = pointCheckRef.current.report();
    }
    if (usable) sightRef.current = { atMs: wall, points: frame.points, width: frame.width || 640, height: frame.height || 480 };
    const blocked = result.stepped ? applyTracking(previous, result.stepped, wall) : false;
    const sample = { tMs: frame.tMs, points: frame.points, stable: frame.stable === true, reset: frame.reset === true };
    if (modeRef.current === "calibrate") {
      // Only a reading with a face can start, fill, or end the calibration.
      if (awayRef.current || !usable) return;
      if (calStartRef.current == null) {
        const seat = seatRef.current.add(wall, faceSeat(frame.points, frame.width || 640, frame.height || 480), () => lookAt(videoRef.current, false)?.bars === "sides");
        setSeatLine(seat.text);
        if (!seat.ready) return;
        calStartRef.current = sample.tMs;
      }
      const elapsed = sample.tMs - calStartRef.current;
      const cue = calibrationCue(Math.min(Math.max(elapsed, 0), CALIBRATION_MS));
      if (cue) {
        engineRef.current.calibrate(sample, cue.phase);
        setPrompt(cue.text);
        setPose(cue.phase as FaceSaid);
        setLeftMs(cue.leftMs);
        const opening = measurePose(frame.points)?.openingRatio;
        if (cue.phase === "neutral" && opening != null) openingsRef.current.push(opening);
        setEyesShut(cue.phase === "lowered" && eyeWatchRef.current.add(wall, opening, middle(openingsRef.current)));
      }
      if (elapsed < CALIBRATION_MS) return;
      const result = engineRef.current.finishCalibration();
      const view = mirrorAfterCalibration(result);
      if (!view.calibrated) {
        refusedRef.current.push(result);
        setSavedLine("");
        setNote(mayGoOn() ? `${view.message} ${FROWN_OFFER}` : view.message);
        setPhase("retry");
        return;
      }
      const profile = engineRef.current.getProfile();
      if (profile) onCalibration(profile);
      includeFrown(true);
      resume();
      return;
    }
    if (usable) seenAtRef.current = wall;
    setFaceHere(wall - seenAtRef.current < REST_MS);
    if (blocked) return;
    if (modeRef.current === "ready" || modeRef.current === "count" || modeRef.current === "reply") {
      // Between lines the readings only move the rail on the table. Each line starts the engine afresh.
      if (usable) {
        const resting = engineRef.current.push(sample);
        setMeters(resting.meters);
        setChinUp(resting.chinUp === true);
      }
      return;
    }
    if (modeRef.current !== "sign") return;
    const frowning = currentCup(storyRef.current).wants === "lowered";
    setEyesShut(frowning && usable && eyeWatchRef.current.add(wall, measurePose(frame.points)?.openingRatio, calibrationRef.current?.medians.neutralOpening));
    if (originRef.current == null) {
      engineRef.current.reset();
      originRef.current = frame.tMs;
    }
    const origin = originRef.current;
    const output = engineRef.current.push(sample);
    if (usable && output.state !== "unknown") {
      framesRef.current += 1;
      setSeenNow(output.state);
      const best = strongestRef.current;
      const { up, lowered, shake, nod } = output.meters;
      strongestRef.current = {
        up: Math.max(best.up, up),
        lowered: Math.max(best.lowered, lowered),
        shake: Math.max(best.shake, shake),
        nod: Math.max(best.nod, nod),
      };
      readingsRef.current.push({ tMs: frame.tMs - origin, up: output.meters.up, lowered: output.meters.lowered, face: output.state });
      weave();
    }
    setMeters(output.meters);
    setChinUp(output.chinUp === true);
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
    const meter = meterRef.current;
    return () => {
      openRef.current = false;
      keep.current =
        linesRef.current.length > 0 || refusedRef.current.length > 0
          ? {
              story: storyRef.current,
              cloth: clothRef.current,
              lines: linesRef.current,
              refused: refusedRef.current,
              calibration: calibrationRef.current,
              errors: errorsRef.current,
              meter,
              camera: cameraRef.current,
              speed: speedRef.current,
              points: pointReportRef.current,
              unsaved: unsavedRef.current,
            }
          : null;
      unbindRef.current?.();
      unbindRef.current = null;
      void sessionRef.current?.stop();
    };
  }, [keep]);

  const slowLine = useSlow(running, sessionRef);

  useEffect(() => {
    if (mode !== "count" && mode !== "sign") return undefined;
    const timer = window.setInterval(() => {
      const cue = roundCue(roundElapsed(clockRef.current, performance.now()), LINE_COUNTDOWN_MS);
      if (!cue || cue.phase === "done") {
        finishRef.current();
        return;
      }
      setLineLeftMs(cue.leftMs);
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
      if (time - last < PREVIEW_GAP_MS) return;
      last = time;
      const ctx = canvas.getContext("2d");
      if (!ctx || video.readyState < 2) return;
      fitCanvas(canvas, video);
      ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const sight = sightRef.current;
      if (awayRef.current || time - sight.atMs > SEEN_MS) return;
      // The lines take the color of the thread being woven, inside a light edge that shows on any skin.
      const colors = getComputedStyle(canvas);
      const face = modeRef.current === "sign" ? seenNowRef.current : "neutral";
      const edge = colors.getPropertyValue("--s-cloth");
      const thread = colors.getPropertyValue(TONE_COLORS[face]);
      const lines = seenLines(sight.points, currentCup(storyRef.current).reads, sight, canvas);
      const unit = canvas.width / 640;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const [style, wide] of [[edge, 13], [thread, 7]] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = wide * unit;
        for (const line of lines) {
          ctx.beginPath();
          for (const point of line) ctx.lineTo(point.x, point.y);
          ctx.stroke();
        }
      }
    };
    frameId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frameId);
  }, [running]);

  async function release() {
    if (runningRef.current) speedRef.current = sessionRef.current?.speedReport?.();
    runningRef.current = false;
    try {
      await sessionRef.current?.stop();
    } catch {
      /* already stopped */
    }
  }

  async function leave(next = onBack) {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    await release();
    next();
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
  function logError(code: unknown, speed: { cameraFps?: unknown; offeredFps?: unknown; takenFps?: unknown } = {}) {
    const phase = modeRef.current;
    const during = !runningRef.current
      ? "start"
      : phase === "calibrate"
        ? "calibration"
        : phase === "count" || phase === "sign"
          ? "line"
          : "between lines";
    const { cameraFps, offeredFps, takenFps } = speed;
    const atSecond = cameraOnAtRef.current > 0 ? Math.round((performance.now() - cameraOnAtRef.current) / 1000) : null;
    errorsRef.current.push({ code, during, atSecond, cameraFps, offeredFps, takenFps });
  }

  function stopped(info: Parameters<typeof describeCameraFailure>[0]) {
    setNote("");
    runningRef.current = false;
    setRunning(false);
    clearReply();
    clearBlockNow();
    setShows(null);
    // A finished ceremony needs no camera. Its cloth and its report stay where they are.
    if (storyRef.current.over) return;
    setFailure(describeCameraFailure(info));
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
    // Restart Camera can be pressed while a silent camera is still on.
    runningRef.current = false;
    setRunning(false);
    clearReply();
    clearBlockNow();
    setPhase("idle");
    setBusy(true);
    setNote("");
    setSavedLine("");
    setFailure(null);
    const errorsBefore = errorsRef.current.length;
    try {
      const read = await readStartKey({
        typed: draftKey,
        load: () => window.kindib?.sessionKey?.({ adultConfirmed: true, cameraConsent: true }),
        isOpen: () => openRef.current,
      });
      if (read.problem === "closed") return;
      if (read.problem === "consent-required") {
        setNote("Confirm the age and camera agreements first.");
        return;
      }
      if (read.problem) {
        logError(read.problem);
        setFailure(describeCameraFailure({ code: read.problem }));
        return;
      }
      const { apiKey } = read;
      await sessionRef.current?.stop();
      unbindRef.current?.();
      if (!openRef.current) return;
      qualityRef.current = null;
      meterRef.current.restart();
      cameraOnAtRef.current = 0;
      const session = createFaceSession({
        onStream: attachStream,
        onCamera(report) {
          cameraRef.current = report;
          usedDefaultRef.current = report.usedDefaultCamera;
          cameraOnAtRef.current = performance.now();
        },
        onSent(tMs) {
          meterRef.current.add(tMs);
        },
        onFrame(frame) {
          if (runningRef.current) onFrameRef.current(frame);
        },
        onQuality(code) {
          qualityRef.current = code;
          // An answer without a face is an answer too.
          if (runningRef.current) answered(performance.now());
        },
        onError(info) {
          logError(info.code, info);
          speedRef.current = session.speedReport?.();
          stopped(info);
        },
      });
      sessionRef.current = session;
      unbindRef.current = bindPageRelease(session, window);
      const opened = await session.start({ apiKey, deviceId: cameraId, largePicture: readLargePicture(), adultConfirmed: true, cameraConsent: true });
      // The error, or leaving the screen, has already been shown.
      if (!opened.ok) return;
      heardRef.current = false;
      setHeard(false);
      pointCheckRef.current = createPointCheck();
      setWrongPoints("");
      lastFrameRef.current = performance.now();
      if (!reuseCalibration()) resetCalibration();
      watchRef.current = armWatch(performance.now());
      setWatchGen((value) => value + 1);
      runningRef.current = true;
      setRunning(true);
      focusTitle(headingRef.current);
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

  /** Another camera sees the brows from another place, so they are learned again. */
  function chooseCamera(next: string) {
    calibrationRef.current = null;
    onCameraId(next);
  }

  /** The cups stay as they are, and the list of cameras comes back. */
  async function changeCamera() {
    if (busy) return;
    setBusy(true);
    await release();
    setRunning(false);
    clearReply();
    clearBlockNow();
    setShows(null);
    setNote("");
    setPhase("idle");
    setBusy(false);
  }

  function recalibrate() {
    calibrationRef.current = null;
    onCalibration(null);
    if (runningRef.current) resetCalibration();
    else void start();
  }

  // On a zoomed page the last button is further down than the words. They must be in the window when their step starts.
  const wordsRef = useRef<HTMLDivElement>(null);
  const pictureRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (mode !== "calibrate" && mode !== "count" && mode !== "over") return;
    const words = mode === "over" ? wordsRef.current : pictureRef.current;
    if (!words) return;
    const { top, bottom } = words.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) words.scrollIntoView({ block: top < 0 ? "start" : "nearest" });
  }, [mode]);

  const cup = currentCup(story);
  /** The camera is on, and the person is asked to come closer first. */
  const seating = mode === "calibrate" && seatLine !== "" && calStartRef.current == null;
  const inLine = mode === "count" || mode === "sign";
  /** All that a performer has to see stands at their own picture, so the eyes stay near the camera. */
  const look = glance({ mode, heard, away: away?.title ?? "", block: blockText, seating, seat: seatLine, pose, leftMs, lineLeftMs, cup, chinUp, eyesShut });
  const problem = failure ?? (away?.id === "waiting" ? null : away);
  /** One message at a time. While it is up, the line and its buttons wait. */
  const wall = leaving
    ? { title: "Turning the camera off.", detail: "" }
    : failure
      ? { title: failure.title, detail: failure.fixes.join(" ") }
      : away
        ? away
        : mode === "idle" && busy
          ? { title: "Opening the camera.", detail: calibration ? "This can take a few seconds." : CALIBRATION_PLAN }
          : running && !heard && mode === "calibrate"
            ? { title: "The camera is on. SmartSpectra is getting ready.", detail: calibration ? "" : CALIBRATION_PLAN }
            : mode === "idle"
              ? waitingLine(story)
              : null;
  const begun = linesRef.current.length > 0;
  const served = !story.over && story.served[story.index];
  const tried = !story.over && story.said[story.index].length > 0;
  const mood = mode === "sign" ? liveMood(story, seenNow) : guestMood(story, reaction);
  const frownNote = leftOut(story, 1) ? `${story.index === 0 ? FROWN_CUP_AHEAD : FROWN_CUP_OUT} ` : "";
  const pouring = mode === "reply" && !resumed && reaction !== null && reaction === cup.reactions[cup.wants];

  return (
    <main className="cup-page relative" onMouseDown={noStraySelection}>
      <video ref={videoRef} className="pointer-events-none absolute h-px w-px opacity-0" muted playsInline autoPlay aria-hidden="true" />
      <header className="cup-bar">
        <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-xl text-ink sm:text-2xl">
            Three Cups
          </h1>
          {running || mode === "over" ? (
            <p className="whitespace-nowrap text-sm font-semibold text-accent sm:uppercase">
              {clothSource(false).label}
              <span className="max-sm:hidden"> · SmartSpectra</span>
            </p>
          ) : null}
        </div>
        <div className="action-row">
          <SoundSwitch soundOn={soundOn} onToggle={toggle} />
          {running ? (
            <button type="button" className={buttonClass("ghost")} onClick={recalibrate} disabled={busy || inLine || away !== null}>
              Recalibrate
            </button>
          ) : null}
          <button type="button" className={buttonClass("secondary")} onClick={() => void leave()}>
            Home
          </button>
        </div>
      </header>

      <section className={`cup-stage cup-stage-live${running ? " cup-stage-quiet" : ""} cup-time-${story.index}${story.over ? " cup-stage-end" : ""}`}>
        <CupScene story={story} mood={mood} lift={mode === "sign" ? meters[cup.wants] : 0} pouring={pouring} cloth={cloth} shows={mode === "calibrate" ? pose : shows} />
        <div className="cup-bubble" ref={wordsRef}>
          <div aria-live="polite">
            {wall ? (
              <div className="cup-news" id="cup-wall">
                <p className="cup-quote">{wall.title}</p>
                {wall.detail ? <p className="mt-2 text-sm leading-snug text-muted">{wall.detail}</p> : null}
              </div>
            ) : null}
          </div>
          {mode === "idle" && !wall ? (
            <>
              <p className="cup-quote">Host a coffee ceremony in sign language.</p>
              <p className="mt-2 text-sm leading-snug text-muted">
                Sign one short line for each cup. SmartSpectra reads your brows and head from the webcam, and your guest answers what your face said. First it takes 7.5 seconds to learn your own brows.
              </p>
            </>
          ) : null}
          {seating && !wall ? (
            <>
              <p className="cup-quote">Before your guest learns your face</p>
              <p className="mt-2 text-base font-semibold leading-snug text-ink">{seatLine}</p>
              <p className="mt-1 text-sm text-muted">{SEAT_ANYWAY}</p>
            </>
          ) : null}
          {mode === "calibrate" && !wall && !seating ? (
            <>
              <p className="cup-quote">Your guest learns your face.</p>
              <p className="mt-2 text-sm leading-snug text-muted">This sets your own brow marks.</p>
            </>
          ) : null}
          {mode === "retry" ? (
            <>
              <p className="text-lg font-semibold leading-snug text-ink">{note.replace(FROWN_OFFER, "").trim()}</p>
              {note.includes(FROWN_OFFER) ? <p className="mt-3 text-base leading-snug text-ink">{FROWN_OFFER}</p> : null}
            </>
          ) : null}
          <div id="cup-line">{(mode === "ready" || inLine) && !wall ? <CupHeading story={story} withLine={false} /> : null}</div>
          {/* The region stays, so an answer that comes back after a restart is heard too. */}
          <div aria-live="polite">
            {mode === "reply" && !wall && reaction ? <GuestReply story={story} reaction={reaction} /> : null}
            {mode === "reply" && !wall && reaction ? <SameSigns story={story} /> : null}
            {mode === "reply" && !wall && !reaction ? (
              <>
                <p className="cup-quote">Your guest could not see your face.</p>
                <p className="mt-2 text-sm text-muted">{unseen}</p>
              </>
            ) : null}
            {mode === "over" && !wall ? <CupEnding story={story} /> : null}
          </div>
        </div>
        {mode === "idle" && !busy ? <CupRounds place="wall" /> : null}
        <SoundCaption text={caption} />
        <div ref={pictureRef} className={running && mode !== "over" ? "cup-camera" : "hidden"}>
          <div className="cup-frame">
            <canvas ref={canvasRef} width={640} height={480} role="img" aria-label="Mirrored camera preview with lines on the brows SmartSpectra reads. Not a saved photo." />
            {/* Spoken already: "Get ready." and "Sign now.", or the prompt of the calibration. */}
            {look.timer ? (
              <div className={`cup-timer cup-timer-${mode}`} aria-hidden="true">
                <p className="cup-left">
                  {look.timer.word} <strong>{look.timer.left}</strong>
                </p>
                <div className="cup-stitches">
                  {Array.from({ length: look.timer.of }, (_, at) => (
                    <i key={at} className={at < (look.timer?.left ?? 0) ? "cup-stitch-left" : undefined} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <div id="cup-do" className={`cup-do cup-do-${mode}`}>
            <p className="cup-do-big">
              {look.line ? <span className="sr-only">Sign: </span> : null}
              {look.big}
            </p>
            <div className="cup-do-row">
              {look.small ? (
                <p className="cup-do-small">
                  {look.face ? <FaceIcon face={look.face} /> : null}
                  {look.small}
                </p>
              ) : null}
              {mode === "sign" && !away && !blockText ? <p className="cup-sees">Guest sees: {FACE_NAME[seenNow]}</p> : null}
            </div>
          </div>
        </div>
      </section>
      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
      {/* The countdown is spoken as two short lines, so it is done before the signing starts. */}
      <p className="sr-only" aria-live="polite">
        {mode === "calibrate" ? (seating ? `${seatLine} ${SEAT_ANYWAY}` : eyesShut ? EYES_OPEN : prompt) : mode === "retry" ? note : mode === "count" ? "Get ready." : mode === "sign" ? "Sign now." : ""}
      </p>
      {running && !story.over && mode !== "calibrate" && mode !== "retry" ? (
        <TableMeter cup={cup} meters={meters} seen={faceHere} noFrown={story.noFrown === true} />
      ) : null}

      {mode === "over" ? <CeremonyRecord story={story} panels={cloth} picked={false} /> : null}
      <div className="mt-3">
          <div role="status">
            {running && mode !== "over" && !wall && wrongPoints ? (
              <div className="points-wrong mb-3">
                <p className="text-lg font-semibold leading-snug">{wrongPoints}</p>
                <p className="mt-1 text-base leading-snug">
                  {POINTS_WHY} Your guest may misread you until that is fixed. Go home, run Camera test, and save its results.
                </p>
              </div>
            ) : null}
          </div>
          <p role="status" className="text-base font-semibold leading-snug text-ink [&:not(:empty)]:mb-2">
            {running && mode !== "over" && !wall ? slowLine : ""}
          </p>
          {mode === "reply" && reaction ? <p id="cup-why" className="text-lg font-semibold leading-snug text-ink">{reaction.why}</p> : null}
          {(mode === "ready" || inLine) && !wall ? (
            <p className="text-lg font-semibold leading-snug text-ink">
              {inLine ? "" : frownNote}
              {chinUp && cup.reads === "brows" ? CHIN_UP : eyesShut && mode === "sign" ? EYES_OPEN : inLine ? "Your face weaves the cloth while you sign." : `${cup.wants === "lowered" ? "Frown as hard as in the calibration." : `The table edge follows your ${cup.reads === "brows" ? "brows" : "head"}.`} ${story.noFrown === true && cup.reads === "brows" ? "The diamond is your mark." : "The diamonds are your marks."}`}
            </p>
          ) : null}
      <div className="action-row mt-3">
        {problem && !leaving ? (
          <NextButton
            key={problem.id}
            describedBy="cup-wall"
            onClick={() => {
              if (!step(performance.now())) return;
              if (failure?.action === "settings") void leave(onSettings);
              else void start();
            }}
          >
            {failure?.actionLabel ?? "Restart Camera"}
          </NextButton>
        ) : null}
        {!running && !failure && mode !== "over" ? (
          <button type="button" className={buttonClass("primary")} onClick={() => void start()} disabled={busy || leaving}>
            Start
          </button>
        ) : null}
        {problem || (!running && mode !== "over") ? (
          <button type="button" className={buttonClass("secondary")} onClick={() => void leave(onPreview)} disabled={busy || leaving}>
            Try it without a camera
          </button>
        ) : null}
        {mode === "retry" && !wall ? (
          <NextButton onClick={() => step(performance.now()) && resetCalibration()}>Try again</NextButton>
        ) : null}
        {mode === "retry" && !wall && mayGoOn() ? (
          <button type="button" className={buttonClass("secondary")} onClick={() => step(performance.now()) && goOnWithoutFrown()}>
            Go on without the frown
          </button>
        ) : null}
        {mode === "ready" && !wall ? (
          <NextButton key={`ready-${story.index}`} describedBy="cup-line cup-do" onClick={() => step(performance.now()) && beginLine()}>
            Sign the line
          </NextButton>
        ) : null}
        {(mode === "ready" && !wall) || (mode === "reply" && !served) ? (
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={() => setShows(shows ? null : cup.wants)}
          >
            {shows ? "Stop showing" : "Show me the face"}
          </button>
        ) : null}
        {mode === "reply" && !served ? (
          <NextButton describedBy={reaction ? "cup-why" : undefined} onClick={() => step(performance.now()) && beginLine()}>
            {reaction ? cup.retry : "Try again"}
          </NextButton>
        ) : null}
        {mode === "reply" && served ? (
          <NextButton describedBy="cup-why" onClick={() => step(performance.now()) && goOn()}>
            {story.index === 2 ? "Finish" : "Next cup"}
          </NextButton>
        ) : null}
        {mode === "reply" && served ? (
          <button type="button" className={buttonClass("secondary")} onClick={() => step(performance.now()) && beginLine()}>
            Try another face
          </button>
        ) : null}
        {mode === "reply" && !served && tried ? (
          <button type="button" className={buttonClass("secondary")} onClick={() => step(performance.now()) && goOn()}>
            {story.index === 2 ? "Finish" : "Skip this cup"}
          </button>
        ) : null}
        {mode === "over" || (mode === "idle" && begun && !failure && !busy) ? (
          <button
            type="button"
            className={buttonClass(mode === "over" ? "primary" : "secondary")}
            onClick={() => step(performance.now()) && startOver()}
          >
            Start over
          </button>
        ) : null}
        {mode === "over" || mode === "retry" || failure || (mode === "idle" && begun && !busy) ? (
          <button type="button" className={buttonClass("secondary")} onClick={() => void saveReport()}>
            Save run report
          </button>
        ) : null}
      </div>
          {mode === "over" ? null : (
            <CameraChoice cameraId={cameraId} onChange={chooseCamera} inUse={inUse} onStop={inLine ? undefined : changeCamera} busy={busy || leaving} phoneHelp={false} />
          )}
          <p className="break-all text-sm text-muted [&:not(:empty)]:mt-2" role="status">
            {savedLine}
          </p>
          {unsaved && (mode === "over" || (mode === "idle" && !busy)) ? (
            <p className="mt-2 text-sm text-muted">This run is not saved. It stays here until you press Start over or close the app.</p>
          ) : null}
      </div>
      {mode === "idle" && !busy ? <CupRounds place="below" /> : null}
      <StatusLine text={mode === "retry" ? "" : note} className="text-sm text-accent" />

      <CupNote>Esc goes home and turns the camera off.</CupNote>
    </main>
  );
}
