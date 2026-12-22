import {
  classifySdkError,
  faceMetricIds,
  readinessDetail,
  selectCamera,
} from "../src/stability-gate.mjs";
import {
  CAMERA_FRAME_HZ,
  SIGNAL_WINDOW_NS,
  frameRateEdge,
  signalRateLow,
  signalRateOrIdle,
} from "../src/signal-rate.mjs";
import {
  consentAccepted,
  frameToRgba,
  handleSdkError,
  isDecoderMissing,
  processingReaction,
  reconnectPlan,
  requireDecoder,
} from "./session-policy.mjs";

/** Passed to useFile so playback is near realtime. A request, not a measured frame rate. */
const FILE_INTERFRAME_MS = 33;

/** Passed to useFile as maxDurationMs. */
const FILE_MAX_MS = 120_000;

let sdk = null;
let sender = null;
let retryTimer = null;
let retryCount = 0;
let generation = 0;
let sdkLive = false;
let liveOpts = {
  apiKey: "",
  cameraId: "",
  showPreview: false,
};
let chain = Promise.resolve();
let probing = false;
let lastVerdict = "";
let lastReason = "";
/** @type {bigint[]} */
let frameStamps = [];
let frameStarted = 0n;
let frameLow = false;
let rateTimer = null;

function resetSignalClock() {
  frameStamps = [];
  frameStarted = 0n;
  frameLow = false;
  if (rateTimer) clearInterval(rateTimer);
  rateTimer = null;
}

function pruneStamps(stamps, now) {
  const start = now - SIGNAL_WINDOW_NS;
  while (stamps.length > 0 && stamps[0] <= start) stamps.shift();
}

function publishFrames(now) {
  const hz = signalRateOrIdle(frameStamps, now, frameStarted);
  const low = signalRateLow(hz, CAMERA_FRAME_HZ);
  const edge = frameRateEdge(frameLow, hz, low);
  frameLow = edge.low;
  if (edge.status) send({ type: "status", status: edge.status });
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
  if (frameStarted === 0n) frameStarted = now;
  rateTimer = setInterval(() => {
    if (!sdkLive) return;
    const tick = process.hrtime.bigint();
    pruneStamps(frameStamps, tick);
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
  sender.send("browsup:event", payload);
}

function clearRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

/**
 * Latest face.talking sample. Landmark points are not copied out.
 * @param {unknown} face
 */
function latestTalking(face) {
  if (!face || typeof face !== "object") return false;
  const series = /** @type {{ talking?: unknown }} */ (face).talking;
  if (!Array.isArray(series) || series.length === 0) return false;
  const last = series[series.length - 1];
  return Boolean(
    last &&
    typeof last === "object" &&
    /** @type {{ detected?: unknown }} */ (last).detected === true,
  );
}

/**
 * Keep the talking flag only. Other decoded fields are dropped.
 * @param {unknown} decoded
 * @returns {{ talking: boolean } | null}
 */
export function plainFace(decoded) {
  if (!decoded || typeof decoded !== "object") return null;
  const root =
    typeof (/** @type {{ toJSON?: () => unknown }} */ (decoded).toJSON) === "function"
      ? /** @type {{ toJSON: () => unknown }} */ (decoded).toJSON()
      : decoded;
  if (!root || typeof root !== "object") return null;
  const body = /** @type {Record<string, unknown>} */ (root);
  return { talking: latestTalking(body.face) };
}

/**
 * @param {string} passed
 * @param {string} [saved]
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

/**
 * Windows laptops fail CameraSelection.front and CameraSelection.back
 * with kInputUnavailable. Only byId (from the camera list) or default.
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
  applySafeCamera(
    instance,
    cameraApi.CameraSelection,
    cameraApi.cameras ?? [],
    plan?.cameraId ?? "",
  );
  return "camera";
}

/**
 * Stop the camera first, then destroy. Each step is bounded so a stop returns quickly.
 * A hanging stopAsync cannot block destroy. If destroy is missing, stop is the fallback.
 * @param {any} instance
 * @param {number} [timeoutMs]
 * @returns {Promise<"empty" | "destroy" | "stop" | "stop-destroy" | "none">}
 */
export async function releaseSdk(instance, timeoutMs = 450) {
  if (!instance) return "empty";
  const ms = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 450;
  const stopAsync =
    typeof instance.stopAsync === "function" ? instance.stopAsync.bind(instance) : null;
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
  const started = await openSession(opts.apiKey, opts.cameraId);
  if (!started.ok) throw new Error(started.message || "restart-failed");
}

function wire(instance, decodeMetrics, sdkMod) {
  watchErrors(instance);
  const running = sdkMod?.ProcessingStatus?.kRunning ?? 3;
  const idle = sdkMod?.ProcessingStatus?.kIdle ?? 1;
  const starting = sdkMod?.ProcessingStatus?.kStarting ?? 2;
  const errored = sdkMod?.ProcessingStatus?.kError ?? 5;
  instance.on?.("validationStatus", (code, timestampUs, hint) => {
    send({
      type: "validation",
      code:
        typeof code === "number" || typeof code === "string"
          ? code
          : String(code?.name ?? code?.code ?? ""),
      timestampUs: Number(timestampUs) || 0,
      hint: typeof hint === "string" ? hint : "",
    });
  });
  instance.on?.("processingStatus", (status) => {
    const reaction = processingReaction(status, { running, idle, starting, error: errored });
    if (reaction === "running") {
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
    }
  });
  instance.on?.("metrics", (buf, timestampUs) => {
    let decoded = buf;
    try {
      if (buf && (Buffer.isBuffer(buf) || buf instanceof Uint8Array)) decoded = decodeMetrics(buf);
    } catch {
      return;
    }
    const frame = plainFace(decoded);
    if (!frame) return;
    send({ type: "metrics", frame, timestampUs: Number(timestampUs) || 0 });
  });
  instance.on?.("frameSentThrough", (sent) => {
    if (sent === true) noteCameraFrame();
  });
  let lastPreview = 0;
  instance.on?.("videoOutput", (buf, width, height, stride, pixelFormat) => {
    if (!liveOpts.showPreview) return;
    const now = Date.now();
    if (now - lastPreview < 500) return;
    const frame = frameToRgba(
      buf,
      Number(width),
      Number(height),
      Number(stride),
      Number(pixelFormat),
    );
    if (!frame) return;
    lastPreview = now;
    send({ type: "preview", width: frame.width, height: frame.height, rgba: frame.rgba });
  });
}

export function setPreviewEnabled(enabled) {
  liveOpts = { ...liveOpts, showPreview: Boolean(enabled) };
  return { ok: true, showPreview: liveOpts.showPreview };
}

/**
 * Facts from the installed package. No measurement value is included.
 * This function does not list cameras.
 */
export async function describeSdk() {
  const empty = {
    ok: false,
    version: "",
    decodeMetrics: false,
    useFile: false,
    useCamera: false,
    requested: [],
    cameras: [],
    cameraMessage: "not-enumerated",
    telemetryOff: true,
    message: "sdk-missing",
  };
  try {
    const sdkMod = await loadSdkModule();
    return {
      ok: true,
      version:
        typeof sdkMod.SmartSpectraSDK?.version === "string" ? sdkMod.SmartSpectraSDK.version : "",
      decodeMetrics: typeof sdkMod.decodeMetrics === "function",
      useFile: typeof sdkMod.SmartSpectraSDK?.prototype?.useFile === "function",
      useCamera: typeof sdkMod.SmartSpectraSDK?.prototype?.useCamera === "function",
      requested: faceMetricIds(),
      cameras: [],
      cameraMessage: "not-enumerated",
      telemetryOff: true,
    };
  } catch {
    return empty;
  }
}

/**
 * @param {{ apiKey?: string, savedKey?: string, adultConfirmed?: unknown, cameraConsent?: unknown }} [opts]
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
 * @param {{ apiKey?: string, savedKey?: string, adultConfirmed?: unknown, cameraConsent?: unknown }} opts
 */
async function probeReadiness(opts) {
  if (!consentAccepted(opts)) {
    return { ok: false, verdict: "Inconclusive", reason: "", message: "consent-required" };
  }
  const apiKey = resolveKey(opts.apiKey ?? "", opts.savedKey ?? "");
  if (!apiKey) return { ok: false, verdict: "Inconclusive", reason: "", message: "key-missing" };
  if (sdk) {
    const detail = await readVerdict(sdk);
    return { ok: true, verdict: detail.verdict, reason: detail.reason };
  }
  if (sdkLive || probing)
    return { ok: true, verdict: lastVerdict || "Inconclusive", reason: lastReason };
  let instance = null;
  probing = true;
  try {
    const sdkMod = await loadSdkModule();
    if (sdk || sdkLive) {
      const detail = sdk
        ? await readVerdict(sdk)
        : { verdict: lastVerdict || "Inconclusive", reason: lastReason };
      return { ok: true, verdict: detail.verdict, reason: detail.reason };
    }
    const warning = sdkMod.SmartSpectraLogLevel?.kWarning;
    instance = new sdkMod.SmartSpectraSDK({
      apiKey,
      requestedMetrics: faceMetricIds(),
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

export async function listCameras(opts = {}) {
  if (!consentAccepted(opts)) return { ok: false, cameras: [], message: "consent-required" };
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
 * @param {import('electron').WebContents} webContents
 * @param {{ apiKey?: string, cameraId?: string, showPreview?: boolean, savedKey?: string }} opts
 */
export function startLive(webContents, opts = {}) {
  return exclusive(() => startLiveUnlocked(webContents, opts));
}

/**
 * @param {import('electron').WebContents} webContents
 * @param {{ apiKey?: string, cameraId?: string, showPreview?: boolean, savedKey?: string }} opts
 */
async function startLiveUnlocked(webContents, opts = {}) {
  await stopLiveUnlocked({ silent: true });
  sender = webContents;
  retryCount = 0;
  const apiKey = resolveKey(opts.apiKey ?? "", opts.savedKey ?? "");
  const cameraId = typeof opts.cameraId === "string" ? opts.cameraId : "";
  const showPreview = Boolean(opts.showPreview);
  liveOpts = { apiKey, cameraId, showPreview };
  if (!apiKey) {
    send({ type: "status", status: "key-missing" });
    return { ok: false, message: "key-missing" };
  }
  return launchSession(apiKey, cameraId);
}

/**
 * @param {string} apiKey
 * @param {string} cameraId
 */
async function launchSession(apiKey, cameraId) {
  try {
    return await openSession(apiKey, cameraId);
  } catch (error) {
    if (isDecoderMissing(error)) {
      send({ type: "status", status: "sdk-decoder-missing" });
      await stopLiveUnlocked({ silent: true });
      return { ok: false, message: "sdk-decoder-missing" };
    }
    const status = classifySdkError(
      /** @type {{ code?: unknown }} */ (error)?.code,
      /** @type {{ message?: unknown }} */ (error)?.message,
    );
    send({ type: "status", status });
    await stopLiveUnlocked({ silent: true });
    return { ok: false, message: status };
  }
}

/**
 * @param {string} apiKey
 * @param {string} cameraId
 */
async function openSession(apiKey, cameraId) {
  sdkLive = true;
  liveOpts = { ...liveOpts, apiKey, cameraId };
  while (probing && sdkLive) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  if (!sdkLive) return { ok: false, message: "stopped" };
  const sdkMod = await loadSdkModule();
  const decodeMetrics = await loadDecoder(sdkMod);
  if (!sdkLive) return { ok: false, message: "stopped" };
  const warning = sdkMod.SmartSpectraLogLevel?.kWarning;
  const instance = new sdkMod.SmartSpectraSDK({
    apiKey,
    requestedMetrics: faceMetricIds(),
    enableTelemetry: false,
    ...(typeof warning === "number" ? { logLevel: warning } : {}),
  });
  sdk = instance;
  wire(instance, decodeMetrics, sdkMod);
  const cameras = sdkMod.SmartSpectraSDK.availableCameras?.() ?? [];
  bindSessionInput(
    instance,
    { CameraSelection: sdkMod.CameraSelection, cameras },
    { kind: "camera", cameraId },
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
    sender.send("browsup:event", { type: "stopped" });
  }
  await destroySdk(current);
  if (!opts.keepSender) sender = null;
  return { ok: true };
}

export function shutdownSession() {
  return exclusive(() => stopLiveUnlocked());
}
