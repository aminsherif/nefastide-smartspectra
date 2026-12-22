// @ts-check
/**
 * Decide when a live frame is steady enough to move the tide.
 * Missing, unstable, or low-confidence values are dropped. Nothing is invented.
 */

export const CALIBRATION_MS = 30_000;

/** @type {Readonly<{ pulse: number, breathingRate: number, hrv: number }>} */
export const CONFIDENCE = {
  pulse: 40,
  breathingRate: 45,
  hrv: 50,
};

/** Metrics that make SDK start fail with CONFIGURATION_FAILED. Never request these. */
export const REJECTED_METRICS = [
  "BREATHING_AMPLITUDE",
  "APNEA",
  "RESPIRATORY_LINE_LENGTH",
  "BASELINE",
  "INHALE_EXHALE_RATIO",
];

/** MetricType.TALKING. Request this alone, not landmarks, blinking, or expressions. */
export const TALKING_METRIC = 13;

/** MetricType.ARTERIAL_PRESSURE_TRACE. Pulse is 15, HRV is 17. Do not request 16. */
export const ARTERIAL_PRESSURE_TRACE = 16;

/**
 * @param {unknown} item
 * @returns {boolean}
 */
export function isArterialPressureMetric(item) {
  if (item === ARTERIAL_PRESSURE_TRACE || item === "16") return true;
  const named =
    typeof item === "object" && item
      ? String(
          /** @type {{ name?: unknown, type?: unknown }} */ (item).name ??
            /** @type {{ type?: unknown }} */ (item).type ??
            "",
        )
      : String(item ?? "");
  const upper = named.toUpperCase();
  if (upper === "ARTERIAL_PRESSURE_TRACE" || upper.endsWith(".ARTERIAL_PRESSURE_TRACE")) return true;
  if (item && typeof item === "object") {
    const value = /** @type {{ value?: unknown, id?: unknown, code?: unknown }} */ (item).value
      ?? /** @type {{ id?: unknown }} */ (item).id
      ?? /** @type {{ code?: unknown }} */ (item).code;
    if (value === ARTERIAL_PRESSURE_TRACE || value === "16") return true;
  }
  return false;
}

/**
 * @param {unknown} item
 * @returns {boolean}
 */
export function isRejectedMetricName(item) {
  const name =
    typeof item === "object" && item
      ? String(
          /** @type {{ name?: unknown, type?: unknown }} */ (item).name ??
            /** @type {{ type?: unknown }} */ (item).type ??
            "",
        )
      : String(item ?? "");
  const upper = name.toUpperCase();
  if (!upper) return false;
  return REJECTED_METRICS.some(
    (rejected) => upper === rejected || upper.endsWith(`.${rejected}`) || upper.includes(rejected),
  );
}

/**
 * @param {{ breathingMetrics?: unknown[], cardioMetrics?: unknown[] }} bundles
 * @param {boolean} [breathingOnly]
 * @param {{ includeTalking?: boolean }} [options]
 * @returns {unknown[]}
 */
export function metricsForSession(bundles, breathingOnly = false, options = {}) {
  const breathing = Array.isArray(bundles?.breathingMetrics) ? bundles.breathingMetrics : [];
  const cardioSource =
    breathingOnly || !Array.isArray(bundles?.cardioMetrics) ? [] : bundles.cardioMetrics;
  const cardio = cardioSource.filter((item) => !isArterialPressureMetric(item));
  const requested = breathingOnly ? breathing.slice() : breathing.slice().concat(cardio);
  if (options?.includeTalking === true && breathingOnly !== true) requested.push(TALKING_METRIC);
  for (const item of requested) {
    if (isRejectedMetricName(item)) {
      throw new Error("Unavailable metric refused");
    }
  }
  return requested;
}

/**
 * @typedef {'pulse' | 'breathingRate' | 'hrv'} MetricKind
 * @typedef {{ value?: unknown, confidence?: unknown, stable?: unknown, rmssd?: unknown }} Reading
 */

/**
 * @param {unknown} node
 * @returns {Reading | null}
 */
export function pickMeasurement(node) {
  if (node == null) return null;
  if (Array.isArray(node)) {
    if (node.length === 0) return null;
    const last = node[node.length - 1];
    if (!last || typeof last !== "object") return null;
    return /** @type {Reading} */ (last);
  }
  if (typeof node === "object") return /** @type {Reading} */ (node);
  return null;
}

/**
 * @param {Reading | null | undefined} reading
 * @param {MetricKind} kind
 * @returns {boolean}
 */
export function metricStable(reading, kind) {
  if (!reading || reading.stable !== true) return false;
  const confidence = Number(reading.confidence);
  const minimum = CONFIDENCE[kind];
  if (!Number.isFinite(confidence) || confidence < minimum) return false;
  if (kind === "hrv") {
    const value = reading.value ?? reading.rmssd;
    return Number.isFinite(Number(value));
  }
  return Number.isFinite(Number(reading.value));
}

/**
 * @param {unknown} decoded
 */
export function extractFrame(decoded) {
  const root = decoded && typeof decoded === "object" ? /** @type {Record<string, any>} */ (decoded) : {};
  const breathing =
    root.breathing && typeof root.breathing === "object" ? root.breathing : {};
  const cardio = root.cardio && typeof root.cardio === "object" ? root.cardio : {};
  const hrv = pickMeasurement(cardio.hrv ?? root.hrv);
  return {
    pulse: pickMeasurement(cardio.pulseRate ?? root.pulseRate),
    breathingRate: pickMeasurement(breathing.rate ?? root.breathingRate),
    hrv: hrv
      ? {
          ...hrv,
          value: hrv.value ?? hrv.rmssd ?? null,
        }
      : null,
    upper: pickMeasurement(breathing.upperTrace ?? root.upperTrace),
    lower: pickMeasurement(breathing.lowerTrace ?? root.lowerTrace),
  };
}

/**
 * The tide follows breathing alone. Pulse and rhythm variation are shown on
 * their own when each one is stable. They do not have to share a frame.
 * @param {unknown} decoded
 * @returns {boolean}
 */
export function frameFeedsPacer(decoded) {
  const frame = extractFrame(decoded);
  return metricStable(frame.breathingRate, "breathingRate");
}

/**
 * Numbers for the screen. Unstable metrics stay null.
 * @param {unknown} decoded
 */
export function gatedDisplay(decoded) {
  const frame = extractFrame(decoded);
  const pulseOk = metricStable(frame.pulse, "pulse");
  const breathOk = metricStable(frame.breathingRate, "breathingRate");
  const hrvOk = metricStable(frame.hrv, "hrv");
  return {
    pulse: pulseOk && frame.pulse ? Number(frame.pulse.value) : null,
    breathingRate: breathOk && frame.breathingRate ? Number(frame.breathingRate.value) : null,
    hrv: hrvOk && frame.hrv ? Number(frame.hrv.value) : null,
    feedsPacer: breathOk,
  };
}

/**
 * @param {number} startedAtMs
 * @param {number} nowMs
 * @param {boolean} stable
 * @returns {number}
 */
export function calibrationRemaining(startedAtMs, nowMs, stable) {
  if (stable === true) return 0;
  const elapsed = Number(nowMs) - Number(startedAtMs);
  if (!Number.isFinite(elapsed)) return CALIBRATION_MS;
  return Math.max(0, CALIBRATION_MS - elapsed);
}

/**
 * Clock time alone never unlocks the tide.
 * @param {boolean} stable
 * @returns {boolean}
 */
export function pacerMayFollow(stable) {
  return stable === true;
}

/**
 * Verdict for decisions. Reason is the SDK string only, trimmed, never invented.
 * @param {unknown} input
 * @returns {{ verdict: 'Ready' | 'Limited' | 'Blocked' | 'Inconclusive', reason: string }}
 */
export function readinessDetail(input) {
  const verdict = normalizeReadiness(input);
  const raw =
    input && typeof input === "object" && typeof /** @type {{ reason?: unknown }} */ (input).reason === "string"
      ? /** @type {{ reason: string }} */ (input).reason
      : "";
  const reason = raw.replace(/\s+/g, " ").trim().slice(0, 180);
  return { verdict, reason };
}

/**
 * @param {unknown} input
 * @returns {'Ready' | 'Limited' | 'Blocked' | 'Inconclusive'}
 */
export function normalizeReadiness(input) {
  const raw =
    typeof input === "string"
      ? input
      : input && typeof input === "object"
        ? String(
            /** @type {Record<string, unknown>} */ (input).verdict ??
              /** @type {Record<string, unknown>} */ (input).status ??
              /** @type {Record<string, unknown>} */ (input).level ??
              /** @type {Record<string, unknown>} */ (input).readiness ??
              /** @type {Record<string, unknown>} */ (input).result ??
              "",
          )
        : "";
  const text = raw.trim().toLowerCase();
  if (!text) return "Inconclusive";
  if (text.includes("block") || text.includes("denied") || text.includes("incompat")) return "Blocked";
  if (text.includes("limit") || text.includes("degrad")) return "Limited";
  if (text.includes("inconclu") || text.includes("unknown")) return "Inconclusive";
  if (
    text === "ready" ||
    text === "allowed" ||
    text === "ok" ||
    text.includes("ready") ||
    text.includes("allowed")
  ) {
    return "Ready";
  }
  return "Inconclusive";
}

/**
 * Empty and "Default camera" stay on CameraSelection.default.
 * A real id uses byId. An unknown id does not fall through to the first camera.
 * Never CameraSelection.front or .back.
 * @param {unknown} cameras
 * @param {unknown} preferredId
 * @returns {{ mode: 'byId' | 'default', id: string | null }}
 */
export function selectCamera(cameras, preferredId) {
  const wanted = typeof preferredId === "string" ? preferredId.trim() : "";
  const folded = wanted.toLowerCase();
  if (!wanted || folded === "default" || folded === "default camera") {
    return { mode: "default", id: null };
  }
  const list = Array.isArray(cameras)
    ? cameras.filter(
        (camera) =>
          !!camera &&
          typeof camera === "object" &&
          typeof /** @type {{ id?: unknown }} */ (camera).id === "string" &&
          /** @type {{ id: string }} */ (camera).id.trim() !== "",
      )
    : [];
  if (list.some((camera) => /** @type {{ id: string }} */ (camera).id === wanted)) {
    return { mode: "byId", id: wanted };
  }
  return { mode: "default", id: null };
}

/**
 * Map an SDK error onto a short public status. The raw message is not returned.
 * @param {unknown} code
 * @param {unknown} message
 * @returns {'reconnecting' | 'key-rejected' | 'credits' | 'configuration' | 'camera-unavailable' | 'low-fps' | 'session-ended' | 'session-error'}
 */
export function classifySdkError(code, message) {
  const numeric =
    typeof code === "number"
      ? code
      : typeof code === "string" && /^\d+$/.test(code)
        ? Number(code)
        : null;
  if (numeric === 2) return "key-rejected";
  if (numeric === 3 || numeric === 13) return "configuration";
  if (numeric === 4) return "credits";
  if (numeric === 5 || numeric === 6) return "reconnecting";
  if (numeric === 7) return "camera-unavailable";
  if (numeric === 14) return "session-ended";
  const blob = `${code ?? ""} ${message ?? ""}`;
  if (/ksustainedlowframerate|sustained low frame/i.test(blob)) return "session-ended";
  if (/config|device key|unavailable metric|configuration_failed/i.test(blob)) return "configuration";
  if (/kinputunavailable|input unavailable|camera not/i.test(blob)) return "camera-unavailable";
  if (/frame rate|low frame|fps/i.test(blob)) return "low-fps";
  if (/credit/i.test(blob)) return "credits";
  if (/auth|api key|credential|unauthor/i.test(blob)) return "key-rejected";
  if (/network|entitlement|enotfound|etimedout|econnrefused|offline key|key check/i.test(blob)) {
    return "reconnecting";
  }
  return "session-error";
}
