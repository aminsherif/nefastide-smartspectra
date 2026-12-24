// @ts-check
/**
 * The 15 second check before the camera test. It looks for anything that would
 * waste the 3 minutes and gives one plain sentence for each problem.
 * Picture brightness is read from a tiny copy of the preview and thrown away.
 */
import { VALIDATION, validationName } from "../tracking/guard.mjs";
import { MIN_AVERAGE_FPS, fpsStats } from "./brow-test.mjs";

export const CHECK_MS = 15_000;

/** The SDK can take a while to check the key on a slow connection. */
export const CONNECT_MS = 35_000;

/** A shutter or lens cap gives a nearly black, nearly flat picture. */
const BLACK_MEAN = 16;
const FLAT_SPREAD = 5;

/** Below this average brightness the room is probably too dim. */
const DIM_MEAN = 50;

/** Cheek to cheek, as a share of the frame width. */
const SMALL_FACE_SHARE = 0.11;

const SLOT_MS = 500;
const FACE_SHARE = 0.6;

const FIX = Object.freeze({
  keyRejected: "The API key was rejected, so go Home, open Settings and paste a new key.",
  keyMissing: "There is no API key, so go Home, open Settings and save one.",
  credits: "The API key has no credit left, so add credit to your Presage account.",
  service: "SmartSpectra did not answer, so check the internet connection and press Check again.",
  busy: "Another app is using the camera, so close it and press Check again.",
  denied:
    "Windows is blocking the camera, so open Settings, Privacy & security, Camera, and turn on access for desktop apps.",
  camera: "The camera did not start, so plug it in or restart it and press Check again.",
  black: "The picture is black, so slide the privacy shutter open.",
  dim: "The light is dim, so turn on a lamp in front of your face.",
  bright: "The light is too bright, so turn away from the window or lamp.",
  noFace: "No face was found, so sit facing the camera with your whole face in view.",
  lostFace: "Your face kept dropping out, so sit still and keep your whole face in view.",
  small: "Your face is small in the picture, so move closer, to about an arm's length.",
});

/** @type {Record<string, string>} */
const FACE_FIX = {
  kMultipleFacesFound: "Two faces are in view, so ask the other person to step out.",
  kFaceNotCentered: "Your face is off centre, so move to the middle of the picture.",
  kFaceTooHigh: "Your face is too high in the picture, so move down a little.",
  kFaceTooLow: "Your face is too low in the picture, so move up a little.",
  kFaceTooClose: "You are too close, so move back a little.",
  kFaceTooFar: "You are too far away, so move closer.",
  kFaceSizeOutOfRange: "You are too close or too far, so sit about an arm's length away.",
  kFaceNotForward: "Your face is turned away, so look straight at the camera.",
  kExcessiveMotion: "There is too much movement, so hold still.",
};

/**
 * A closed shutter or lens cap: nearly black, or one flat colour.
 * @param {{ mean: number, spread: number }} light
 */
function lensCovered(light) {
  return light.mean < BLACK_MEAN ? light.spread < 12 : light.spread < FLAT_SPREAD;
}

/**
 * Average brightness and spread of RGBA pixels, both from 0 to 255.
 * @param {ArrayLike<number> | null | undefined} rgba
 * @returns {{ mean: number, spread: number } | null}
 */
export function pictureLight(rgba) {
  const count = rgba ? Math.floor(rgba.length / 4) : 0;
  if (!rgba || count === 0) return null;
  let sum = 0;
  let squares = 0;
  for (let index = 0; index < count; index += 1) {
    const at = index * 4;
    const luma = 0.2126 * rgba[at] + 0.7152 * rgba[at + 1] + 0.0722 * rgba[at + 2];
    sum += luma;
    squares += luma * luma;
  }
  const mean = sum / count;
  return { mean, spread: Math.sqrt(Math.max(0, squares / count - mean * mean)) };
}

/**
 * @param {number[]} values
 */
function middle(values) {
  if (values.length === 0) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Share of half-second slots that held at least one face. Packets without
 * landmarks do not count against the face.
 * @param {number[]} faceTimes
 * @param {number} startMs
 * @param {number} endMs
 */
export function faceSlots(faceTimes, startMs, endMs) {
  const total = Math.floor((endMs - startMs) / SLOT_MS);
  if (!(total > 0)) return 0;
  const seen = new Set();
  for (const time of faceTimes) {
    const slot = Math.floor((time - startMs) / SLOT_MS);
    if (slot >= 0 && slot < total) seen.add(slot);
  }
  return seen.size / total;
}

/**
 * The SDK code seen most often, leaving out OK.
 * @param {unknown[]} codes
 */
function commonCode(codes) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const code of codes) {
    const name = validationName(code);
    if (!name || code === VALIDATION.kOk) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  let best = "";
  for (const [name, count] of counts) if (count > (counts.get(best) ?? 0)) best = name;
  return { name: best, share: codes.length ? (counts.get(best) ?? 0) / codes.length : 0 };
}

/**
 * @typedef {"ok" | "warn" | "fail" | "not-checked"} CheckStatus
 * @typedef {{ id: string, label: string, status: CheckStatus, text: string }} CheckItem
 * @typedef {{ ready: boolean, fps: number | null, items: CheckItem[], problems: string[] }} CheckResult
 */

/**
 * @param {unknown} failureId id from describeCameraFailure
 * @param {unknown} code
 */
function failedStart(failureId, code) {
  if (failureId === "key-missing") return { id: "key", text: FIX.keyMissing };
  if (Number(code) === 4) return { id: "key", text: FIX.credits };
  if (failureId === "key-rejected") return { id: "key", text: FIX.keyRejected };
  if (failureId === "offline" || failureId === "server") return { id: "key", text: FIX.service };
  if (failureId === "permission-denied") return { id: "camera", text: FIX.denied };
  if (failureId === "camera-busy") return { id: "camera", text: FIX.busy };
  if (failureId === "error14") return { id: "fps", text: slowText(null) };
  return { id: "camera", text: FIX.camera };
}

/** @param {number | null} fps */
function slowText(fps) {
  const rate = fps == null ? "The camera is too slow" : `The camera gives ${fps.toFixed(1)} frames per second and needs ${MIN_AVERAGE_FPS}`;
  return `${rate}, so add light in front of your face, plug in the charger and close other apps.`;
}

/**
 * @param {{
 *   startMs?: number,
 *   endMs?: number,
 *   cameraStamps?: number[],
 *   faceTimes?: number[],
 *   faceShares?: number[],
 *   lights?: { mean: number, spread: number }[],
 *   codes?: unknown[],
 *   answered?: boolean,
 *   failureId?: string,
 *   failureCode?: unknown,
 * }} seen
 * @returns {CheckResult}
 */
export function judgePrecheck(seen) {
  /** @type {CheckItem[]} */
  const items = ["key", "camera", "picture", "light", "face", "fps"].map((id) => ({
    id,
    label:
      {
        key: "API key",
        camera: "Camera",
        picture: "Picture",
        light: "Light",
        face: "Face",
        fps: "Frame rate",
      }[id] ?? id,
    status: "not-checked",
    text: "",
  }));
  /**
   * @param {string} id
   * @param {CheckStatus} status
   * @param {string} [text]
   */
  const set = (id, status, text = "") => {
    const item = items.find((entry) => entry.id === id);
    if (item) Object.assign(item, { status, text });
  };
  const fps = fpsStats(seen.cameraStamps ?? []).average;
  const finish = () => ({
    fps,
    ready: items.every((item) => item.status === "ok" || item.status === "warn"),
    items,
    problems: items.filter((item) => item.text).map((item) => item.text),
  });

  if (seen.failureId) {
    const failed = failedStart(seen.failureId, seen.failureCode);
    if (failed.id !== "camera" && failed.id !== "key") set("camera", "ok");
    set(failed.id, "fail", failed.text);
    return finish();
  }

  const stamps = seen.cameraStamps ?? [];
  const lights = seen.lights ?? [];
  const codes = seen.codes ?? [];
  if (stamps.length < 2) {
    set("camera", "fail", FIX.camera);
    return finish();
  }
  set("camera", "ok");

  const mean = middle(lights.map((light) => light.mean));
  const spread = middle(lights.map((light) => light.spread));
  const black = mean != null && spread != null && lensCovered({ mean, spread });
  if (black) set("picture", "fail", FIX.black);
  else if (mean != null) set("picture", "ok");
  else set("picture", "warn");

  if (seen.answered === true) set("key", "ok");
  else set("key", "fail", FIX.service);

  // A closed shutter also looks dark, slows the camera and hides the face.
  // One sentence is enough.
  if (black) return finish();

  if (fps != null && fps >= MIN_AVERAGE_FPS) set("fps", "ok");
  else set("fps", "fail", slowText(fps));

  const common = commonCode(codes);
  if (common.name === "kTooBright" && common.share > 0.5) set("light", "warn", FIX.bright);
  else if ((common.name === "kTooDark" && common.share > 0.5) || (mean != null && mean < DIM_MEAN)) {
    set("light", "warn", FIX.dim);
  } else if (mean == null && codes.length === 0) set("light", "warn");
  else set("light", "ok");

  if (seen.answered !== true) return finish();
  const start = seen.startMs ?? 0;
  const end = seen.endMs ?? start + CHECK_MS;
  // Give the person the first few seconds to sit down.
  const share = faceSlots(seen.faceTimes ?? [], start + (end - start) / 3, end);
  const size = middle(seen.faceShares ?? []);
  const reason = common.share > 0.5 ? FACE_FIX[common.name] : undefined;
  if (share < FACE_SHARE) {
    set("face", "fail", reason ?? (share > 0 ? FIX.lostFace : FIX.noFace));
  } else if (reason) set("face", "warn", reason);
  else if (size != null && size < SMALL_FACE_SHARE) set("face", "warn", FIX.small);
  else set("face", "ok");
  return finish();
}

/** A face reading older than this is not "now". */
const FACE_NOW_MS = 1000;

/** What each part of the check looks at, in the order a person can act on it. */
const PREFLIGHT = Object.freeze([
  { id: "camera", label: "Camera", good: "Working", bad: "Not working" },
  { id: "picture", label: "Privacy shutter", good: "Open", bad: "Closed or covered" },
  { id: "light", label: "Light", good: "Bright enough", bad: "Needs a change" },
  { id: "face", label: "Your face", good: "Found", bad: "Not found" },
  { id: "key", label: "Presage signal", good: "Answering", bad: "No answer" },
  { id: "fps", label: "Frame rate", good: "Fast enough", bad: "Too slow" },
]);

/**
 * @typedef {"not-tested" | "live" | "ok" | "look" | "fix"} PreflightState
 * @typedef {{ id: string, label: string, state: PreflightState, word: string }} PreflightRow
 */

/**
 * One row for each part of the 15 second check. A row says "Not tested" until
 * something was really measured. While the check runs it shows what is true
 * right now, and that is marked live, not passed.
 * @param {{
 *   check?: CheckResult | null,
 *   live?: {
 *     nowMs: number,
 *     opened?: boolean,
 *     answered?: boolean,
 *     lights?: { mean: number, spread: number }[],
 *     codes?: unknown[],
 *     faceTimes?: number[],
 *   } | null,
 * }} [input]
 * @returns {PreflightRow[]}
 */
export function preflightRows(input = {}) {
  const { check, live } = input;
  return PREFLIGHT.map((part) => {
    const row = { id: part.id, label: part.label };
    if (check) {
      const item = check.items.find((entry) => entry.id === part.id);
      if (item?.status === "ok") return { ...row, state: "ok", word: part.good };
      if (item?.status === "fail") return { ...row, state: "fix", word: part.id === "key" ? keyWord(item.text) : part.bad };
      // A warning with nothing to say means there was nothing to read.
      if (item?.status === "warn" && item.text) {
        return { ...row, state: "look", word: part.id === "face" ? "Found, but move" : part.bad };
      }
      return { ...row, state: "not-tested", word: "Not tested" };
    }
    if (live) return { ...row, state: "live", word: liveWord(part.id, live) };
    return { ...row, state: "not-tested", word: "Not tested" };
  });
}

/** @param {string} text */
function keyWord(text) {
  if (text === FIX.keyMissing) return "No key";
  if (text === FIX.keyRejected) return "Key rejected";
  return text === FIX.credits ? "No credit left" : "No answer";
}

/**
 * @param {string} id
 * @param {{ nowMs: number, opened?: boolean, answered?: boolean, lights?: { mean: number, spread: number }[], codes?: unknown[], faceTimes?: number[] }} live
 */
function liveWord(id, live) {
  const light = live.lights?.at(-1);
  if (id === "camera") return live.opened ? "Picture arriving" : "Opening";
  if (id === "key") return live.answered ? "Answering" : "Waiting for an answer";
  if (id === "fps") return live.opened ? "Counting" : "Waiting";
  if (id === "face") {
    if (!live.answered) return "Waiting";
    const last = live.faceTimes?.at(-1);
    return last != null && live.nowMs - last <= FACE_NOW_MS ? "Seen now" : "Not seen now";
  }
  if (!light) return "Waiting";
  if (id === "picture") return lensCovered(light) ? "Black picture now" : "Open now";
  if (lensCovered(light)) return "Waiting";
  if (validationName(live.codes?.at(-1)) === "kTooBright") return "Too bright now";
  return light.mean < DIM_MEAN || validationName(live.codes?.at(-1)) === "kTooDark" ? "Dim now" : "Bright enough now";
}
