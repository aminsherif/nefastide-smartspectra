// @ts-check
/**
 * Do the face points make sense as a face? Kindib picks points by number, and
 * the numbers follow MediaPipe's face mesh. If SmartSpectra counts them another
 * way, the readings mean nothing, and the game would only seem not to work.
 * This looks at where the 15 points are, in plain words, and never at how far
 * they move. It changes no reading and no pass mark.
 */
import { USED_LANDMARKS } from "../face-engine/geometry.mjs";

/** The number of points the SDK documents for one face. */
export const EXPECTED_POINTS = 478;

/** Frames before anything is said. About a second of readings. */
const MIN_FRAMES = 30;

/** This share of the frames has to agree. A turned head or a blink does not decide. */
const AGREE = 0.8;

/** @typedef {"missing" | "swapped" | "brows" | "sides" | "nose" | "edge" | "outside"} PointFault */
/** @typedef {"unsure" | "ok" | "wrong"} PointVerdict */
/** @typedef {{ x: number, y: number }} Point */

/** What is said about each fault, in the order it is said. @type {readonly { id: PointFault, text: string }[]} */
const FAULTS = Object.freeze([
  { id: "missing", text: "Some of the points Kindib needs are not there." },
  { id: "swapped", text: "Left and right are swapped." },
  { id: "brows", text: "The brow points are not above the eyes." },
  { id: "sides", text: "The left and right points are mixed up." },
  { id: "nose", text: "The nose point is not between the eyes and the chin." },
  { id: "edge", text: "The points for the edge of the face are not around it." },
  { id: "outside", text: "The points are outside the camera picture." },
]);

/** @param {unknown} points @returns {Map<number, Point> | null} */
function usedPoints(points) {
  if (!Array.isArray(points)) return null;
  const found = new Map();
  for (const index of USED_LANDMARKS) {
    const point = points[index];
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
    found.set(index, point);
  }
  return found;
}

/** A head leans this far at most. A steeper eye line comes from wrong numbers and is left as it is. */
const MAX_LEAN = Math.PI / 5;

/**
 * Turns the points until the eyes are level. On a head that leans to one side
 * the forehead can be lower in the picture than the higher brow.
 * @param {Map<number, Point>} used
 * @returns {Map<number, Point>}
 */
function levelEyes(used) {
  const a = /** @type {Point} */ (used.get(33));
  const b = /** @type {Point} */ (used.get(263));
  const wide = Math.hypot(b.x - a.x, b.y - a.y);
  // The outer corners in either order: a mirrored picture leans the same way.
  const lean = Math.atan((b.y - a.y) / (b.x - a.x));
  if (!(wide > 0) || !(Math.abs(lean) <= MAX_LEAN)) return used;
  const cos = Math.cos(-lean);
  const sin = Math.sin(-lean);
  return new Map([...used].map(([index, { x, y }]) => [index, { x: x * cos - y * sin, y: x * sin + y * cos }]));
}

/** @param {number[]} values */
function rising(values) {
  return values.every((value, at) => at === 0 || value > values[at - 1]);
}

/**
 * @param {Map<number, Point>} used
 * @param {number} way 1, or -1 to read the picture as if it were mirrored
 */
function sideFaults(used, way) {
  const at = (/** @type {number} */ index) => /** @type {Point} */ (used.get(index));
  const x = (/** @type {number} */ index) => at(index).x * way;
  const y = (/** @type {number} */ index) => at(index).y;
  const wide = (/** @type {number} */ a, /** @type {number} */ b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y);
  /** @type {PointFault[]} */
  const faults = [];
  // Above the lid, and near it. A raised brow is about 1.3 eye widths away.
  const near = wide(105, 159) < wide(33, 133) * 2.5 && wide(334, 386) < wide(362, 263) * 2.5;
  if (!(y(105) < y(159) && y(334) < y(386) && y(55) < y(133) && y(285) < y(362) && near)) faults.push("brows");
  // In a picture that is not mirrored, low numbers are on the left.
  const eyes = rising([x(33), x(159), x(133), x(362), x(386), x(263)]);
  const brows = rising([x(105), x(55), x(285), x(334)]);
  if (!(eyes && brows)) faults.push("sides");
  const eyeLine = Math.max(y(33), y(133), y(362), y(263));
  if (!(x(1) > x(33) && x(1) < x(263) && y(1) > eyeLine && y(1) < y(152))) faults.push("nose");
  const round = y(10) < Math.min(y(105), y(334)) && y(152) > eyeLine && x(234) < x(133) && x(454) > x(362) && x(234) < x(454);
  if (!round) faults.push("edge");
  return faults;
}

/**
 * What is wrong with one frame. Nothing means the points could be a face.
 * @param {unknown} points in camera pixels, not mirrored
 * @param {{ width: number, height: number }} frame
 * @returns {PointFault[]}
 */
export function pointFaults(points, frame) {
  const used = usedPoints(points);
  if (!used) return ["missing"];
  const level = levelEyes(used);
  let faults = sideFaults(level, 1);
  if (faults.length > 0 && sideFaults(level, -1).length === 0) faults = ["swapped"];
  const { width, height } = frame;
  const inside = [...used.values()].filter((point) => point.x >= 0 && point.y >= 0 && point.x <= width && point.y <= height);
  if (inside.length < used.size / 2) faults.push("outside");
  return faults;
}

/**
 * Watches the frames of one camera start. The numbering cannot change while the
 * camera runs, so one good second settles it, and a head that turns later says
 * nothing about the numbers. A wrong verdict goes away when a good second comes.
 */
export function createPointCheck() {
  /** @type {PointFault[][]} */
  let recent = [];
  let settled = false;
  let frames = 0;
  let count = 0;
  let units = "";
  let size = { width: 0, height: 0 };
  /** @type {{ left: number, top: number, right: number, bottom: number } | null} */
  let box = null;

  /** @returns {{ verdict: PointVerdict, faults: PointFault[] }} */
  function now() {
    if (settled) return { verdict: "ok", faults: [] };
    if (recent.length < MIN_FRAMES) return { verdict: "unsure", faults: [] };
    const need = recent.length * AGREE;
    const faults = FAULTS.map((fault) => fault.id).filter((id) => recent.filter((list) => list.includes(id)).length >= need);
    return { verdict: faults.length > 0 ? "wrong" : "unsure", faults };
  }

  return {
    /**
     * @param {{ points?: unknown, width?: number, height?: number, units?: string }} frame a frame with a face in it
     */
    add(frame) {
      const list = Array.isArray(frame.points) ? frame.points : [];
      size = { width: frame.width || 640, height: frame.height || 480 };
      count = list.length;
      units = frame.units ?? "";
      frames += 1;
      const real = list.filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y));
      if (real.length > 0) {
        const xs = real.map((point) => point.x / size.width);
        const ys = real.map((point) => point.y / size.height);
        box = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
      }
      if (settled) return now();
      recent.push(pointFaults(list, size));
      if (recent.length > MIN_FRAMES) recent.shift();
      const good = recent.filter((faults) => faults.length === 0).length;
      if (recent.length === MIN_FRAMES && good >= MIN_FRAMES * AGREE) settled = true;
      return now();
    },
    now,
    /** For the saved file. Numbers about the points, never the points. */
    report() {
      return { ...now(), frames, count, expected: EXPECTED_POINTS, units, box };
    },
  };
}

export const POINTS_TITLE = "The face points do not fit a face.";

/** @param {{ verdict: string, faults: readonly string[] }} found */
export function pointFaultText(found) {
  if (found.verdict !== "wrong") return "";
  const said = FAULTS.filter((fault) => found.faults.includes(fault.id)).map((fault) => fault.text);
  // More than two is another order altogether. The file still lists every one.
  if (said.length > 2) return `${POINTS_TITLE} The brows, eyes, nose, and edge are in the wrong places.`;
  return `${POINTS_TITLE} ${said.join(" ")}`;
}

/** Why, and what to do. The first sentence is the only thing a person can change. */
export const POINTS_WHY =
  "Look straight at the camera. If this stays, the point numbers in Kindib are wrong. It is not your face or your light.";

/**
 * The row under the 15 second check.
 * @param {{ verdict: PointVerdict }} found
 * @param {"idle" | "live" | "done"} step
 * @returns {{ id: string, label: string, state: "not-tested" | "live" | "ok" | "fix", word: string }}
 */
export function pointRow(found, step) {
  const row = { id: "points", label: "Face points" };
  if (step !== "idle" && found.verdict === "ok") return { ...row, state: "ok", word: "Fit a face" };
  if (step !== "idle" && found.verdict === "wrong") return { ...row, state: "fix", word: "Do not fit a face" };
  return step === "live" ? { ...row, state: "live", word: "Waiting" } : { ...row, state: "not-tested", word: "Not tested" };
}

/** @param {unknown} value */
function finite(value) {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 1000) / 1000 : null;
}

/**
 * The part of a report that may go into a file. The screen and the desktop side
 * both call this, so it also takes what it returned.
 * @param {unknown} value
 */
export function savedPointCheck(value) {
  if (!value || typeof value !== "object") return null;
  const src = /** @type {Record<string, any>} */ (value);
  const ids = (Array.isArray(src.faults) ? src.faults : []).map((fault) => fault?.id ?? fault);
  const faults = FAULTS.filter((fault) => ids.includes(fault.id));
  const box = src.box ?? src.faceBox;
  return {
    verdict: ["ok", "wrong"].includes(src.verdict) ? src.verdict : "unsure",
    faults: faults.map((fault) => ({ id: fault.id, text: fault.text })),
    frames: finite(src.frames),
    pointsReceived: finite(src.count ?? src.pointsReceived),
    pointsExpected: EXPECTED_POINTS,
    units: ["pixels", "shares"].includes(src.units) ? src.units : "",
    faceBox: box ? { left: finite(box.left), top: finite(box.top), right: finite(box.right), bottom: finite(box.bottom) } : null,
  };
}

/** @typedef {"neutral" | "raise" | "lower"} MapFace */
const MAP_FACES = /** @type {const} */ (["neutral", "raise", "lower"]);

/** Frames kept for each face. The median of these is the map. */
const MAP_FRAMES = 45;

/** Three seconds of each face are enough, spread over the holds. */
const MAP_EVERY = 8;

/**
 * Every point SmartSpectra sent, for a neutral, a raised, and a frowning face.
 * With all of them the right numbers can be found from the file alone: the
 * brows are where the points move. It stays in memory unless the person asks
 * for it in the saved file.
 */
export function createPointMap() {
  /** @type {Record<MapFace, (Point | null)[][]>} */
  const kept = { neutral: [], raise: [], lower: [] };
  const seen = { neutral: 0, raise: 0, lower: 0 };
  /** @type {{ width: number, height: number }} */
  let size = { width: 0, height: 0 };
  return {
    /** @param {MapFace} face @param {unknown} points @param {{ width: number, height: number }} frame */
    add(face, points, frame) {
      if (!Array.isArray(points) || points.length === 0) return;
      size = frame;
      seen[face] += 1;
      if (kept[face].length > 0 && seen[face] % MAP_EVERY !== 0) return;
      kept[face].push(points.slice(0, 1000));
      if (kept[face].length > MAP_FRAMES) kept[face].shift();
    },
    read() {
      const total = MAP_FACES.reduce((sum, face) => sum + kept[face].length, 0);
      if (total === 0) return null;
      return {
        width: size.width,
        height: size.height,
        faces: Object.fromEntries(MAP_FACES.map((face) => [face, { frames: kept[face].length, points: middlePoints(kept[face]) }])),
      };
    },
  };
}

/** @param {(Point | null)[][]} frames @returns {(number[] | null)[]} */
function middlePoints(frames) {
  const count = Math.max(0, ...frames.map((points) => points.length));
  return Array.from({ length: count }, (_, index) => {
    const own = frames.map((points) => points[index]).filter((point) => point != null && Number.isFinite(point.x) && Number.isFinite(point.y));
    if (own.length === 0) return null;
    const middle = (/** @type {"x" | "y"} */ axis) => {
      const sorted = own.map((point) => /** @type {Point} */ (point)[axis]).sort((a, b) => a - b);
      return Math.round(sorted[Math.floor(sorted.length / 2)] * 10) / 10;
    };
    return [middle("x"), middle("y")];
  });
}

const MAP_NOTE =
  "You ticked the box for this. It is the middle position of every face point for three faces, as [x, y] in camera pixels, in the order SmartSpectra sent them. It is a dot outline of your face, not a picture. Share it with care.";

/** The map as it may go into a file. @param {unknown} value */
export function savedPointMap(value) {
  if (!value || typeof value !== "object") return null;
  const src = /** @type {Record<string, any>} */ (value);
  /** @param {any} face */
  const part = (face) => ({
    frames: finite(face?.frames),
    points: (Array.isArray(face?.points) ? face.points : [])
      .slice(0, 1000)
      .map((/** @type {unknown} */ point) => (Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) ? [point[0], point[1]] : null)),
  });
  return {
    note: MAP_NOTE,
    width: finite(src.width),
    height: finite(src.height),
    neutral: part(src.faces?.neutral),
    raise: part(src.faces?.raise),
    lower: part(src.faces?.lower),
  };
}
