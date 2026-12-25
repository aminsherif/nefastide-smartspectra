// @ts-check
/** The words around the list of cameras. The list itself comes from the browser. */

/** @typedef {{ id: string, name: string }} Camera */

/** @param {readonly { kind: string, deviceId: string, label: string }[]} devices @returns {Camera[]} */
export function cameraList(devices) {
  return devices
    .filter((device) => device.kind === "videoinput" && device.deviceId !== "default")
    .map((device, index) => ({ id: device.deviceId, name: device.label.trim() || `Camera ${index + 1}` }));
}

/** What to say when the list has changed. Nothing for the first list. @param {Camera[] | null} before @param {Camera[]} after */
export function listChange(before, after) {
  if (!before) return "";
  const missing = (/** @type {Camera[]} */ from, /** @type {Camera[]} */ list) => from.filter((camera) => !list.some((other) => other.id === camera.id)).map((camera) => camera.name);
  const added = missing(after, before);
  const gone = missing(before, after);
  if (added.length > 0) return `New in the list: ${added.join(", ")}.`;
  return gone.length > 0 ? `No longer connected: ${gone.join(", ")}.` : "";
}

export const PHONE_HELP =
  "Your phone is not in the list? In Windows Settings, open Bluetooth & devices, Mobile devices, Manage devices, and turn on Use as a connected camera. Unlock the phone, with both on the same Wi-Fi. It then shows up here by itself.";

/**
 * One line under the list.
 * @param {{ cameras: Camera[] | null, chosen: string, failed?: boolean }} seen
 */
export function cameraNote({ cameras, chosen, failed = false }) {
  if (failed) return "Cameras could not be listed. Kindib uses the default one.";
  if (!cameras) return "";
  if (cameras.length === 0) return "No camera was found. Plug one in, or open its privacy shutter.";
  if (chosen && !cameras.some((camera) => camera.id === chosen)) {
    return "The camera you chose is not connected. Kindib uses the default one until it is back. For a phone, unlock it and check the Wi-Fi.";
  }
  return "";
}

/** The line while a camera is on. @param {{ name: string, usedDefault: boolean }} now */
export function cameraInUse({ name, usedDefault }) {
  const camera = name || "the default one";
  return usedDefault ? `The camera you chose is not connected. In use: ${camera}` : `Camera: ${camera}`;
}
