// @ts-check
import { CAMERA_FPS } from "../camera/speed.mjs";

/**
 * Plain camera failures. Nothing here starts the camera again by itself.
 */

/**
 * @typedef {{
 *   id: string,
 *   title: string,
 *   detail: string,
 *   fixes: string[],
 *   action: "restart" | "settings",
 *   actionLabel: string,
 *   autoReconnect: false,
 * }} CameraFailure
 */

/**
 * @param {string} id
 * @param {string} title
 * @param {string} detail
 * @param {string[]} fixes
 * @param {"restart" | "settings"} action
 * @param {string} actionLabel
 * @returns {CameraFailure}
 */
function failure(id, title, detail, fixes, action, actionLabel) {
  return { id, title, detail, fixes, action, actionLabel, autoReconnect: false };
}

/** What helps a busy computer. The place is where Windows 11 keeps it. */
export const FASTER_COMPUTER = "In Windows Settings, open System, Power & battery, and set Power mode to Best performance. Keep the charger in, and close other apps and browser tabs.";

/** What helps a slow camera. A phone sends its picture over Wi-Fi, so its light is rarely the reason. @param {boolean} phone */
export function fasterCamera(phone) {
  return phone
    ? "If this camera is a phone over Wi-Fi, put it and the laptop near the router and keep the phone's screen on, or use the laptop's own camera."
    : "Turn on a lamp in front of your face, because a webcam slows down in dim light. Plug in the charger, and close other apps that use the camera.";
}

/**
 * Error 14. The same code comes from a slow camera and from a busy computer,
 * so what was measured decides the words.
 * @param {unknown} cameraFps
 * @param {boolean} phone
 */
function tooSlow(cameraFps, phone) {
  const fps = typeof cameraFps === "number" && Number.isFinite(cameraFps) ? cameraFps : null;
  if (fps == null) {
    return {
      title: "SmartSpectra stopped, because it got too few pictures.",
      fixes: [FASTER_COMPUTER, "If the room is dim, turn on a lamp in front of your face."],
    };
  }
  if (fps < CAMERA_FPS) return { title: "The camera is running too slowly.", fixes: [fasterCamera(phone)] };
  return { title: "This computer is too slow for SmartSpectra right now.", fixes: ["The camera is fast enough.", FASTER_COMPUTER] };
}

/**
 * `answered` is true once a reading has come.
 * `cameraFps` is what the camera gave just before the error, and `phone` is true for a virtual camera.
 * @param {{ code?: unknown, name?: unknown, message?: unknown, cameraFps?: unknown, phone?: unknown, answered?: unknown }} [input]
 * @returns {CameraFailure}
 */
export function describeCameraFailure(input = {}) {
  const code = input.code;
  const name = typeof input.name === "string" ? input.name : "";
  const numeric =
    typeof code === "number"
      ? code
      : typeof code === "string" && /^-?\d+$/.test(code)
        ? Number(code)
        : null;
  const blob = `${code ?? ""} ${name} ${input.message ?? ""}`.toLowerCase();

  if (numeric === 14 || code === "session-ended" || /ksustainedlowframerate|sustained low frame/.test(blob)) {
    const slow = tooSlow(input.cameraFps, input.phone === true);
    return failure(
      "error14",
      slow.title,
      "The session stopped. It will not start again by itself.",
      [...slow.fixes, "Then press Restart Camera."],
      "restart",
      "Restart Camera",
    );
  }
  if (code === "key-missing") {
    return failure(
      "key-missing",
      "Add an API key before starting the camera.",
      "The camera stays off until a key is saved.",
      ["Open Settings and save a key.", "Then start the camera."],
      "settings",
      "Open Settings",
    );
  }
  if (code === "key-unreadable") {
    return failure(
      "key-unreadable",
      "The saved API key could not be read.",
      "The camera stays off until a key is saved again.",
      ["Open Settings and save the key again.", "Then start the camera."],
      "settings",
      "Open Settings",
    );
  }
  if (numeric === 2 || code === "key-rejected" || /kauthenticationfailed|api key was rejected|unauthor/.test(blob)) {
    return failure(
      "key-rejected",
      "The API key was rejected.",
      "The camera stays off until the key is replaced.",
      ["Open Settings and replace the key.", "Then start the camera."],
      "settings",
      "Open Settings",
    );
  }
  if (numeric === 4 || code === "credits") {
    return failure(
      "credits",
      "The API key has no credit left.",
      "The camera stays off until the key has credit.",
      ["Add credit to your Presage account, or open Settings and use another key."],
      "settings",
      "Open Settings",
    );
  }
  if (
    code === "permission-denied" ||
    name === "NotAllowedError" ||
    /notallowed|permission denied|permission was denied/.test(blob)
  ) {
    return failure(
      "permission-denied",
      "The camera permission was denied.",
      "Nothing is reading the camera.",
      [
        "In Windows, open Settings, Privacy & security, Camera. Turn on camera access, and the switch for desktop apps.",
        "Then press Restart Camera.",
      ],
      "restart",
      "Restart Camera",
    );
  }
  if (code === "camera-missing" || name === "NotFoundError") {
    return failure(
      "camera-missing",
      "No camera was found.",
      "Windows does not list a camera.",
      [
        "In Windows, open Settings, Bluetooth & devices, Cameras, and check that the camera is there and not disabled.",
        "Plug a USB camera in again. For a built-in one, restart the laptop.",
        "Then press Restart Camera.",
      ],
      "restart",
      "Restart Camera",
    );
  }
  if (code === "camera-silent") {
    return failure(
      "camera-silent",
      "The camera did not open.",
      "Windows gave no answer about it for 20 seconds.",
      ["Close Teams, Zoom, the Camera app, and browser tabs. If that does not help, restart the laptop.", "Then press Restart Camera."],
      "restart",
      "Restart Camera",
    );
  }
  if (
    code === "camera-busy" ||
    numeric === 7 ||
    name === "NotReadableError" ||
    /kinputunavailable|unplugged|notreadable|in use|camera is busy/.test(blob)
  ) {
    return failure(
      "camera-busy",
      "The camera is unplugged or busy.",
      "Nothing is reading the camera.",
      [
        "Plug the camera back in, or close the other app using it, such as Teams, Zoom, the Camera app, or a browser tab.",
        "Then press Restart Camera.",
      ],
      "restart",
      "Restart Camera",
    );
  }
  if (numeric === 5 || code === "reconnecting" || /network|enotfound|etimedout|econnrefused|offline|no internet/.test(blob)) {
    return failure(
      "offline",
      "There is no internet connection, or it blocks SmartSpectra.",
      "The key could not be checked.",
      ["Reconnect, or try another network.", "Then press Restart Camera."],
      "restart",
      "Restart Camera",
    );
  }
  if (numeric === 8) {
    return failure(
      "gave-up",
      input.answered === true ? "SmartSpectra stopped by itself." : "SmartSpectra did not answer.",
      "It has given up, and it will not start again by itself.",
      ["Check the internet connection, and close other apps.", "Then press Restart Camera."],
      "restart",
      "Restart Camera",
    );
  }
  if (numeric === 6) {
    return failure(
      "server",
      "The SmartSpectra server did not answer.",
      "The key could not be checked.",
      ["Wait a minute.", "Then press Restart Camera."],
      "restart",
      "Restart Camera",
    );
  }
  return failure(
    "stopped",
    "The camera session stopped.",
    "It will not start again by itself.",
    ["Press Restart Camera for a fresh start."],
    "restart",
    "Restart Camera",
  );
}
