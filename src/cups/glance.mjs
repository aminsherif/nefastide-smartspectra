// @ts-check
/**
 * The few words beside your own picture while you perform. Nobody can read a
 * sentence and hold a face, so each one is meant for a single glance. The full
 * sentences stay on the wall and in what a screen reader hears.
 */
import { CALIBRATION_MS } from "../face-engine/engine.mjs";
import { SIGN_MS } from "../practice/round.mjs";
import { LINE_COUNTDOWN_MS } from "./flow.mjs";

/** @typedef {import("./story.mjs").FaceSaid} FaceSaid */

/** The face to make, as an order. @type {Record<FaceSaid, string>} */
export const MAKE_FACE = {
  neutral: "Still face",
  up: "Brows up",
  lowered: "Frown hard",
  shake: "Shake your head",
  nod: "Nod",
};

/** One of the three faces of the calibration. */
const POSE_MS = CALIBRATION_MS / 3;

/** @param {number} ms */
const seconds = (ms) => Math.max(0, Math.ceil(ms / 1000));

/** The advice of `face-place.mjs` in a few words. @param {string} advice */
export function seatGlance(advice) {
  if (!advice) return "";
  if (/^Good/.test(advice)) return "Good. Stay there.";
  if (/sideways/.test(advice)) return "Turn your phone sideways";
  if (/is small/.test(advice)) return "Come closer";
  if (/is low/.test(advice)) return "Face too low";
  if (/is high/.test(advice)) return "Face too high";
  return "Move to the middle";
}

/**
 * `timer` stands on the picture: a word, the seconds left, and how many there were.
 * `line` is true when `big` is the line to sign.
 * @typedef {{ big: string, small: string, face: FaceSaid | null, line: boolean, timer: { word: string, left: number, of: number } | null }} Glance
 */

/**
 * @param {{
 *   mode: string,
 *   heard: boolean,
 *   away: string,
 *   block: string,
 *   seating: boolean,
 *   seat: string,
 *   pose: FaceSaid,
 *   leftMs: number,
 *   lineLeftMs: number,
 *   cup: { line: string, wants: FaceSaid, reads: string },
 *   chinUp: boolean,
 *   eyesShut: boolean,
 * }} now `leftMs` is what is left of the whole calibration, `lineLeftMs` of the countdown and the line
 * @returns {Glance}
 */
export function glance(now) {
  /** @type {Glance} */
  const plain = { big: "You", small: "", face: null, line: false, timer: null };
  if (now.away) return { ...plain, big: now.away };
  if (now.mode === "calibrate") {
    if (!now.heard) return { ...plain, big: "Look here", small: "Starting" };
    if (now.seating) return { ...plain, big: seatGlance(now.seat), small: now.block };
    const left = now.leftMs > 0 ? ((now.leftMs - 1) % POSE_MS) + 1 : 0;
    const advice = now.eyesShut ? MAKE_FACE[now.pose] : now.pose === "lowered" ? "Eyes open, head still" : seatGlance(now.seat) || "Head still";
    return {
      big: now.eyesShut ? "Open your eyes" : MAKE_FACE[now.pose],
      small: now.block || advice,
      face: now.pose,
      line: false,
      timer: { word: "Hold", left: seconds(left), of: seconds(POSE_MS) },
    };
  }
  if (now.mode === "retry") return { ...plain, big: "Not yet", small: "Read the reason" };
  if (now.mode !== "ready" && now.mode !== "count" && now.mode !== "sign") return { ...plain, small: now.block };
  const signing = now.mode === "sign";
  const small = now.block || (now.chinUp && now.cup.reads === "brows" ? "Chin down" : now.eyesShut && signing ? "Open your eyes" : MAKE_FACE[now.cup.wants]);
  return {
    big: now.cup.line,
    small,
    face: now.block ? null : now.cup.wants,
    line: true,
    timer: signing
      ? { word: "Sign", left: seconds(Math.min(now.lineLeftMs, SIGN_MS)), of: seconds(SIGN_MS) }
      : now.mode === "count"
        ? { word: "Ready", left: Math.max(1, seconds(now.lineLeftMs - SIGN_MS)), of: seconds(LINE_COUNTDOWN_MS) }
        : null,
  };
}
