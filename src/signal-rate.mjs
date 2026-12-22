// @ts-check
/**
 * Measured arrival rate for live metric events.
 * Timestamps are monotonic nanoseconds, the same unit as process.hrtime.bigint().
 */

/** Rolling window, 3 seconds. */
export const SIGNAL_WINDOW_NS = 3_000_000_000n;

/** Below this, metric packets are sparse. This is not a camera frame rate. */
export const SIGNAL_STABILITY_HZ = 15;

/** Camera frames from frameSentThrough. Presage cites about 25 to 30 fps. */
export const CAMERA_FRAME_HZ = 25;

/**
 * Events per second inside the rolling window.
 * Returns null until two events have arrived, so one blip is not a rate.
 * @param {readonly bigint[]} stamps
 * @param {bigint} now
 * @param {bigint} [windowNs]
 * @returns {number | null}
 */
export function signalRateHz(stamps, now, windowNs = SIGNAL_WINDOW_NS) {
  if (typeof now !== "bigint" || typeof windowNs !== "bigint" || windowNs <= 0n) return null;
  if (!Array.isArray(stamps)) return null;
  const start = now - windowNs;
  let count = 0;
  for (const stamp of stamps) {
    if (typeof stamp !== "bigint") continue;
    if (stamp > start && stamp <= now) count += 1;
  }
  if (count < 2) return null;
  return count / (Number(windowNs) / 1e9);
}

/**
 * @param {number | null} hz
 * @param {number} [floor]
 * @returns {boolean}
 */
export function signalRateLow(hz, floor = SIGNAL_STABILITY_HZ) {
  const limit = Number(floor);
  return typeof hz === "number" && Number.isFinite(hz) && Number.isFinite(limit) && hz < limit;
}

/**
 * Same as signalRateHz, except a window that has already elapsed with too few events is 0.
 * Null means the session has not had a full window yet. 0 is measured, not guessed.
 * @param {readonly bigint[]} stamps
 * @param {bigint} now
 * @param {bigint | null | undefined} started
 * @param {bigint} [windowNs]
 * @returns {number | null}
 */
export function signalRateOrIdle(stamps, now, started, windowNs = SIGNAL_WINDOW_NS) {
  const hz = signalRateHz(stamps, now, windowNs);
  if (hz != null) return hz;
  if (typeof now !== "bigint" || typeof started !== "bigint" || typeof windowNs !== "bigint")
    return null;
  if (now - started >= windowNs) return 0;
  return null;
}

/**
 * Announce a slow camera once, and announce the recovery once.
 * A null rate is not a recovery and not a new warning.
 * @param {boolean} wasLow
 * @param {number | null} hz
 * @param {boolean} low
 * @returns {{ low: boolean, status: "" | "low-fps" | "fps-ok" }}
 */
export function frameRateEdge(wasLow, hz, low) {
  if (low === true && wasLow !== true) return { low: true, status: "low-fps" };
  if (low !== true && wasLow === true && typeof hz === "number")
    return { low: false, status: "fps-ok" };
  if (low !== true && typeof hz === "number") return { low: false, status: "" };
  return { low: wasLow === true, status: "" };
}
