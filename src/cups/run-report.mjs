// @ts-check
/**
 * The report a person can save after Three Cups. It holds what the app measured
 * and nothing else: no photo, no key, no landmarks and no raw frames. A number
 * that was not measured is null.
 */
import { errorMeaning } from "../camera/brow-test.mjs";
import { savedPointCheck } from "../camera/point-check.mjs";
import { savedComputer, savedErrorSpeed, savedSpeed } from "../camera/speed.mjs";
import { profileFrom } from "../face-engine/engine.mjs";
import { NODS_NEEDED, NOD_DOWN, NOD_SPAN } from "../face-engine/nod.mjs";
import { SIGN_MS } from "../practice/round.mjs";
import { clothSource } from "./weave.mjs";
import { CUPS, CUP_FACES, FACE_NAME } from "./story.mjs";

/** @typedef {import("./story.mjs").CupFace} CupFace */
/** @typedef {{ cup: number, said: CupFace | null, lost: boolean, reason: string, readings: number, nods?: number, strongest?: Record<string, number> }} LineLog */
/** @typedef {{ code: unknown, during: string, atSecond?: number | null, cameraFps?: unknown, offeredFps?: unknown, takenFps?: unknown }} ErrorLog */

export const RUN_REPORT_FORMAT = "kindib-three-cups-v1";
export const RUN_REPORT_NOTE = "face movements only — no photo, no key, no raw frames";
export const SAMPLE_LABEL = "Sample made with buttons";
export const FPS_WARMUP_MS = 2000;

const FPS_DEFINITION =
  "average is what the camera gave per second in the newest camera start. sdkPerSecond is how many of those frames SmartSpectra took, over the time the camera was on, without the first 2 seconds after each start.";
const DURING = ["start", "calibration", "line", "between lines"];

/** Counts the frames SmartSpectra took, without keeping them. Every camera start warms up on its own. */
export function createFrameMeter() {
  /** @type {number | null} */
  let opened = null;
  /** @type {number | null} */
  let last = null;
  let steps = 0;
  let ms = 0;
  return {
    restart() {
      opened = null;
      last = null;
    },
    /** Forget the numbers of the last run. The camera may still be on. */
    clear() {
      steps = 0;
      ms = 0;
    },
    /** @param {number} tMs */
    add(tMs) {
      if (!Number.isFinite(tMs)) return;
      opened ??= tMs;
      if (tMs - opened < FPS_WARMUP_MS) return;
      if (last != null && tMs > last) {
        steps += 1;
        ms += tMs - last;
      }
      if (last == null || tMs > last) last = tMs;
    },
    /** @returns {number | null} null until a full second was counted */
    average() {
      return ms >= 1000 ? Math.round((steps / ms) * 10_000) / 10 : null;
    },
  };
}

/** @param {unknown} value @returns {Record<string, unknown>} */
function recordOf(value) {
  return value && typeof value === "object" ? /** @type {Record<string, unknown>} */ (value) : {};
}

/** @param {unknown} value @param {number} [limit] */
function text(value, limit = 80) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit) : "";
}

/** @param {unknown} value */
function number(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** @param {unknown} value */
function listOf(value) {
  return Array.isArray(value) ? value : [];
}

/** An error code is a number or a short word. Anything longer could be a message, so it is dropped. @param {unknown} value */
function errorCode(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return typeof value === "string" && /^[a-z0-9-]{1,24}$/i.test(value) ? value : "";
}

/** @param {unknown} camera */
function cameraPart(camera) {
  if (!camera || typeof camera !== "object") return null;
  const report = recordOf(camera);
  const given = recordOf(report.given);
  return {
    mode: text(report.mode),
    width: number(given.width),
    height: number(given.height),
    frameRate: number(given.frameRate),
    fpsAtStart: number(report.measuredFps),
    virtualCamera: report.phone === true,
  };
}

/** The furthest each movement came in one try. 1 is the person's own full movement. @param {unknown} value */
function strongestPart(value) {
  if (!value || typeof value !== "object") return null;
  const src = recordOf(value);
  const round = (/** @type {unknown} */ part) => (number(part) == null ? null : Math.round(Number(part) * 100) / 100);
  return { up: round(src.up), lowered: round(src.lowered), shake: round(src.shake), nod: round(src.nod) };
}

const MEASURED = ["neutralRaise", "upRaise", "loweredRaise", "neutralInner", "loweredInner", "upNeeds", "loweredRaiseNeeds", "innerNeeds", "neutralOpening", "loweredOpening", "eyeSteps"];

/** One refused calibration: the sentence on the screen, and the numbers behind it. @param {unknown} value */
function refusedPart(value) {
  const src = recordOf(value);
  const measured = recordOf(src.measured);
  const samples = recordOf(measured.samples);
  const round = (/** @type {unknown} */ part) => (number(part) == null ? null : Math.round(Number(part) * 10_000) / 10_000);
  return {
    reason: text(src.reason, 160),
    samples: { neutral: number(samples.neutral), up: number(samples.up), lowered: number(samples.lowered) },
    ...Object.fromEntries(MEASURED.map((key) => [key, round(measured[key])])),
  };
}

/** Three Cups measures no frown, so its numbers are null and not the ones of the still face. @param {unknown} value */
function calibrationPart(value) {
  const profile = profileFrom(value);
  if (!profile?.noFrown) return profile;
  return {
    ...profile,
    medians: { ...profile.medians, loweredRaise: null, loweredInner: null, loweredOpening: null },
    thresholds: { upEnter: profile.thresholds.upEnter, upExit: profile.thresholds.upExit, lowRaiseEnter: null, lowRaiseExit: null, lowInnerEnter: null, lowInnerExit: null },
  };
}

/** @param {LineLog} line */
function tryPart(line) {
  const seen = CUP_FACES.includes(/** @type {CupFace} */ (line.said));
  return {
    detected: seen ? FACE_NAME[/** @type {CupFace} */ (line.said)] : null,
    lostFace: !seen && line.lost === true,
    reason: seen ? "" : text(line.reason, 160),
    faceReadings: number(line.readings),
    // The most nods in a row. A nod for yes takes two.
    nods: number(line.nods),
    strongest: strongestPart(line.strongest),
  };
}

/**
 * Builds the report on the desktop side, just before the file is written.
 * Only the fields named here can get into the file.
 * @param {unknown} input
 */
export function toRunReport(input) {
  const src = recordOf(input);
  const lines = /** @type {LineLog[]} */ (listOf(src.lines).map(recordOf));
  const finished = src.finished === true;
  const reached = number(src.reached) ?? 0;
  const cups = CUPS.map((cup, at) => {
    const own = lines.filter((line) => line.cup === at).slice(0, 50);
    const tries = own.map(tryPart);
    const served = own.some((line) => line.said === cup.wants);
    const left = finished || at < reached;
    return {
      name: cup.name,
      line: cup.line,
      targetFace: FACE_NAME[cup.wants],
      result: served ? "served" : left ? "skipped" : tries.length > 0 ? "not served" : "not reached",
      served,
      retried: tries.length > 1,
      lostFace: tries.some((item) => item.lostFace),
      tries,
    };
  });
  const camera = src.source === "camera";
  return {
    format: RUN_REPORT_FORMAT,
    note: RUN_REPORT_NOTE,
    source: camera ? "camera" : SAMPLE_LABEL,
    // The same word as on the screen and on the saved cloth.
    label: clothSource(!camera).label,
    app: { name: "kindib", version: text(src.appVersion) },
    sdkVersion: text(src.sdkVersion),
    savedAt: text(src.savedAt),
    finished,
    soundOn: src.soundOn === true,
    camera: cameraPart(src.camera),
    computer: savedComputer(src.computer),
    fps: { average: number(recordOf(src.speed).cameraFps), sdkPerSecond: number(src.sdkPerSecond), definition: FPS_DEFINITION },
    speed: savedSpeed(src.speed),
    pointCheck: savedPointCheck(src.pointCheck),
    calibration: calibrationPart(src.calibration),
    // `strongest.nod` is a share of `fullAt`, and `mark` is how far down one nod has to go, both as shares of the line from forehead to chin.
    nod: { needed: NODS_NEEDED, mark: NOD_DOWN, fullAt: NOD_SPAN },
    // The last five. A calibration that keeps failing is then in the file too.
    refusedCalibrations: listOf(src.refused).slice(-5).map(refusedPart),
    secondsPerLine: SIGN_MS / 1000,
    cups,
    errors: listOf(src.errors)
      .slice(0, 20)
      .map((entry) => {
        const error = recordOf(entry);
        const code = errorCode(error.code);
        return {
          code,
          meaning: errorMeaning(code, error.cameraFps),
          during: DURING.includes(/** @type {string} */ (error.during)) ? error.during : "",
          atSecond: number(error.atSecond),
          ...savedErrorSpeed(error),
        };
      }),
  };
}
