// @ts-check
/**
 * Shape one practice signal for a small line chart.
 * No grade and no percent. The meter is already 0 to 1.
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
 * @param {{
 *   signal?: unknown,
 *   samples?: unknown,
 *   threshold?: unknown,
 *   marks?: { startMs?: unknown, dropMs?: unknown, endMs?: unknown } | null,
 *   signMs?: unknown,
 * }} [input]
 */
export function shapeSignalChart(input = {}) {
  const signal = isSignal(input.signal) ? input.signal : "up";
  const signMs =
    typeof input.signMs === "number" && input.signMs > 0 ? input.signMs : SIGN_MS;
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
  const label = LABELS[signal];
  const series =
    points.length === 0
      ? "No samples."
      : points.map((point) => `${point.value.toFixed(2)} at ${(point.tMs / 1000).toFixed(1)} s`).join(", ");
  const text = `${label}. Threshold ${threshold.toFixed(2)}. ${series} Start ${seconds(marks.startMs)}, drop ${seconds(marks.dropMs)}, end ${seconds(marks.endMs)}.`;
  return { signal, label, threshold, signMs, points, marks, text };
}
