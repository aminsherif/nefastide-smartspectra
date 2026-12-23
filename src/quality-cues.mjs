// @ts-check
/**
 * Short keys for SDK validation codes. The face-position codes are not error 14.
 * Error 14 is kSustainedLowFrameRate and ends a session. Validation code 14 means the face is far.
 */

/**
 * @param {unknown} value
 * @returns {string}
 */
function asText(value) {
  if (value == null) return "";
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "object") {
    const named =
      /** @type {{ name?: unknown, code?: unknown }} */ (value).name ??
      /** @type {{ code?: unknown }} */ (value).code ??
      "";
    return String(named);
  }
  return "";
}

const VALIDATION_CUES = {
  0: "ready",
  1: "faceCamera",
  2: "onePerson",
  3: "faceCamera",
  4: "faceSize",
  5: "brighterLight",
  6: "softerLight",
  7: "chestVisible",
  10: "holdStill",
  11: "lowFps",
  12: "holdStill",
  13: "moveBack",
  14: "moveCloser",
  15: "faceLower",
  16: "faceHigher",
  17: "faceCamera",
};

/**
 * Pick a short cue key from a validation code and hint.
 * Returns null when there is nothing new to say.
 * @param {unknown} code
 * @param {unknown} hint
 * @returns {string | null}
 */
export function cueFromValidation(code, hint) {
  if ((code == null || code === "") && (hint == null || hint === "")) return null;
  const numeric =
    typeof code === "number"
      ? code
      : typeof code === "string" && /^\d+$/.test(code)
        ? Number(code)
        : null;
  if (numeric != null && Object.prototype.hasOwnProperty.call(VALIDATION_CUES, numeric)) {
    return VALIDATION_CUES[/** @type {keyof typeof VALIDATION_CUES} */ (numeric)];
  }
  if (code === "OK") return "ready";
  const blob = `${asText(code)} ${asText(hint)}`.toLowerCase();
  if (!blob.trim()) return null;
  if (/multiple/.test(blob)) return "onePerson";
  if (/no[_\s-]?face|face not|no face/.test(blob)) return "faceCamera";
  if (/too bright|harsh/.test(blob)) return "softerLight";
  if (/light|dark|illum|bright|exposure/.test(blob)) return "brighterLight";
  if (/too close|move back|step back/.test(blob)) return "moveBack";
  if (/closer|distance|too far|chest/.test(blob)) return "moveCloser";
  if (/frame|fps|slow/.test(blob)) return "lowFps";
  if (/motion|still|shake|hold|movement/.test(blob)) return "holdStill";
  if (/\bok\b|good|pass/.test(blob)) return "ready";
  return null;
}

/** Plain words for a cue key. Validation code 14 is "Move closer.", not Error 14. */
const CUE_LABELS = {
  ready: "Ready.",
  faceCamera: "Face the camera.",
  onePerson: "Only one person in view.",
  faceSize: "Adjust the distance.",
  brighterLight: "Use brighter light.",
  softerLight: "Soften the light.",
  chestVisible: "Keep your face in the frame.",
  holdStill: "Hold still.",
  lowFps: "The camera is sending frames slowly.",
  moveBack: "Move back.",
  moveCloser: "Move closer.",
  faceLower: "Lower your face in the frame.",
  faceHigher: "Raise your face in the frame.",
};

/**
 * @param {unknown} key
 */
export function cueLabel(key) {
  if (typeof key !== "string") return "";
  return CUE_LABELS[/** @type {keyof typeof CUE_LABELS} */ (key)] ?? "";
}
