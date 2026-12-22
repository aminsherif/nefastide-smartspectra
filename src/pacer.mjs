// @ts-check
/**
 * Breath period and guided-tide math.
 * Peak times are the trace timestamps themselves, so a constant
 * pipeline delay cancels out of the peak-to-peak interval.
 */

/** Calm guide the tide eases toward: six breaths a minute. */
export const TARGET_BREATHS_PER_MIN = 6;

/** @type {number} */
export const TARGET_PERIOD_MS = 60_000 / TARGET_BREATHS_PER_MIN;

/** Chosen starting guide when the person skips rhythm marking. Not a camera reading. */
export const GENTLE_START_PERIOD_MS = 5_000;

const MIN_INTERVAL_MS = 1_500;
const MAX_INTERVAL_MS = 20_000;

/** How many agreeing breath intervals are required before the tide locks. */
export const MIN_LOCK_INTERVALS = 3;

/** Recent intervals farther apart than this (relative to the median) do not lock. */
const LOCK_SPREAD = 0.12;

/** Trace history kept for a live or scripted tide. Not a guessed period. */
export const TRACE_WINDOW_MS = 45_000;

/**
 * The chest trace has had time to show several breaths.
 * A stable breathing rate may be used only after this, and only if the trace still has not settled.
 */
export const TRACE_SETTLE_WAIT_MS = 20_000;

/**
 * @typedef {{ t: number, value: number }} Sample
 */

/**
 * @typedef {{ value?: unknown, timestamp?: unknown, timestampUs?: unknown, t?: unknown }} TracePoint
 */

/**
 * @param {unknown} trace
 * @param {number} timestampUs event time in microseconds
 * @returns {Sample[]}
 */
export function samplesFromTrace(trace, timestampUs) {
  const eventMs = Number(timestampUs) / 1000;
  if (Array.isArray(trace)) {
    /** @type {Sample[]} */
    const out = [];
    for (let i = 0; i < trace.length; i += 1) {
      const point = /** @type {TracePoint | number | null | undefined} */ (trace[i]);
      const value = Number(point && typeof point === "object" ? point.value : point);
      if (!Number.isFinite(value)) continue;
      const raw =
        point && typeof point === "object"
          ? Number(point.timestamp ?? point.timestampUs ?? point.t)
          : NaN;
      if (!Number.isFinite(raw)) continue;
      out.push({ t: raw / 1000, value });
    }
    return out;
  }
  if (trace && typeof trace === "object") {
    const single = /** @type {TracePoint} */ (trace);
    if (Number.isFinite(Number(single.value))) {
      return [{ t: Number.isFinite(eventMs) ? eventMs : 0, value: Number(single.value) }];
    }
  }
  return [];
}

/**
 * @param {Sample[]} samples
 * @param {{ minGapMs?: number }} [opts]
 * @returns {number[]} intervals in the same time unit as sample.t
 */
export function peakToPeakIntervals(samples, opts = {}) {
  if (!Array.isArray(samples) || samples.length < 3) return [];
  const minGap = opts.minGapMs ?? MIN_INTERVAL_MS;
  let sum = 0;
  for (const sample of samples) sum += Number(sample.value);
  const mean = sum / samples.length;
  /** @type {Sample[]} */
  const peaks = [];
  for (let i = 1; i < samples.length - 1; i += 1) {
    const point = samples[i];
    if (!point) continue;
    const value = Number(point.value);
    const prev = Number(samples[i - 1]?.value);
    const next = Number(samples[i + 1]?.value);
    if (!(value >= prev && value > next && value > mean)) continue;
    const last = peaks[peaks.length - 1];
    if (!last || point.t - last.t >= minGap) {
      peaks.push(point);
    } else if (value > Number(last.value)) {
      peaks[peaks.length - 1] = point;
    }
  }
  /** @type {number[]} */
  const intervals = [];
  for (let i = 1; i < peaks.length; i += 1) {
    const a = peaks[i - 1];
    const b = peaks[i];
    if (a && b) intervals.push(b.t - a.t);
  }
  return intervals;
}

/**
 * @param {number[]} values
 * @returns {number | null}
 */
export function median(values) {
  const nums = values.filter((n) => Number.isFinite(n)).slice().sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  if (nums.length % 2 === 1) return nums[mid] ?? null;
  const left = nums[mid - 1];
  const right = nums[mid];
  if (left == null || right == null) return null;
  return (left + right) / 2;
}

/**
 * Resting breath period from peak-to-peak intervals.
 * Returns null when there is no usable interval. Never invents a period.
 * @param {number[]} intervals
 * @returns {number | null}
 */
export function restingPeriodMs(intervals) {
  if (!Array.isArray(intervals)) return null;
  const usable = intervals.filter(
    (n) => Number.isFinite(n) && n >= MIN_INTERVAL_MS && n <= MAX_INTERVAL_MS,
  );
  if (usable.length === 0) return null;
  return median(usable);
}

/**
 * Period the live tide may lock onto.
 * One interval is not enough. The latest intervals have to sit close together,
 * otherwise the guide waits instead of jumping.
 * @param {number[]} intervals
 * @returns {number | null}
 */
export function settledBreathPeriod(intervals) {
  if (!Array.isArray(intervals)) return null;
  const usable = intervals.filter(
    (n) => Number.isFinite(n) && n >= MIN_INTERVAL_MS && n <= MAX_INTERVAL_MS,
  );
  if (usable.length < MIN_LOCK_INTERVALS) return null;
  const recent = usable.slice(-MIN_LOCK_INTERVALS);
  const mid = median(recent);
  if (mid == null || mid <= 0) return null;
  const low = Math.min(...recent);
  const high = Math.max(...recent);
  if ((high - low) / mid > LOCK_SPREAD) return null;
  return mid;
}

/**
 * Ease the current guide toward the calm target. One step never jumps the whole way.
 * @param {number} currentMs
 * @param {{ targetMs?: number, ease?: number, minMs?: number, maxMs?: number }} [opts]
 * @returns {number}
 */
export function nextGuidedPeriodMs(currentMs, opts = {}) {
  const target = opts.targetMs ?? TARGET_PERIOD_MS;
  const ease = opts.ease ?? 0.12;
  const minMs = opts.minMs ?? 2_500;
  const maxMs = opts.maxMs ?? 14_000;
  if (!Number.isFinite(currentMs)) return Math.min(maxMs, Math.max(minMs, target));
  const next = currentMs + (target - currentMs) * ease;
  return Math.min(maxMs, Math.max(minMs, next));
}

/** Share of the cycle spent breathing in, before the gentle hold. */
export const DEFAULT_INHALE_RATIO = 0.35;

/** Share of the cycle spent holding, between the in-breath and the out-breath. */
export const DEFAULT_HOLD_RATIO = 0.15;

/**
 * Inhale, a short hold, then a longer out-breath.
 * The default split is 35% in, 15% hold, 50% out.
 * @param {number} elapsedMs
 * @param {number} periodMs
 * @param {number} [holdRatio]
 * @returns {{ phase: "inhale" | "hold" | "exhale", progress: number, cycle: number }}
 */
export function breathPhase(elapsedMs, periodMs, holdRatio = DEFAULT_HOLD_RATIO) {
  const period = Number.isFinite(periodMs) && periodMs > 0 ? periodMs : TARGET_PERIOD_MS;
  const elapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  let hold = Number(holdRatio);
  if (!Number.isFinite(hold)) hold = DEFAULT_HOLD_RATIO;
  hold = Math.min(0.4, Math.max(0, hold));
  let inhale = DEFAULT_INHALE_RATIO;
  if (inhale + hold > 0.85) inhale = Math.max(0.2, 0.85 - hold);
  const cyclePos = elapsed % period;
  const cycle = cyclePos / period;
  const inhaleUntil = period * inhale;
  const holdUntil = period * (inhale + hold);
  if (cyclePos < inhaleUntil) {
    return { phase: "inhale", progress: inhaleUntil === 0 ? 0 : cyclePos / inhaleUntil, cycle };
  }
  if (cyclePos < holdUntil) {
    const span = holdUntil - inhaleUntil;
    return { phase: "hold", progress: span === 0 ? 0 : (cyclePos - inhaleUntil) / span, cycle };
  }
  const exhaleSpan = period - holdUntil;
  return {
    phase: "exhale",
    progress: exhaleSpan === 0 ? 0 : (cyclePos - holdUntil) / exhaleSpan,
    cycle,
  };
}

/**
 * @param {number} periodMs
 * @returns {number | null}
 */
export function breathsPerMin(periodMs) {
  if (!Number.isFinite(periodMs) || periodMs <= 0) return null;
  return 60_000 / periodMs;
}

/**
 * Merge trace samples, one point per timestamp, inside the newest window.
 * Later points with the same timestamp replace earlier ones. Nothing is invented.
 * @param {Sample[]} existing
 * @param {Sample[]} incoming
 * @param {number} [windowMs]
 * @returns {Sample[]}
 */
export function mergeTraceSamples(existing, incoming, windowMs = TRACE_WINDOW_MS) {
  const window = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : TRACE_WINDOW_MS;
  /** @type {Map<number, Sample>} */
  const byTime = new Map();
  const rows = [];
  if (Array.isArray(existing)) rows.push(...existing);
  if (Array.isArray(incoming)) rows.push(...incoming);
  for (const sample of rows) {
    if (!sample) continue;
    const t = Number(sample.t);
    const value = Number(sample.value);
    if (!Number.isFinite(t) || !Number.isFinite(value)) continue;
    byTime.set(t, { t, value });
  }
  const list = [...byTime.values()].sort((a, b) => a.t - b.t);
  if (list.length === 0) return [];
  const latest = list[list.length - 1]?.t ?? 0;
  return list.filter((sample) => sample.t >= latest - window);
}

/**
 * @param {Sample[]} samples
 * @returns {number}
 */
export function traceSpanMs(samples) {
  if (!Array.isArray(samples) || samples.length < 2) return 0;
  const first = Number(samples[0]?.t);
  const last = Number(samples[samples.length - 1]?.t);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first) return 0;
  return last - first;
}

/**
 * Period the tide should follow.
 * A settled chest trace wins. A stable breathing rate is used only after the
 * trace has had time and still cannot settle. Unstable rates stay null.
 * @param {{ tracePeriodMs?: unknown, breathingRate?: unknown, traceSpanMs?: unknown, waitedMs?: unknown, rateStable?: unknown }} input
 * @returns {{ periodMs: number, source: "trace" | "rate" } | null}
 */
export function followBreathPeriod(input) {
  const tracePeriod = Number(input?.tracePeriodMs);
  if (Number.isFinite(tracePeriod) && tracePeriod > 0) {
    return { periodMs: tracePeriod, source: "trace" };
  }
  const waited = Math.max(Number(input?.traceSpanMs) || 0, Number(input?.waitedMs) || 0);
  if (!Number.isFinite(waited) || waited < TRACE_SETTLE_WAIT_MS) return null;
  if (input?.rateStable !== true) return null;
  const rate = Number(input?.breathingRate);
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const periodMs = 60_000 / rate;
  if (periodMs < MIN_INTERVAL_MS || periodMs > MAX_INTERVAL_MS) return null;
  return { periodMs, source: "rate" };
}

/**
 * Camera-free timer eases toward six breaths a minute.
 * Live and scripted tides keep the measured period. They do not drift to that target.
 * @param {number} currentMs
 * @param {unknown} mode
 * @returns {number}
 */
export function periodAfterCycle(currentMs, mode) {
  if (mode === "timer") return nextGuidedPeriodMs(currentMs);
  if (Number.isFinite(currentMs) && currentMs > 0) return currentMs;
  return currentMs;
}

/**
 * Pause must not lock the tide or start its loop.
 * After a lock, a new settled period still updates the tide.
 * @param {{ paused?: unknown, locked?: unknown, periodMs?: unknown, source?: unknown, next?: { periodMs?: unknown, source?: unknown } | null }} input
 * @returns {{ lock: boolean, start: boolean, update: boolean, periodMs: number | null, source: string }}
 */
export function tideFollowAction(input) {
  const idle = { lock: false, start: false, update: false, periodMs: null, source: "" };
  if (input?.paused === true) return idle;
  const next = input?.next;
  const periodMs = Number(next?.periodMs);
  const source = next?.source === "rate" || next?.source === "trace" ? next.source : "";
  if (!next || !source || !Number.isFinite(periodMs) || periodMs <= 0) return idle;
  if (input.locked !== true) {
    return { lock: true, start: true, update: true, periodMs, source };
  }
  const sameSource = input.source === source;
  const samePeriod = Number.isFinite(Number(input.periodMs)) && Math.abs(Number(input.periodMs) - periodMs) <= 0.5;
  if (sameSource && samePeriod) {
    return { lock: false, start: false, update: false, periodMs, source };
  }
  return { lock: false, start: false, update: true, periodMs, source };
}
