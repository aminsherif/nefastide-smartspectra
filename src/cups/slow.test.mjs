// @ts-check
/**
 * Can Kindib still read a face when SmartSpectra keeps up with fewer pictures?
 * Made-up points, with uneven gaps, through the calibration, one line of 4
 * seconds, the lost-face watch, and the guest's answer. It shows what the
 * reading loses at each speed. It says nothing about a real camera or face.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { READABLE_FPS } from "../camera/speed.mjs";
import { CALIBRATION_MS, CUPS_CALIBRATION_MS, createFaceEngine } from "../face-engine/engine.mjs";
import { calibrationCue } from "../mirror/sentence.mjs";
import { SIGN_MS } from "../practice/round.mjs";
import { freshCardScore } from "../tracking/guard.mjs";
import { applyRoundTracking, armWatch, observeReading, tickWatch } from "../tracking/watchdog.mjs";
import { faceSaid } from "./story.mjs";

/** The same numbers every time. @param {number} seed */
function dice(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @typedef {{ lift?: number, pinch?: number, lid?: number, shake?: number, nod?: number }} Move */
const LEVEL = 70 / 120;

/** @param {Move} move @param {() => number} roll */
function points(move, roll) {
  const { lift = 0, pinch = 0, lid = 0, shake = 0.5, nod = LEVEL } = move;
  const noise = () => 0.12 * Math.sqrt(-2 * Math.log(roll() + 1e-9)) * Math.cos(6.283 * roll());
  /** @type {Record<number, [number, number]>} */
  const at = {
    33: [0, 0], 133: [20, 0], 105: [10, -8 - lift], 159: [10, -2 + lid], 362: [70, 0], 263: [50, 0], 334: [60, -8 - lift], 386: [60, -2 + lid],
    55: [16 + pinch, -6], 285: [44 - pinch, -6], 234: [-10, 10], 454: [80, 10], 10: [35, -50], 152: [35, 70], 1: [-10 + shake * 90, -50 + nod * 120],
  };
  const list = Array.from({ length: 478 }, () => /** @type {{ x: number, y: number } | null} */ (null));
  for (const [key, [x, y]] of Object.entries(at)) list[Number(key)] = { x: x + noise(), y: y + noise() };
  return list;
}

/** Gaps from a fifth of the normal one to almost twice it. `stall` adds a pause of 150 to 400 ms now and then. @param {number} fps @param {number} length @param {() => number} roll @param {number} stall */
function times(fps, length, roll, stall) {
  const step = 1000 / fps;
  const list = [];
  for (let t = roll() * step; t < length; ) {
    list.push(t);
    t += step * (1 + 0.8 * (roll() * 2 - 1)) + (roll() < stall ? 150 + roll() * 250 : 0);
  }
  return list;
}

const FACES = /** @type {const} */ (["neutral", "up", "lowered", "shake", "nod"]);

/** @param {boolean} cups */
const facesOf = (cups) => FACES.filter((face) => !cups || face !== "lowered");

/** @param {typeof FACES[number]} face @param {number} t @param {{ from: number, to: number, hz: number }} so @returns {Move} */
function movement(face, t, so) {
  const part = (/** @type {number} */ value) => Math.max(0, Math.min(1, value / 200));
  const held = part(t - so.from) * part(so.to - t);
  const swing = 0.12 * held * Math.sin((6.283 * so.hz * (t - so.from)) / 1000);
  if (face === "up") return { lift: 3.5 * held };
  if (face === "lowered") return { lift: -1.6 * held, pinch: 1.2 * held };
  if (face === "shake") return { shake: 0.5 + swing };
  return face === "nod" ? { nod: LEVEL + swing } : {};
}

/** What Practice would see: the movement that lasted longest. @param {{ name: string, startMs: number, endMs: number | null }[]} events */
function longest(events) {
  const last = events.slice().sort((a, b) => (b.endMs ?? SIGN_MS) - b.startMs - ((a.endMs ?? SIGN_MS) - a.startMs))[0];
  return last?.name ?? "neutral";
}

/** One person: a calibration and a line for each face. `cups` is the engine of Three Cups, without a frown. @param {number} fps @param {number} seed @param {number} stall @param {boolean} cups */
function person(fps, seed, stall, cups) {
  const roll = dice(seed);
  const engine = createFaceEngine({ cups });
  const length = cups ? CUPS_CALIBRATION_MS : CALIBRATION_MS;
  for (const t of times(fps, length + 300, roll, stall)) {
    const cue = calibrationCue(Math.min(t, length), length);
    // The face follows the words a little late.
    const doing = calibrationCue(Math.max(0, Math.min(t, length) - 400), length)?.phase;
    const move = doing === "up" ? { lift: 4 } : doing === "lowered" ? { lift: -2, pinch: 1.6 } : {};
    if (cue) engine.calibrate({ tMs: t, points: points(move, roll) }, cue.phase);
  }
  if (!engine.finishCalibration().ok) return { right: 0, wrong: 0, missed: 0, refused: 1 };
  let [right, wrong, missed] = [0, 0, 0];
  facesOf(cups).forEach((face, index) => {
    engine.reset();
    const start = 20_000 + index * 6000;
    const so = { from: 300 + roll() * 500, to: 2900 + roll() * 700, hz: 1.2 + 0.6 * roll() };
    let watch = armWatch(0);
    let score = freshCardScore();
    /** @type {any[]} */
    const events = [];
    let frames = 0;
    let origin = 0;
    let looked = 0;
    /** @param {ReturnType<typeof tickWatch>} seen */
    const follow = (seen) => {
      const before = watch.status;
      watch = seen.watch;
      if (seen.stepped) score = applyRoundTracking("sign", score, seen.stepped, before === "blocked").score;
    };
    for (const t of times(fps, SIGN_MS, roll, stall)) {
      while (looked + 100 < t) follow(tickWatch(watch, (looked += 100)));
      follow(observeReading(watch, t, { usable: true, code: 0 }));
      const blink = t > 1500 && t < 1650 ? { lid: -1.5 } : {};
      const out = engine.push({ tMs: start + t, points: points({ ...blink, ...movement(face, t, so) }, roll) });
      origin ||= start + t;
      if (out.state !== "unknown") frames += 1;
      for (const event of out.events) events.push({ ...event, startMs: event.startMs - origin, endMs: event.endMs == null ? null : event.endMs - origin });
    }
    const reads = face === "shake" || face === "nod" ? "head" : "brows";
    const said = cups || score.notScored ? faceSaid({ reads, events, frames, lineMs: SIGN_MS, lost: score.notScored }) : longest(events);
    if (said === face) right += 1;
    // In Three Cups a nod that falls into a pause of the camera is no answer, and the guest asks again.
    else if (cups && face === "nod" && said === "neutral") missed += 1;
    else if (said != null) wrong += 1;
  });
  return { right, wrong, missed, refused: 0 };
}

/** @param {number} fps @param {number} stall @param {boolean} [cups] */
function crowd(fps, stall, cups = true) {
  const people = 50;
  const all = { right: 0, wrong: 0, missed: 0, refused: 0 };
  for (let seed = 0; seed < people; seed += 1) {
    const one = person(fps, seed * 7 + 1, stall, cups);
    all.right += one.right / (people * facesOf(cups).length);
    all.wrong += one.wrong;
    all.missed += one.missed;
    all.refused += one.refused;
  }
  return all;
}

for (const cups of [true, false]) for (const fps of [30, 24, 20, 15, 12]) {
  test(`uneven pictures at ${fps} a second read every made-up face right in ${cups ? "Three Cups" : "Practice"}`, () => {
    const even = crowd(fps, 0, cups);
    assert.equal(even.wrong + even.missed + even.refused, 0);
    assert.ok(even.right > 0.999);
    // A Wi-Fi camera also stalls. That can lose a line or refuse a calibration. It must not make up an answer.
    const stalls = crowd(fps, 0.03, cups);
    assert.equal(stalls.wrong, 0);
    assert.ok(stalls.missed <= 4, `${stalls.missed} of 50 nods missed`);
    assert.ok(stalls.right > 0.85, `only ${Math.round(stalls.right * 100)}% right`);
  });
}

test("below the speed where the warning gets stronger, more is lost", () => {
  assert.equal(READABLE_FPS, 12);
  assert.ok(crowd(8, 0.03).right < 0.85);
  assert.ok(crowd(6, 0).refused > 25);
});
