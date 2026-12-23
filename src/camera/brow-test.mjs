// @ts-check
import { classifySdkError } from "../stability-gate.mjs";

/** Full camera test length. */
export const TEST_MS = 180_000;

/** How long each guided prompt stays on screen, including settle time. */
export const PROMPT_MS = 8_000;

/** Samples before this point in a prompt are ignored. */
export const SETTLE_MS = 2_000;

/** Frames in the first 2 seconds are left out of the frame-rate numbers. */
export const FPS_WARMUP_MS = 2_000;

/** Lowest frame rate uses full windows of this length after the warm-up. */
export const FPS_WINDOW_MS = 1_000;

export const MIN_AVERAGE_FPS = 25;
export const MIN_BROW_RAISE_PCT = 15;
export const MIN_BROW_LOWER_PCT = 5;

export const FPS_DEFINITION =
  "Average frame rate is (frames − 1) ÷ seconds after the first 2 seconds. Lowest frame rate is the smallest number of frames in any full 1 second window after that warm-up.";

/**
 * Landmark indexes used by the camera test.
 * These follow the usual face-mesh order. They must be checked on a real face.
 */
export const USED_LANDMARKS = Object.freeze([
  1, 10, 33, 55, 105, 133, 152, 159, 234, 263, 285, 334, 362, 386, 454,
]);

const CYCLE = Object.freeze([
  { kind: "neutral", text: "Neutral face" },
  { kind: "raise", text: "Raise your eyebrows and hold" },
  { kind: "neutral", text: "Back to neutral" },
  { kind: "lower", text: "Lower your eyebrows and hold" },
]);

/**
 * @param {number} elapsedMs
 * @returns {{ kind: "neutral" | "raise" | "lower", text: string, sampling: boolean, settleLeftMs: number } | null}
 */
export function promptAt(elapsedMs) {
  if (typeof elapsedMs !== "number" || !Number.isFinite(elapsedMs)) return null;
  if (elapsedMs < 0 || elapsedMs >= TEST_MS) return null;
  const step = CYCLE[Math.floor(elapsedMs / PROMPT_MS) % CYCLE.length];
  const into = elapsedMs % PROMPT_MS;
  return {
    kind: /** @type {"neutral" | "raise" | "lower"} */ (step.kind),
    text: step.text,
    sampling: into >= SETTLE_MS,
    settleLeftMs: Math.max(0, SETTLE_MS - into),
  };
}

/**
 * @param {unknown} points
 * @param {number} index
 * @returns {{ x: number, y: number } | null}
 */
function pointAt(points, index) {
  if (!Array.isArray(points) || index < 0 || index >= points.length) return null;
  const point = points[index];
  if (!point || typeof point !== "object") return null;
  const x = /** @type {{ x?: unknown }} */ (point).x;
  const y = /** @type {{ y?: unknown }} */ (point).y;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    return null;
  }
  return { x, y };
}

/**
 * @param {{ x: number, y: number }} a
 * @param {{ x: number, y: number }} b
 */
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Brow raise is the brow-to-upper-eyelid distance divided by eye width, averaged over both eyes.
 * Brow lowering is the inner-brow distance divided by the outer-eye distance.
 * Returns null when any point is missing. Landmark numbers must be checked on a real face.
 * @param {unknown} points
 * @returns {{ raiseRatio: number, lowerRatio: number } | null}
 */
export function measureBrows(points) {
  const leftOuter = pointAt(points, 33);
  const leftInner = pointAt(points, 133);
  const leftBrow = pointAt(points, 105);
  const leftLid = pointAt(points, 159);
  const rightOuter = pointAt(points, 362);
  const rightInner = pointAt(points, 263);
  const rightBrow = pointAt(points, 334);
  const rightLid = pointAt(points, 386);
  const innerLeft = pointAt(points, 55);
  const innerRight = pointAt(points, 285);
  if (
    !leftOuter ||
    !leftInner ||
    !leftBrow ||
    !leftLid ||
    !rightOuter ||
    !rightInner ||
    !rightBrow ||
    !rightLid ||
    !innerLeft ||
    !innerRight
  ) {
    return null;
  }
  const leftEye = distance(leftOuter, leftInner);
  const rightEye = distance(rightOuter, rightInner);
  const outerEye = distance(leftOuter, rightInner);
  if (!(leftEye > 0) || !(rightEye > 0) || !(outerEye > 0)) return null;
  const leftRaise = distance(leftBrow, leftLid) / leftEye;
  const rightRaise = distance(rightBrow, rightLid) / rightEye;
  return {
    raiseRatio: (leftRaise + rightRaise) / 2,
    lowerRatio: distance(innerLeft, innerRight) / outerEye,
  };
}

/**
 * @param {unknown} values
 * @returns {number | null}
 */
export function median(values) {
  if (!Array.isArray(values)) return null;
  const nums = values.filter((value) => typeof value === "number" && Number.isFinite(value));
  if (nums.length === 0) return null;
  nums.sort((a, b) => a - b);
  const mid = Math.floor(nums.length / 2);
  if (nums.length % 2 === 1) return nums[mid];
  return (nums[mid - 1] + nums[mid]) / 2;
}

/**
 * @param {number | null} baseline
 * @param {number | null} next
 * @returns {number | null}
 */
export function percentUp(baseline, next) {
  if (baseline == null || next == null || !(baseline > 0)) return null;
  return ((next - baseline) / baseline) * 100;
}

/**
 * @param {number | null} baseline
 * @param {number | null} next
 * @returns {number | null}
 */
export function percentDown(baseline, next) {
  if (baseline == null || next == null || !(baseline > 0)) return null;
  return ((baseline - next) / baseline) * 100;
}

/**
 * @param {{ neutralRaise?: unknown, neutralLower?: unknown, raise?: unknown, lower?: unknown, lowerEyelid?: unknown }} samples
 */
export function summarizeBrows(samples) {
  const neutralRaise = median(samples?.neutralRaise);
  const neutralLower = median(samples?.neutralLower);
  const raised = median(samples?.raise);
  const lowered = median(samples?.lower);
  const lowerEyelid = median(samples?.lowerEyelid);
  return {
    raisePct: percentUp(neutralRaise, raised),
    lowerPct: percentDown(neutralLower, lowered),
    eyelidDropPct: percentDown(neutralRaise, lowerEyelid),
  };
}

/**
 * @param {unknown} faceFrames
 * @param {unknown} totalFrames
 * @returns {number | null}
 */
export function faceShare(faceFrames, totalFrames) {
  if (typeof totalFrames !== "number" || !(totalFrames > 0)) return null;
  if (typeof faceFrames !== "number" || !Number.isFinite(faceFrames) || faceFrames < 0) return null;
  return Math.min(1, faceFrames / totalFrames);
}

/**
 * @param {unknown} stamps
 * @returns {{ average: number | null, lowest: number | null, windows: number }}
 */
export function fpsStats(stamps) {
  const empty = { average: null, lowest: null, windows: 0 };
  if (!Array.isArray(stamps)) return empty;
  const sorted = stamps
    .filter((value) => typeof value === "number" && Number.isFinite(value))
    .slice()
    .sort((a, b) => a - b);
  if (sorted.length < 2) return empty;
  const used = sorted.filter((value) => value >= sorted[0] + FPS_WARMUP_MS);
  if (used.length < 2) return empty;
  const span = used[used.length - 1] - used[0];
  const average = span > 0 ? ((used.length - 1) * 1000) / span : null;
  const end = used[used.length - 1];
  let lowest = null;
  let windows = 0;
  let index = 0;
  for (let start = used[0]; start + FPS_WINDOW_MS <= end + 1e-6; start += FPS_WINDOW_MS) {
    while (index < used.length && used[index] < start) index += 1;
    let next = index;
    while (next < used.length && used[next] < start + FPS_WINDOW_MS) next += 1;
    const count = next - index;
    windows += 1;
    if (lowest == null || count < lowest) lowest = count;
  }
  return { average, lowest, windows };
}

/**
 * @param {unknown} code
 */
export function errorMeaning(code) {
  if (Number(code) === 14) return "Frames stayed too slow for too long.";
  const kind = classifySdkError(code, "");
  if (kind === "key-rejected") return "The API key was rejected.";
  if (kind === "camera-unavailable") return "The camera could not be opened.";
  if (kind === "configuration") return "The camera session was not configured.";
  if (kind === "credits") return "The API key has no credit left.";
  if (kind === "reconnecting") return "The session stopped after a network problem.";
  return "The camera session reported an error.";
}

/**
 * @typedef {"pass" | "fail" | "not-measured"} ItemStatus
 * @typedef {"pass" | "fail" | "not-complete"} OverallStatus
 * @typedef {{ id: string, label: string, status: ItemStatus, detail: string, fix: string }} JudgeItem
 * @typedef {{ overall: OverallStatus, items: JudgeItem[] }} Judgment
 */

/**
 * @param {string} id
 * @param {string} label
 * @param {ItemStatus} status
 * @param {string} detail
 * @param {string} fix
 * @returns {JudgeItem}
 */
function judgeItem(id, label, status, detail, fix) {
  return { id, label, status, detail, fix: status === "pass" ? "" : fix };
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function finiteOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Decide the camera test. Missing numbers are never a pass.
 * Ending early is "not complete", even when the numbers would have passed.
 * @param {{
 *   ended?: unknown,
 *   averageFps?: unknown,
 *   error14?: unknown,
 *   browRaisePct?: unknown,
 *   browLowerPct?: unknown,
 * }} input
 * @returns {Judgment}
 */
export function judgeCameraTest(input) {
  const ended = input?.ended === "finished" || input?.ended === "error" ? input.ended : "stopped";
  const fps = finiteOrNull(input?.averageFps);
  const raise = finiteOrNull(input?.browRaisePct);
  const lower = finiteOrNull(input?.browLowerPct);
  const error14 = input?.error14 === true;
  /** @type {JudgeItem[]} */
  const items = [];

  if (fps == null) {
    items.push(
      judgeItem(
        "fps",
        "Average frame rate",
        "not-measured",
        "No frame rate was measured.",
        "Run the full test with the camera on.",
      ),
    );
  } else if (fps >= MIN_AVERAGE_FPS) {
    items.push(
      judgeItem("fps", "Average frame rate", "pass", `${fps.toFixed(1)} frames per second.`, ""),
    );
  } else {
    items.push(
      judgeItem(
        "fps",
        "Average frame rate",
        "fail",
        `${fps.toFixed(1)} frames per second. Need at least ${MIN_AVERAGE_FPS}.`,
        "Close other camera apps and keep the camera near 30 frames per second.",
      ),
    );
  }

  if (error14) {
    items.push(
      judgeItem(
        "error14",
        "Error 14",
        "fail",
        "Frames stayed too slow for too long.",
        "Press Restart Camera and try again.",
      ),
    );
  } else if (ended !== "finished") {
    items.push(
      judgeItem(
        "error14",
        "Error 14",
        "not-measured",
        "The test did not finish.",
        "Run the full 3 minutes.",
      ),
    );
  } else {
    items.push(judgeItem("error14", "Error 14", "pass", "Error 14 did not happen.", ""));
  }

  if (raise == null) {
    items.push(
      judgeItem(
        "raise",
        "Brow raise",
        "not-measured",
        "Not measured.",
        "Hold a neutral face, then raise both eyebrows during the prompts.",
      ),
    );
  } else if (raise > MIN_BROW_RAISE_PCT) {
    items.push(judgeItem("raise", "Brow raise", "pass", `${raise.toFixed(1)}% above neutral.`, ""));
  } else {
    items.push(
      judgeItem(
        "raise",
        "Brow raise",
        "fail",
        `${raise.toFixed(1)}% above neutral. Need above ${MIN_BROW_RAISE_PCT}%.`,
        "Lift both eyebrows higher and hold still during the raise prompt.",
      ),
    );
  }

  if (lower == null) {
    items.push(
      judgeItem(
        "lower",
        "Brow lowering",
        "not-measured",
        "Not measured.",
        "Hold a neutral face, then lower both eyebrows during the prompts.",
      ),
    );
  } else if (lower > MIN_BROW_LOWER_PCT) {
    items.push(
      judgeItem("lower", "Brow lowering", "pass", `${lower.toFixed(1)}% closer than neutral.`, ""),
    );
  } else {
    items.push(
      judgeItem(
        "lower",
        "Brow lowering",
        "fail",
        `${lower.toFixed(1)}% closer than neutral. Need above ${MIN_BROW_LOWER_PCT}%.`,
        "Bring the inner eyebrows down and hold still during the lower prompt.",
      ),
    );
  }

  if (ended === "stopped") {
    return {
      overall: "not-complete",
      items: items.map((item) =>
        item.id === "error14" && error14
          ? item
          : judgeItem(
              item.id,
              item.label,
              "not-measured",
              "Not complete.",
              "Run the full 3 minutes.",
            ),
      ),
    };
  }
  const overall = items.every((item) => item.status === "pass") ? "pass" : "fail";
  return { overall, items };
}

/**
 * @param {unknown} value
 */
function shortText(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, 80);
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function savedNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * JSON saved after a test. Drops landmarks, pictures, and keys even if they were passed in.
 * @param {unknown} input
 */
export function toSavedResult(input) {
  const src =
    input && typeof input === "object" ? /** @type {Record<string, unknown>} */ (input) : {};
  const fps =
    src.fps && typeof src.fps === "object" ? /** @type {Record<string, unknown>} */ (src.fps) : {};
  const brows =
    src.brows && typeof src.brows === "object"
      ? /** @type {Record<string, unknown>} */ (src.brows)
      : {};
  const judgment =
    src.judgment && typeof src.judgment === "object"
      ? /** @type {Record<string, unknown>} */ (src.judgment)
      : null;
  const errors = Array.isArray(src.errors) ? src.errors : [];
  return {
    appVersion: shortText(src.appVersion),
    sdkVersion: shortText(src.sdkVersion),
    date: shortText(src.date),
    ended: src.ended === "finished" || src.ended === "error" ? src.ended : "stopped",
    durationMs: savedNumber(src.durationMs),
    thresholds: {
      minAverageFps: MIN_AVERAGE_FPS,
      minBrowRaisePct: MIN_BROW_RAISE_PCT,
      minBrowLowerPct: MIN_BROW_LOWER_PCT,
    },
    fps: {
      average: savedNumber(fps.average),
      lowest: savedNumber(fps.lowest),
      warmupMs: FPS_WARMUP_MS,
      windowMs: FPS_WINDOW_MS,
      definition: FPS_DEFINITION,
    },
    errors: errors.slice(0, 20).map((error) => {
      const record =
        error && typeof error === "object" ? /** @type {Record<string, unknown>} */ (error) : {};
      return {
        code: typeof record.code === "number" || typeof record.code === "string" ? record.code : "",
        meaning: errorMeaning(record.code),
      };
    }),
    brows: {
      raisePct: savedNumber(brows.raisePct),
      lowerPct: savedNumber(brows.lowerPct),
      eyelidDropPct: savedNumber(brows.eyelidDropPct),
    },
    faceShare: savedNumber(src.faceShare),
    judgment: judgment
      ? {
          overall: shortText(judgment.overall),
          items: Array.isArray(judgment.items)
            ? judgment.items.slice(0, 8).map((item) => {
                const record =
                  item && typeof item === "object"
                    ? /** @type {Record<string, unknown>} */ (item)
                    : {};
                return {
                  id: shortText(record.id),
                  label: shortText(record.label),
                  status: shortText(record.status),
                  detail: shortText(record.detail),
                  fix: shortText(record.fix),
                };
              })
            : [],
        }
      : null,
  };
}
