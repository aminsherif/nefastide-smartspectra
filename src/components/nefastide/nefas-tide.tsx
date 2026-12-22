import { useCallback, useEffect, useRef, useState } from "react";
import { Settings, Waves } from "lucide-react";
import {
  GENTLE_START_PERIOD_MS,
  breathPhase,
  breathsPerMin,
  followBreathPeriod,
  mergeTraceSamples,
  peakToPeakIntervals,
  periodAfterCycle,
  restingPeriodMs,
  samplesFromTrace,
  settledBreathPeriod,
  tideFollowAction,
  traceSpanMs,
} from "@/pacer.mjs";
import {
  CALIBRATION_MS,
  calibrationRemaining,
  gatedDisplay,
  normalizeReadiness,
  pacerMayFollow,
} from "@/stability-gate.mjs";
import {
  LOCALE_LABELS,
  LOCALES,
  cueFromValidation,
  formatMark,
  formatSettle,
  formatWarm,
  speechLang,
  translate,
} from "@/i18n.mjs";
import { hintSaysTalking, metricStale, packetTalking, vitalWindow } from "@/vital-gate.mjs";
import { cameraListNote } from "@/consent-gate.mjs";
import {
  cameraValueKey,
  frameOriginAllowed,
  livePinKey,
  lowFpsGate,
  pillDetailText,
  sessionEndEffects,
} from "@/label-truth.mjs";
import {
  emptySpeechState,
  pickVoice,
  planSpeech,
  showCaptionFallback,
  speechFinished,
} from "@/speech-queue.mjs";
import { createTideAudio, type TideAudio } from "@/components/nefastide/tide-audio";
import { TidePool, type TideHandle } from "@/components/nefastide/tide-pool";
import type { BridgeEvent, DesktopBridge } from "@/components/nefastide/bridge";
import { replayMoment, sampleFrame, sampleTrace } from "@/sample-replay.mjs";
import { videoExtensionOk } from "@/recorded-file.mjs";
import {
  REDUCED_MOTION_QUERY,
  escapeAction,
  homeBlockNote,
  joinLiveLines,
  meterValue,
  modeCopyKey,
  prefsWithoutKey,
  shortcutFeedback,
  shortcutWhilePending,
  spaceKeyAction,
  splitLegacyPrefs,
  stopCopyKey,
} from "@/a11y.mjs";

type Locale = "en" | "am" | "om";
type Screen = "home" | "timer" | "live";
type Run = "idle" | "marking" | "calibrating" | "guiding" | "paused";

const PREFS_KEY = "nefastide.prefs";
const PRIVACY_DOC = "https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy";

type Prefs = {
  locale: Locale;
  speech: boolean;
  speakTide: boolean;
  sound: boolean;
  phaseChime: boolean;
  statusCues: boolean;
  cameraId: string;
  breathingOnly: boolean;
  rememberKey: boolean;
  showPreview: boolean;
};

const STATUS_KEY: Record<string, string> = {
  reconnecting: "reconnecting",
  reconnected: "reconnected",
  "key-rejected": "keyRejected",
  "key-missing": "keyMissing",
  credits: "credits",
  configuration: "configuration",
  "camera-unavailable": "cameraUnavailable",
  "low-fps": "lowFps",
  "fps-ok": "fpsOk",
  "session-error": "sessionError",
  "session-ended": "sessionEnded",
  "breathing-only": "breathingOnly",
  "consent-required": "consentRequired",
  "sdk-decoder-missing": "decoderMissing",
  "talking-off": "talkingOff",
  "file-missing": "fileMissing",
  "file-type": "fileType",
  "file-ended": "fileEnded",
  "file-starting": "fileStarting",
  "sdk-starting": "sdkStarting",
  "adult-required": "adultFile",
};

const FRAME_CUES = new Set([
  "faceCamera",
  "onePerson",
  "brighterLight",
  "softerLight",
  "moveCloser",
  "moveBack",
  "faceSize",
  "chestVisible",
  "faceLower",
  "faceHigher",
]);

const SOFT_STATUS = new Set([
  "breathing-only",
  "low-fps",
  "fps-ok",
  "talking-off",
  "sdk-starting",
  "file-starting",
]);

function loadPrefs(): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function isField(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable)
  );
}

type GuideName = "inhale" | "hold" | "exhale";

function smoothstep(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function swellFor(phase: GuideName, progress: number) {
  const eased = smoothstep(progress);
  if (phase === "hold") return 1;
  if (phase === "inhale") return eased;
  return 1 - eased;
}

type SpeechKind = "phase" | "status";
type QueuedSpeech = { text: string; locale: Locale; kind: SpeechKind };

let speechQueueState: { current: QueuedSpeech | null; queue: QueuedSpeech[] } = emptySpeechState();
let speechGeneration = 0;

function clearSpokenQueue() {
  speechGeneration += 1;
  speechQueueState = emptySpeechState();
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

function chosenVoice(lang: string): SpeechSynthesisVoice | null {
  const synth = window.speechSynthesis;
  if (!synth?.getVoices) return null;
  const voices = synth.getVoices();
  const picked = pickVoice(voices, lang);
  if (!picked || typeof picked !== "object") return null;
  const record = picked as { lang?: string; name?: string };
  return voices.find((voice) => voice.lang === record.lang && voice.name === record.name) ?? null;
}

function utterItem(item: QueuedSpeech, generation: number) {
  const synth = window.speechSynthesis;
  if (!synth || generation !== speechGeneration) return;
  const utterance = new SpeechSynthesisUtterance(item.text);
  utterance.lang = speechLang(item.locale);
  utterance.rate = 0.92;
  const voice = chosenVoice(utterance.lang);
  if (voice) utterance.voice = voice;
  let settled = false;
  const finish = () => {
    if (settled || generation !== speechGeneration) return;
    settled = true;
    const plan = speechFinished(speechQueueState);
    speechQueueState = plan.state;
    if (plan.speak) utterItem(plan.speak, generation);
  };
  utterance.onend = finish;
  utterance.onerror = finish;
  synth.speak(utterance);
}

function speakLine(text: string, locale: Locale, kind: SpeechKind = "status") {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const plan = planSpeech(speechQueueState, { text, locale, kind });
  speechQueueState = plan.state;
  if (plan.cancel) {
    speechGeneration += 1;
    window.speechSynthesis.cancel();
  }
  const next = plan.speak;
  if (!next) return;
  const generation = speechGeneration;
  const run = () => {
    if (generation !== speechGeneration) return;
    utterItem(next, generation);
  };
  // speechSynthesis ignores speak() in the same turn as cancel().
  if (plan.cancel) window.setTimeout(run, 0);
  else run();
}

function describedBy(...ids: Array<string | false | undefined>) {
  const value = ids.filter(Boolean).join(" ");
  return value || undefined;
}

export function NefasTide({ hosted = false }: { hosted?: boolean } = {}) {
  const [locale, setLocale] = useState<Locale>("en");
  const [speech, setSpeech] = useState(true);
  const [speakTide, setSpeakTide] = useState(true);
  const [sound, setSound] = useState(true);
  const [phaseChime, setPhaseChime] = useState(true);
  const [statusCues, setStatusCues] = useState(true);
  const [ended, setEnded] = useState(false);
  const [signalHz, setSignalHz] = useState<number | null>(null);
  const [signalLow, setSignalLow] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [seenAt, setSeenAt] = useState({ pulse: 0, breathingRate: 0, hrv: 0 });
  const [talking, setTalking] = useState(false);
  const [hold, setHold] = useState("");
  const [consent, setConsent] = useState(false);
  const [adultOk, setAdultOk] = useState(false);
  const [replayOn, setReplayOn] = useState(false);
  const [fileOn, setFileOn] = useState(false);
  const [filePath, setFilePath] = useState("");
  const [pending, setPending] = useState<"" | "live" | "file">("");
  const starting = pending !== "";
  const pendingRef = useRef<"" | "live" | "file">("");
  pendingRef.current = pending;
  const [sdkBusy, setSdkBusy] = useState(false);
  const [sdkInfo, setSdkInfo] = useState<Awaited<ReturnType<DesktopBridge["describeSdk"]>> | null>(
    null,
  );
  const [readinessNote, setReadinessNote] = useState("");
  const [summary, setSummary] = useState<{
    pulse: number | null;
    breathingRate: number | null;
    hrv: number | null;
  } | null>(null);
  const [poseKey, setPoseKey] = useState("");
  const [cameraId, setCameraId] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [rememberKey, setRememberKey] = useState(false);
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [breathingOnly, setBreathingOnly] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [desktop, setDesktop] = useState(false);
  const [cameras, setCameras] = useState<{ id: string; name: string | null }[]>([]);
  const [camerasListed, setCamerasListed] = useState(false);
  const [cameraListFailed, setCameraListFailed] = useState(false);
  const [keyVaultNote, setKeyVaultNote] = useState("");
  const [screen, setScreen] = useState<Screen>("home");
  const [run, setRun] = useState<Run>("idle");
  const [coach, setCoach] = useState("");
  const [banner, setBanner] = useState("");
  const [spoken, setSpoken] = useState("");
  const [phase, setPhase] = useState<GuideName>("inhale");
  const [guidePhase, setGuidePhase] = useState<GuideName>("inhale");
  const [readiness, setReadiness] = useState("");
  const [tideLocked, setTideLocked] = useState(false);
  const [paceSource, setPaceSource] = useState("");
  const [fpsHeld, setFpsHeld] = useState(false);
  const [talkingGuardOff, setTalkingGuardOff] = useState(false);
  const [pace, setPace] = useState("");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [metrics, setMetrics] = useState<{
    pulse: number | null;
    breathingRate: number | null;
    hrv: number | null;
  }>({
    pulse: null,
    breathingRate: null,
    hrv: null,
  });
  const [reduced, setReduced] = useState(false);
  const [voicesChecked, setVoicesChecked] = useState(false);
  const [voiceList, setVoiceList] = useState<SpeechSynthesisVoice[]>([]);
  const [prefsReady, setPrefsReady] = useState(false);

  const screenRef = useRef<Screen>("home");
  const runRef = useRef<Run>("idle");
  const localeRef = useRef<Locale>("en");
  const speechRef = useRef(true);
  const speakTideRef = useRef(false);
  const soundRef = useRef(true);
  const phaseChimeRef = useRef(true);
  const statusCuesRef = useRef(true);
  const hostedBootRef = useRef(false);
  const lastStatusAtRef = useRef(0);
  const mediaReadyRef = useRef(!hosted);
  const settingsRef = useRef(false);
  const periodRef = useRef(GENTLE_START_PERIOD_MS);
  const anchorRef = useRef(0);
  const pauseAtRef = useRef(0);
  const previousRunRef = useRef<Run>("guiding");
  const tapsRef = useRef<number[]>([]);
  const samplesRef = useRef<{ t: number; value: number }[]>([]);
  const lockedRef = useRef(false);
  const paceSourceRef = useRef("");
  const fpsHeldRef = useRef(false);
  const acceptRef = useRef(true);
  const genRef = useRef(0);
  const calibrationStartRef = useRef(0);
  const saidWaitRef = useRef(false);
  const lastCueRef = useRef("");
  const lastCueAtRef = useRef(0);
  const lastCountdownRef = useRef<number | null>(null);
  const phaseRef = useRef<GuideName>("inhale");
  const guidePhaseRef = useRef<GuideName>("inhale");
  const reducedRef = useRef(false);
  const driftRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const audioRef = useRef<TideAudio | null>(null);
  const tideRef = useRef<TideHandle | null>(null);
  const replayOnRef = useRef(false);
  const fileOnRef = useRef(false);
  const stopKindRef = useRef<"camera" | "file" | "script">("script");
  const spokenTimer = useRef<number | null>(null);
  const spokenBatch = useRef<string[]>([]);
  const announceRef = useRef<(line: string) => void>(() => {});
  const showCoachRef = useRef<(line: string) => void>(() => {});
  const showBannerRef = useRef<(line: string) => void>(() => {});
  const replayTimerRef = useRef<number | null>(null);
  const liveStartRef = useRef(0);
  const talkingRef = useRef(false);
  const holdRef = useRef("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const meterRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlRef = useRef<HTMLButtonElement>(null);
  const apiRef = useRef({
    startGentle: () => {},
    startMarking: () => {},
    stopAll: () => {},
    startReplay: () => {},
    onSpace: () => {},
    say: (_key: string) => {},
    cueStatus: (_key: string, _force?: boolean) => {},
    confirmStop: () => {},
  });

  screenRef.current = screen;
  runRef.current = run;
  localeRef.current = locale;
  speechRef.current = speech;
  speakTideRef.current = speakTide;
  soundRef.current = sound;
  phaseChimeRef.current = phaseChime;
  statusCuesRef.current = statusCues;
  settingsRef.current = settingsOpen;
  reducedRef.current = reduced;
  phaseRef.current = phase;

  announceRef.current = (line: string) => {
    const nextLine = line.trim();
    if (!nextLine) return;
    if (!spokenBatch.current.includes(nextLine)) spokenBatch.current.push(nextLine);
    if (spokenTimer.current != null) window.clearTimeout(spokenTimer.current);
    spokenTimer.current = window.setTimeout(() => {
      spokenTimer.current = null;
      const next = joinLiveLines(spokenBatch.current);
      spokenBatch.current = [];
      if (next) setSpoken(next);
    }, 0);
  };
  showCoachRef.current = (line: string) => {
    setCoach(line);
    announceRef.current(line);
  };
  showBannerRef.current = (line: string) => {
    setBanner(line);
    if (line.trim()) announceRef.current(line);
  };

  const say = useCallback((key: string) => {
    const line = translate(localeRef.current, key);
    showCoachRef.current(line);
    if (speechRef.current && mediaReadyRef.current) speakLine(line, localeRef.current);
  }, []);

  const sayCue = useCallback(
    (key: string) => {
      const now = Date.now();
      if (key === "ready" && lastCueRef.current === "ready") return;
      if (key === lastCueRef.current && now - lastCueAtRef.current < 8000) return;
      lastCueRef.current = key;
      lastCueAtRef.current = now;
      say(key);
    },
    [say],
  );

  const cueStatus = useCallback((key: string, force = false) => {
    const now = Date.now();
    if (!force && now - lastStatusAtRef.current < 2500) return;
    lastStatusAtRef.current = now;
    const line = translate(localeRef.current, key);
    showCoachRef.current(line);
    announceRef.current(line);
    if (!statusCuesRef.current || !mediaReadyRef.current) return;
    speakLine(line, localeRef.current);
    const kind = key === "breathLocked" ? "lock" : "warn";
    try {
      if (!audioRef.current) audioRef.current = createTideAudio();
      void audioRef.current
        .resume()
        .then(() => audioRef.current?.statusChime(kind))
        .catch(() => {});
    } catch {
      /* audio can wait for a gesture */
    }
  }, []);

  const confirmStop = useCallback(() => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      osc.frequency.setValueAtTime(220, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
      window.setTimeout(() => void ctx.close(), 500);
    } catch {
      /* no audio device */
    }
    const line = translate(localeRef.current, stopCopyKey(stopKindRef.current));
    showCoachRef.current(line);
    announceRef.current(line);
    if (statusCuesRef.current) speakLine(line, localeRef.current);
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, []);

  const ensureAudio = useCallback(async () => {
    if (!soundRef.current || !mediaReadyRef.current) return;
    try {
      if (!audioRef.current) audioRef.current = createTideAudio();
      await audioRef.current.resume();
    } catch {
      /* the browser can block audio until a gesture */
    }
  }, []);

  const tick = useCallback(
    (now: number) => {
      if (runRef.current !== "guiding" && runRef.current !== "calibrating") {
        rafRef.current = null;
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
      if (liveStartRef.current) {
        const sec = Math.floor((Date.now() - liveStartRef.current) / 1000);
        setElapsedSec((current) => (current === sec ? current : sec));
      }
      if (runRef.current === "calibrating") {
        const remaining = calibrationRemaining(calibrationStartRef.current, Date.now(), false);
        const seconds = Math.ceil(remaining / 1000);
        const progress = 1 - remaining / CALIBRATION_MS;
        tideRef.current?.setSettle(Math.min(1, Math.max(0, progress)));
        tideRef.current?.setLevel(0.22, 0, false);
        if (seconds !== lastCountdownRef.current) {
          const first = lastCountdownRef.current == null;
          lastCountdownRef.current = seconds;
          setCountdown(seconds);
          if (first || seconds === 0 || seconds % 10 === 0) {
            announceRef.current(formatSettle(localeRef.current, seconds));
          }
          if (seconds === 0 && !saidWaitRef.current) {
            saidWaitRef.current = true;
            say("waiting");
          }
        }
        return;
      }
      tideRef.current?.setSettle(null);
      let elapsed = now - anchorRef.current;
      if (elapsed >= periodRef.current) {
        periodRef.current = periodAfterCycle(
          periodRef.current,
          screenRef.current === "timer" ? "timer" : "live",
        );
        anchorRef.current = now;
        elapsed = 0;
      }
      const step = breathPhase(elapsed, periodRef.current);
      const swell = swellFor(step.phase, step.progress);
      const meter = meterRef.current;
      if (meter) {
        const next = String(meterValue(swell));
        if (meter.getAttribute("aria-valuenow") !== next) meter.setAttribute("aria-valuenow", next);
      }
      if (!reducedRef.current) driftRef.current += 0.012;
      tideRef.current?.setLevel(0.16 + swell * 0.78, driftRef.current, !reducedRef.current);
      if (soundRef.current) audioRef.current?.setSwell(swell);
      if (step.phase !== guidePhaseRef.current) {
        guidePhaseRef.current = step.phase;
        phaseRef.current = step.phase;
        setGuidePhase(step.phase);
        setPhase(step.phase);
        announceRef.current(translate(localeRef.current, step.phase));
        if (soundRef.current && phaseChimeRef.current) {
          audioRef.current?.chime(step.phase);
        }
        const voicePhase = speechRef.current && speakTideRef.current;
        if (voicePhase) speakLine(translate(localeRef.current, step.phase), localeRef.current, "phase");
      }
      const bpm = breathsPerMin(periodRef.current);
      if (bpm != null) {
        const paceKey =
          screenRef.current === "live"
            ? paceSourceRef.current === "rate"
              ? "paceFromRate"
              : "paceFromTrace"
            : "guidedPace";
        const line = `${translate(localeRef.current, paceKey)} ${bpm.toFixed(1)} ${translate(localeRef.current, "perMinute")}`;
        setPace((current) => (current === line ? current : line));
      }
    },
    [say],
  );

  const startLoop = useCallback(() => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const clearReplay = useCallback(() => {
    replayOnRef.current = false;
    if (replayTimerRef.current != null) window.clearInterval(replayTimerRef.current);
    replayTimerRef.current = null;
    setReplayOn(false);
  }, []);

  const stopAll = useCallback(() => {
    stopKindRef.current =
      fileOnRef.current && !replayOnRef.current
        ? "file"
        : replayOnRef.current
          ? "script"
          : "camera";
    genRef.current += 1;
    stopLoop();
    audioRef.current?.stop();
    audioRef.current = null;
    clearSpokenQueue();
    void window.nefastide?.stopLive();
    clearReplay();
    fileOnRef.current = false;
    setFileOn(false);
    setPending("");
    setReadinessNote("");
    setSummary(null);
    setPoseKey("");
    screenRef.current = "home";
    runRef.current = "idle";
    lockedRef.current = false;
    acceptRef.current = true;
    samplesRef.current = [];
    tapsRef.current = [];
    setScreen("home");
    setRun("idle");
    showBannerRef.current("");
    setPreviewReady(false);
    setCountdown(null);
    setPace("");
    setMetrics({ pulse: null, breathingRate: null, hrv: null });
    setTideLocked(false);
    paceSourceRef.current = "";
    setPaceSource("");
    fpsHeldRef.current = false;
    setFpsHeld(false);
    setTalkingGuardOff(false);
    setReadiness("");
    setSignalHz(null);
    setSignalLow(false);
    setElapsedSec(0);
    setSeenAt({ pulse: 0, breathingRate: 0, hrv: 0 });
    setTalking(false);
    setHold("");
    setEnded(false);
    liveStartRef.current = 0;
    talkingRef.current = false;
    holdRef.current = "";
    setGuidePhase("inhale");
    guidePhaseRef.current = "inhale";
    showCoachRef.current("");
  }, [clearReplay, stopLoop]);

  const startGentle = useCallback(() => {
    stopLoop();
    periodRef.current = GENTLE_START_PERIOD_MS;
    anchorRef.current = performance.now();
    screenRef.current = "timer";
    runRef.current = "guiding";
    setScreen("timer");
    setRun("guiding");
    showBannerRef.current("");
    setPhase("inhale");
    say("gentleStarted");
    void ensureAudio();
    startLoop();
  }, [ensureAudio, say, startLoop, stopLoop]);

  const startMarking = useCallback(() => {
    stopLoop();
    tapsRef.current = [];
    screenRef.current = "timer";
    runRef.current = "marking";
    setScreen("timer");
    setRun("marking");
    setPace("");
    showBannerRef.current("");
    say("markPrompt");
  }, [say, stopLoop]);

  const recordTap = useCallback(() => {
    const taps = tapsRef.current;
    taps.push(performance.now());
    if (taps.length < 3) {
      const line = formatMark(localeRef.current, taps.length);
      showCoachRef.current(line);
      if (speechRef.current) speakLine(line, localeRef.current);
      return;
    }
    const first = taps[0] ?? 0;
    const second = taps[1] ?? 0;
    const third = taps[2] ?? 0;
    const period = restingPeriodMs([second - first, third - second]);
    if (period == null) {
      tapsRef.current = [];
      say("uneven");
      return;
    }
    periodRef.current = period;
    anchorRef.current = performance.now();
    runRef.current = "guiding";
    setRun("guiding");
    setPhase("inhale");
    say("rhythmStarted");
    void ensureAudio();
    startLoop();
  }, [ensureAudio, say, startLoop]);

  const pause = useCallback(() => {
    previousRunRef.current = runRef.current === "paused" ? previousRunRef.current : runRef.current;
    pauseAtRef.current = performance.now();
    runRef.current = "paused";
    setRun("paused");
    stopLoop();
    audioRef.current?.setSwell(0);
    if (statusCuesRef.current) cueStatus("paused", true);
    else say("paused");
  }, [cueStatus, say, stopLoop]);

  const resume = useCallback(() => {
    const delta = performance.now() - pauseAtRef.current;
    const previous = previousRunRef.current === "calibrating" ? "calibrating" : "guiding";
    if (previous === "calibrating") {
      calibrationStartRef.current += delta;
      if (liveStartRef.current) liveStartRef.current += delta;
      runRef.current = "calibrating";
      setRun("calibrating");
      startLoop();
      if (statusCuesRef.current) cueStatus("resumed", true);
      return;
    }
    anchorRef.current += delta;
    if (liveStartRef.current) liveStartRef.current += delta;
    runRef.current = "guiding";
    setRun("guiding");
    void ensureAudio();
    startLoop();
    if (statusCuesRef.current) cueStatus("resumed", true);
  }, [cueStatus, ensureAudio, startLoop]);

  const applyMetrics = useCallback(
    (frame: unknown, timestampUs: number) => {
      if (!acceptRef.current || screenRef.current !== "live") return;
      if (!frameOriginAllowed(replayOnRef.current, frame)) return;
      if (fpsHeldRef.current) return;
      if (holdRef.current) {
        setMetrics({ pulse: null, breathingRate: null, hrv: null });
        return;
      }
      const display = gatedDisplay(frame);
      const personTalking = packetTalking(frame) || talkingRef.current;
      if (packetTalking(frame)) {
        talkingRef.current = true;
        setTalking(true);
      } else if (
        frame &&
        typeof frame === "object" &&
        "talking" in frame &&
        frame.talking === false
      ) {
        talkingRef.current = false;
        setTalking(false);
      }
      setMetrics(
        personTalking
          ? { pulse: null, breathingRate: null, hrv: null }
          : {
              pulse: display.pulse,
              breathingRate: display.breathingRate,
              hrv: display.hrv,
            },
      );
      if (personTalking) return;
      const nowSeen = Date.now();
      setSeenAt((prev) => {
        const next = {
          pulse:
            display.pulse != null && display.pulse > 0 && nowSeen - prev.pulse > 250
              ? nowSeen
              : prev.pulse,
          breathingRate:
            display.breathingRate != null &&
            display.breathingRate > 0 &&
            nowSeen - prev.breathingRate > 250
              ? nowSeen
              : prev.breathingRate,
          hrv:
            display.hrv != null && display.hrv > 0 && nowSeen - prev.hrv > 250 ? nowSeen : prev.hrv,
        };
        if (
          next.pulse === prev.pulse &&
          next.breathingRate === prev.breathingRate &&
          next.hrv === prev.hrv
        )
          return prev;
        return next;
      });
      if (runRef.current === "paused") return;
      const rateOk = display.feedsPacer === true && display.breathingRate != null;
      if (!rateOk || !pacerMayFollow(display.feedsPacer)) return;
      const breathing = (frame as { breathing?: { upperTrace?: unknown } } | null)?.breathing;
      const extra = samplesFromTrace(breathing?.upperTrace, timestampUs);
      if (extra.length > 0) samplesRef.current = mergeTraceSamples(samplesRef.current, extra);
      const decision = followBreathPeriod({
        tracePeriodMs: settledBreathPeriod(peakToPeakIntervals(samplesRef.current)),
        breathingRate: display.breathingRate,
        traceSpanMs: traceSpanMs(samplesRef.current),
        waitedMs: liveStartRef.current ? Date.now() - liveStartRef.current : 0,
        rateStable: true,
      });
      const action = tideFollowAction({
        paused: false,
        locked: lockedRef.current,
        periodMs: periodRef.current,
        source: paceSourceRef.current,
        next: decision,
      });
      if (!action.update && !action.lock) return;
      const previousSource = paceSourceRef.current;
      periodRef.current = action.periodMs ?? periodRef.current;
      paceSourceRef.current = action.source;
      setPaceSource(action.source);
      if (!action.lock) {
        if (action.source && action.source !== previousSource) {
          const changedKey = action.source === "rate" ? "breathLockedRate" : "breathLockedTrace";
          announceRef.current(translate(localeRef.current, changedKey));
        }
        return;
      }
      lockedRef.current = true;
      setTideLocked(true);
      anchorRef.current = performance.now();
      runRef.current = "guiding";
      setRun("guiding");
      setCountdown(null);
      const lockedKey = action.source === "rate" ? "breathLockedRate" : "breathLockedTrace";
      announceRef.current(translate(localeRef.current, lockedKey));
      cueStatus(lockedKey, true);
      if (action.start) {
        void ensureAudio();
        startLoop();
      }
    },
    [cueStatus, ensureAudio, startLoop],
  );

  const startReplay = useCallback(() => {
    if (shortcutWhilePending(pendingRef.current, "r") === "ignore") return;
    setPending("");
    const generation = (genRef.current += 1);
    stopLoop();
    audioRef.current?.stop();
    audioRef.current = null;
    clearSpokenQueue();
    if (replayTimerRef.current != null) window.clearInterval(replayTimerRef.current);
    replayTimerRef.current = null;
    lockedRef.current = false;
    acceptRef.current = true;
    samplesRef.current = [];
    tapsRef.current = [];
    replayOnRef.current = true;
    fileOnRef.current = false;
    setFileOn(false);
    setSummary(null);
    setPoseKey("");
    setReadinessNote("");
    liveStartRef.current = Date.now();
    talkingRef.current = false;
    screenRef.current = "live";
    runRef.current = "guiding";
    periodRef.current = GENTLE_START_PERIOD_MS;
    anchorRef.current = performance.now();
    phaseRef.current = "inhale";
    guidePhaseRef.current = "inhale";
    setReplayOn(true);
    setScreen("live");
    setRun("guiding");
    showBannerRef.current(translate(localeRef.current, "sampleReplay"));
    setPreviewReady(false);
    setCountdown(null);
    setPace("");
    setMetrics({ pulse: null, breathingRate: null, hrv: null });
    setTideLocked(false);
    paceSourceRef.current = "";
    setPaceSource("");
    fpsHeldRef.current = false;
    setFpsHeld(false);
    setTalkingGuardOff(false);
    setReadiness("");
    setSignalHz(null);
    setSignalLow(false);
    setElapsedSec(0);
    setSeenAt({ pulse: 0, breathingRate: 0, hrv: 0 });
    setTalking(false);
    setHold("");
    holdRef.current = "";
    setEnded(false);
    setPhase("inhale");
    setGuidePhase("inhale");
    say("centerFace");
    void ensureAudio();
    startLoop();
    const pump = () => {
      if (!replayOnRef.current || screenRef.current !== "live") return;
      const moment = replayMoment(Date.now() - liveStartRef.current);
      holdRef.current = moment.quiet ? "" : moment.hold;
      setHold(moment.quiet ? "" : moment.hold);
      talkingRef.current = moment.talking;
      setTalking(moment.talking);
      if (moment.quiet) return;
      if (moment.hold === "frame") announceRef.current(translate(localeRef.current, "centerFace"));
      else if (moment.hold === "talk") announceRef.current(translate(localeRef.current, "talking"));
      else if (moment.hold === "move")
        announceRef.current(translate(localeRef.current, "holdStill"));
      if (moment.hold) apiRef.current.cueStatus("signalPaused");
      const stamp = sampleFrame(sampleTrace()).timestampUs;
      applyMetrics(moment.frame, stamp);
    };
    void (async () => {
      try {
        await window.nefastide?.stopLive();
      } catch {
        /* a camera that is already off can still leave the scripted clock */
      }
      if (generation !== genRef.current || !replayOnRef.current) return;
      pump();
      if (generation !== genRef.current || !replayOnRef.current) return;
      replayTimerRef.current = window.setInterval(pump, 1000);
    })();
  }, [applyMetrics, ensureAudio, say, startLoop, stopLoop]);

  const beginLive = useCallback(async () => {
    if (!adultOk || !consent) {
      say(!adultOk ? "adultRequired" : "consentRequired");
      return;
    }
    const bridge = window.nefastide;
    if (!bridge?.isDesktop) {
      showBannerRef.current(translate(localeRef.current, "desktopOnly"));
      say("desktopOnly");
      return;
    }
    const gen = ++genRef.current;
    setPending("live");
    fpsHeldRef.current = false;
    setFpsHeld(false);
    setTalkingGuardOff(false);
    try {
      clearReplay();
      replayOnRef.current = false;
      fileOnRef.current = false;
      setFileOn(false);
      showBannerRef.current(translate(localeRef.current, "sdkStarting"));
      const ready = await bridge.checkReadiness({
        apiKey,
        breathingOnly,
        adultConfirmed: true,
        cameraConsent: true,
      });
      if (gen !== genRef.current) return;
      if (ready.message === "key-missing") {
        showBannerRef.current(translate(localeRef.current, "keyMissing"));
        say("keyMissing");
        return;
      }
      const verdict = normalizeReadiness(ready.verdict);
      setReadiness(verdict);
      setReadinessNote(typeof ready.reason === "string" ? ready.reason : "");
      if (verdict === "Blocked" || verdict === "Inconclusive") {
        const key = verdict === "Blocked" ? "blocked" : "inconclusive";
        showBannerRef.current(translate(localeRef.current, key));
        say(key);
        return;
      }
      if (verdict === "Limited") say("limitedContinue");
      const started = await bridge.startLive({
        apiKey,
        cameraId,
        breathingOnly,
        showPreview,
        adultConfirmed: true,
        cameraConsent: true,
      });
      if (gen !== genRef.current) return;
      if (!started.ok) {
        const key = STATUS_KEY[started.message ?? ""] ?? "sessionError";
        showBannerRef.current(translate(localeRef.current, key));
        say(key);
        return;
      }
      setSummary(null);
      setPoseKey("");
      lockedRef.current = false;
      acceptRef.current = true;
      samplesRef.current = [];
      saidWaitRef.current = false;
      lastCountdownRef.current = null;
      screenRef.current = "live";
      runRef.current = "calibrating";
      setEnded(false);
      setScreen("live");
      setRun("calibrating");
      showBannerRef.current("");
      setMetrics({ pulse: null, breathingRate: null, hrv: null });
      setPreviewReady(false);
      setCountdown(null);
      setTideLocked(false);
      paceSourceRef.current = "";
      setPaceSource("");
      setSignalHz(null);
      setSignalLow(false);
      calibrationStartRef.current = Date.now();
      liveStartRef.current = Date.now();
      talkingRef.current = false;
      holdRef.current = "";
      setElapsedSec(0);
      setSeenAt({ pulse: 0, breathingRate: 0, hrv: 0 });
      setTalking(false);
      setHold("");
      say("calibrating");
      startLoop();
    } finally {
      if (gen === genRef.current) setPending("");
    }
  }, [adultOk, apiKey, breathingOnly, cameraId, clearReplay, consent, say, showPreview, startLoop]);

  const beginFile = useCallback(async () => {
    if (!adultOk) {
      say("adultFile");
      return;
    }
    if (!videoExtensionOk(filePath)) {
      showBannerRef.current(
        translate(localeRef.current, filePath.trim() ? "fileType" : "fileEmpty"),
      );
      say(filePath.trim() ? "fileType" : "fileEmpty");
      return;
    }
    const bridge = window.nefastide;
    if (!bridge?.isDesktop || !bridge.startRecordedFile) {
      showBannerRef.current(translate(localeRef.current, "desktopOnly"));
      say("desktopOnly");
      return;
    }
    const gen = ++genRef.current;
    setPending("file");
    fpsHeldRef.current = false;
    setFpsHeld(false);
    setTalkingGuardOff(false);
    try {
      clearReplay();
      replayOnRef.current = false;
      showBannerRef.current(translate(localeRef.current, "fileStarting"));
      const started = await bridge.startRecordedFile({
        apiKey,
        videoPath: filePath,
        breathingOnly,
        showPreview,
        adultConfirmed: true,
      });
      if (gen !== genRef.current) return;
      if (!started.ok) {
        fileOnRef.current = false;
        setFileOn(false);
        const key = modeCopyKey(STATUS_KEY[started.message ?? ""] ?? "sessionError", true);
        showBannerRef.current(translate(localeRef.current, key));
        say(key);
        return;
      }
      fileOnRef.current = true;
      setFileOn(true);
      setSummary(null);
      setPoseKey("");
      setReadinessNote("");
      lockedRef.current = false;
      acceptRef.current = true;
      samplesRef.current = [];
      saidWaitRef.current = false;
      lastCountdownRef.current = null;
      screenRef.current = "live";
      runRef.current = "calibrating";
      setEnded(false);
      setScreen("live");
      setRun("calibrating");
      showBannerRef.current("");
      setMetrics({ pulse: null, breathingRate: null, hrv: null });
      setPreviewReady(false);
      setCountdown(null);
      setTideLocked(false);
      paceSourceRef.current = "";
      setPaceSource("");
      setReadiness("");
      setSignalHz(null);
      setSignalLow(false);
      calibrationStartRef.current = Date.now();
      liveStartRef.current = Date.now();
      talkingRef.current = false;
      holdRef.current = "";
      setElapsedSec(0);
      setSeenAt({ pulse: 0, breathingRate: 0, hrv: 0 });
      setTalking(false);
      setHold("");
      say("fileWaiting");
      startLoop();
    } finally {
      if (gen === genRef.current) setPending("");
    }
  }, [adultOk, apiKey, breathingOnly, clearReplay, filePath, say, showPreview, startLoop]);

  const chooseFile = useCallback(() => {
    void window.nefastide?.pickVideoFile?.().then((result) => {
      if (result?.ok && result.path) setFilePath(result.path);
    });
  }, []);

  const readSdk = useCallback(async () => {
    const bridge = window.nefastide;
    if (!bridge?.describeSdk) return;
    setSdkBusy(true);
    try {
      const info = await bridge.describeSdk();
      setSdkInfo(info);
    } finally {
      setSdkBusy(false);
    }
  }, []);

  const noteKeySave = useCallback(
    (result: { ok?: boolean; message?: string } | undefined) => {
      if (result?.ok) {
        setHasSavedKey(true);
        setKeyVaultNote("");
        return;
      }
      setHasSavedKey(false);
      if (result?.message === "key-store-unavailable") {
        setRememberKey(false);
        setKeyVaultNote(translate(localeRef.current, "keyStoreUnavailable"));
        say("keyStoreUnavailable");
      }
    },
    [say],
  );
  const noteKeySaveRef = useRef(noteKeySave);
  noteKeySaveRef.current = noteKeySave;

  const probeReady = useCallback(async () => {
    const bridge = window.nefastide;
    if (!bridge?.isDesktop) return;
    if (!adultOk || !consent) {
      say(!adultOk ? "adultRequired" : "consentRequired");
      return;
    }
    setSdkBusy(true);
    try {
      const ready = await bridge.checkReadiness({
        apiKey,
        breathingOnly,
        adultConfirmed: true,
        cameraConsent: true,
      });
      if (ready.message === "consent-required") {
        say("consentRequired");
        return;
      }
      setReadiness(normalizeReadiness(ready.verdict));
      setReadinessNote(typeof ready.reason === "string" ? ready.reason : "");
      if (ready.message === "key-missing") say("keyMissing");
    } finally {
      setSdkBusy(false);
    }
  }, [adultOk, apiKey, breathingOnly, consent, say]);

  const onSpace = useCallback(() => {
    const current = runRef.current;
    if (screenRef.current === "home") {
      startGentle();
      return;
    }
    if (current === "marking") {
      recordTap();
      return;
    }
    if (current === "guiding" || current === "calibrating") {
      pause();
      return;
    }
    if (current === "paused") resume();
  }, [pause, recordTap, resume, startGentle]);

  useEffect(() => {
    apiRef.current.startGentle = startGentle;
    apiRef.current.startMarking = startMarking;
    apiRef.current.stopAll = stopAll;
    apiRef.current.startReplay = startReplay;
    apiRef.current.onSpace = onSpace;
    apiRef.current.say = say;
    apiRef.current.cueStatus = cueStatus;
    apiRef.current.confirmStop = confirmStop;
  });

  useEffect(() => {
    const legacy = splitLegacyPrefs(loadPrefs());
    const stored = legacy.prefs as Partial<Prefs>;
    if (stored.locale === "am" || stored.locale === "om" || stored.locale === "en")
      setLocale(stored.locale);
    if (typeof stored.speech === "boolean") setSpeech(stored.speech);
    if (typeof stored.speakTide === "boolean") setSpeakTide(stored.speakTide);
    if (typeof stored.sound === "boolean") setSound(stored.sound);
    if (typeof stored.phaseChime === "boolean") setPhaseChime(stored.phaseChime);
    if (typeof stored.statusCues === "boolean") setStatusCues(stored.statusCues);
    if (typeof stored.cameraId === "string") setCameraId(stored.cameraId);
    if (typeof stored.breathingOnly === "boolean") setBreathingOnly(stored.breathingOnly);
    if (typeof stored.rememberKey === "boolean") setRememberKey(stored.rememberKey);
    if (typeof stored.showPreview === "boolean") setShowPreview(stored.showPreview);
    setDesktop(Boolean(window.nefastide?.isDesktop));
    if (legacy.legacyKey && window.nefastide?.saveKey) {
      void window.nefastide.saveKey({ apiKey: legacy.legacyKey, remember: true }).then((result) => {
        noteKeySaveRef.current(result);
      });
    }
    if (window.nefastide?.keyStatus) {
      void window.nefastide.keyStatus().then((result) => {
        if (result?.ok) setHasSavedKey(Boolean(result.hasSavedKey));
      });
    }
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefsWithoutKey(legacy.prefs)));
    } catch {
      /* storage unavailable */
    }
    setPrefsReady(true);
    const motion = window.matchMedia(REDUCED_MOTION_QUERY);
    const apply = () => setReduced(motion.matches);
    apply();
    motion.addEventListener("change", apply);
    return () => motion.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (!desktop) return;
    void readSdk();
  }, [desktop, readSdk]);

  useEffect(() => {
    document.documentElement.lang = speechLang(locale);
  }, [locale]);

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth?.getVoices) {
      setVoicesChecked(true);
      setVoiceList([]);
      return;
    }
    const read = () => {
      const list = synth.getVoices();
      setVoiceList(list);
      if (list.length > 0) setVoicesChecked(true);
    };
    const ready = () => {
      setVoiceList(synth.getVoices());
      setVoicesChecked(true);
    };
    read();
    synth.addEventListener("voiceschanged", ready);
    return () => synth.removeEventListener("voiceschanged", ready);
  }, []);

  useEffect(() => {
    if (!prefsReady) return;
    const prefs = prefsWithoutKey({
      locale,
      speech,
      speakTide,
      sound,
      phaseChime,
      statusCues,
      cameraId,
      breathingOnly,
      rememberKey,
      showPreview,
    });
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable */
    }
  }, [
    breathingOnly,
    cameraId,
    locale,
    phaseChime,
    prefsReady,
    rememberKey,
    showPreview,
    sound,
    speakTide,
    speech,
    statusCues,
  ]);

  useEffect(() => {
    if (!prefsReady || !rememberKey || !apiKey.trim() || !window.nefastide?.saveKey) return;
    const handle = window.setTimeout(() => {
      void window.nefastide?.saveKey({ apiKey, remember: true }).then((result) => {
        noteKeySave(result);
      });
    }, 350);
    return () => window.clearTimeout(handle);
  }, [apiKey, noteKeySave, prefsReady, rememberKey]);

  useEffect(() => {
    const bridge = window.nefastide;
    if (!bridge?.isDesktop) return;
    return bridge.onEvent((event: BridgeEvent) => {
      if (event.type === "stopped") {
        if (replayOnRef.current) return;
        if (screenRef.current !== "home") apiRef.current.stopAll();
        return;
      }
      if (event.type === "preview") {
        const canvas = canvasRef.current;
        if (!canvas || event.width < 2 || event.height < 2) return;
        canvas.width = event.width;
        canvas.height = event.height;
        const context = canvas.getContext("2d");
        if (!context) return;
        const pixels = new Uint8ClampedArray(event.rgba.byteLength);
        pixels.set(event.rgba);
        context.putImageData(new ImageData(pixels, event.width, event.height), 0, 0);
        setPreviewReady(true);
        return;
      }
      if (event.type === "signal-rate") {
        if (replayOnRef.current) return;
        setSignalHz(typeof event.hz === "number" ? event.hz : null);
        setSignalLow(event.low);
        if (event.low) {
          apiRef.current.cueStatus(
            modeCopyKey("metricSlow", fileOnRef.current && !replayOnRef.current),
          );
        }
        return;
      }
      if (event.type === "readiness") {
        const verdict = normalizeReadiness(event.verdict);
        setReadiness(verdict);
        if (verdict === "Blocked") apiRef.current.say("blocked");
        else if (verdict === "Limited") apiRef.current.say("limited");
        else if (verdict === "Inconclusive") apiRef.current.say("inconclusive");
        return;
      }
      if (event.type === "status") {
        if (event.status === "reconnecting") {
          acceptRef.current = false;
          showBannerRef.current(translate(localeRef.current, "reconnectBanner"));
          apiRef.current.say("reconnecting");
          return;
        }
        if (event.status === "reconnected") {
          acceptRef.current = true;
          showBannerRef.current("");
          apiRef.current.say("reconnected");
          return;
        }
        if (event.status === "running") return;
        if (event.status === "talking-guard-off") {
          setTalkingGuardOff(true);
          apiRef.current.say("talkingGuardOff");
          return;
        }
        if (SOFT_STATUS.has(event.status)) {
          acceptRef.current = true;
          const fps = lowFpsGate({
            held: fpsHeldRef.current,
            kind: event.status === "low-fps" || event.status === "fps-ok" ? event.status : "",
          });
          if (event.status === "low-fps" || event.status === "fps-ok") {
            fpsHeldRef.current = fps.held;
            setFpsHeld(fps.held);
            if (fps.hideNumbers) {
              setMetrics({ pulse: null, breathingRate: null, hrv: null });
              setSeenAt({ pulse: 0, breathingRate: 0, hrv: 0 });
            }
          }
          const softKey = STATUS_KEY[event.status];
          if (softKey) {
            showBannerRef.current(translate(localeRef.current, softKey));
            if (event.status === "low-fps") {
              apiRef.current.cueStatus(
                modeCopyKey("signalPaused", fileOnRef.current && !replayOnRef.current),
                true,
              );
            } else apiRef.current.say(softKey);
          }
          return;
        }
        const ending = sessionEndEffects(event.status);
        if (ending.clearReadiness) {
          setReadiness("");
          setReadinessNote("");
        }
        if (ending.stopAudio) {
          if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
          audioRef.current?.stop();
          audioRef.current = null;
        }
        if (event.status === "file-ended") {
          acceptRef.current = false;
          setEnded(true);
          runRef.current = "idle";
          setRun("idle");
          apiRef.current.say("fileEnded");
          return;
        }
        const key = STATUS_KEY[event.status];
        if (!key) return;
        const spoken = modeCopyKey(key, fileOnRef.current && !replayOnRef.current);
        acceptRef.current = false;
        runRef.current = "idle";
        setRun("idle");
        if (event.status === "session-ended" || event.status === "session-error") setEnded(true);
        if (event.status === "session-ended") {
          apiRef.current.cueStatus(
            modeCopyKey("sessionEnded", fileOnRef.current && !replayOnRef.current),
            true,
          );
          return;
        }
        apiRef.current.say(spoken);
        return;
      }
      if (event.type === "validation") {
        const key = cueFromValidation(event.code, event.hint);
        const fps = lowFpsGate({
          held: fpsHeldRef.current,
          kind: "validation",
          cue: key ?? "",
        });
        if (fps.held !== fpsHeldRef.current) {
          fpsHeldRef.current = fps.held;
          setFpsHeld(fps.held);
        }
        if (fps.hideNumbers && key === "lowFps") {
          setMetrics({ pulse: null, breathingRate: null, hrv: null });
          setSeenAt({ pulse: 0, breathingRate: 0, hrv: 0 });
          announceRef.current(translate(localeRef.current, "lowFps"));
          apiRef.current.cueStatus(
            modeCopyKey("signalPaused", fileOnRef.current && !replayOnRef.current),
          );
          sayCue("lowFps");
          return;
        }
        const framing = key != null && FRAME_CUES.has(key);
        const moving = key === "holdStill";
        if (hintSaysTalking(event.code, event.hint)) {
          talkingRef.current = true;
          holdRef.current = "talk";
          setTalking(true);
          setHold("talk");
          setMetrics({ pulse: null, breathingRate: null, hrv: null });
          announceRef.current(translate(localeRef.current, "talking"));
          apiRef.current.cueStatus(
            modeCopyKey("signalPaused", fileOnRef.current && !replayOnRef.current),
          );
        } else if (framing && key) {
          holdRef.current = "frame";
          setHold("frame");
          setPoseKey(key);
          setMetrics({ pulse: null, breathingRate: null, hrv: null });
          announceRef.current(translate(localeRef.current, key));
          apiRef.current.cueStatus(
            modeCopyKey("signalPaused", fileOnRef.current && !replayOnRef.current),
          );
          sayCue(key);
          return;
        } else if (moving) {
          holdRef.current = "move";
          setHold("move");
          setMetrics({ pulse: null, breathingRate: null, hrv: null });
          announceRef.current(translate(localeRef.current, "holdStill"));
          apiRef.current.cueStatus(
            modeCopyKey("signalPaused", fileOnRef.current && !replayOnRef.current),
          );
        } else if (key === "ready") {
          talkingRef.current = false;
          holdRef.current = "";
          setTalking(false);
          setHold("");
          setPoseKey("");
        }
        if (key) sayCue(key);
        return;
      }
      if (event.type === "summary") {
        if (replayOnRef.current) return;
        const display = gatedDisplay(event.frame);
        setSummary({
          pulse: display.pulse,
          breathingRate: display.breathingRate,
          hrv: display.hrv,
        });
        return;
      }
      if (event.type !== "metrics") return;
      applyMetrics(event.frame, event.timestampUs);
    });
  }, [applyMetrics, ensureAudio, sayCue, startLoop]);

  useEffect(() => {
    return () => {
      if (spokenTimer.current != null) window.clearTimeout(spokenTimer.current);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      if (replayTimerRef.current != null) window.clearInterval(replayTimerRef.current);
      replayTimerRef.current = null;
      clearSpokenQueue();
      audioRef.current?.stop();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        const action = escapeAction(settingsRef.current, screenRef.current);
        if (action === "close-settings") {
          setSettingsOpen(false);
          return;
        }
        if (action === "stop-session") {
          apiRef.current.stopAll();
          apiRef.current.confirmStop();
        }
        return;
      }
      if (event.code === "Space") {
        const homeButton =
          screenRef.current === "home" &&
          event.target instanceof HTMLElement &&
          event.target.tagName === "BUTTON";
        const action = spaceKeyAction({
          field: isField(event.target),
          settingsOpen: settingsRef.current,
          homeButton,
        });
        if (action.prevent) event.preventDefault();
        if (action.toggle && shortcutWhilePending(pendingRef.current, "space") === "allow") {
          apiRef.current.onSpace();
        }
        return;
      }
      if (
        event.key !== "m" &&
        event.key !== "M" &&
        event.key !== "r" &&
        event.key !== "R" &&
        event.key !== "l" &&
        event.key !== "L"
      ) {
        return;
      }
      if (isField(event.target) || settingsRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "m" || event.key === "M" || event.key === "l" || event.key === "L") {
        event.preventDefault();
        const feedback = shortcutFeedback({
          key: event.key,
          locale: localeRef.current,
          statusOn: statusCuesRef.current,
          speechOn: speechRef.current,
        });
        if (feedback?.kind === "status") {
          setStatusCues(feedback.statusOn);
          const line = translate(feedback.locale, feedback.copyKey);
          announceRef.current(line);
          if (feedback.speak) speakLine(line, feedback.locale);
        } else if (feedback?.kind === "locale") {
          document.documentElement.lang = speechLang(feedback.locale);
          setLocale(feedback.locale);
          const line = LOCALE_LABELS[feedback.locale];
          announceRef.current(line);
          if (feedback.speak) speakLine(line, feedback.locale);
        }
        return;
      }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        if (shortcutWhilePending(pendingRef.current, "r") === "ignore") return;
        if (replayOnRef.current) {
          apiRef.current.stopAll();
          apiRef.current.confirmStop();
        } else apiRef.current.startReplay();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!hosted || hostedBootRef.current) return;
    hostedBootRef.current = true;
    startReplay();
  }, [hosted, startReplay]);

  useEffect(() => {
    if (!hosted) return;
    function arm() {
      mediaReadyRef.current = true;
      void ensureAudio();
      window.removeEventListener("pointerdown", arm);
      window.removeEventListener("keydown", arm);
    }
    window.addEventListener("pointerdown", arm);
    window.addEventListener("keydown", arm);
    return () => {
      window.removeEventListener("pointerdown", arm);
      window.removeEventListener("keydown", arm);
    };
  }, [ensureAudio, hosted]);

  useEffect(() => {
    if (screen !== "home") controlRef.current?.focus();
  }, [screen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = settingsButtonRef.current;
    if (!settingsOpen || !dialog) return;
    if (!dialog.open) dialog.showModal();
    closeButtonRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      opener?.focus();
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (!desktop || !adultOk || !consent || !window.nefastide?.listCameras) {
      setCameras([]);
      setCamerasListed(false);
      setCameraListFailed(false);
      return;
    }
    let cancel = false;
    void window.nefastide
      .listCameras({ adultConfirmed: true, cameraConsent: true })
      .then((result) => {
        if (cancel) return;
        if (result.ok) {
          setCameras(result.cameras);
          setCamerasListed(true);
          setCameraListFailed(false);
          return;
        }
        setCameras([]);
        setCamerasListed(false);
        setCameraListFailed(result.message !== "consent-required");
      });
    return () => {
      cancel = true;
    };
  }, [adultOk, consent, desktop]);

  useEffect(() => {
    if (!sound) {
      audioRef.current?.setSwell(0);
      return;
    }
    if (runRef.current === "guiding") void ensureAudio();
  }, [ensureAudio, sound]);

  function deletePrefs() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      localStorage.removeItem(PREFS_KEY);
    } catch {
      /* already empty */
    }
    setLocale("en");
    setSpeech(true);
    setSpeakTide(true);
    setSound(true);
    setPhaseChime(true);
    setStatusCues(true);
    setApiKey("");
    setRememberKey(false);
    setHasSavedKey(false);
    setShowPreview(false);
    setFilePath("");
    setCameraId("");
    setBreathingOnly(false);
    setConfirmDelete(false);
    void window.nefastide?.clearKey();
    say("prefsCleared");
  }

  const amharic = locale === "am";
  const display = amharic ? "font-ethiopic" : "font-display";
  const inSession = screen !== "home";
  const primary =
    "min-h-11 rounded-full bg-sand px-5 text-base font-medium text-night hover:bg-sand-deep disabled:cursor-not-allowed disabled:bg-slate disabled:text-mist disabled:opacity-100";
  const quiet =
    "min-h-11 rounded-full border border-line bg-deep px-5 text-base text-foam hover:bg-slate hover:border-sand disabled:cursor-not-allowed disabled:bg-night disabled:text-mist disabled:opacity-100";
  const langOn = "bg-sand font-medium text-night";
  const langOff = "bg-transparent text-foam";

  const phaseLabel = !inSession
    ? translate(locale, "waitingTide")
    : run === "calibrating" && countdown != null
      ? formatSettle(locale, countdown)
      : run === "guiding"
        ? translate(locale, guidePhase)
        : run === "paused"
          ? translate(locale, "paused")
          : run === "marking"
            ? translate(locale, "breathMark")
            : translate(locale, "waitingTide");

  const phaseCaption = replayOn
    ? translate(locale, "sampleReplayNote")
    : run === "guiding" && pace
      ? pace
      : fileOn && screen === "live"
        ? translate(locale, ended ? "fileEnded" : "fileWaiting")
        : !inSession
          ? ""
          : run === "calibrating"
            ? banner
            : run === "guiding"
              ? pace
              : banner;

  const elapsedMs = elapsedSec * 1000;
  const nowMs = Date.now();
  const paused = talking || hold !== "" || fpsHeld;
  const breathShown = vitalWindow(
    "breathingRate",
    elapsedMs,
    paused ? null : metrics.breathingRate,
    paused,
  );
  const pulseShown = vitalWindow("pulse", elapsedMs, paused ? null : metrics.pulse, paused);
  const hrvShown = vitalWindow("hrv", elapsedMs, paused ? null : metrics.hrv, paused);
  const breathStale = breathShown.show && metricStale(seenAt.breathingRate, nowMs);
  const pulseStale = pulseShown.show && metricStale(seenAt.pulse, nowMs);
  const hrvStale = hrvShown.show && metricStale(seenAt.hrv, nowMs);
  useEffect(() => {
    if (screen !== "live") return;
    if (breathStale || pulseStale || hrvStale)
      cueStatus(modeCopyKey("signalPaused", fileOn && !replayOn));
  }, [breathStale, cueStatus, fileOn, hrvStale, pulseStale, replayOn, screen]);
  const vitalTone = (shown: boolean, stale: boolean): "steady" | "wait" | "stale" => {
    if (!shown || paused) return "wait";
    return stale ? "stale" : "steady";
  };
  const vitalText = (gate: { show: boolean; remainingSec: number }, value: number | null) => {
    if (gate.show && value != null && value > 0 && !paused) return String(Math.round(value));
    if (gate.remainingSec > 0) return translate(locale, "warmingUp");
    return translate(locale, "settling");
  };
  const warmDetail = (
    gate: { show: boolean; remainingSec: number },
    stale: boolean,
    extra = "",
    fromFile = false,
    locked = false,
  ) =>
    pillDetailText({
      stale: stale ? translate(locale, "stale") : "",
      mode:
        replayOn && gate.show
          ? translate(locale, "scriptedValue")
          : fromFile
            ? translate(locale, "fileValue")
            : "",
      locked:
        locked && ((replayOn && gate.show) || fromFile)
          ? translate(locale, "statusLocked")
          : "",
      source: extra,
      warm: gate.remainingSec > 0 ? formatWarm(locale, gate.remainingSec) : "",
    });
  const breathDetail = (
    gate: { show: boolean; remainingSec: number },
    stale: boolean,
    held: boolean,
    scripted: boolean,
    fromFile: boolean,
    source: string,
    activeLocale: Locale,
  ) =>
    pillDetailText({
      stale: stale ? translate(activeLocale, "stale") : "",
      mode:
        scripted && gate.show && !held
          ? translate(activeLocale, "scriptedValue")
          : fromFile
            ? translate(activeLocale, "fileValue")
            : "",
      locked: source === "trace" || source === "rate" ? translate(activeLocale, "statusLocked") : "",
      source:
        source === "rate"
          ? translate(activeLocale, "paceFromRate")
          : source === "trace"
            ? translate(activeLocale, "paceFromTrace")
            : "",
      warm: gate.remainingSec > 0 ? formatWarm(activeLocale, gate.remainingSec) : "",
    });
  const numberOn = (gate: { show: boolean }, value: number | null) =>
    gate.show && value != null && value > 0 && !paused;
  const cameraNote = cameraListNote({
    adultOk,
    consent,
    listed: camerasListed,
    count: cameras.length,
    failed: cameraListFailed,
  });
  const cameraValue = translate(locale, cameraValueKey({ run, readiness }));
  const pinKey = livePinKey({ replayOn, fileOn, ended, run });
  const captionFallback = showCaptionFallback({
    checked: voicesChecked,
    speechOn: speech || speakTide || statusCues,
    voices: voiceList,
    lang: speechLang(locale),
  });
  const liveNote = homeBlockNote({ kind: "live", desktop, adultOk, consent });
  const fileNamed = Boolean(filePath.trim());
  const fileOk = videoExtensionOk(filePath);
  const fileNote = desktop
    ? homeBlockNote({ kind: "file", adultOk, fileNamed, extensionOk: fileOk })
    : "";

  return (
    <div
      className={amharic ? "min-h-dvh text-foam font-ethiopic" : "min-h-dvh text-foam font-sans"}
    >
      {screen === "live" ? (
        <p
          className={
            pinKey === "samplePin"
              ? "sample-pin"
              : pinKey === "filePin"
                ? "sample-pin file-pin"
                : pinKey === "livePin"
                  ? "sample-pin live-pin"
                  : "sample-pin ended-pin"
          }
          role="status"
        >
          {translate(locale, pinKey)}
        </p>
      ) : null}
      {hosted ? <p className="browser-banner">{translate(locale, "browserBanner")}</p> : null}
      <p className="wellbeing-banner" role="note">
        {translate(locale, "wellbeingBanner")}
      </p>
      {captionFallback ? (
        <p className="browser-banner" role="status">
          {translate(locale, "captionsNote")}
        </p>
      ) : null}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {spoken}
      </div>
      <a
        href="#content"
        className="skip-link sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-40 focus:rounded-full focus:border-2 focus:border-night focus:bg-sand focus:px-4 focus:py-2 focus:text-night"
      >
        {translate(locale, "skip")}
      </a>
      <div inert={settingsOpen ? true : undefined}>
        <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-5 md:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <Waves className="size-6 text-sand" aria-hidden="true" />
            <div>
              <p className={`${display} text-xl leading-snug`}>NefasTide</p>
              <p className="text-sm leading-snug text-mist">{translate(locale, "tagline")}</p>
            </div>
            {screen === "live" ? (
              <p
                className={
                  pinKey === "samplePin"
                    ? "replay-badge"
                    : pinKey === "filePin" || pinKey === "fileEndedPin"
                      ? "replay-badge mode-file"
                      : pinKey === "livePin"
                        ? "replay-badge mode-live"
                        : "replay-badge"
                }
              >
                {translate(
                  locale,
                  pinKey === "samplePin"
                    ? "sampleReplay"
                    : pinKey === "filePin"
                      ? "fileBadge"
                      : pinKey === "livePin"
                        ? "liveCamera"
                        : pinKey,
                )}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label={translate(locale, "language")} className="lang-switch">
              {LOCALES.map((code) => (
                <button
                  key={code}
                  type="button"
                  lang={code === "en" ? "en" : code === "am" ? "am" : "om"}
                  aria-pressed={locale === code}
                  className={locale === code ? langOn : langOff}
                  onClick={() => setLocale(code)}
                >
                  {LOCALE_LABELS[code]}
                </button>
              ))}
            </div>
            <button
              ref={settingsButtonRef}
              type="button"
              className={quiet}
              aria-label={translate(locale, "settings")}
              onClick={() => {
                setConfirmDelete(false);
                setSettingsOpen(true);
              }}
            >
              <Settings className="size-5" aria-hidden="true" />
            </button>
          </div>
        </header>
        <main id="content" className="mx-auto w-full max-w-5xl px-5 pb-12 md:px-8">
          {!inSession ? (
            <div className="grid items-center gap-10 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <TidePool
                ref={tideRef}
                resting
                reduced={reduced}
                phaseLabel={phaseLabel}
                caption={translate(locale, "homeCaption")}
              />
              <div className="grid gap-5">
                <h1 className={`${display} hero-title`}>{translate(locale, "homeTitle")}</h1>
                <p className="max-w-xl text-lg leading-relaxed text-mist">
                  {translate(locale, "lede")}
                </p>
                <section
                  aria-labelledby="adult-notice"
                  className="grid max-w-xl gap-2 text-sm leading-relaxed"
                >
                  <h2 id="adult-notice" className="text-base text-sand">
                    {translate(locale, "adultNotice")}
                  </h2>
                  <p>{translate(locale, "disclaimer")}</p>
                </section>
                <label className="check-row">
                  <input
                    type="checkbox"
                    className="mt-1 size-6 accent-sand"
                    checked={adultOk}
                    onChange={(event) => setAdultOk(event.target.checked)}
                  />
                  <span>{translate(locale, "adultConfirm")}</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    className="mt-1 size-6 accent-sand"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                  />
                  <span>{translate(locale, "optIn")}</span>
                </label>
                <div
                  className="flex flex-col gap-3 sm:flex-row sm:flex-wrap"
                  aria-busy={starting || undefined}
                >
                  <button
                    type="button"
                    className={primary}
                    disabled={starting}
                    aria-describedby={starting ? "start-wait" : undefined}
                    onClick={startReplay}
                  >
                    {translate(locale, "sampleReplay")}
                  </button>
                  <button
                    type="button"
                    className={quiet}
                    disabled={starting}
                    aria-describedby={starting ? "start-wait" : undefined}
                    onClick={startGentle}
                  >
                    {translate(locale, "timerAction")}
                  </button>
                  <button
                    type="button"
                    className={quiet}
                    disabled={starting || Boolean(liveNote)}
                    aria-describedby={describedBy(
                      starting && "start-wait",
                      liveNote && "live-block",
                    )}
                    aria-busy={pending === "live" || undefined}
                    onClick={() => {
                      void beginLive();
                    }}
                  >
                    {pending === "live"
                      ? translate(locale, "working")
                      : translate(locale, "liveAction")}
                  </button>
                  {desktop ? (
                    <button
                      type="button"
                      className={quiet}
                      disabled={starting || Boolean(fileNote)}
                      aria-describedby={describedBy(starting && "start-wait", "file-block")}
                      aria-busy={pending === "file" || undefined}
                      onClick={() => {
                        void beginFile();
                      }}
                    >
                      {pending === "file"
                        ? translate(locale, "working")
                        : translate(locale, "fileAction")}
                    </button>
                  ) : null}
                </div>
                {starting ? (
                  <p id="start-wait" className="home-status">
                    {translate(locale, "startWait")}
                  </p>
                ) : null}
                {liveNote ? (
                  <p id="live-block" className="text-sm leading-relaxed text-mist">
                    {translate(locale, liveNote)}
                  </p>
                ) : null}
                {banner && !inSession ? <p className="home-status">{banner}</p> : null}
                <p className="max-w-xl text-sm leading-relaxed text-mist">
                  {translate(locale, "sampleReplayNote")}
                </p>
                {desktop ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      className={quiet}
                      disabled={starting}
                      aria-describedby={starting ? "start-wait" : undefined}
                      onClick={chooseFile}
                    >
                      {translate(locale, "fileBrowse")}
                    </button>
                    <p id="file-block" className="file-name text-sm leading-relaxed text-mist">
                      {fileNote
                        ? translate(locale, fileNote)
                        : filePath.trim().split(/[/\\]/).pop()}
                    </p>
                  </div>
                ) : null}
                {desktop ? (
                  <p className="max-w-xl text-sm leading-relaxed text-mist">
                    {translate(locale, "fileNote")}
                  </p>
                ) : null}
                {desktop ? (
                  <p className="max-w-xl text-sm leading-relaxed text-mist">
                    {translate(locale, "fileSession")}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="text-button"
                    disabled={starting}
                    aria-describedby={starting ? "start-wait" : undefined}
                    onClick={startMarking}
                  >
                    {translate(locale, "matchBreath")}
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    disabled={starting}
                    aria-describedby={starting ? "start-wait" : undefined}
                    onClick={() => {
                      showCoachRef.current(translate(locale, "sampleCue"));
                      speakLine(translate(locale, "sampleCue"), locale);
                    }}
                  >
                    {translate(locale, "sampleButton")}
                  </button>
                </div>
                <section
                  aria-labelledby="disclosures"
                  className="grid gap-2 text-sm leading-relaxed text-foam"
                >
                  <h2 id="disclosures" className="text-base text-sand">
                    {translate(locale, "disclosures")}
                  </h2>
                  <ul className="grid list-disc gap-2 pl-5">
                    <li>{translate(locale, "cFrames")}</li>
                    <li>
                      {translate(locale, "cNetwork")}{" "}
                      <a
                        className="disclosure-link"
                        href={PRIVACY_DOC}
                        rel="noreferrer"
                        onClick={(event) => {
                          if (!window.nefastide?.openDoc) return;
                          event.preventDefault();
                          void window.nefastide.openDoc(PRIVACY_DOC);
                        }}
                      >
                        presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy
                      </a>
                    </li>
                    <li>{translate(locale, "cStorage")}</li>
                    <li>{translate(locale, "cDeletion")}</li>
                    <li>{translate(locale, "cSdkTelemetry")}</li>
                    <li>{translate(locale, "cAi")}</li>
                  </ul>
                </section>
                <p className="text-sm leading-relaxed text-mist">
                  {translate(locale, "captionsNote")}
                </p>
                {desktop ? (
                  <section className="sdk-panel" aria-labelledby="sdk-heading">
                    <h2 id="sdk-heading" className="text-base text-sand">
                      {translate(locale, "sdkRead")}
                    </h2>
                    <p className="text-sm leading-relaxed text-mist">
                      {translate(locale, "sdkHonest")}
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        className={quiet}
                        disabled={sdkBusy}
                        aria-busy={sdkBusy || undefined}
                        aria-describedby={sdkBusy ? "sdk-status" : undefined}
                        onClick={() => void readSdk()}
                      >
                        {translate(locale, "sdkRead")}
                      </button>
                      <button
                        type="button"
                        className={quiet}
                        disabled={sdkBusy}
                        aria-busy={sdkBusy || undefined}
                        aria-describedby={sdkBusy ? "sdk-status" : undefined}
                        onClick={() => void probeReady()}
                      >
                        {translate(locale, "sdkCheck")}
                      </button>
                    </div>
                    {sdkBusy || !sdkInfo ? (
                      <p
                        id="sdk-status"
                        className="text-sm leading-relaxed text-mist"
                        role="status"
                      >
                        {sdkBusy ? translate(locale, "sdkBusy") : translate(locale, "sdkIdle")}
                      </p>
                    ) : null}
                    {sdkInfo && !sdkInfo.ok ? (
                      <p className="text-sm leading-relaxed text-foam" role="status">
                        {translate(locale, "sdkMissing")}
                      </p>
                    ) : null}
                    {sdkInfo?.ok ? (
                      <dl className="sdk-grid">
                        <dt>{translate(locale, "sdkVersion")}</dt>
                        <dd>{sdkInfo.version || translate(locale, "sdkNo")}</dd>
                        <dt>{translate(locale, "sdkDecoder")}</dt>
                        <dd>{translate(locale, sdkInfo.decodeMetrics ? "sdkYes" : "sdkNo")}</dd>
                        <dt>useFile</dt>
                        <dd>{translate(locale, sdkInfo.useFile ? "sdkYes" : "sdkNo")}</dd>
                        <dt>useCamera</dt>
                        <dd>{translate(locale, sdkInfo.useCamera ? "sdkYes" : "sdkNo")}</dd>
                        <dt>{translate(locale, "sdkCameras")}</dt>
                        <dd>
                          {cameraNote === "count" ? String(cameras.length) : translate(locale, cameraNote)}
                        </dd>
                        <dt>{translate(locale, "sdkCodes")}</dt>
                        <dd>
                          {(sdkInfo.requested ?? []).join(", ") || translate(locale, "sdkNo")}
                        </dd>
                        <dt>{translate(locale, "sdkDropped")}</dt>
                        <dd>{String(sdkInfo.dropped ?? "")}</dd>
                        <dt>{translate(locale, "sdkFilePace")}</dt>
                        <dd>{String(sdkInfo.fileInterframeMs ?? "")}</dd>
                        <dt>{translate(locale, "sdkFileCap")}</dt>
                        <dd>
                          {sdkInfo.fileMaxMs ? String(Math.round(sdkInfo.fileMaxMs / 1000)) : ""}
                        </dd>
                      </dl>
                    ) : null}
                    {sdkInfo?.ok ? (
                      <p className="text-sm leading-relaxed text-mist">
                        {translate(locale, "sdkTelemetry")}
                      </p>
                    ) : null}
                    {readiness ? (
                      <p className="text-sm leading-relaxed text-foam">
                        {translate(locale, "statusCamera")}: {cameraValue}
                      </p>
                    ) : null}
                    {readinessNote ? (
                      <p className="text-sm leading-relaxed text-foam">
                        <span className="text-sand">{translate(locale, "sdkReasonLabel")}: </span>
                        {readinessNote}
                      </p>
                    ) : null}
                  </section>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="mx-auto grid max-w-2xl justify-items-center gap-6 text-center">
              <h1 className={`${display} text-3xl leading-snug`}>
                {translate(
                  locale,
                  replayOn
                    ? "sampleReplay"
                    : fileOn
                      ? "fileBadge"
                      : screen === "live"
                        ? "liveTitle"
                        : "timerTitle",
                )}
              </h1>
              <TidePool
                ref={tideRef}
                resting={run !== "guiding"}
                reduced={reduced}
                compact={run === "calibrating"}
                phaseLabel={phaseLabel}
                caption={phaseCaption}
              />
              <div
                ref={meterRef}
                className="sr-only"
                role="meter"
                aria-label={translate(locale, "tideLabel")}
                aria-valuemin={0}
                aria-valuemax={1}
                aria-valuenow={meterValue(0)}
                aria-valuetext={phaseLabel}
              />
              {screen === "live" ? (
                <div className="status-bar" role="group" aria-label={translate(locale, "liveTitle")}>
                  <StatusPill
                    label={translate(locale, "statusCamera")}
                    value={
                      replayOn
                        ? translate(locale, "sampleReplay")
                        : fileOn
                          ? translate(locale, "fileCamera")
                          : cameraValue
                    }
                    tone={
                      replayOn ||
                      (!fileOn &&
                        run !== "idle" &&
                        (readiness === "Ready" || readiness === "Limited"))
                        ? "steady"
                        : "wait"
                    }
                  />
                  <StatusPill
                    label={translate(locale, "breathWindow")}
                    value={vitalText(breathShown, metrics.breathingRate)}
                    detail={breathDetail(
                      breathShown,
                      breathStale,
                      paused,
                      replayOn,
                      fileOn && numberOn(breathShown, metrics.breathingRate),
                      tideLocked ? paceSource : "",
                      locale,
                    )}
                    tone={vitalTone(breathShown.show, breathStale)}
                  />
                  <StatusPill
                    label={translate(locale, "pulseWindow")}
                    value={vitalText(pulseShown, metrics.pulse)}
                    detail={warmDetail(
                      pulseShown,
                      pulseStale,
                      "",
                      fileOn && numberOn(pulseShown, metrics.pulse),
                      tideLocked && (replayOn || fileOn),
                    )}
                    tone={vitalTone(pulseShown.show, pulseStale)}
                  />
                  <StatusPill
                    label={translate(locale, "hrvWindow")}
                    value={vitalText(hrvShown, metrics.hrv)}
                    detail={warmDetail(
                      hrvShown,
                      hrvStale,
                      "",
                      fileOn && numberOn(hrvShown, metrics.hrv),
                      tideLocked && (replayOn || fileOn),
                    )}
                    tone={vitalTone(hrvShown.show, hrvStale)}
                  />
                </div>
              ) : null}
              {screen === "live" && fpsHeld ? (
                <p className="pose-note" role="status">
                  {translate(locale, "lowFps")}
                </p>
              ) : screen === "live" && paused ? (
                <p className="pose-note">
                  {translate(
                    locale,
                    hold === "move"
                      ? "holdStill"
                      : hold === "talk"
                        ? "talking"
                        : poseKey || "centerFace",
                  )}
                </p>
              ) : null}
              {talkingGuardOff && screen === "live" && !replayOn ? (
                <p className="pose-note" role="status">
                  {translate(locale, "talkingGuardOff")}
                </p>
              ) : null}
              {readinessNote && screen === "live" && !replayOn ? (
                <p className="text-sm leading-relaxed text-foam">
                  <span className="text-sand">{translate(locale, "sdkNote")}: </span>
                  {readinessNote}
                </p>
              ) : null}
              {summary && screen === "live" && !replayOn ? (
                <p className="text-sm leading-relaxed text-foam" role="status">
                  {translate(locale, "summaryLabel")}:{" "}
                  {summary.pulse == null && summary.breathingRate == null && summary.hrv == null
                    ? translate(locale, "summaryEmpty")
                    : [
                        summary.breathingRate != null
                          ? `${translate(locale, "breathing")} ${Math.round(summary.breathingRate)}`
                          : "",
                        summary.pulse != null
                          ? `${translate(locale, "pulse")} ${Math.round(summary.pulse)}`
                          : "",
                        summary.hrv != null
                          ? `${translate(locale, "rhythmVar")} ${Math.round(summary.hrv)}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(", ")}{" "}
                  {translate(locale, "summaryFromSdk")}
                </p>
              ) : null}
              {screen === "live" && !replayOn ? (
                <>
                  <p className="text-sm leading-relaxed text-mist tabular-nums">
                    {translate(locale, "signalRate")}:{" "}
                    {signalHz == null
                      ? translate(locale, "signalRateIdle")
                      : `${signalHz.toFixed(1)} / s`}
                    {signalLow
                      ? ` ${translate(locale, modeCopyKey("metricSlow", fileOn && !replayOn))}`
                      : ""}
                  </p>
                  <p className="max-w-md text-sm leading-relaxed text-mist">
                    {translate(locale, "signalRateNote")}
                  </p>
                </>
              ) : null}
              {screen === "live" && !replayOn && sdkInfo?.ok && sdkInfo.version ? (
                <p className="text-sm leading-relaxed text-mist">
                  {translate(locale, "sdkVersion")}: {sdkInfo.version}
                </p>
              ) : null}
              {screen === "live" && !replayOn && showPreview ? (
                <canvas
                  ref={canvasRef}
                  width={96}
                  height={54}
                  aria-label={translate(locale, "previewAlt")}
                  className="h-24 w-32 rounded-2xl bg-night ring-1 ring-sand/40"
                />
              ) : null}
              {screen === "live" && !replayOn && showPreview && !previewReady ? (
                <p className="text-sm text-mist">{translate(locale, "previewWaiting")}</p>
              ) : null}
              {screen === "live" && !replayOn && !showPreview ? (
                <p className="text-sm text-mist">{translate(locale, "previewOff")}</p>
              ) : null}
              <div className="flex flex-wrap justify-center gap-3">
                {run === "idle" && screen === "timer" ? (
                  <>
                    <button
                      ref={controlRef}
                      type="button"
                      className={primary}
                      onClick={startGentle}
                    >
                      {translate(locale, "gentleAction")}
                    </button>
                    <button type="button" className={quiet} onClick={startMarking}>
                      {translate(locale, "matchBreath")}
                    </button>
                  </>
                ) : null}
                {run === "marking" ? (
                  <button ref={controlRef} type="button" className={primary} onClick={recordTap}>
                    {translate(locale, "breathMark")}
                  </button>
                ) : null}
                {run === "guiding" || run === "calibrating" ? (
                  <button ref={controlRef} type="button" className={primary} onClick={pause}>
                    {translate(locale, "pause")}
                  </button>
                ) : null}
                {run === "paused" ? (
                  <button ref={controlRef} type="button" className={primary} onClick={resume}>
                    {translate(locale, "resume")}
                  </button>
                ) : null}
                {run === "idle" && screen === "live" ? (
                  <button
                    ref={controlRef}
                    type="button"
                    className={primary}
                    disabled={starting}
                    aria-describedby={starting ? "session-wait" : undefined}
                    onClick={startGentle}
                  >
                    {translate(locale, "timerAction")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={quiet}
                  onClick={() => {
                    stopAll();
                    confirmStop();
                  }}
                >
                  {translate(locale, "stop")}
                </button>
                {ended && !replayOn ? (
                  <button
                    type="button"
                    className={primary}
                    disabled={starting}
                    aria-busy={starting || undefined}
                    aria-describedby={starting ? "session-wait" : undefined}
                    onClick={() => {
                      setEnded(false);
                      if (fileOnRef.current) void beginFile();
                      else void beginLive();
                    }}
                  >
                    {pending === "file"
                      ? translate(locale, "working")
                      : pending === "live"
                        ? translate(locale, "working")
                        : fileOn
                          ? translate(locale, "fileAgain")
                          : translate(locale, "tryCamera")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={sound ? quiet : `${quiet} is-off`}
                  aria-pressed={sound}
                  onClick={() => setSound((value) => !value)}
                >
                  {translate(locale, "audioPacer")} (
                  {translate(locale, sound ? "pacerOn" : "pacerOff")})
                </button>
              </div>
              {starting ? (
                <p id="session-wait" className="home-status">
                  {translate(locale, "startWait")}
                </p>
              ) : null}
              <p className="text-sm leading-relaxed text-mist">{translate(locale, "noHistory")}</p>
            </div>
          )}
          <p
            aria-hidden="true"
            className={
              coach
                ? `mx-auto mt-8 max-w-xl text-center text-2xl leading-snug ${display}`
                : "hidden"
            }
          >
            {coach}
          </p>
        </main>
        <footer className="shortcut-bar mx-auto w-full max-w-5xl px-5 md:px-8">
          <ShortcutHints locale={locale} />
        </footer>
      </div>
      {settingsOpen ? (
        <dialog
          ref={dialogRef}
          className="settings-panel"
          aria-modal="true"
          aria-labelledby="settings-title"
          onCancel={(event) => {
            event.preventDefault();
            setSettingsOpen(false);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setSettingsOpen(false);
          }}
        >
          <div className="settings-sheet">
          <div className="flex items-center justify-between gap-3">
            <h2 id="settings-title" className={`${display} text-2xl leading-snug`}>
              {translate(locale, "settings")}
            </h2>
            <button
              ref={closeButtonRef}
              type="button"
              className={quiet}
              onClick={() => setSettingsOpen(false)}
            >
              {translate(locale, "close")}
            </button>
          </div>
          <section className="settings-section" aria-labelledby="key-heading">
            <h3 id="key-heading">{translate(locale, "apiKey")}</h3>
            <label className="field">
              <span className="sr-only">{translate(locale, "apiKey")}</span>
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                placeholder={translate(locale, "keyPlaceholder")}
                onChange={(event) => setApiKey(event.target.value.slice(0, 256))}
              />
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                className="mt-1 size-6 accent-sand"
                checked={rememberKey}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setRememberKey(checked);
                  if (!window.nefastide) return;
                  if (!checked) {
                    void window.nefastide.clearKey().then(() => setHasSavedKey(false));
                    return;
                  }
                  if (!apiKey.trim()) return;
                  void window.nefastide.saveKey({ apiKey, remember: true }).then((result) => {
                    noteKeySave(result);
                  });
                }}
              />
              <span>{translate(locale, "rememberKey")}</span>
            </label>
            {hasSavedKey ? (
              <p className="text-sm leading-relaxed text-mist">{translate(locale, "savedKey")}</p>
            ) : null}
            {keyVaultNote ? (
              <p className="field-error" role="alert">
                {keyVaultNote}
              </p>
            ) : null}
            <p className="text-sm leading-relaxed text-mist">{translate(locale, "keyStays")}</p>
          </section>
          <section className="settings-section" aria-labelledby="file-heading">
            <h3 id="file-heading">{translate(locale, "filePath")}</h3>
            {desktop ? (
              <>
                <label className="field">
                  <span className="sr-only">{translate(locale, "filePath")}</span>
                  <input
                    type="text"
                    spellCheck={false}
                    autoComplete="off"
                    aria-labelledby="file-heading"
                    aria-describedby={
                      fileNamed && !fileOk ? "file-note file-field-error" : "file-note"
                    }
                    aria-invalid={fileNamed && !fileOk ? true : undefined}
                    value={filePath}
                    onChange={(event) => setFilePath(event.target.value.slice(0, 1024))}
                  />
                </label>
                <button
                  type="button"
                  className={quiet}
                  onClick={() => {
                    void window.nefastide?.pickVideoFile?.().then((result) => {
                      if (result?.ok && result.path) setFilePath(result.path);
                    });
                  }}
                >
                  {translate(locale, "fileBrowse")}
                </button>
                <p id="file-note" className="text-sm leading-relaxed text-mist">
                  {translate(locale, "fileNote")}
                </p>
                {fileNamed && !fileOk ? (
                  <p id="file-field-error" className="field-error" role="alert">
                    {translate(locale, "fileType")}
                  </p>
                ) : null}
                <p className="text-sm leading-relaxed text-mist">
                  {translate(locale, "fileSession")}
                </p>
              </>
            ) : (
              <p className="text-sm leading-relaxed text-mist">
                {translate(locale, "desktopOnly")}
              </p>
            )}
          </section>
          <section className="settings-section" aria-labelledby="camera-heading">
            <h3 id="camera-heading">{translate(locale, "camera")}</h3>
            {desktop && adultOk && consent ? (
              <label className="field">
                <span className="sr-only">{translate(locale, "camera")}</span>
                <select value={cameraId} onChange={(event) => setCameraId(event.target.value)}>
                  <option value="">{translate(locale, "defaultCamera")}</option>
                  {cameras.map((camera) => (
                    <option key={camera.id} value={camera.id}>
                      {camera.name || camera.id}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-sm leading-relaxed text-mist">
                {desktop ? translate(locale, "cameraLocked") : translate(locale, "desktopOnly")}
              </p>
            )}
            {desktop && adultOk && consent && camerasListed && cameras.length === 0 ? (
              <p className="text-sm leading-relaxed text-mist">{translate(locale, "noCameras")}</p>
            ) : null}
            <label className="check-row">
              <input
                type="checkbox"
                className="mt-1 size-6 accent-sand"
                checked={showPreview}
                onChange={(event) => {
                  const enabled = event.target.checked;
                  setShowPreview(enabled);
                  setPreviewReady(false);
                  void window.nefastide?.setPreview(enabled);
                }}
              />
              <span>{translate(locale, "showPreview")}</span>
            </label>
          </section>
          <section className="settings-section" aria-labelledby="voice-heading">
            <h3 id="voice-heading">{translate(locale, "speech")}</h3>
            <label className="check-row">
              <input
                type="checkbox"
                className="mt-1 size-6 accent-sand"
                checked={speech}
                onChange={(event) => setSpeech(event.target.checked)}
              />
              <span>{translate(locale, "speech")}</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                className="mt-1 size-6 accent-sand"
                checked={speakTide}
                onChange={(event) => setSpeakTide(event.target.checked)}
              />
              <span>{translate(locale, "speakTide")}</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                className="mt-1 size-6 accent-sand"
                checked={sound}
                onChange={(event) => setSound(event.target.checked)}
              />
              <span>{translate(locale, "sound")}</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                className="mt-1 size-6 accent-sand"
                checked={phaseChime}
                onChange={(event) => setPhaseChime(event.target.checked)}
              />
              <span>{translate(locale, "phaseChime")}</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                className="mt-1 size-6 accent-sand"
                checked={statusCues}
                onChange={(event) => setStatusCues(event.target.checked)}
              />
              <span>{translate(locale, "statusCues")}</span>
            </label>
            <p className="text-sm leading-relaxed text-mist">{translate(locale, "captionsNote")}</p>
          </section>
          <section className="settings-section" aria-labelledby="rate-heading">
            <h3 id="rate-heading">{translate(locale, "signalRate")}</h3>
            <p className="text-sm leading-relaxed text-mist">
              {translate(locale, "signalRateNote")}
            </p>
            <p className="text-sm leading-relaxed text-foam tabular-nums">
              {replayOn || signalHz == null
                ? translate(locale, "signalRateIdle")
                : `${signalHz.toFixed(1)} / s`}
            </p>
            {signalLow && !replayOn ? (
              <p className="text-sm leading-relaxed text-mist">
                {translate(locale, modeCopyKey("metricSlow", fileOn && !replayOn))}
              </p>
            ) : null}
          </section>
          <section className="settings-section" aria-labelledby="session-heading">
            <h3 id="session-heading">{translate(locale, "liveTitle")}</h3>
            <label className="check-row">
              <input
                type="checkbox"
                className="mt-1 size-6 accent-sand"
                checked={breathingOnly}
                onChange={(event) => setBreathingOnly(event.target.checked)}
              />
              <span>{translate(locale, "breathingOnlySetting")}</span>
            </label>
            <button
              type="button"
              className={quiet}
              aria-describedby={confirmDelete ? "delete-arm" : undefined}
              onClick={deletePrefs}
            >
              {confirmDelete
                ? translate(locale, "confirmDelete")
                : translate(locale, "deletePrefs")}
            </button>
            {confirmDelete ? (
              <p id="delete-arm" className="field-error" role="status">
                {translate(locale, "deleteArmed")}
              </p>
            ) : null}
          </section>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}

function StatusPill({
  label,
  value,
  tone,
  detail = "",
}: {
  label: string;
  value: string;
  tone: "steady" | "wait" | "stale";
  detail?: string;
}) {
  return (
    <div className={`status-pill tone-${tone}`}>
      <span className="status-pill-label">{label}</span>
      <span className="status-pill-value">{value}</span>
      <span className="status-pill-detail">{detail || "\u00a0"}</span>
    </div>
  );
}

function ShortcutHints({ locale }: { locale: Locale }) {
  return (
    <ul className="shortcut-list" aria-label={translate(locale, "shortcuts")}>
      <li>
        <kbd>Space</kbd>
        <span>{translate(locale, "hintSpace")}</span>
      </li>
      <li>
        <kbd>R</kbd>
        <span>{translate(locale, "hintReplay")}</span>
      </li>
      <li>
        <kbd>M</kbd>
        <span>{translate(locale, "hintMute")}</span>
      </li>
      <li>
        <kbd>L</kbd>
        <span>{translate(locale, "hintLang")}</span>
      </li>
      <li>
        <kbd>Esc</kbd>
        <span>
          {translate(locale, "hintEsc")}
          <span className="sr-only"> {translate(locale, "hintEscLive")}</span>
        </span>
      </li>
    </ul>
  );
}
