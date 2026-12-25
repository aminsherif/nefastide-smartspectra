// @ts-check
import { classifySdkError } from "../stability-gate.mjs";
import { FINE_EYES, steadyMiddle } from "../face-engine/steady.mjs";
import { describeCameraFailure, fasterCamera } from "../tracking/failures.mjs";
import { pointFaultText, savedPointCheck, savedPointMap } from "./point-check.mjs";
import { CAMERA_FPS, savedComputer, savedErrorSpeed, savedSpeed } from "./speed.mjs";

export { USED_LANDMARKS, measureBrows } from "../face-engine/geometry.mjs";

/** Full camera test length. */
export const TEST_MS = 180_000;

/** How long each guided prompt stays on screen, including settle time. */
export const PROMPT_MS = 8_000;

/** Samples before this point in a prompt are ignored. */
const SETTLE_MS = 2_000;

/** Frames in the first 2 seconds are left out of the frame-rate numbers. */
export const FPS_WARMUP_MS = 2_000;

/** Lowest frame rate uses full windows of this length after the warm-up. */
const FPS_WINDOW_MS = 1_000;

/** Presage asks for a camera that does not fall below about 25. */
export const MIN_AVERAGE_FPS = CAMERA_FPS;
export const MIN_BROW_RAISE_PCT = 15;
export const MIN_BROW_LOWER_PCT = 5;
const MIN_FACE_READINGS = 15;

export const FPS_DEFINITION =
  "Average camera frame rate is (camera frames − 1) ÷ seconds after the first 2 seconds. Lowest camera frame rate is the smallest number of frames in any full 1 second window after that warm-up. Face readings per second use landmark entries the same way and do not decide pass or fail.";

/** The pass marks in words, from the same numbers that decide the result. */
export const PASS_MARKS = `To pass: the full 3 minutes, an average of at least ${MIN_AVERAGE_FPS} frames per second, no Error 14, face points that fit a face, brows raised by more than ${MIN_BROW_RAISE_PCT}%, and brows lowered by more than ${MIN_BROW_LOWER_PCT}%.`;

const CYCLE = Object.freeze([
  { kind: "neutral", text: "Neutral face" },
  { kind: "raise", text: "Raise your eyebrows and hold" },
  { kind: "neutral", text: "Back to neutral" },
  { kind: "lower", text: "Frown: pull your eyebrows down and together, eyes open" },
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
 * @param {{ neutralRaise?: unknown, neutralLower?: unknown, raise?: unknown, lower?: unknown, lowerEyelid?: unknown, steps?: number | null }} samples
 */
export function summarizeBrows(samples) {
  const neutralRaise = median(samples?.neutralRaise);
  // Whole pixels: see src/face-engine/steady.mjs.
  const inner = (/** @type {unknown} */ values) => steadyMiddle((Array.isArray(values) ? values : []).filter(Number.isFinite), samples?.steps);
  const neutralLower = inner(samples?.neutralLower);
  const raised = median(samples?.raise);
  const lowered = inner(samples?.lower);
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
 * One stamp per newly presented camera frame. A jump in the frame counter is
 * spread evenly across the gap, which is the fallback when the preview cannot
 * report each frame on its own.
 * @param {unknown} samples
 * @returns {number[]}
 */
export function stampsFromPlayback(samples) {
  if (!Array.isArray(samples)) return [];
  /** @type {number[]} */
  const stamps = [];
  /** @type {number | null} */
  let prevT = null;
  /** @type {number | null} */
  let prevN = null;
  for (const sample of samples) {
    const record =
      sample && typeof sample === "object" ? /** @type {Record<string, unknown>} */ (sample) : null;
    const tMs = finiteStamp(record?.tMs);
    const total = finiteStamp(record?.totalFrames);
    if (tMs == null || total == null) continue;
    if (prevT == null || prevN == null) {
      prevT = tMs;
      prevN = total;
      continue;
    }
    const added = Math.round(total - prevN);
    const span = tMs - prevT;
    if (added > 0 && span > 0) {
      const count = Math.min(added, 240);
      for (let index = 1; index <= count; index += 1) {
        stamps.push(prevT + (span * index) / added);
      }
    }
    prevT = tMs;
    prevN = total;
  }
  return stamps;
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function finiteStamp(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Face readings under 15 per second are a warning, never a pass or a fail.
 * @param {unknown} perSecond
 */
export function faceReadingNote(perSecond) {
  if (typeof perSecond !== "number" || !Number.isFinite(perSecond)) return "";
  if (perSecond < MIN_FACE_READINGS) {
    return "Face readings are under 15 per second. This does not fail the test.";
  }
  return "";
}

/**
 * @param {unknown} code
 * @param {unknown} [cameraFps] what the camera gave just before the error
 */
export function errorMeaning(code, cameraFps) {
  const described = describeCameraFailure({ code, cameraFps });
  if (Number(code) === 14 || described.id === "error14") return described.title;
  if (
    described.id === "key-rejected" ||
    described.id === "camera-busy" ||
    described.id === "offline" ||
    described.id === "server" ||
    described.id === "permission-denied" ||
    described.id === "key-missing"
  ) {
    return described.title;
  }
  const kind = classifySdkError(code, "");
  if (kind === "configuration") return "The camera session was not configured.";
  if (kind === "credits") return "The API key has no credit left.";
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

/** Said under a failed test in which only the frown was weak. @param {{ items: { id: string, status: string }[] } | null | undefined} judgment */
export function onlyTheFrown(judgment) {
  const failed = (judgment?.items ?? []).filter((item) => item.status !== "pass");
  return failed.length === 1 && failed[0].id === "lower" && failed[0].status === "fail"
    ? "The test did not pass. A weak frown alone does not stop Three Cups: if it refuses your frown three times, you can go on without it, and Tona is left out."
    : "";
}

/**
 * The calibration of Three Cups wants a larger frown than this test: `MIN_FROWN_GAP`
 * is 6 to 8% of the space between the brows, by the face. This is no mark. Under it
 * a passed test only says so, because a person would not expect a refusal then.
 */
const CUPS_FROWN_PCT = 8;
const FROWN_AHEAD = "That is enough here. Three Cups needs a stronger frown, so press your brows together and down harder there, with your eyes open.";

/** What to do about a weak frown, from what the test saw. @param {{ frowns?: { narrow: number, of: number }, eyeSteps?: number | null }} input */
function frownFix({ frowns, eyeSteps }) {
  const shut = frowns != null && frowns.narrow > 0 && frowns.narrow >= frowns.of / 2;
  const small = eyeSteps != null && eyeSteps < FINE_EYES;
  const squeeze = shut
    ? `Your eyes were half shut in ${frowns.narrow} of ${frowns.of} frowns, and that hides them. Keep your eyes open and squeeze only your brows.`
    : "Squeeze your brows together and down as if you are angry, with your eyes open, and hold.";
  return small ? `${squeeze} Come closer too, your face was small.` : squeeze;
}

/**
 * Decide the camera test. Missing numbers are never a pass.
 * Ending early is "not complete", even when the numbers would have passed.
 * @param {{
 *   ended?: unknown,
 *   averageFps?: unknown,
 *   error14?: unknown,
 *   phone?: unknown,
 *   browRaisePct?: unknown,
 *   browLowerPct?: unknown,
 *   frowns?: { narrow: number, of: number },
 *   eyeSteps?: number | null,
 *   points?: { verdict: string, faults: readonly string[] } | null,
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
        "Average camera frame rate",
        "not-measured",
        "No frame rate was measured.",
        "Run the full test with the camera on.",
      ),
    );
  } else if (fps >= MIN_AVERAGE_FPS) {
    items.push(
      judgeItem("fps", "Average camera frame rate", "pass", `${fps.toFixed(1)} frames per second.`, ""),
    );
  } else {
    items.push(
      judgeItem(
        "fps",
        "Average camera frame rate",
        "fail",
        `${fps.toFixed(1)} frames per second. Need at least ${MIN_AVERAGE_FPS}.`,
        fasterCamera(input?.phone === true),
      ),
    );
  }

  if (error14) {
    const slow = describeCameraFailure({ code: 14, cameraFps: fps, phone: input?.phone });
    items.push(judgeItem("error14", "Error 14", "fail", slow.title, slow.fixes.join(" ")));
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

  // Readings from the wrong points mean nothing, however far they move.
  const points = input?.points;
  const wrongPoints = points?.verdict === "wrong";
  const notYourBrows = "This number is from the wrong points. Moving more will not help.";
  if (points?.verdict === "ok") {
    items.push(judgeItem("points", "Face points", "pass", "They fit a face.", ""));
  } else if (points?.verdict === "wrong") {
    items.push(
      judgeItem(
        "points",
        "Face points",
        "fail",
        pointFaultText(points),
        "Tick the face map box, press Save results, and send the file to the person who fixes Kindib.",
      ),
    );
  } else {
    items.push(
      judgeItem("points", "Face points", "not-measured", "Not measured.", "Look straight at the camera."),
    );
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
        wrongPoints ? notYourBrows : "Lift both eyebrows higher and hold still during the raise prompt.",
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
        "Hold a neutral face, then frown during the prompts.",
      ),
    );
  } else if (lower > MIN_BROW_LOWER_PCT) {
    items.push(
      { ...judgeItem("lower", "Brow lowering", "pass", `${lower.toFixed(1)}% closer than neutral.`, ""), fix: lower < CUPS_FROWN_PCT ? FROWN_AHEAD : "" },
    );
  } else {
    items.push(
      judgeItem(
        "lower",
        "Brow lowering",
        "fail",
        `${lower.toFixed(1)}% closer than neutral. Need above ${MIN_BROW_LOWER_PCT}%.`,
        wrongPoints ? notYourBrows : frownFix(input),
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

/** @param {unknown} value */
function sentence(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 240) : "";
}

/**
 * @param {unknown} value
 * @returns {Record<string, unknown>}
 */
function recordOf(value) {
  return value && typeof value === "object" ? /** @type {Record<string, unknown>} */ (value) : {};
}

/**
 * Every reason the test did not pass, in plain sentences. Empty after a pass.
 * @param {{ judgment?: Judgment | null, problems?: string[], errors?: { code: unknown, cameraFps?: unknown }[], ended?: unknown }} input
 * @returns {string[]}
 */
export function failReasons(input) {
  if (input?.judgment?.overall === "pass") return [];
  /** @type {string[]} */
  const reasons = [];
  if (input?.ended === "check") {
    reasons.push(...(input.problems ?? []));
  } else if (input?.ended === "stopped") {
    reasons.push("The test was stopped before the 3 minutes ended.");
  }
  const judged = input?.ended !== "check" && input?.ended !== "stopped" && Boolean(input?.judgment);
  for (const error of input?.errors ?? []) {
    // The judgment below already has a line for Error 14.
    if (judged && Number(error.code) === 14) continue;
    reasons.push(`Error ${String(error.code)}: ${errorMeaning(error.code, error.cameraFps)}`);
  }
  if (input?.ended !== "check" && input?.ended !== "stopped") {
    for (const item of input?.judgment?.items ?? []) {
      if (item.status !== "pass") reasons.push(`${item.label}: ${item.detail} ${item.fix}`.trim());
    }
  }
  return [...new Set(reasons)];
}

const HOLDS_DEFINITION =
  "One entry for each 8 second prompt, over every frame with a face after the first 2 seconds. low, middle, and high are the 10th, 50th, and 90th percentile. browToLid and eyeOpening are shares of the eye width, as measured. For the percentages, the part of browToLid that comes from an eyelid lower than at rest is taken off first. innerBrows is a share of the distance between the outer eye corners. headTurn and headNod are the nose along the cheek line and the forehead to chin line, from 0 to 1. headTilt is in degrees. leftOut counts the frames with the head moved away.";

/** @param {unknown} value */
function savedMode(value) {
  const mode = recordOf(value);
  return {
    width: savedNumber(mode.width),
    height: savedNumber(mode.height),
    frameRate: savedNumber(mode.frameRate),
    exposureMode: shortText(mode.exposureMode),
    exposureTime: savedNumber(mode.exposureTime),
  };
}

/** @param {unknown} value */
function savedCamera(value) {
  if (!value || typeof value !== "object") return null;
  const camera = recordOf(value);
  const requested = recordOf(camera.requested);
  return {
    requested: {
      width: savedNumber(requested.width),
      height: savedNumber(requested.height),
      frameRate: savedNumber(requested.frameRate),
    },
    mode: shortText(camera.mode),
    given: savedMode(camera.given),
    atEnd: camera.atEnd ? savedMode(camera.atEnd) : null,
    measuredFps: savedNumber(camera.measuredFps),
    shortExposure: camera.shortExposure === true,
    usedDefaultCamera: camera.usedDefaultCamera === true,
    // True when Windows calls it a virtual camera, as it does with a phone. The name is not kept.
    virtualCamera: camera.phone === true,
    busyRetries: savedNumber(camera.busyRetries),
    attempts: (Array.isArray(camera.attempts) ? camera.attempts : []).slice(0, 8).map((item) => {
      const attempt = recordOf(item);
      return {
        mode: shortText(attempt.mode),
        shortExposure: attempt.shortExposure === true,
        fps: savedNumber(attempt.fps),
        given: savedMode(attempt.given),
      };
    }),
  };
}

/**
 * Each hold in numbers, so a threshold can be judged from the file alone.
 * @param {unknown} value
 */
function savedHolds(value) {
  return (Array.isArray(value) ? value : []).slice(0, 40).map((entry) => {
    const hold = recordOf(entry);
    /** @param {unknown} spread */
    const range = (spread) => {
      const { low, middle, high } = recordOf(spread);
      return { low: savedNumber(low), middle: savedNumber(middle), high: savedNumber(high) };
    };
    return {
      startSecond: savedNumber(hold.startSecond),
      face: shortText(hold.face),
      frames: savedNumber(hold.frames),
      leftOut: savedNumber(hold.leftOut),
      browToLid: range(hold.browToLid),
      innerBrows: range(hold.innerBrows),
      eyeOpening: range(hold.eyeOpening),
      headTurn: range(hold.headTurn),
      headNod: range(hold.headNod),
      headTilt: range(hold.headTilt),
    };
  });
}

/** @param {unknown} value */
function savedCheck(value) {
  if (!value || typeof value !== "object") return null;
  const check = recordOf(value);
  return {
    ready: check.ready === true,
    fps: savedNumber(check.fps),
    items: (Array.isArray(check.items) ? check.items : []).slice(0, 8).map((entry) => {
      const item = recordOf(entry);
      return { id: shortText(item.id), status: shortText(item.status), text: sentence(item.text) };
    }),
  };
}

/** @param {unknown} value */
function savedRetry(value) {
  return (Array.isArray(value) ? value : []).slice(0, 2).map((entry) => {
    const item = recordOf(entry);
    return {
      reading: shortText(item.reading),
      reason: sentence(item.reason),
      firstPct: savedNumber(item.firstPct),
      retryPct: savedNumber(item.retryPct),
      stillNoisy: item.stillNoisy === true,
    };
  });
}

/**
 * JSON saved after a test. Drops pictures, keys, and raw frames even if they were passed in.
 * The face map gets in only when `pointMap` was passed, and the screen passes it only after the person ticked the box.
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
  const faceReadings =
    src.faceReadings && typeof src.faceReadings === "object"
      ? /** @type {Record<string, unknown>} */ (src.faceReadings)
      : {};
  const facePerSecond = savedNumber(faceReadings.perSecond);
  return {
    appVersion: shortText(src.appVersion),
    sdkVersion: shortText(src.sdkVersion),
    date: shortText(src.date),
    ended:
      src.ended === "finished" || src.ended === "error" || src.ended === "check"
        ? src.ended
        : "stopped",
    failReasons: (Array.isArray(src.failReasons) ? src.failReasons : [])
      .slice(0, 12)
      .map(sentence)
      .filter(Boolean),
    durationMs: savedNumber(src.durationMs),
    thresholds: {
      minAverageFps: MIN_AVERAGE_FPS,
      minBrowRaisePct: MIN_BROW_RAISE_PCT,
      minBrowLowerPct: MIN_BROW_LOWER_PCT,
    },
    computer: savedComputer(src.computer),
    camera: savedCamera(src.camera),
    check: savedCheck(src.check),
    restarts: savedNumber(src.restarts),
    fps: {
      average: savedNumber(fps.average),
      lowest: savedNumber(fps.lowest),
      sdkPerSecond: savedNumber(fps.sdkPerSecond),
      warmupMs: FPS_WARMUP_MS,
      windowMs: FPS_WINDOW_MS,
      definition: FPS_DEFINITION,
    },
    speed: savedSpeed(src.speed),
    errors: errors.slice(0, 20).map((error) => {
      const record =
        error && typeof error === "object" ? /** @type {Record<string, unknown>} */ (error) : {};
      return {
        code: typeof record.code === "number" || typeof record.code === "string" ? record.code : "",
        meaning: errorMeaning(record.code, record.cameraFps),
        during: record.during === "check" ? "check" : "test",
        // Seconds since this camera start.
        atSecond: savedNumber(record.atSecond),
        ...savedErrorSpeed(record),
      };
    }),
    pointCheck: savedPointCheck(src.pointCheck),
    dotsOnFace: src.dotsOnFace === "yes" || src.dotsOnFace === "no" ? src.dotsOnFace : "not answered",
    brows: {
      raisePct: savedNumber(brows.raisePct),
      lowerPct: savedNumber(brows.lowerPct),
      eyelidDropPct: savedNumber(brows.eyelidDropPct),
      raiseSpreadPct: savedNumber(brows.raiseSpreadPct),
      lowerSpreadPct: savedNumber(brows.lowerSpreadPct),
      framesLeftOut: savedNumber(brows.framesLeftOut),
      // Whole pixels between the outer eye corners. Null when the points are finer than that. 100 or more is good for a frown.
      eyeSteps: savedNumber(brows.eyeSteps),
      frownsWithNarrowEyes: savedNumber(recordOf(brows.frowns).narrow),
      retry: savedRetry(brows.retry),
      holdsDefinition: HOLDS_DEFINITION,
      holds: savedHolds(brows.holds),
    },
    faceShare: savedNumber(src.faceShare),
    steadyShare: savedNumber(src.steadyShare),
    faceReadings: {
      perSecond: facePerSecond,
      warning: facePerSecond == null ? "" : faceReadingNote(facePerSecond),
    },
    tracking: Array.isArray(src.tracking)
      ? src.tracking.slice(0, 20).map((item) => {
          const record =
            item && typeof item === "object" ? /** @type {Record<string, unknown>} */ (item) : {};
          return { code: shortText(record.code), reason: shortText(record.reason) };
        })
      : [],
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
                  detail: sentence(record.detail),
                  fix: sentence(record.fix),
                };
              })
            : [],
        }
      : null,
    ...(src.pointMap ? { pointMap: savedPointMap(src.pointMap) } : {}),
  };
}
