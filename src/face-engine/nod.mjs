// @ts-check
/**
 * The nod that Three Cups reads: down and up again, twice. Practice and the live
 * mirror keep their own, simpler rule in `engine.mjs`. The position is `nodPos`:
 * how far the nose is along the line from forehead to chin, so moving the camera
 * or the whole body does not change it. Read "The nod mark" in HANDOFF.md
 * before you change a number here.
 */

/**
 * How far down one nod has to go, from its own highest point: about 7 to 9
 * degrees. Natural nods in front of a real camera were missed at 0.04.
 */
export const NOD_DOWN = 0.026;

/** Part of the way down that the head has to come up again. After a deep nod people often come only partway up before the next. */
const BACK_UP = 0.33;
/** And never less than this, because the points tremble. */
const LEAST_UP = 0.012;

/**
 * The nose also has to go down from the eyes, at least this far and at least
 * this part of the way. An opening mouth moves only the chin, so it does not.
 */
const FROM_EYES = 0.022;
const FROM_EYES_PART = 0.4;

/** Down and up takes longer than this in a lean, and in a look at the keyboard. */
export const MAX_NOD_MS = 1300;

/** A second reading has to be this part of the way down too. A single jumping reading is no nod, but a quick nod has only two or three. */
const NEXT_LOW = 0.2;

/** A nod that had already begun when the line starts has to be over within this time. */
const BEGUN_MS = 700;

/** Nods that belong together follow each other within this time. */
export const NOD_GAP_MS = 1200;

/** How many it takes. One could be a glance down. */
export const NODS_NEEDED = 2;

/** The nod meter is full at this much of the face line, about 30 degrees. */
export const NOD_SPAN = 0.1;

/**
 * One degree of a head shake moves its number this many times as far as one
 * degree of a nod moves the other. From MediaPipe's average face: 0.0115 and 0.0031.
 */
export const SHAKE_PER_NOD = 3.7;

/** Counts the nods in a row, each from its own top to its own low point. Time comes from the readings. */
export function createNodCounter() {
  /** Highest head since the last nod, and the last moment it was still close to it. */
  let top = Infinity;
  let topMs = 0;
  let topEye = 0;
  let low = -Infinity;
  let lowEye = 0;
  let down = false;
  /** The line began with the head already down. */
  let begun = false;
  let first = true;
  /** The lowest reading but one. A single jumping reading has nothing near it, and is no nod. */
  let nextLow = -Infinity;
  let rawLow = -Infinity;
  let lastRead = 0;
  let lastEye = 0;
  /** @type {{ fromMs: number, toMs: number }[]} */
  let nods = [];

  function clear() {
    top = Infinity;
    low = -Infinity;
    down = false;
    begun = false;
    first = true;
    nods = [];
  }

  return {
    clear,
    /**
     * A larger position is a lower head.
     * @param {number} tMs @param {number} reading
     * @param {number | null} [neutral] the position in the calibration, only for a head that is already down in the first reading
     * @param {number | null} [eyes] how far the nose is under the eyes, `eyeDrop` in geometry.mjs
     * @param {boolean} [turning] the head moves more to the sides than up and down
     * @returns {{ count: number, startMs: number }} the nods in the present row, and when it began
     */
    add(tMs, reading, neutral, eyes, turning = false) {
      // Each reading leans a little on the one before, against the trembling of the points.
      const lean = first ? 0 : 0.35;
      const position = reading * (1 - lean) + lastRead * lean;
      const eye = (eyes ?? reading) * (1 - lean) + lastEye * lean;
      lastRead = reading;
      lastEye = eyes ?? reading;
      if (turning) nods = [];
      if (first) {
        first = false;
        top = position;
        topMs = tMs;
        topEye = eye;
        if (neutral != null && position - neutral >= NOD_DOWN) {
          [down, begun, top, low] = [true, true, neutral, position];
        }
      } else if (!down) {
        if (position < top) {
          top = position;
          topEye = eye;
        }
        if (position <= top + NOD_DOWN * 0.3) topMs = tMs;
        if (position - top >= NOD_DOWN) {
          down = true;
          begun = false;
          low = position;
          rawLow = reading;
          nextLow = -Infinity;
          lowEye = eye;
        } else if (tMs - topMs > MAX_NOD_MS) {
          // The head came down slowly and stayed. That is the new resting place.
          top = position;
          topMs = tMs;
          topEye = eye;
        }
      } else {
        nextLow = Math.max(nextLow, Math.min(rawLow, reading));
        rawLow = Math.max(rawLow, reading);
        low = Math.max(low, position);
        lowEye = Math.max(lowEye, eye);
        const long = tMs - topMs;
        const up = low - position >= Math.max((low - top) * (begun ? 0.6 : BACK_UP), LEAST_UP);
        if (up || long > (begun ? BEGUN_MS : MAX_NOD_MS)) {
          const nodded = begun || (nextLow - top >= (low - top) * NEXT_LOW && lowEye - topEye >= Math.max((low - top) * FROM_EYES_PART, FROM_EYES));
          if (!up) nods = [];
          else if (nodded && !turning) {
            const last = nods.at(-1);
            if (last && topMs - last.toMs > NOD_GAP_MS) nods = [];
            nods.push({ fromMs: topMs, toMs: tMs });
          }
          down = false;
          begun = false;
          top = position;
          topMs = tMs;
          topEye = eye;
        }
      }
      const newest = nods.at(-1);
      if (newest && !down && tMs - newest.toMs > NOD_GAP_MS) nods = [];
      return { count: nods.length, startMs: nods[0]?.fromMs ?? tMs };
    },
  };
}
