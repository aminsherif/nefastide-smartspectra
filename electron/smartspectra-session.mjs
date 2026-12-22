import { statSync } from "node:fs";
import {
  classifySdkError,
  metricsForSession,
  readinessDetail,
  selectCamera,
} from "../src/stability-gate.mjs";
import { CAMERA_FRAME_HZ, SIGNAL_WINDOW_NS, frameRateEdge, signalRateLow, signalRateOrIdle } from "../src/signal-rate.mjs";
import { FILE_INTERFRAME_MS, FILE_MAX_MS, recordedFilePlan } from "../src/recorded-file.mjs";
import { TRACE_WINDOW_MS } from "../src/pacer.mjs";
import {
  frameToRgba,
  handleSdkError,
  isDecoderMissing,
  metricAttemptPlan,
  talkingGuardStatus,
  processingReaction,
  fileIdleAction,
  reconnectPlan,
  requireDecoder,
} from "./session-policy.mjs";

let sdk = null;
let sender = null;
let retryTimer = null;
let retryCount = 0;
let generation = 0;
let sdkLive = false;
let liveOpts = {
  apiKey: "",
  cameraId: "",
  breathingOnly: false,
  showPreview: false,
  includeTalking: false,
  kind: /** @type {"camera" | "file"} */ ("camera"),
  videoPath: "",
};
let chain = Promise.resolve();
let probing = false;
let lastVerdict = "";
let lastReason = "";
/** @type {bigint[]} */
let signalStamps = [];
let signalStarted = 0n;
let lastRateEmit = 0n;
/** @type {bigint[]} */
let frameStamps = [];
let frameStarted = 0n;
let frameLow = false;
let rateTimer = null;
/** @type {{ upper: Record<string, number | boolean>[], lower: Record<string, number | boolean>[] }} */
let breathMemory = { upper: [], lower: [] };

/** 45 seconds, in the microsecond timestamps the SDK uses. */
const TRACE_WINDOW_US = TRACE_WINDOW_MS * 1000;

function resetSignalClock() {
  signalStamps = [];
  signalStarted = 0n;
  lastRateEmit = 0n;
  frameStamps = [];
  frameStarted = 0n;
  frameLow = false;
  breathMemory = { upper: [], lower: [] };
  if (rateTimer) clearInterval(rateTimer);
  rateTimer = null;
}

function pruneStamps(stamps, now) {
  const start = now - SIGNAL_WINDOW_NS;
  while (stamps.length > 0 && stamps[0] <= start) stamps.shift();
}

function publishSignal(now) {
  const hz = signalRateOrIdle(signalStamps, now, signalStarted);
  const low = signalRateLow(hz);
  if (lastRateEmit !== 0n && now - lastRateEmit < 250_000_000n) return;
  lastRateEmit = now;
  send({ type: "signal-rate", hz, low });
}

function publishFrames(now) {
  const hz = signalRateOrIdle(frameStamps, now, frameStarted);
  const low = signalRateLow(hz, CAMERA_FRAME_HZ);
  const edge = frameRateEdge(frameLow, hz, low);
  frameLow = edge.low;
  if (edge.status) send({ type: "status", status: edge.status });
}

function noteSignalFrame() {
  const now = process.hrtime.bigint();
  if (signalStarted === 0n) signalStarted = now;
  signalStamps.push(now);
  pruneStamps(signalStamps, now);
  publishSignal(now);
}

function noteCameraFrame() {
  const now = process.hrtime.bigint();
  if (frameStarted === 0n) frameStarted = now;
  frameStamps.push(now);
  pruneStamps(frameStamps, now);
  publishFrames(now);
}

function armSignalWatch() {
  if (rateTimer) return;
  const now = process.hrtime.bigint();
  if (signalStarted === 0n) signalStarted = now;
  if (frameStarted === 0n) frameStarted = now;
  rateTimer = setInterval(() => {
    if (!sdkLive) return;
    const tick = process.hrtime.bigint();
    pruneStamps(signalStamps, tick);
    pruneStamps(frameStamps, tick);
    publishSignal(tick);
    publishFrames(tick);
  }, 500);
}

function exclusive(task) {
  const run = chain.then(task, task);
  chain = run.then(
    () => {},
    () => {},
  );
  return run;
}

function send(payload) {
  if (!sender || sender.isDestroyed()) return;
  sender.send("nefastide:event", payload);
}

function clearRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

function asNumber(value) {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  if (value && typeof value === "object" && typeof value.toNumber === "function") {
    const parsed = value.toNumber();
    return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}
/**
 * @param {unknown} point
 */
function plainPoint(point) {
  if (!point || typeof point !== "object") return null;
  const source = /** @type {Record<string, unknown>} */ (point);
  /** @type {Record<string, number | boolean>} */
  const out = {};
  for (const key of ["value", "rmssd", "confidence"]) {
    const num = asNumber(source[key]);
    if (Number.isFinite(num)) out[key] = num;
  }
  if (typeof source.stable === "boolean") out.stable = source.stable;
  const ts = asNumber(source.timestamp ?? source.timestampUs ?? source.t);
  if (Number.isFinite(ts)) out.timestampUs = ts;
  return Object.keys(out).length ? out : null;
}

/**
 * Keep every trace point inside the newest 45 seconds, one per timestamp.
 * There is no 24-point cap. A later point with the same timestamp wins.
 * Points without a timestamp stay, in order, so a rate sample is not dropped.
 * @param {unknown[]} points
 * @param {number} [windowUs]
 */
export function trimTracePoints(points, windowUs = TRACE_WINDOW_US) {
  const window = Number.isFinite(windowUs) && windowUs > 0 ? windowUs : TRACE_WINDOW_US;
  /** @type {Record<string, number | boolean>[]} */
  const unstamped = [];
  /** @type {Record<string, number | boolean>[]} */
  const stamped = [];
  for (const point of points) {
    if (!point || typeof point !== "object") continue;
    const row = /** @type {Record<string, number | boolean>} */ (point);
    if (Number.isFinite(row.timestampUs)) stamped.push(row);
    else unstamped.push(row);
  }
  /** @type {Map<number, Record<string, number | boolean>>} */
  const byTime = new Map();
  for (const point of stamped) byTime.set(/** @type {number} */ (point.timestampUs), point);
  const unique = [...byTime.values()].sort(
    (a, b) => /** @type {number} */ (a.timestampUs) - /** @type {number} */ (b.timestampUs),
  );
  const latest = unique.length ? /** @type {number} */ (unique[unique.length - 1]?.timestampUs) : null;
  const fresh =
    latest == null ? [] : unique.filter((point) => /** @type {number} */ (point.timestampUs) >= latest - window);
  return unstamped.concat(fresh);
}

/**
 * @param {unknown} series
 */
function plainSeries(series) {
  if (Array.isArray(series)) {
    return trimTracePoints(
      series.map((point) => plainPoint(point)).filter((point) => point != null),
    );
  }
  const one = plainPoint(series);
  return one ? trimTracePoints([one]) : [];
}

/**
 * Fold one metrics frame into the running chest trace.
 * The returned traces are the deduped 45 second window, not a fresh guess.
 * @param {{ upper?: unknown[], lower?: unknown[] } | null | undefined} memory
 * @param {{ breathing?: { upperTrace?: unknown[], lowerTrace?: unknown[] } } | null | undefined} frame
 */
export function appendBreathTrace(memory, frame) {
  const priorUpper = Array.isArray(memory?.upper) ? memory.upper : [];
  const priorLower = Array.isArray(memory?.lower) ? memory.lower : [];
  const nextUpper = Array.isArray(frame?.breathing?.upperTrace) ? frame.breathing.upperTrace : [];
  const nextLower = Array.isArray(frame?.breathing?.lowerTrace) ? frame.breathing.lowerTrace : [];
  const upper = trimTracePoints(priorUpper.concat(nextUpper));
  const lower = trimTracePoints(priorLower.concat(nextLower));
  const breathing = frame?.breathing && typeof frame.breathing === "object" ? frame.breathing : {};
  return {
    upper,
    lower,
    frame: {
      ...(frame && typeof frame === "object" ? frame : {}),
      breathing: {
        ...breathing,
        upperTrace: upper,
        lowerTrace: lower,
      },
    },
  };
}

/**
 * Keep only the supported breathing and pulse fields. Drop anything else.
 * @param {unknown} decoded
 */
export function plainMetrics(decoded) {
  if (!decoded || typeof decoded !== "object") return null;
  const root =
    typeof /** @type {{ toJSON?: () => unknown }} */ (decoded).toJSON === "function"
      ? /** @type {{ toJSON: () => unknown }} */ (decoded).toJSON()
      : decoded;
  if (!root || typeof root !== "object") return null;
  const body = /** @type {Record<string, any>} */ (root);
  const breathing = body.breathing && typeof body.breathing === "object" ? body.breathing : {};
  const cardio = body.cardio && typeof body.cardio === "object" ? body.cardio : {};
  return {
    breathing: {
      upperTrace: plainSeries(breathing.upperTrace),
      lowerTrace: plainSeries(breathing.lowerTrace),
      rate: plainSeries(breathing.rate),
    },
    cardio: {
      pulseRate: plainSeries(cardio.pulseRate),
      hrv: plainSeries(cardio.hrv),
    },
    talking: latestTalking(body.face),
  };
}

/**
 * Latest face.talking sample when MetricType.TALKING was requested. Landmarks are not read.
 * @param {unknown} face
 */
function latestTalking(face) {
  if (!face || typeof face !== "object") return false;
  const series = /** @type {{ talking?: unknown }} */ (face).talking;
  if (!Array.isArray(series) || series.length === 0) return false;
  const last = series[series.length - 1];
  return Boolean(last && typeof last === "object" && /** @type {{ detected?: unknown }} */ (last).detected === true);
}

/**
 * @param {string} passed
 */
function resolveKey(passed, saved = "") {
  const fromSettings = typeof passed === "string" ? passed.trim() : "";
  if (fromSettings) return fromSettings;
  const fromVault = typeof saved === "string" ? saved.trim() : "";
  if (fromVault) return fromVault;
  return String(process.env.SMARTSPECTRA_API_KEY ?? "").trim();
}

async function loadSdkModule() {
  return import("@smartspectra/node-sdk");
}

/**
 * @param {any} sdkMod
 */
async function loadDecoder(sdkMod) {
  let decodeMetrics = sdkMod.decodeMetrics;
  if (typeof decodeMetrics !== "function") {
    try {
      const messages = await import("@smartspectra/node-sdk/messages");
      decodeMetrics = messages.decodeMetrics;
    } catch {
      decodeMetrics = undefined;
    }
  }
  return requireDecoder(decodeMetrics);
}

function bundlePair(sdkMod, breathingOnly, includeTalking) {
  const breathingMetrics = sdkMod.breathingMetrics ?? [];
  const cardioMetrics = sdkMod.cardioMetrics ?? [];
  return metricsForSession({ breathingMetrics, cardioMetrics }, breathingOnly, { includeTalking });
}

/**
 * Windows laptops fail CameraSelection.front and CameraSelection.back
 * with kInputUnavailable. Only byId (from availableCameras) or default.
 * @param {any} instance
 * @param {any} CameraSelection
 * @param {any[]} cameras
 * @param {string} preferredId
 */
function applySafeCamera(instance, CameraSelection, cameras, preferredId) {
  const selection = selectCamera(cameras, preferredId);
  const options = { width: 1280, height: 720, fps: 30 };
  if (selection.mode === "byId" && selection.id) {
    instance.useCamera(CameraSelection.byId(selection.id), options);
    return;
  }
  instance.useCamera(CameraSelection.default, options);
}

/**
 * File input calls useFile only. Camera input calls useCamera only.
 * @param {{ useFile?: (path: string, options?: object) => unknown, useCamera?: (...args: unknown[]) => unknown }} instance
 * @param {{ CameraSelection: any, cameras?: any[] }} cameraApi
 * @param {{ kind: "file", path: string } | { kind: "camera", cameraId?: string }} plan
 * @returns {"file" | "camera"}
 */
export function bindSessionInput(instance, cameraApi, plan) {
  if (!instance) {
    const error = new Error("sdk-missing");
    throw error;
  }
  if (plan?.kind === "file") {
    if (typeof instance.useFile !== "function") {
      const error = new Error("useFile-missing");
      error.code = "useFile-missing";
      throw error;
    }
    instance.useFile(plan.path, {
      interframeDelayMs: FILE_INTERFRAME_MS,
      maxDurationMs: FILE_MAX_MS,
    });
    return "file";
  }
  applySafeCamera(instance, cameraApi.CameraSelection, cameraApi.cameras ?? [], plan?.cameraId ?? "");
  return "camera";
}

/**
 * Stop the camera first, then destroy. Each step is bounded so Esc returns in under a second.
 * A hanging stopAsync cannot block destroy. If destroy is missing, stop is the fallback.
 * @param {any} instance
 * @param {number} [timeoutMs]
 * @returns {Promise<"empty" | "destroy" | "stop" | "stop-destroy" | "none">}
 */
export async function releaseSdk(instance, timeoutMs = 450) {
  if (!instance) return "empty";
  const ms = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 450;
  const stopAsync = typeof instance.stopAsync === "function" ? instance.stopAsync.bind(instance) : null;
  const stop = typeof instance.stop === "function" ? instance.stop.bind(instance) : null;
  const destroy = typeof instance.destroy === "function" ? instance.destroy.bind(instance) : null;
  if (stopAsync) await runBounded(stopAsync, ms);
  if (destroy) {
    await runBounded(destroy, ms);
    return stopAsync ? "stop-destroy" : "destroy";
  }
  if (!stopAsync && stop) {
    await runBounded(stop, ms);
    return "stop";
  }
  return stopAsync ? "stop" : "none";
}

/**
 * @param {() => unknown} fn
 * @param {number} timeoutMs
 */
function runBounded(fn, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(undefined);
    };
    const timer = setTimeout(finish, timeoutMs);
    try {
      Promise.resolve()
        .then(() => fn())
        .then(finish, finish);
    } catch {
      finish();
    }
  });
}

async function destroySdk(instance) {
  await releaseSdk(instance);
}

function watchErrors(instance) {
  instance.on?.("error", (code, message, retryable) => {
    if (sdk !== instance) return;
    handleSdkError(
      code,
      message,
      {
        classify: classifySdkError,
        onStatus: (status) => send({ type: "status", status }),
        onStop: () => {
          void stopLiveUnlocked({ silent: true });
        },
        onReconnect: () => scheduleReconnect(),
      },
      retryable,
    );
  });
}

function scheduleReconnect() {
  clearRetry();
  const ticket = generation;
  retryCount += 1;
  const plan = reconnectPlan(retryCount);
  if (plan.action === "give-up") {
    send({ type: "status", status: plan.status });
    void stopLiveUnlocked();
    return;
  }
  send({ type: "status", status: plan.status });
  retryTimer = setTimeout(() => {
    void exclusive(async () => {
      if (ticket !== generation) return;
      try {
        await restartSession();
        if (ticket !== generation) return;
        retryCount = 0;
        send({ type: "status", status: "reconnected" });
      } catch {
        if (ticket !== generation) return;
        scheduleReconnect();
      }
    });
  }, plan.delayMs);
}

async function restartSession() {
  const opts = { ...liveOpts };
  const previous = sdk;
  sdk = null;
  sdkLive = true;
  await destroySdk(previous);
  if (!sdkLive) return;
  if (!opts.apiKey) throw new Error("key-missing");
  const started = await openSession(
    opts.apiKey,
    opts.cameraId,
    opts.breathingOnly,
    opts.kind === "file" ? opts.videoPath : "",
    opts.includeTalking === true,
  );
  if (!started.ok) throw new Error(started.message || "restart-failed");
}

function wire(instance, decodeMetrics, sdkMod) {
  watchErrors(instance);
  const running = sdkMod?.ProcessingStatus?.kRunning ?? 3;
  const idle = sdkMod?.ProcessingStatus?.kIdle ?? 1;
  const starting = sdkMod?.ProcessingStatus?.kStarting ?? 2;
  const errored = sdkMod?.ProcessingStatus?.kError ?? 5;
  let sawRunning = false;
  instance.on?.("validationStatus", (code, timestampUs, hint) => {
    send({
      type: "validation",
      code: typeof code === "number" || typeof code === "string" ? code : String(code?.name ?? code?.code ?? ""),
      timestampUs: Number(timestampUs) || 0,
      hint: typeof hint === "string" ? hint : "",
    });
  });
  instance.on?.("processingStatus", (status) => {
    const reaction = processingReaction(status, { running, idle, starting, error: errored });
    if (reaction === "running") {
      sawRunning = true;
      send({ type: "status", status: "running" });
      return;
    }
    if (reaction === "sdk-starting") {
      send({ type: "status", status: "sdk-starting" });
      return;
    }
    if (reaction === "session-error") {
      send({ type: "status", status: "session-error" });
      void stopLiveUnlocked({ silent: true });
      return;
    }
    if (fileIdleAction(reaction, sawRunning, liveOpts.kind) === "end-file") {
      send({ type: "status", status: "file-ended" });
      void stopLiveUnlocked({ silent: true });
    }
  });
  const emitDecoded = (buf, timestampUs, eventType) => {
    let decoded = buf;
    try {
      if (buf && (Buffer.isBuffer(buf) || buf instanceof Uint8Array)) decoded = decodeMetrics(buf);
    } catch {
      return;
    }
    const frame = plainMetrics(decoded);
    if (!frame) return;
    if (eventType === "metrics") {
      noteSignalFrame();
      const merged = appendBreathTrace(breathMemory, frame);
      breathMemory = { upper: merged.upper, lower: merged.lower };
      send({ type: eventType, frame: merged.frame, timestampUs: Number(timestampUs) || 0 });
      return;
    }
    send({ type: eventType, frame, timestampUs: Number(timestampUs) || 0 });
  };
  instance.on?.("metrics", (buf, timestampUs) => {
    emitDecoded(buf, timestampUs, "metrics");
  });
  instance.on?.("accumulatedMetrics", (buf, timestampUs) => {
    emitDecoded(buf, timestampUs, "summary");
  });
  instance.on?.("frameSentThrough", (sent) => {
    if (sent === true) noteCameraFrame();
  });
  let lastPreview = 0;
  instance.on?.("videoOutput", (buf, width, height, stride, pixelFormat) => {
    if (!liveOpts.showPreview) return;
    const now = Date.now();
    if (now - lastPreview < 500) return;
    const frame = frameToRgba(buf, Number(width), Number(height), Number(stride), Number(pixelFormat));
    if (!frame) return;
    lastPreview = now;
    send({ type: "preview", width: frame.width, height: frame.height, rgba: frame.rgba });
  });
}

export function setPreviewEnabled(enabled) {
  liveOpts = { ...liveOpts, showPreview: Boolean(enabled) };
  return { ok: true, showPreview: liveOpts.showPreview };
}

export async function listCameras() {
  try {
    const sdkMod = await loadSdkModule();
    const discovered = sdkMod.SmartSpectraSDK.availableCameras?.() ?? [];
    const cameras = Array.isArray(discovered)
      ? discovered
          .filter((camera) => camera && typeof camera.id === "string")
          .map((camera) => ({ id: camera.id, name: camera.name ?? null }))
      : [];
    return { ok: true, cameras };
  } catch {
    return { ok: false, cameras: [], message: "sdk-missing" };
  }
}

/**
 * Facts from the installed package. No pulse, breathing, or rhythm value is included.
 */
export async function describeSdk() {
  const empty = {
    ok: false,
    version: "",
    decodeMetrics: false,
    useFile: false,
    useCamera: false,
    requested: [],
    breathingOnly: [],
    dropped: 16,
    cameras: [],
    cameraMessage: "",
    telemetryOff: true,
    fileInterframeMs: FILE_INTERFRAME_MS,
    fileMaxMs: FILE_MAX_MS,
    message: "sdk-missing",
  };
  try {
    const sdkMod = await loadSdkModule();
    const requested = bundlePair(sdkMod, false, true);
    const breathingOnly = bundlePair(sdkMod, true, false);
    /** @type {{ id: string, name: string | null }[]} */
    let cameras = [];
    let cameraMessage = "";
    try {
      const discovered = sdkMod.SmartSpectraSDK.availableCameras?.() ?? [];
      cameras = Array.isArray(discovered)
        ? discovered
            .filter((camera) => camera && typeof camera.id === "string")
            .map((camera) => ({ id: camera.id, name: camera.name ?? null }))
        : [];
    } catch {
      cameraMessage = "cameras-unavailable";
    }
    const ids = (list) =>
      list.map((item) => Number(item)).filter((item) => Number.isFinite(item));
    return {
      ok: true,
      version: typeof sdkMod.SmartSpectraSDK?.version === "string" ? sdkMod.SmartSpectraSDK.version : "",
      decodeMetrics: typeof sdkMod.decodeMetrics === "function",
      useFile: typeof sdkMod.SmartSpectraSDK?.prototype?.useFile === "function",
      useCamera: typeof sdkMod.SmartSpectraSDK?.prototype?.useCamera === "function",
      requested: ids(requested),
      breathingOnly: ids(breathingOnly),
      dropped: 16,
      cameras,
      cameraMessage,
      telemetryOff: true,
      fileInterframeMs: FILE_INTERFRAME_MS,
      fileMaxMs: FILE_MAX_MS,
    };
  } catch {
    return empty;
  }
}

/**
 * @param {{ apiKey?: string, breathingOnly?: boolean }} [opts]
 */
export function checkReadiness(opts = {}) {
  return exclusive(() => probeReadiness(opts));
}

async function readVerdict(instance) {
  if (!instance || typeof instance.checkDeviceReadiness !== "function") {
    return { verdict: lastVerdict || "Inconclusive", reason: lastReason };
  }
  try {
    const result = await Promise.race([
      instance.checkDeviceReadiness(),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error("readiness-timeout")), 8000);
      }),
    ]);
    const detail = readinessDetail(result);
    lastVerdict = detail.verdict;
    lastReason = detail.reason;
    return detail;
  } catch {
    return { verdict: lastVerdict || "Inconclusive", reason: lastReason };
  }
}

/**
 * @param {{ apiKey?: string, breathingOnly?: boolean }} opts
 */
async function probeReadiness(opts) {
  const apiKey = resolveKey(opts.apiKey ?? "", opts.savedKey ?? "");
  if (!apiKey) return { ok: false, verdict: "Inconclusive", reason: "", message: "key-missing" };
  if (sdk) {
    const detail = await readVerdict(sdk);
    return { ok: true, verdict: detail.verdict, reason: detail.reason };
  }
  if (sdkLive || probing) return { ok: true, verdict: lastVerdict || "Inconclusive", reason: lastReason };
  let instance = null;
  probing = true;
  try {
    const sdkMod = await loadSdkModule();
    if (sdk || sdkLive) {
      const detail = sdk ? await readVerdict(sdk) : { verdict: lastVerdict || "Inconclusive", reason: lastReason };
      return { ok: true, verdict: detail.verdict, reason: detail.reason };
    }
    const requestedMetrics = bundlePair(sdkMod, Boolean(opts.breathingOnly), false);
    const warning = sdkMod.SmartSpectraLogLevel?.kWarning;
    instance = new sdkMod.SmartSpectraSDK({
      apiKey,
      requestedMetrics,
      enableTelemetry: false,
      ...(typeof warning === "number" ? { logLevel: warning } : {}),
    });
    const detail = await readVerdict(instance);
    return { ok: true, verdict: detail.verdict, reason: detail.reason };
  } catch (error) {
    const status = classifySdkError(
      /** @type {{ code?: unknown }} */ (error)?.code,
      /** @type {{ message?: unknown }} */ (error)?.message,
    );
    return {
      ok: false,
      verdict: status === "configuration" ? "Blocked" : "Inconclusive",
      reason: "",
      message: status,
    };
  } finally {
    await destroySdk(instance);
    probing = false;
  }
}

/**
 * @param {import('electron').WebContents} webContents
 * @param {{ apiKey?: string, cameraId?: string, breathingOnly?: boolean }} opts
 */
export function startLive(webContents, opts = {}) {
  return exclusive(() => startLiveUnlocked(webContents, opts));
}

/**
 * @param {import('electron').WebContents} webContents
 * @param {{ apiKey?: string, cameraId?: string, breathingOnly?: boolean, showPreview?: boolean, savedKey?: string }} opts
 */
async function startLiveUnlocked(webContents, opts = {}) {
  await stopLiveUnlocked({ silent: true });
  sender = webContents;
  retryCount = 0;
  const apiKey = resolveKey(opts.apiKey ?? "", opts.savedKey ?? "");
  const cameraId = typeof opts.cameraId === "string" ? opts.cameraId : "";
  const breathingOnly = Boolean(opts.breathingOnly);
  const showPreview = Boolean(opts.showPreview);
  liveOpts = {
    apiKey,
    cameraId,
    breathingOnly,
    showPreview,
    includeTalking: !breathingOnly,
    kind: "camera",
    videoPath: "",
  };
  if (!apiKey) {
    send({ type: "status", status: "key-missing" });
    return { ok: false, message: "key-missing" };
  }
  return launchSession(apiKey, cameraId, breathingOnly, "");
}

/**
 * @param {unknown} videoPath
 */
export function inspectRecording(videoPath) {
  const path = typeof videoPath === "string" ? videoPath.trim() : "";
  let exists = false;
  let isFile = false;
  if (path) {
    try {
      const stat = statSync(path);
      exists = true;
      isFile = stat.isFile();
    } catch {
      exists = false;
    }
  }
  return recordedFilePlan({ path, exists, isFile });
}

/**
 * Plays a local video through sdk.useFile. Does not open a camera.
 * A missing file never constructs an SDK and never invents a number.
 * @param {import('electron').WebContents} webContents
 * @param {{ apiKey?: string, videoPath?: string, breathingOnly?: boolean, showPreview?: boolean, savedKey?: string }} opts
 */
export function startRecordedFile(webContents, opts = {}) {
  return exclusive(() => startFileUnlocked(webContents, opts));
}

/**
 * @param {import('electron').WebContents} webContents
 * @param {{ apiKey?: string, videoPath?: string, breathingOnly?: boolean, showPreview?: boolean, savedKey?: string }} opts
 */
async function startFileUnlocked(webContents, opts = {}) {
  await stopLiveUnlocked({ silent: true });
  sender = webContents;
  retryCount = 0;
  const plan = inspectRecording(opts.videoPath);
  if (!plan.ok) {
    send({ type: "status", status: plan.status });
    return { ok: false, message: plan.status };
  }
  const apiKey = resolveKey(opts.apiKey ?? "", opts.savedKey ?? "");
  const breathingOnly = Boolean(opts.breathingOnly);
  const showPreview = Boolean(opts.showPreview);
  liveOpts = {
    apiKey,
    cameraId: "",
    breathingOnly,
    showPreview,
    includeTalking: !breathingOnly,
    kind: "file",
    videoPath: plan.path,
  };
  if (!apiKey) {
    send({ type: "status", status: "key-missing" });
    return { ok: false, message: "key-missing" };
  }
  send({ type: "status", status: "file-starting" });
  return launchSession(apiKey, "", breathingOnly, plan.path);
}

/**
 * @param {string} apiKey
 * @param {string} cameraId
 * @param {boolean} breathingOnly
 * @param {string} videoPath
 */
async function launchSession(apiKey, cameraId, breathingOnly, videoPath) {
  let includeTalking = breathingOnly !== true;
  let breathOnly = breathingOnly === true;
  let droppedTalking = false;
  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const started = await openSession(apiKey, cameraId, breathOnly, videoPath, includeTalking);
        if (!started.ok) return started;
        liveOpts = { ...liveOpts, includeTalking, breathingOnly: breathOnly };
        if (droppedTalking) send({ type: "status", status: "talking-off" });
        if (breathOnly && breathingOnly !== true) send({ type: "status", status: "breathing-only" });
        const guard = talkingGuardStatus({ breathingOnly: breathOnly, includeTalking });
        if (guard) send({ type: "status", status: guard });
        return started;
      } catch (error) {
        if (isDecoderMissing(error)) throw error;
        const status = classifySdkError(
          /** @type {{ code?: unknown }} */ (error)?.code,
          /** @type {{ message?: unknown }} */ (error)?.message,
        );
        const plan = metricAttemptPlan({ status, includeTalking, breathingOnly: breathOnly });
        await destroySdk(sdk);
        sdk = null;
        if (!sdkLive) return { ok: false, message: "stopped" };
        if (plan.action === "drop-talking") {
          includeTalking = false;
          droppedTalking = true;
          continue;
        }
        if (plan.action === "breathing-only") {
          includeTalking = false;
          breathOnly = true;
          continue;
        }
        send({ type: "status", status });
        await stopLiveUnlocked({ silent: true });
        return { ok: false, message: status };
      }
    }
  } catch (error) {
    if (isDecoderMissing(error)) {
      send({ type: "status", status: "sdk-decoder-missing" });
      await stopLiveUnlocked({ silent: true });
      return { ok: false, message: "sdk-decoder-missing" };
    }
    send({ type: "status", status: "session-error" });
    await stopLiveUnlocked({ silent: true });
    return { ok: false, message: "session-error" };
  }
  send({ type: "status", status: "configuration" });
  await stopLiveUnlocked({ silent: true });
  return { ok: false, message: "configuration" };
}

/**
 * @param {string} apiKey
 * @param {string} cameraId
 * @param {boolean} breathingOnly
 * @param {string} [videoPath]
 * @param {boolean} [includeTalking]
 */
async function openSession(apiKey, cameraId, breathingOnly, videoPath = "", includeTalking = false) {
  sdkLive = true;
  const fileMode = typeof videoPath === "string" && videoPath !== "";
  liveOpts = {
    ...liveOpts,
    apiKey,
    cameraId,
    breathingOnly,
    includeTalking: includeTalking === true && breathingOnly !== true,
    kind: fileMode ? "file" : "camera",
    videoPath: fileMode ? videoPath : "",
  };
  while (probing && sdkLive) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  if (!sdkLive) return { ok: false, message: "stopped" };
  const sdkMod = await loadSdkModule();
  const decodeMetrics = await loadDecoder(sdkMod);
  if (!sdkLive) return { ok: false, message: "stopped" };
  const requestedMetrics = bundlePair(sdkMod, breathingOnly, includeTalking === true && breathingOnly !== true);
  const warning = sdkMod.SmartSpectraLogLevel?.kWarning;
  const instance = new sdkMod.SmartSpectraSDK({
    apiKey,
    requestedMetrics,
    enableTelemetry: false,
    enableAccumulatedOutput: true,
    ...(typeof warning === "number" ? { logLevel: warning } : {}),
  });
  sdk = instance;
  wire(instance, decodeMetrics, sdkMod);
  const cameras = fileMode ? [] : (sdkMod.SmartSpectraSDK.availableCameras?.() ?? []);
  bindSessionInput(
    instance,
    { CameraSelection: sdkMod.CameraSelection, cameras },
    fileMode ? { kind: "file", path: videoPath } : { kind: "camera", cameraId },
  );
  if (!sdkLive || sdk !== instance) {
    await destroySdk(instance);
    if (sdk === instance) sdk = null;
    return { ok: false, message: "stopped" };
  }
  if (typeof instance.startAsync === "function") await instance.startAsync();
  else if (typeof instance.start === "function") await instance.start();
  if (!sdkLive || sdk !== instance) {
    await destroySdk(instance);
    if (sdk === instance) sdk = null;
    return { ok: false, message: "stopped" };
  }
  send({ type: "status", status: "running" });
  armSignalWatch();
  return { ok: true };
}

/**
 * @param {{ silent?: boolean, keepSender?: boolean }} [opts]
 */
export function stopLive(opts = {}) {
  return exclusive(() => stopLiveUnlocked(opts));
}

/**
 * @param {{ silent?: boolean, keepSender?: boolean }} [opts]
 */
async function stopLiveUnlocked(opts = {}) {
  generation += 1;
  clearRetry();
  resetSignalClock();
  const current = sdk;
  sdk = null;
  sdkLive = false;
  if (!opts.silent && sender && !sender.isDestroyed()) {
    sender.send("nefastide:event", { type: "stopped" });
  }
  await destroySdk(current);
  if (!opts.keepSender) sender = null;
  return { ok: true };
}

export function shutdownSession() {
  return exclusive(() => stopLiveUnlocked());
}
