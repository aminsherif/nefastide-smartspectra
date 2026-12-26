// @ts-check
/**
 * Camera choice, readiness words, and SDK error mapping.
 * Face landmarks and, in Live mirror only, talking are all this app asks for.
 */

/** MetricType.FACE_LANDMARKS. Blinking and expressions are not requested. */
export const FACE_LANDMARKS_METRIC = 11;

/** MetricType.TALKING. */
export const TALKING_METRIC = 13;

/**
 * Talking only shows a hint in Live mirror. The other screens do not ask for it,
 * because Presage says that fewer metrics are less work for the computer.
 * @param {boolean} [talking]
 * @returns {number[]}
 */
export function faceMetricIds(talking = false) {
  return talking ? [FACE_LANDMARKS_METRIC, TALKING_METRIC] : [FACE_LANDMARKS_METRIC];
}

/**
 * Verdict for decisions. Reason is the SDK string only, trimmed, never invented.
 * @param {unknown} input
 * @returns {{ verdict: 'Ready' | 'Limited' | 'Blocked' | 'Inconclusive', reason: string }}
 */
export function readinessDetail(input) {
  const verdict = normalizeReadiness(input);
  const raw =
    input &&
    typeof input === "object" &&
    typeof (/** @type {{ reason?: unknown }} */ (input).reason) === "string"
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
  if (text.includes("block") || text.includes("denied") || text.includes("incompat"))
    return "Blocked";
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
          typeof (/** @type {{ id?: unknown }} */ (camera).id) === "string" &&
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
  if (/config|device key|unavailable metric|configuration_failed/i.test(blob))
    return "configuration";
  if (/kinputunavailable|input unavailable|camera not/i.test(blob)) return "camera-unavailable";
  if (/frame rate|low frame|fps/i.test(blob)) return "low-fps";
  if (/credit/i.test(blob)) return "credits";
  if (/auth|api key|credential|unauthor/i.test(blob)) return "key-rejected";
  if (/network|entitlement|enotfound|etimedout|econnrefused|offline key|key check/i.test(blob)) {
    return "reconnecting";
  }
  return "session-error";
}
