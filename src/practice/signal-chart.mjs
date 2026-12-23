// @ts-check
/**
 * Shape one practice signal for a line chart.
 * The text is one line: signal, when it crossed, when it dropped, when it ended.
 * It never lists the raw samples. No grade and no percent.
 */

import { SIGN_MS } from "./round.mjs";

/** @typedef {"up" | "lowered" | "shake" | "nod"} ChartSignal */

const LABELS = {
  up: "Brows up",
  lowered: "Brows lowered",
  shake: "Head shake",
  nod: "Nod",
};

/**
 * @param {unknown} value
 * @returns {value is ChartSignal}
 */
function isSignal(value) {
  return value === "up" || value === "lowered" || value === "shake" || value === "nod";
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function numOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * @param {number | null} value
 */
function seconds(value) {
  return value == null ? "none" : `${(value / 1000).toFixed(1)} s`;
}

/**
 * First time the line falls below the threshold after it has been on.
 * @param {{ tMs: number, value: number }[]} points
 * @param {number} threshold
 */
function firstDrop(points, threshold) {
  let above = false;
  for (const point of points) {
    if (point.value >= threshold) above = true;
    else if (above) return point.tMs;
  }
  return null;
}

/**
 * @param {{
 *   signal?: unknown,
 *   samples?: unknown,
 *   threshold?: unknown,
 *   marks?: { startMs?: unknown, dropMs?: unknown, endMs?: unknown } | null,
 *   signMs?: unknown,
 *   returned?: unknown,
 * }} [input]
 */
export function shapeSignalChart(input = {}) {
  const signal = isSignal(input.signal) ? input.signal : "up";
  const signMs = typeof input.signMs === "number" && input.signMs > 0 ? input.signMs : SIGN_MS;
  const threshold =
    typeof input.threshold === "number" && Number.isFinite(input.threshold)
      ? Math.max(0, Math.min(1, input.threshold))
      : 0;
  /** @type {{ tMs: number, value: number }[]} */
  const points = [];
  if (Array.isArray(input.samples)) {
    for (const sample of input.samples) {
      if (!sample || typeof sample !== "object") continue;
      const record = /** @type {Record<string, unknown>} */ (sample);
      const tMs = numOrNull(record.tMs);
      const value = numOrNull(record[signal]);
      if (tMs == null || value == null || tMs < 0 || tMs > signMs) continue;
      points.push({ tMs, value: Math.max(0, Math.min(1, value)) });
    }
  }
  const marks = {
    startMs: numOrNull(input.marks?.startMs),
    dropMs: numOrNull(input.marks?.dropMs),
    endMs: numOrNull(input.marks?.endMs),
  };
  const alreadyOn =
    (points.length > 0 && points[0].value >= threshold) || marks.startMs === 0;
  const dipped = firstDrop(points, threshold);
  const dropMs = dipped != null ? dipped : marks.dropMs;
  const returned = input.returned === true && marks.endMs == null;
  const label = LABELS[signal];
  const startClause = alreadyOn ? "Already on at the start" : `Threshold crossed at ${seconds(marks.startMs)}`;
  const tail = returned
    ? `dropped at ${seconds(dropMs)}, then came back, ended at none.`
    : `dropped at ${seconds(dropMs)}, ended at ${seconds(marks.endMs)}.`;
  const text = `${label}. ${startClause}, ${tail}`;
  return {
    signal,
    label,
    threshold,
    signMs,
    points,
    marks: { startMs: marks.startMs, dropMs, endMs: marks.endMs },
    alreadyOn,
    returned,
    text,
  };
}
