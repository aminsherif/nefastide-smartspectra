// @ts-check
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

/**
 * @param {{ code?: unknown, name?: unknown, message?: unknown }} [input]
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
    return failure(
      "error14",
      "The camera is running too slowly",
      "The session stopped. It will not start again by itself.",
      [
        "Close other apps that are using the camera.",
        "Plug the camera directly into the computer.",
        "Press Restart Camera for a fresh start.",
      ],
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
        "In Windows, open Settings, Privacy & security, Camera, and turn on access for desktop apps.",
        "Then press Restart Camera.",
      ],
      "restart",
      "Restart Camera",
    );
  }
  if (
    code === "camera-busy" ||
    numeric === 7 ||
    name === "NotFoundError" ||
    name === "NotReadableError" ||
    /kinputunavailable|unplugged|notreadable|notfound|in use|camera is busy/.test(blob)
  ) {
    return failure(
      "camera-busy",
      "The camera is unplugged or busy.",
      "Nothing is reading the camera.",
      [
        "Plug the camera back in, or close the other app using it.",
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
