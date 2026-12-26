// @ts-check
/**
 * The nod that Three Cups reads: down and up again, twice. Practice and the live
 * mirror keep their own, simpler rule in `engine.mjs`. The position is `nodPos`:
 * how far the nose is along the line from forehead to chin, so moving the camera
 * or the whole body does not change it. Read "The nod mark" in HANDOFF.md
 * before you change a number here.
 */

/**
 * How far down one nod has to go, and it has to come back most of the way. It is
 * about 13 degrees on an average face far away, and about 10 near a camera. A
 * hand that holds a phone stays under it, and a nod that is meant to be seen is
 * larger.
 */
export const NOD_DOWN = 0.04;

/** Part of the way down that the head has to come up again. */
const BACK_UP = 0.6;

/** The lowest point has to be this far under the person's own neutral position. An opening mouth goes the other way. */
const UNDER_NEUTRAL = NOD_DOWN * 0.7;

/** Down and up takes longer than this in a lean, and in a look at the keyboard. */
export const MAX_NOD_MS = 1300;

/** Down and up is quicker than this only when a jaw moves in speech. */
const MIN_NOD_MS = 250;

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

/** Counts the nods in a row. Time comes from the readings. */
export function createNodCounter() {
  /** The last three positions, for a middle one without spikes. @type {number[]} */
  let last = [];
  /** Highest head since the last nod, and the last moment it was still close to it. */
  let top = Infinity;
  let topMs = 0;
  let low = -Infinity;
  let down = false;
  /** @type {{ fromMs: number, toMs: number }[]} */
  let nods = [];

  function clear() {
    last = [];
    top = Infinity;
    low = -Infinity;
    down = false;
    nods = [];
  }

  return {
    clear,
    /**
     * A larger position is a lower head.
     * @param {number} tMs @param {number} position
     * @param {number | null | undefined} neutral the position in the calibration
     * @returns {{ count: number, startMs: number, position: number }} the nods in the present row, and when it began
     */
    add(tMs, position, neutral) {
      last = [...last, position].slice(-3);
      const now = last.slice().sort((a, b) => a - b)[last.length >> 1];
      if (!down) {
        if (now <= top + NOD_DOWN * 0.3) topMs = tMs;
        top = Math.min(top, now);
        if (now - top >= NOD_DOWN) {
          down = true;
          low = now;
        } else if (tMs - topMs > MAX_NOD_MS) {
          // The head came down slowly and stayed. That is the new resting place.
          top = now;
          topMs = tMs;
        }
      } else {
        low = Math.max(low, now);
        // Back near neutral is up again, also when the chin had been above it.
        if (low - now >= (low - Math.max(top, Math.min(neutral ?? top, low - NOD_DOWN))) * BACK_UP) {
          const long = tMs - topMs;
          if (long < MIN_NOD_MS) {
            // A jaw, or a nod whose start fell into a pause of the camera. It does not count, and it ends nothing.
          } else if (long <= MAX_NOD_MS && (neutral == null || low - neutral >= UNDER_NEUTRAL)) {
            const before = nods.at(-1);
            if (before && topMs - before.toMs > NOD_GAP_MS) nods = [];
            nods.push({ fromMs: topMs, toMs: tMs });
          } else nods = [];
          down = false;
          top = now;
          topMs = tMs;
        } else if (tMs - topMs > MAX_NOD_MS) {
          down = false;
          top = now;
          topMs = tMs;
          nods = [];
        }
      }
      const newest = nods.at(-1);
      if (newest && !down && tMs - newest.toMs > NOD_GAP_MS) nods = [];
      return { count: nods.length, startMs: nods[0]?.fromMs ?? tMs, position: now };
    },
  };
}
