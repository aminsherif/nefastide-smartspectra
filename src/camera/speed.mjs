// @ts-check
/**
 * Two speeds that are easy to mix up: how many pictures the camera gives, and
 * how many of them SmartSpectra takes. SmartSpectra works on one picture at a
 * time and drops the ones that come meanwhile, so a fast camera on a busy
 * computer looks like a slow camera. This keeps the two apart, and says which
 * one is slow. It changes no reading and no pass mark.
 */

/** Presage asks for a camera that stays at about 25 frames a second or more. */
export const CAMERA_FPS = 25;

/** SmartSpectra keeps up when it takes this many. This number is ours, and it only picks the advice. */
export const TAKEN_FPS = 20;

/** The two speeds are judged on the newest seconds. */
const RECENT_S = 8;

/** The saved list has one line for each of these, up to the limit. */
const LINE_S = 5;
const MAX_LINES = 60;

/**
 * @typedef {"camera" | "computer" | ""} SlowSide
 * @typedef {{ cameraFps: number | null, offeredFps: number | null, takenFps: number | null, side: SlowSide }} Speed
 * @typedef {{ sdkCpu?: unknown, pageCpu?: unknown, gpuCpu?: unknown, onBattery?: unknown, speedLimit?: unknown }} ComputerLoad
 * @typedef {{ at: number, camera: number | null, offered: number, taken: number, lag: number, load: ComputerLoad | null }} Tick
 */

/** @param {unknown} value @returns {number | null} */
function number(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** @param {number | null} value */
function round(value) {
  return value == null ? null : Math.round(value * 10) / 10;
}

/**
 * Which side is slow. Nothing when both are fast, or when it was not measured.
 * @param {{ cameraFps?: number | null, takenFps?: number | null, stopped?: boolean }} so `stopped` is Error 14
 * @returns {SlowSide}
 */
export function slowSide({ cameraFps, takenFps, stopped = false }) {
  if (cameraFps == null) return "";
  if (cameraFps < CAMERA_FPS) return "camera";
  return stopped || (takenFps != null && takenFps < TAKEN_FPS) ? "computer" : "";
}

/**
 * Counts for one camera start. The caller says when a second is over.
 * @param {number} [startedFps] what the camera gave when it was opened, for a camera whose frames the browser does not count
 */
export function createSpeedMeter(startedFps) {
  /** @type {Tick[]} */
  const ticks = [];
  let offered = 0;
  let taken = 0;

  /** @param {number} from @param {number} to @returns {{ camera: number | null, offered: number, taken: number } | null} */
  function rate(from, to) {
    const a = ticks[from];
    const b = ticks[to];
    const seconds = a && b ? (b.at - a.at) / 1000 : 0;
    if (!(seconds > 0)) return null;
    return {
      camera: a.camera == null || b.camera == null ? null : (b.camera - a.camera) / seconds,
      offered: (b.offered - a.offered) / seconds,
      taken: (b.taken - a.taken) / seconds,
    };
  }

  /**
   * Every picture SmartSpectra was offered came from the camera, so the camera cannot be slower than that.
   * Without a count, many fewer pictures than at the start can be the camera or the page. That is not known then.
   * @param {{ camera: number | null, offered: number }} found
   */
  const cameraOf = (found) => {
    if (found.camera != null) return Math.max(found.offered, found.camera);
    return found.offered >= CAMERA_FPS || found.offered >= 0.8 * (number(startedFps) ?? 0) ? found.offered : null;
  };

  /** @param {number} from @param {number} to @param {boolean} [stopped] @returns {Speed} */
  function speed(from, to, stopped = false) {
    const found = rate(from, to);
    if (!found) return { cameraFps: null, offeredFps: null, takenFps: null, side: "" };
    const cameraFps = cameraOf(found) || null;
    // Nothing taken yet is a start, not a speed.
    const takenFps = taken > 0 ? found.taken : null;
    return {
      cameraFps: round(cameraFps),
      offeredFps: round(found.offered),
      takenFps: round(takenFps),
      side: slowSide({ cameraFps, takenFps, stopped }),
    };
  }

  /** SmartSpectra takes nothing while it starts, so the count begins with the first picture it took. */
  const first = () => Math.max(0, ticks.findIndex((tick) => tick.taken > 0));

  return {
    /** SmartSpectra answered for one picture. @param {boolean} sent it took it */
    frame(sent) {
      offered += 1;
      if (sent) taken += 1;
    },
    /**
     * @param {{ atMs: number, cameraFrames?: number | null, lagMs?: number, load?: ComputerLoad | null }} now
     */
    tick({ atMs, cameraFrames = null, lagMs = 0, load = null }) {
      ticks.push({ at: atMs, camera: number(cameraFrames), offered, taken, lag: lagMs, load });
      if (ticks.length > 1200) ticks.splice(1, 1);
    },
    /** The newest seconds. @param {boolean} [stopped] true for Error 14 */
    now(stopped = false) {
      const to = ticks.length - 1;
      const start = first();
      let from = start;
      while (from < to - 1 && ticks[to].at - ticks[from].at > RECENT_S * 1000) from += 1;
      return speed(from, to, stopped);
    },
    /** Everything since SmartSpectra took its first picture, for the saved file. */
    report() {
      const from = first();
      const to = ticks.length - 1;
      if (to < 1) return null;
      const all = speed(from, to);
      const counted = ticks[to].offered - ticks[from].offered;
      const lines = [];
      for (let start = 0; start < to; ) {
        let end = start + 1;
        while (end < to && ticks[end].at - ticks[start].at < LINE_S * 1000 - 500) end += 1;
        const found = /** @type {NonNullable<ReturnType<typeof rate>>} */ (rate(start, end) ?? { camera: null, offered: 0, taken: 0 });
        const own = ticks.slice(start + 1, end + 1);
        const load = own.filter((tick) => tick.load).at(-1)?.load ?? {};
        lines.push({
          second: Math.round((ticks[start].at - ticks[0].at) / 1000),
          camera: round(found.camera),
          offered: round(found.offered),
          taken: round(found.taken),
          pageLagMs: Math.round(Math.max(...own.map((tick) => tick.lag))),
          sdkCpu: number(load.sdkCpu),
          pageCpu: number(load.pageCpu),
          gpuCpu: number(load.gpuCpu),
          onBattery: typeof load.onBattery === "boolean" ? load.onBattery : null,
          speedLimit: number(load.speedLimit),
        });
        start = end;
      }
      return {
        ...all,
        droppedShare: counted > 0 ? Math.round((1 - (ticks[to].taken - ticks[from].taken) / counted) * 100) / 100 : null,
        // The end of a long session tells more than its start.
        lines: lines.slice(-MAX_LINES),
      };
    },
  };
}

/** Below this many pictures a second, faces from made-up points were missed or lost more often (`src/cups/slow.test.mjs`). */
export const READABLE_FPS = 12;

/**
 * One line of warning while the camera runs. It names the side that is slow, and stops nothing.
 * @param {Speed} speed
 */
export function slowWarning({ cameraFps, takenFps, side }) {
  if (cameraFps == null || takenFps == null || side === "") return "";
  const poor = takenFps < READABLE_FPS;
  const reads = poor ? "Kindib may miss your face at this speed." : "Kindib can still read you, but SmartSpectra may stop.";
  return side === "camera"
    ? `The camera is slow now: ${Math.floor(cameraFps)} pictures a second, and SmartSpectra asks for ${CAMERA_FPS}. ${reads}`
    : `This computer is slow now: SmartSpectra keeps up with ${Math.floor(takenFps)} of ${Math.floor(cameraFps)} pictures a second. ${reads}`;
}

const DEFINITION =
  "camera is the pictures per second the browser counted from the camera. offered is how many of them SmartSpectra answered for, and taken is how many it worked on. The rest were dropped because it was still busy. pageLagMs is the longest time the page itself was late. sdkCpu, pageCpu and gpuCpu are the processor use of the app's parts, in percent of the whole computer, and SmartSpectra runs in the first. speedLimit is what Windows reports, and below 100 the processor is held back.";

/** Only these fields can get into a file. @param {unknown} value */
export function savedSpeed(value) {
  if (!value || typeof value !== "object") return null;
  const src = /** @type {Record<string, unknown>} */ (value);
  // The window and the main process both pass a file through here, and the second one finds `slow`.
  const found = src.side ?? src.slow;
  const side = found === "camera" || found === "computer" ? found : "";
  return {
    cameraFps: number(src.cameraFps),
    offeredFps: number(src.offeredFps),
    takenFps: number(src.takenFps),
    droppedShare: number(src.droppedShare),
    slow: side,
    definition: DEFINITION,
    lines: (Array.isArray(src.lines) ? src.lines : []).slice(0, MAX_LINES).map((entry) => {
      const line = /** @type {Record<string, unknown>} */ (entry && typeof entry === "object" ? entry : {});
      return {
        second: number(line.second),
        camera: number(line.camera),
        offered: number(line.offered),
        taken: number(line.taken),
        pageLagMs: number(line.pageLagMs),
        sdkCpu: number(line.sdkCpu),
        pageCpu: number(line.pageCpu),
        gpuCpu: number(line.gpuCpu),
        onBattery: typeof line.onBattery === "boolean" ? line.onBattery : null,
        speedLimit: number(line.speedLimit),
      };
    }),
  };
}

/** The speeds at the moment of an error. @param {unknown} value */
export function savedErrorSpeed(value) {
  const src = /** @type {Record<string, unknown>} */ (value && typeof value === "object" ? value : {});
  return { cameraFps: number(src.cameraFps), offeredFps: number(src.offeredFps), takenFps: number(src.takenFps) };
}

/** What kind of computer the numbers came from. No name and no serial number. @param {unknown} value */
export function savedComputer(value) {
  if (!value || typeof value !== "object") return null;
  const src = /** @type {Record<string, unknown>} */ (value);
  const text = (/** @type {unknown} */ part) => (typeof part === "string" ? part.replace(/\s+/g, " ").trim().slice(0, 60) : "");
  return {
    processor: text(src.processor),
    threads: number(src.threads),
    memoryGb: number(src.memoryGb),
    system: text(src.system),
    graphics: text(src.graphics),
  };
}
