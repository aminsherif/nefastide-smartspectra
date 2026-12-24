// @ts-check
/**
 * Shape one practice signal for a line chart.
 * The text is one plain sentence about the mark. It never lists the raw samples.
 * No grade and no percent.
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
 * @returns {string}
 */
function seconds(value) {
  return value == null ? "" : `${(value / 1000).toFixed(1)} s`;
}

/**
 * @param {string} label
 * @param {boolean} alreadyOn
 * @param {boolean} returned
 * @param {{ startMs: number | null, dropMs: number | null, endMs: number | null }} marks
 */
function describe(label, alreadyOn, returned, marks) {
  const start = seconds(marks.startMs);
  const drop = seconds(marks.dropMs);
  const end = seconds(marks.endMs);
  if (returned && start) {
    return `${label}. Crossed your mark at ${start}, dipped, then came back and stayed on.`;
  }
  if (start && !drop && !end) {
    return `${label}. Crossed your mark at ${start} and stayed above it through the end.`;
  }
  if (start && drop && end) {
    return `${label}. Crossed your mark at ${start}, dropped back below at ${drop}, and ended at ${end}.`;
  }
  if (start && drop) {
    return `${label}. Crossed your mark at ${start} and dropped back below at ${drop}.`;
  }
  if (alreadyOn && drop && end) {
    return `${label}. Already on at the start. It dropped back below at ${drop} and ended at ${end}.`;
  }
  if (alreadyOn && drop) {
    return `${label}. Already on at the start and dropped back below at ${drop}.`;
  }
  if (alreadyOn) {
    return `${label}. Already on at the start and stayed above your mark through the end.`;
  }
  return `${label}. It did not cross your mark.`;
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
  const returned = input.returned === true && marks.endMs == null;
  const label = LABELS[signal];
  const text = describe(label, alreadyOn, returned, marks);
  return {
    signal,
    label,
    threshold,
    signMs,
    points,
    marks,
    alreadyOn,
    returned,
    text,
  };
}
