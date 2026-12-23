// @ts-check
/**
 * BrowsUp sample file, format browsup-sample-v1.
 *
 * {
 *   format: "browsup-sample-v1",
 *   source: "simulated" | "recorded",
 *   seed?: number,
 *   note: string,
 *   label: "SIMULATED SAMPLE" | "RECORDED SAMPLE",
 *   sections: { id, title, kind, startMs, endMs, signal? }[],
 *   frames: { tMs, points, stable?, reset? }[]
 * }
 *
 * points is a list of [index, x, y] for the landmarks the engine uses.
 * There is no picture and no key. A missing source is treated as simulated.
 */

import { USED_LANDMARKS } from "../camera/brow-test.mjs";
import { profileFrom } from "../face-engine/engine.mjs";

export const SAMPLE_FORMAT = "browsup-sample-v1";
export const MAX_SAMPLE_FRAMES = 25000;
export const MAX_SAMPLE_BYTES = 25 * 1024 * 1024;

export const SAMPLE_NOTE =
  "These are face points and stay on this computer until shared. No video.";

export const FORMAT_NOTE =
  "browsup-sample-v1. source is simulated or recorded. frames hold tMs and [index, x, y] points. No video.";

const KINDS = new Set(["calibration", "mirror", "practice", "practice-lost", "calibration-fail"]);

/**
 * @param {unknown} source
 */
export function sampleLabel(source) {
  return source === "recorded" ? "RECORDED SAMPLE" : "SIMULATED SAMPLE";
}

/**
 * @param {unknown} triples
 * @returns {({ x: number, y: number } | null)[]}
 */
export function pointsFromTriples(triples) {
  /** @type {({ x: number, y: number } | null)[]} */
  const points = Array.from({ length: 478 }, () => null);
  if (!Array.isArray(triples)) return points;
  for (const item of triples) {
    if (!Array.isArray(item) || item.length < 3) continue;
    const index = item[0];
    const x = item[1];
    const y = item[2];
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= points.length) {
      continue;
    }
    if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) {
      continue;
    }
    points[index] = { x, y };
  }
  return points;
}

/**
 * @param {number} tMs
 * @param {unknown} points
 */
export function compactFrame(tMs, points) {
  /** @type {number[][]} */
  const triples = [];
  if (Array.isArray(points)) {
    for (const index of USED_LANDMARKS) {
      const point = points[index];
      if (!point || typeof point !== "object") continue;
      const x = /** @type {{ x?: unknown }} */ (point).x;
      const y = /** @type {{ y?: unknown }} */ (point).y;
      if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) {
        continue;
      }
      triples.push([index, Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
    }
  }
  return { tMs, points: triples, stable: triples.length > 0, reset: false };
}

/**
 * A calibration profile is a plain object. Anything else is dropped.
 * @param {unknown} value
 */
function plainProfile(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {unknown} frame
 * @returns {number | null}
 */
function finiteTime(frame) {
  if (!frame || typeof frame !== "object") return null;
  const tMs = /** @type {{ tMs?: unknown }} */ (frame).tMs;
  return typeof tMs === "number" && Number.isFinite(tMs) ? tMs : null;
}

/**
 * Move a clip whose first frame is not 0 back to 0.
 * A multi-section sample that already starts at 0 is left alone.
 * One camera-test section that spans the raw clock is shortened to the shifted clip.
 * An offset clip whose first section starts after 0 is shifted with the frames.
 * @param {unknown[]} frames
 * @param {unknown[]} sections
 */
function normalizeTimeline(frames, sections) {
  const first = finiteTime(frames[0]);
  if (first == null || !(first > 0)) return { frames, sections };
  const firstSection = /** @type {Record<string, unknown>} */ (sections[0]);
  const start0 = firstSection?.startMs;
  if (sections.length > 1 && start0 === 0) return { frames, sections };

  let lastRaw = first;
  let lastShifted = 0;
  const shiftedFrames = frames.map((frame) => {
    const record = /** @type {Record<string, unknown>} */ (frame);
    const raw = finiteTime(frame);
    const tMs = raw == null ? first : raw;
    if (tMs > lastRaw) lastRaw = tMs;
    const next = tMs - first;
    if (next > lastShifted) lastShifted = next;
    return { ...record, tMs: next };
  });
  const shiftedSections = sections.map((section) => ({
    .../** @type {Record<string, unknown>} */ (section),
  }));
  const only = shiftedSections.length === 1 ? shiftedSections[0] : null;
  const onlyEnd = only && typeof only.endMs === "number" ? only.endMs : null;
  if (only && only.startMs === 0 && onlyEnd != null && onlyEnd >= lastRaw) {
    only.endMs = Math.max(100, lastShifted);
  } else if (typeof start0 === "number" && start0 > 0 && start0 <= first) {
    for (const section of shiftedSections) {
      if (typeof section.startMs === "number") section.startMs -= first;
      if (typeof section.endMs === "number") section.endMs -= first;
    }
  }
  return { frames: shiftedFrames, sections: shiftedSections };
}

/**
 * What the one-line summary should say about calibration.
 * @param {unknown} sample
 */
export function profileSummary(sample) {
  if (!sample || typeof sample !== "object" || Array.isArray(sample)) {
    return "calibrates during playback";
  }
  const record = /** @type {Record<string, unknown>} */ (sample);
  if (record.source !== "recorded") return "calibrates during playback";
  if (record.profileStatus === "incomplete") return "incomplete calibration profile ignored";
  if (record.profileStatus === "included" || plainProfile(record.profile)) {
    return "calibration profile included";
  }
  return "no calibration profile";
}

/**
 * @param {unknown} input
 * @returns {{ ok: true, sample: Record<string, unknown> } | { ok: false, reason: string }}
 */
export function loadSample(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, reason: "The sample file is not an object." };
  }
  const record = /** @type {Record<string, unknown>} */ (input);
  if (record.format !== SAMPLE_FORMAT) return { ok: false, reason: "The sample format is not browsup-sample-v1." };
  if ("image" in record || "video" in record || "jpeg" in record || "apiKey" in record) {
    return { ok: false, reason: "The sample must not carry a picture or a key." };
  }
  if (!Array.isArray(record.frames) || record.frames.length === 0) {
    return { ok: false, reason: "The sample has no frames." };
  }
  if (record.frames.length > MAX_SAMPLE_FRAMES) {
    return { ok: false, reason: "The sample has too many frames (max 25,000)." };
  }
  if (!Array.isArray(record.sections) || record.sections.length === 0) {
    return { ok: false, reason: "The sample has no sections." };
  }
  /** @type {number} */
  let last = -Infinity;
  for (const frame of record.frames) {
    if (!frame || typeof frame !== "object") return { ok: false, reason: "A frame is missing." };
    const tMs = /** @type {{ tMs?: unknown }} */ (frame).tMs;
    if (typeof tMs !== "number" || !Number.isFinite(tMs)) return { ok: false, reason: "A frame has no time." };
    if (tMs < last) return { ok: false, reason: "Frame times go backwards." };
    last = tMs;
    const points = /** @type {{ points?: unknown }} */ (frame).points;
    if (points != null && !Array.isArray(points)) return { ok: false, reason: "Frame points are not a list." };
  }
  for (const section of record.sections) {
    if (!section || typeof section !== "object") return { ok: false, reason: "A section is missing." };
    const item = /** @type {Record<string, unknown>} */ (section);
    if (typeof item.id !== "string" || typeof item.title !== "string") {
      return { ok: false, reason: "A section needs an id and a title." };
    }
    if (typeof item.kind !== "string" || !KINDS.has(item.kind)) {
      return { ok: false, reason: "A section kind is not recognised." };
    }
    if (
      typeof item.startMs !== "number" ||
      typeof item.endMs !== "number" ||
      !(item.endMs > item.startMs)
    ) {
      return { ok: false, reason: "A section has a bad time range." };
    }
  }
  const source = record.source === "recorded" ? "recorded" : "simulated";
  const timeline = normalizeTimeline(record.frames, record.sections);
  /** @type {Record<string, unknown>} */
  const sample = {
    ...record,
    source,
    label: sampleLabel(record.source),
    frames: timeline.frames,
    sections: timeline.sections,
  };
  if ("profile" in record && record.profile != null && profileFrom(record.profile)) {
    sample.profile = record.profile;
    sample.profileStatus = "included";
  } else if (plainProfile(record.profile)) {
    delete sample.profile;
    sample.profileStatus = "incomplete";
  } else {
    delete sample.profile;
    sample.profileStatus = "missing";
  }
  return { ok: true, sample };
}

/**
 * Keep only the documented fields. The label follows source.
 * @param {unknown} input
 */
export function toSavedSample(input) {
  const loaded = loadSample(input);
  const source =
    input && typeof input === "object" && /** @type {{ source?: unknown }} */ (input).source === "recorded"
      ? "recorded"
      : "simulated";
  if (!loaded.ok) {
    return {
      format: SAMPLE_FORMAT,
      source,
      label: sampleLabel(source),
      note: SAMPLE_NOTE,
      formatNote: FORMAT_NOTE,
      sections: [],
      frames: [],
    };
  }
  const sample = loaded.sample;
  const saved = {
    format: SAMPLE_FORMAT,
    source: sample.source,
    label: sample.label,
    seed: typeof sample.seed === "number" ? sample.seed : undefined,
    note: typeof sample.note === "string" && sample.note.trim() ? sample.note : SAMPLE_NOTE,
    formatNote: FORMAT_NOTE,
    sections: sample.sections,
    frames: sample.frames,
    ...(plainProfile(sample.profile) ? { profile: sample.profile } : {}),
  };
  return saved;
}

/**
 * One recorded mirror clip. Empty frames are refused. Pictures and keys are not copied.
 * @param {{ frames?: unknown, profile?: unknown, title?: unknown }} [input]
 */
export function buildRecordedSample(input = {}) {
  const frames = Array.isArray(input.frames) ? input.frames : [];
  if (frames.length === 0) {
    return toSavedSample({
      format: SAMPLE_FORMAT,
      source: "recorded",
      frames: [],
      sections: [],
    });
  }
  const first = finiteTime(frames[0]) ?? 0;
  let lastShifted = 0;
  const shifted = frames.map((frame) => {
    /** @type {Record<string, unknown>} */
    const record =
      frame && typeof frame === "object"
        ? { .../** @type {Record<string, unknown>} */ (frame) }
        : { points: [] };
    const tMs = finiteTime(frame);
    const next = tMs == null ? 0 : tMs - first;
    if (next > lastShifted) lastShifted = next;
    record.tMs = next;
    return record;
  });
  const title = typeof input.title === "string" && input.title.trim() ? input.title.trim() : "Recorded mirror clip";
  /** @type {Record<string, unknown>} */
  const body = {
    format: SAMPLE_FORMAT,
    source: "recorded",
    note: SAMPLE_NOTE,
    sections: [
      {
        id: "recorded-mirror",
        title,
        kind: "mirror",
        startMs: 0,
        endMs: Math.max(100, lastShifted),
      },
    ],
    frames: shifted,
  };
  if (plainProfile(input.profile)) body.profile = input.profile;
  return toSavedSample(body);
}

/**
 * Judge mode never opens a camera, reads a key, or uses the network.
 */
export function judgeAccess() {
  return { camera: false, apiKey: false, network: false, consentRequired: false };
}
