// @ts-check
/**
 * Is the face large enough in the picture for a frown, and well inside it?
 * It only advises. Nobody is stopped by it.
 */
import { TURN_PHONE } from "./picture.mjs";
import { FINE_EYES, eyeSteps, middle } from "../face-engine/steady.mjs";

/** Forehead, chin, and both cheeks should keep this share of the picture free around them. */
const EDGE = 0.06;

/** @typedef {{ steps: number | null, place: "" | "low" | "high" | "side" }} FaceSeat */

/** @type {Record<string, string>} */
const PLACE_WORDS = {
  low: "Your face is low in the picture, so tilt the camera down a little, or sit higher.",
  high: "Your face is high in the picture, so tilt the camera up a little, or sit lower.",
  side: "Your face is at the side of the picture, so move to the middle.",
};
const SMALL = "Your face is small in the picture, and a frown may be too small to measure. Come closer, or move the camera or phone closer.";

/**
 * Where the face is in one reading. Null without a face.
 * @param {unknown} points @param {number} width @param {number} height
 * @returns {FaceSeat | null}
 */
export function faceSeat(points, width, height) {
  const list = Array.isArray(points) ? points : [];
  const [top, chin, left, right] = [list[10], list[152], list[234], list[454]];
  if (!top || !chin || !left || !right || !(width > 0) || !(height > 0)) return null;
  const sides = [left.x / width, right.x / width];
  const place =
    Math.max(top.y, chin.y) / height > 1 - EDGE
      ? "low"
      : Math.min(top.y, chin.y) / height < EDGE
        ? "high"
        : Math.min(...sides) < EDGE || Math.max(...sides) > 1 - EDGE
          ? "side"
          : "";
  return { steps: eyeSteps(points), place };
}

/**
 * The usual seat over many readings.
 * @param {FaceSeat[]} seats
 */
export function usualSeat(seats) {
  const steps = middle(seats.flatMap((seat) => seat.steps ?? []));
  const place = /** @type {const} */ (["low", "high", "side"]).find((name) => seats.filter((seat) => seat.place === name).length > seats.length / 2) ?? "";
  return { steps, place, small: steps != null && steps < FINE_EYES };
}

/** The same for Three Cups, which reads no frown. */
const SMALL_CUPS = "Your face is small in the picture, and your brows may be too small to measure well. Come closer, or move the camera or phone closer.";

/** What to do about it. Empty when the seat is good. @param {ReturnType<typeof usualSeat>} seat @param {string} [small] */
export function seatWords(seat, small = SMALL) {
  if (seat.small) return seat.place === "low" || seat.place === "high" ? `${small} ${PLACE_WORDS[seat.place]}` : small;
  return PLACE_WORDS[seat.place] ?? "";
}

/** The same in two or three words, while the person moves. @param {ReturnType<typeof usualSeat>} seat */
export function seatWord(seat) {
  if (seat.small) return (seat.steps ?? 0) < FINE_EYES * 0.75 ? "Come closer" : "A little closer";
  if (seat.place === "low") return "Too low";
  if (seat.place === "high") return "Too high";
  return seat.place === "side" ? "Too far to the side" : "Good now";
}

export const SEAT_GOOD = "Good, your face is large enough now.";

/** How long a start waits for the person to come closer. Then it goes on as it is. */
export const SEAT_WAIT_MS = 20_000;

/** A seat is read from the last second, and once it is good it has to stay good for this many readings. */
const SEAT_READINGS = 12;

/**
 * Three Cups asks this before the calibration. It says what to do until the seat
 * is good, and gives up after a while.
 */
export function createSeatWatch() {
  /** @type {FaceSeat[]} */
  let seats = [];
  let since = -Infinity;
  let asked = false;
  let upright = false;
  let lookedAt = -Infinity;
  return {
    /**
     * @param {number} nowMs @param {FaceSeat | null} seat
     * @param {() => boolean} [bars] are there black bars beside the picture? Asked twice a second
     * @returns {{ ready: boolean, text: string }} `ready` once the calibration may begin
     */
    add(nowMs, seat, bars) {
      if (since === -Infinity) since = nowMs;
      if (seat) seats = [...seats, seat].slice(-SEAT_READINGS);
      if (seats.length < SEAT_READINGS) return { ready: false, text: "" };
      const usual = usualSeat(seats);
      if (bars && nowMs - lookedAt >= 500) {
        lookedAt = nowMs;
        upright = bars();
      }
      const text = upright ? `${TURN_PHONE} Your face is larger that way.` : seatWords(usual, SMALL_CUPS);
      if (!text) return { ready: true, text: asked ? SEAT_GOOD : "" };
      asked = true;
      return nowMs - since >= SEAT_WAIT_MS ? { ready: true, text: "" } : { ready: false, text };
    },
  };
}
