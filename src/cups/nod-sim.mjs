// @ts-check
/**
 * A made-up head that nods, shakes, talks, or leans, for the test and for the
 * rates in HANDOFF.md. The app never loads this. It says nothing about a real
 * camera or face. `node src/cups/nod-sim.mjs 400 30` prints the
 * rates of 400 people at 30 pictures a second.
 */
import { face } from "../camera/made-face.mjs";
import { CUPS_CALIBRATION_MS, createFaceEngine } from "../face-engine/engine.mjs";
import { calibrationCue } from "../mirror/sentence.mjs";
import { SIGN_MS } from "../practice/round.mjs";
import { faceSaid } from "./story.mjs";

/** The same numbers every time. @param {number} seed */
export function dice(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @typedef {{ pitch?: number, yaw?: number, roll?: number, jaw?: number, lift?: number }} Pose a move away from the resting head, in degrees */
/** @typedef {(t: number) => Pose} Move */

const TURN = Math.PI * 2;
/** 0 before `from`, 1 after `to`, smooth between. @param {number} t @param {number} from @param {number} to */
const ease = (t, from, to) => {
  const part = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return part * part * (3 - 2 * part);
};

/** `count` times down and up. @param {() => number} roll @param {number} size degrees @param {number} count @param {number} [hz] @returns {Move} */
function nods(roll, size, count, hz = 0.9 + roll() * 1.1) {
  const from = 300 + roll() * 700;
  const beat = 1000 / hz;
  const sway = (roll() - 0.5) * 0.3;
  return (t) => {
    const at = (t - from) / beat;
    const dip = at > 0 && at < count ? (1 - Math.cos(TURN * at)) / 2 : 0;
    return { pitch: size * dip, yaw: size * sway * dip };
  };
}

/** What a person may do in the four seconds. Each call makes another person. @type {Record<string, (roll: () => number) => Move>} */
export const MOVES = {
  "two nods, 12 to 25 degrees": (roll) => nods(roll, 12 + roll() * 13, 2),
  "three nods, 12 to 25 degrees": (roll) => nods(roll, 12 + roll() * 13, 3, 1 + roll()),
  "two small nods, 8 to 12 degrees": (roll) => nods(roll, 8 + roll() * 4, 2),
  // The four below are what a real camera missed on December 26, made again with a made-up head.
  "two quick nods, 180 to 240 ms each": (roll) => nods(roll, 11 + roll() * 9, 2, 1000 / (180 + roll() * 60)),
  "two deep nods, half way up between": (roll) => {
    const [from, beat, size, back] = [300 + roll() * 700, 450 + roll() * 500, 25 + roll() * 12, 0.35 + roll() * 0.15];
    return (t) => {
      const at = (t - from) / beat;
      const wave = (1 - Math.cos(TURN * at)) / 2;
      return { pitch: at <= 0 || at >= 2 ? 0 : size * (at > 0.5 && at < 1.5 ? 1 - back * (1 - wave) : wave) };
    };
  },
  "two medium nods, 0.028 to 0.035": (roll) => nods(roll, 9 + roll() * 2, 2),
  "two nods, begun up to 0.3 seconds early": (roll) => {
    const [size, beat, early] = [12 + roll() * 13, 500 + roll() * 600, roll() * 0.3];
    return (t) => {
      const at = (t + early * 1000) / beat;
      return { pitch: at < 2 ? (size * (1 - Math.cos(TURN * at))) / 2 : 0 };
    };
  },
  "two nods with the chin higher than in the calibration": (roll) => {
    const [move, up] = [nods(roll, 12 + roll() * 13, 2), 6 + roll() * 9];
    return (t) => ({ ...move(t), pitch: (move(t).pitch ?? 0) - up });
  },
  "still": () => () => ({}),
  "one nod": (roll) => nods(roll, 12 + roll() * 13, 1),
  "one glance down": (roll) => {
    const [from, stay, size] = [400 + roll() * 1200, 200 + roll() * 900, 10 + roll() * 20];
    return (t) => ({ pitch: size * (ease(t, from, from + 250) - ease(t, from + 250 + stay, from + 500 + stay)) });
  },
  "slow lean or sinking": (roll) => {
    const [from, long, size] = [roll() * 1000, 800 + roll() * 2200, 8 + roll() * 17];
    return (t) => ({ pitch: size * ease(t, from, from + long), roll: size * 0.3 * ease(t, from, from + long) });
  },
  "talking": (roll) => {
    const [hz, open, bob, beat] = [2 + roll() * 3, 0.6 + roll() * 1.6, 1 + roll() * 2.5, 0.8 + roll() * 1.2];
    return (t) => ({ jaw: (open * (1 - Math.cos((TURN * hz * t) / 1000))) / 2, pitch: bob * Math.sin((TURN * beat * t) / 1000), yaw: bob * Math.sin((TURN * beat * 0.7 * t) / 1000) });
  },
  "head shake": (roll) => {
    const [from, hz, size, dip] = [300 + roll() * 600, 1 + roll() * 1.2, 10 + roll() * 20, (roll() - 0.5) * 0.5];
    const beats = 2 + roll() * 2;
    return (t) => {
      const at = ((t - from) * hz) / 1000;
      const swing = at > 0 && at < beats ? size * Math.sin(TURN * at) : 0;
      return { yaw: swing, pitch: Math.abs(swing) * dip };
    };
  },
  "head shake that dips and turns": (roll) => {
    const [from, hz, size, dip] = [300 + roll() * 600, 1 + roll() * 1.2, 20 + roll() * 15, 0.5 + roll() * 0.3];
    return (t) => {
      const at = ((t - from) * hz) / 1000;
      const swing = at > 0 && at < 3 ? size * Math.sin(TURN * at) : 0;
      return { yaw: swing, pitch: Math.abs(swing) * dip };
    };
  },
  "raised brows": (roll) => {
    const [from, long, bob] = [300 + roll() * 700, 1200 + roll() * 1500, roll() * 4];
    return (t) => {
      const up = ease(t, from, from + 200) - ease(t, from + long, from + long + 200);
      return { lift: 0.8 * up, pitch: -bob * up };
    };
  },
  "phone moving in the hand": (roll) => {
    const parts = [0.3, 0.9, 1.7].map((hz) => ({ hz: hz * (0.7 + roll() * 0.6), size: (1.5 + roll() * 2) / (0.6 + hz), side: roll() * TURN, up: roll() * TURN }));
    return (t) => ({
      pitch: parts.reduce((sum, part) => sum + part.size * Math.sin((TURN * part.hz * t) / 1000 + part.up), 0),
      yaw: parts.reduce((sum, part) => sum + part.size * Math.sin((TURN * part.hz * t) / 1000 + part.side), 0),
      roll: parts.reduce((sum, part) => sum + part.size * 0.5 * Math.sin((TURN * part.hz * t) / 1000 + part.side + 1), 0),
    });
  },
};

/** One person, one line. The phone stands above and beside the screen, so the resting head is turned and tipped in its picture. @param {string} name @param {number} seed @param {number} fps @param {"head" | "brows"} reads */
export function line(name, seed, fps, reads = "head") {
  const roll = dice(seed);
  const normal = () => Math.sqrt(-2 * Math.log(roll() + 1e-9)) * Math.cos(TURN * roll());
  const rest = { yaw: 5 + roll() * 20, pitch: roll() * 20 - 5, roll: roll() * 8 - 4 };
  const scale = 9 + roll() * 6;
  const near = 45 + roll() * 35;
  const drift = (roll() - 0.5) * 8;
  /** SmartSpectra sends whole pixels, and each point trembles by about one. @param {Pose} pose */
  const points = (pose) =>
    face({ yaw: rest.yaw + (pose.yaw ?? 0), pitch: rest.pitch + (pose.pitch ?? 0), roll: rest.roll + (pose.roll ?? 0), jaw: pose.jaw, lift: pose.lift, scale, near }).map(({ x, y }) => ({
      x: Math.round(x + normal() * 0.8),
      y: Math.round(y + normal() * 0.8),
    }));
  const engine = createFaceEngine({ cups: true });
  const step = 1000 / fps;
  const later = () => step * (0.6 + roll() * 0.8);
  for (let t = 0; t < CUPS_CALIBRATION_MS + 200; t += later()) {
    const cue = calibrationCue(Math.min(t, CUPS_CALIBRATION_MS), CUPS_CALIBRATION_MS);
    if (cue) engine.calibrate({ tMs: t, points: points(cue.phase === "up" && t % 2500 > 400 ? { lift: 0.9 } : {}) }, cue.phase);
  }
  if (!engine.finishCalibration().ok) return "refused";
  const move = MOVES[name](roll);
  engine.reset();
  const events = [];
  let frames = 0;
  for (let t = 0; t < SIGN_MS; t += later()) {
    const pose = move(t);
    const out = engine.push({ tMs: 60_000 + t, points: points({ ...pose, pitch: (pose.pitch ?? 0) + drift }) });
    if (out.state !== "unknown") frames += 1;
    for (const event of out.events) events.push({ ...event, startMs: event.startMs - 60_000, endMs: event.endMs == null ? null : event.endMs - 60_000 });
  }
  return faceSaid({ reads, events, frames, lineMs: SIGN_MS }) ?? "unseen";
}

/** @param {string} name @param {number} people @param {number} fps @param {"head" | "brows"} [reads] @returns {Record<string, number>} percent of each answer */
export function rates(name, people, fps, reads) {
  /** @type {Record<string, number>} */
  const seen = {};
  for (let at = 0; at < people; at += 1) {
    const said = line(name, at * 31 + 7, fps, reads);
    seen[said] = (seen[said] ?? 0) + 100 / people;
  }
  return Object.fromEntries(Object.entries(seen).map(([key, value]) => [key, Math.round(value * 10) / 10]));
}

if (process.argv[1]?.endsWith("nod-sim.mjs")) {
  const [people = 500, ...speeds] = process.argv.slice(2).map(Number);
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : /./;
  for (const fps of speeds.length ? speeds : [30, 24]) for (const name of Object.keys(MOVES).filter((item) => only.test(item))) console.log(`${fps} a second, ${name}: ${JSON.stringify(rates(name, people, fps))}`);
}
