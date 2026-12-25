// @ts-check
/**
 * The 15 second check before the camera test. It looks for anything that would
 * waste the 3 minutes and gives one plain sentence for each problem.
 * Picture brightness is read from a tiny copy of the preview and thrown away.
 */
import { VALIDATION, validationName } from "../tracking/guard.mjs";
import { DIM_MEAN, PICTURE_WORDS, TURN_PHONE, lensCovered, pictureFault, pictureWords } from "./picture.mjs";
import { EYES_OPEN } from "../face-engine/steady.mjs";
import { SEAT_WAIT_MS, seatWord, seatWords, usualSeat } from "./face-place.mjs";
import { slowSide } from "./speed.mjs";
import { MIN_AVERAGE_FPS, MIN_BROW_LOWER_PCT, MIN_BROW_RAISE_PCT, fpsStats } from "./brow-test.mjs";

export const CHECK_MS = 15_000;

/** The SDK can take a while to check the key on a slow connection. */
export const CONNECT_MS = 35_000;

/** Cheek to cheek, as a share of the frame width. */
const SMALL_FACE_SHARE = 0.11;

const SLOT_MS = 500;
const FACE_SHARE = 0.6;

const FIX = Object.freeze({
  keyRejected: "The API key was rejected, so open Settings and paste a new key.",
  keySaved: "The key saved in Settings was rejected, so open Settings and save a new one.",
  keyFile: "The key in the .env file was rejected, so correct it there, save the file and press Check again.",
  keyMissing: "There is no API key, so open Settings and save one.",
  credits: "The API key has no credit left, so add credit to your Presage account.",
  service: "SmartSpectra did not answer, so check the internet connection and press Check again.",
  gaveUp: "SmartSpectra gave up, so check the internet connection, close other apps, and press Check again.",
  busy: "The camera is unplugged or another app has it, so plug it in, or close Teams, Zoom and browser tabs, and press Check again.",
  missing:
    "Windows does not list a camera, so open Windows Settings, Bluetooth & devices, Cameras, and check that it is not disabled.",
  silent: "The camera did not open in 20 seconds, so close other camera apps or restart the laptop.",
  denied:
    "Windows is blocking the camera, so open Windows Settings, Privacy & security, Camera, and turn on access for desktop apps.",
  camera: "The camera did not start, so plug it in or restart it and press Check again.",
  computer:
    "The camera is fast enough, but this computer is too slow for SmartSpectra right now, so set Power mode to Best performance in Windows Settings, System, Power & battery, close other apps, and press Check again.",
  tooFew:
    "SmartSpectra stopped because it got too few pictures, so close other apps, turn on a lamp in front of your face, and press Check again.",
  black: "The picture is black, so slide the privacy shutter open.",
  dim: "The light is dim, so turn on a lamp in front of your face.",
  bright: "The light is too bright, so turn away from the window or lamp.",
  noPicture: "The camera is on, but it sends no picture, so unplug it and plug it in, and press Check again.",
  phoneNoPicture:
    "The camera is on, but it sends no picture, so if it is a phone, unlock it, check that Windows still shows it as connected, and press Check again.",
  noFace: "No face was found, so sit facing the camera with your whole face in view, and hold the phone or camera at eye level.",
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
 * @param {string} [keyFrom] where the refused key came from
 * @param {number | null} [cameraFps]
 * @param {boolean} [phone]
 */
function failedStart(failureId, code, keyFrom, cameraFps = null, phone = false) {
  if (failureId === "key-missing") return { id: "key", text: FIX.keyMissing };
  if (Number(code) === 4) return { id: "key", text: FIX.credits };
  if (failureId === "key-rejected") {
    return { id: "key", text: keyFrom === "env" ? FIX.keyFile : keyFrom === "saved" ? FIX.keySaved : FIX.keyRejected };
  }
  if (failureId === "offline" || failureId === "server") return { id: "key", text: FIX.service };
  if (failureId === "gave-up") return { id: "key", text: FIX.gaveUp };
  if (failureId === "permission-denied") return { id: "camera", text: FIX.denied };
  if (failureId === "camera-missing") return { id: "camera", text: FIX.missing };
  if (failureId === "camera-silent") return { id: "camera", text: FIX.silent };
  if (failureId === "camera-busy") return { id: "camera", text: FIX.busy };
  if (failureId === "error14") {
    const side = slowSide({ cameraFps, stopped: true });
    return { id: "fps", text: side === "camera" ? slowText(cameraFps, phone) : side === "computer" ? FIX.computer : FIX.tooFew };
  }
  return { id: "camera", text: FIX.camera };
}

/** @param {number | null} fps @param {boolean} [phone] a phone's picture is held up by the Wi-Fi, not by the light */
function slowText(fps, phone = false) {
  const rate = fps == null ? "The camera is too slow" : `The camera gives ${fps.toFixed(1)} frames per second and needs ${MIN_AVERAGE_FPS}`;
  return phone
    ? `${rate}, so if it is a phone over Wi-Fi, put it and the laptop near the router and keep its screen on, or use the laptop's own camera.`
    : `${rate}, so add light in front of your face, plug in the charger and close other apps.`;
}

/**
 * @param {{
 *   startMs?: number,
 *   endMs?: number,
 *   cameraStamps?: number[],
 *   faceTimes?: number[],
 *   faceShares?: number[],
 *   seats?: import("./face-place.mjs").FaceSeat[],
 *   lights?: import("./picture.mjs").PictureLight[],
 *   codes?: unknown[],
 *   answered?: boolean,
 *   failureId?: string,
 *   failureCode?: unknown,
 *   keyFrom?: string,
 *   covered?: boolean,
 *   cameraFps?: number | null,
 *   takenFps?: number | null,
 *   phone?: boolean,
 * }} seen
 * @returns {CheckResult}
 */
export function judgePrecheck(seen) {
  /** @type {CheckItem[]} */
  const items = ["key", "camera", "picture", "light", "face", "seat", "fps"].map((id) => ({
    id,
    label:
      {
        key: "API key",
        camera: "Camera",
        picture: "Picture",
        light: "Light",
        face: "Face",
        seat: "Face size and place",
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
  const fps = seen.failureId ? (seen.cameraFps ?? null) : fpsStats(seen.cameraStamps ?? []).average;
  const finish = () => ({
    fps,
    ready: items.every((item) => item.status === "ok" || item.status === "warn" || item.id === "seat"),
    items,
    problems: items.filter((item) => item.text).map((item) => item.text),
  });

  if (seen.failureId) {
    // A closed shutter makes the camera slow enough for Error 14. The shutter is what to fix.
    const failed =
      seen.covered === true && seen.failureId === "error14"
        ? { id: "picture", text: FIX.black }
        : failedStart(seen.failureId, seen.failureCode, seen.keyFrom, seen.cameraFps, seen.phone);
    if (failed.id !== "camera" && failed.id !== "key") set("camera", "ok");
    set(failed.id, "fail", failed.text);
    return finish();
  }

  const stamps = seen.cameraStamps ?? [];
  const lights = seen.lights ?? [];
  const codes = seen.codes ?? [];
  if (stamps.length < 2) {
    set("camera", "fail", seen.phone === true ? FIX.phoneNoPicture : FIX.noPicture);
    return finish();
  }
  set("camera", "ok");

  const mean = middle(lights.map((light) => light.mean));
  const spread = middle(lights.map((light) => light.spread));
  const black = mean != null && spread != null && lensCovered({ mean, spread });
  if (black) set("picture", "fail", seen.phone === true ? pictureWords({ mean, spread }, true) : FIX.black);
  else if (mean != null) set("picture", "ok");
  else set("picture", "warn");

  if (seen.answered === true) set("key", "ok");
  else set("key", "fail", FIX.service);

  // A closed shutter also looks dark, slows the camera and hides the face.
  // One sentence is enough.
  if (black) return finish();

  if (fps == null || fps < MIN_AVERAGE_FPS) set("fps", "fail", slowText(fps, seen.phone));
  // The camera passes. A slow computer is worth a word before 3 minutes are spent, and stops nothing.
  else if (slowSide({ cameraFps: fps, takenFps: seen.takenFps }) === "computer") set("fps", "warn", FIX.computer);
  else set("fps", "ok");

  const common = commonCode(codes);
  // Black bars can look like a dark room to SmartSpectra too, so the phone is turned first.
  const upright = lights.filter((light) => light.bars === "sides").length > lights.length / 2;
  if (common.name === "kTooBright" && common.share > 0.5) set("light", "warn", FIX.bright);
  else if ((common.name === "kTooDark" && common.share > 0.5 && !upright) || (mean != null && mean < DIM_MEAN)) {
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
  // The picture can say why nobody is found. When a face is found, it is good enough.
  const faults = lights.map(pictureFault);
  const often = (/** @type {string} */ fault) => faults.filter((found) => found === fault).length > faults.length / 2;
  if (share < FACE_SHARE && upright) {
    set("face", "fail", `${share > 0 ? "Your face kept dropping out." : "No face was found."} ${TURN_PHONE} Hold it at eye level.`);
  } else if (share < FACE_SHARE && !reason && often("backlit")) {
    set("light", "warn");
    set("face", "fail", `No face was found. ${PICTURE_WORDS.backlit}`);
  } else if (share < FACE_SHARE && !reason && often("blurry")) {
    set("face", "fail", `No face was found. ${PICTURE_WORDS.blurry}`);
  } else if (share < FACE_SHARE) {
    set("face", "fail", reason ?? (share > 0 ? FIX.lostFace : FIX.noFace));
  } else if (reason) set("face", "warn", reason);
  else if (size != null && size < SMALL_FACE_SHARE) set("face", "warn", FIX.small);
  else {
    set("face", "ok");
    // Only one thing to do at a time, so this waits until SmartSpectra itself has nothing to say about the face.
    const seats = seen.seats ?? [];
    const words = seatWords(usualSeat(seats));
    if (seats.length > 0) set("seat", words ? "warn" : "ok", words);
  }
  if (upright && share >= FACE_SHARE) set("seat", "warn", `${TURN_PHONE} Your face is larger that way.`);
  return finish();
}

/** After the 15 seconds, how long the check waits for a face or an open shutter. */
export const WAIT_MS = 60_000;

/** The verdict comes from the newest seconds only, so it notices when a problem is gone. */
const RECENT_MS = 8_000;

/**
 * @template T
 * @typedef {{ at: number, value: T }} Timed
 */

/**
 * The newest part of the check, in the shape `judgePrecheck` reads.
 * @param {{
 *   startMs: number,
 *   answered: boolean,
 *   cameraStamps: number[],
 *   faceTimes: number[],
 *   faceShares: Timed<number>[],
 *   seats?: Timed<import("./face-place.mjs").FaceSeat>[],
 *   lights: Timed<import("./picture.mjs").PictureLight>[],
 *   codes: Timed<unknown>[],
 * }} seen
 * @param {number} nowMs
 */
export function latestCheck(seen, nowMs) {
  const startMs = Math.max(seen.startMs, nowMs - RECENT_MS);
  /** @template T @param {Timed<T>[]} list */
  const values = (list) => list.filter((item) => item.at >= startMs && item.at <= nowMs).map((item) => item.value);
  return {
    startMs,
    endMs: nowMs,
    answered: seen.answered,
    cameraStamps: seen.cameraStamps.filter((at) => at >= startMs && at <= nowMs),
    faceTimes: seen.faceTimes,
    faceShares: values(seen.faceShares),
    seats: values(seen.seats ?? []),
    lights: values(seen.lights),
    codes: values(seen.codes),
  };
}

/**
 * What to do when the 15 seconds are over. A missing face or a closed shutter
 * is worth waiting for, because the person can fix it without pressing anything.
 * A camera that was opened in the dark has chosen its settings for the dark, so
 * it is started again once the shutter is open.
 * @param {CheckResult} result
 * @param {{ checkedMs: number, wasCovered: boolean }} so
 * @returns {"test" | "wait" | "reopen" | "stop"}
 */
export function nextAfterCheck(result, so) {
  const broken = result.items.filter((item) => item.status === "fail").map((item) => item.id);
  const covered = broken.includes("picture");
  if (so.wasCovered && !covered) return "reopen";
  if (result.ready) {
    // A small face can still pass, so the test waits a little for the person and then starts anyway.
    const seated = result.items.every((item) => item.id !== "seat" || item.status !== "warn");
    return seated || so.checkedMs >= CHECK_MS + SEAT_WAIT_MS ? "test" : "wait";
  }
  const canWait = broken.every((id) => id === "picture" || id === "face");
  return canWait && so.checkedMs < CHECK_MS + WAIT_MS ? "wait" : "stop";
}

/** Only a person can change these, and only in Settings. @param {CheckResult | null | undefined} result */
export function needsSettings(result) {
  const text = result?.items.find((item) => item.id === "key")?.text;
  return text === FIX.keyMissing || text === FIX.keyRejected || text === FIX.keySaved || text === FIX.credits;
}

/** One line under the title while nothing seems to happen. Empty when the wait is still short. */
const SLOW_START_MS = 6_000;

/**
 * @param {"opening" | "connect"} step
 * @param {number} waitedMs
 * @param {boolean} [picture] false while the camera has sent none
 */
export function slowStartLine(step, waitedMs, picture = true) {
  if (waitedMs < SLOW_START_MS) return "";
  if (step === "connect" && !picture) return "The camera is on, but no picture has come yet. If it is a phone, unlock it and check that it is still connected.";
  return step === "opening"
    ? "Still opening. In dim light Kindib tries a few camera settings, which can take 20 seconds. Check that the shutter is open and a lamp is on."
    : "SmartSpectra is still checking the key. On a slow connection this can take 35 seconds.";
}

/** How much of the 3 minutes the live advice looks back on. */
export const ADVICE_FPS_MS = 5_000;

/** Two raises and two frowns are over by then, so a weak reading is not just a slow start. */
const ADVICE_AFTER_MS = 64_000;

/**
 * One line of help during the 3 minutes, while there is still time to use it.
 * It never changes a number or a pass mark.
 * @param {{ eyesShut?: boolean, elapsedMs: number, kind: string, recentFps: number | null, takenFps?: number | null, phone?: boolean, moved: boolean, raisePct: number | null, lowerPct: number | null }} now
 */
export function testAdvice(now) {
  if (now.recentFps != null && now.recentFps < MIN_AVERAGE_FPS) {
    return `The camera is slow now: ${Math.floor(now.recentFps)} frames per second, and the test needs ${MIN_AVERAGE_FPS}. ${now.phone === true ? "If it is a phone, bring it and the laptop closer to the router." : "Turn on a lamp in front of your face and plug in the charger."}`;
  }
  if (now.moved) return "Your head has turned or tilted, so these frames do not count. Face the camera as you did at the start.";
  const busy =
    slowSide({ cameraFps: now.recentFps, takenFps: now.takenFps }) === "computer"
      ? `The camera is fast enough, but SmartSpectra keeps up with only ${Math.floor(now.takenFps ?? 0)} pictures a second on this computer. Close other apps, and set Power mode to Best performance.`
      : "";
  if (now.kind === "lower" && now.eyesShut && !(now.lowerPct != null && now.lowerPct > MIN_BROW_LOWER_PCT)) {
    return `${EYES_OPEN} Half shut eyes hide it. Squeeze only your brows.`;
  }
  if (now.elapsedMs < ADVICE_AFTER_MS) return busy;
  if (now.kind === "raise" && now.raisePct != null && now.raisePct <= MIN_BROW_RAISE_PCT) {
    return `So far your brows rise ${Math.max(0, Math.floor(now.raisePct))}%, and the test needs more than ${MIN_BROW_RAISE_PCT}%. Lift them higher, without lifting your chin.`;
  }
  if (now.kind === "lower" && now.lowerPct != null && now.lowerPct <= MIN_BROW_LOWER_PCT) {
    return `So far your brows close in by ${Math.max(0, Math.floor(now.lowerPct))}%, and the test needs more than ${MIN_BROW_LOWER_PCT}%. Squeeze them together and down as if you are angry.`;
  }
  return busy;
}

/** A face reading older than this is not "now". */
const FACE_NOW_MS = 1000;

const SIDEWAYS = "Turn your phone sideways";

/** What each part of the check looks at, in the order a person can act on it. */
const PREFLIGHT = Object.freeze([
  { id: "camera", label: "Camera", good: "Working", bad: "Not working" },
  { id: "picture", label: "Privacy shutter", good: "Open", bad: "Closed or covered" },
  { id: "light", label: "Light", good: "Bright enough", bad: "Needs a change" },
  { id: "face", label: "Your face", good: "Found", bad: "Not found" },
  { id: "seat", label: "Face size and place", good: "Good for a frown", bad: "Come closer" },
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
 *     seats?: import("./face-place.mjs").FaceSeat[],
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
      if (item?.status === "fail") return { ...row, state: "fix", word: part.id === "key" ? keyWord(item.text) : part.id === "fps" ? fpsWord(item.text) : part.bad };
      // A warning with nothing to say means there was nothing to read.
      if (item?.status === "warn" && item.text) {
        return { ...row, state: "look", word: part.id === "face" ? "Found, but move" : part.id === "seat" ? (item.text.includes(TURN_PHONE) ? SIDEWAYS : /small/.test(item.text) ? "Small, so come closer" : "Near the edge") : part.id === "fps" ? fpsWord(item.text) : part.bad };
      }
      return { ...row, state: "not-tested", word: "Not tested" };
    }
    if (live) return { ...row, state: "live", word: liveWord(part.id, live) };
    return { ...row, state: "not-tested", word: "Not tested" };
  });
}

/** @param {string} text */
function fpsWord(text) {
  return text === FIX.computer ? "Camera fast, computer slow" : "Too slow";
}

/** @param {string} text */
function keyWord(text) {
  if (text === FIX.keyMissing) return "No key";
  if (text === FIX.keyRejected || text === FIX.keySaved || text === FIX.keyFile) return "Key rejected";
  return text === FIX.credits ? "No credit left" : "No answer";
}

/**
 * @param {string} id
 * @param {{ nowMs: number, opened?: boolean, answered?: boolean, lights?: import("./picture.mjs").PictureLight[], codes?: unknown[], faceTimes?: number[], seats?: import("./face-place.mjs").FaceSeat[] }} live
 */
function liveWord(id, live) {
  const light = live.lights?.at(-1);
  if (id === "camera") return live.opened ? "Picture arriving" : "Opening";
  if (id === "key") return live.answered ? "Answering" : "Waiting for an answer";
  if (id === "fps") return live.opened ? "Counting" : "Waiting";
  if (id === "seat" && light?.bars === "sides") return SIDEWAYS;
  if (id === "seat") return live.seats?.length ? seatWord(usualSeat(live.seats)) : "Waiting";
  if (id === "face") {
    if (!live.answered) return "Waiting";
    const last = live.faceTimes?.at(-1);
    return last != null && live.nowMs - last <= FACE_NOW_MS ? "Seen now" : "Not seen now";
  }
  if (!light) return "Waiting";
  if (id === "picture") return lensCovered(light) ? "Black picture now" : "Open now";
  if (lensCovered(light)) return "Waiting";
  if (validationName(live.codes?.at(-1)) === "kTooBright") return "Too bright now";
  return light.mean < DIM_MEAN || (validationName(live.codes?.at(-1)) === "kTooDark" && light.bars !== "sides") ? "Dim now" : "Bright enough now";
}
