// @ts-check

/** Header for our own page. Camera only; mic and location stay closed. */
export const CAMERA_PERMISSIONS_POLICY = "camera=(self), microphone=(), geolocation=()";

/**
 * Allow a permission only for this app's loopback page, and only for camera video.
 * `mediaTypes` may be missing on Electron's check handler; audio is always denied.
 * @param {{
 *   permission?: unknown,
 *   origin?: unknown,
 *   requestingUrl?: unknown,
 *   mediaTypes?: unknown,
 *   mediaType?: unknown,
 *   isMainFrame?: unknown,
 * }} input
 */
export function allowPagePermission(input) {
  if (!input || input.permission !== "media") return false;
  if (input.isMainFrame === false) return false;
  const origin = typeof input.origin === "string" ? input.origin : "";
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) return false;
  const raw =
    typeof input.requestingUrl === "string" && input.requestingUrl ? input.requestingUrl : "";
  if (!raw) return false;
  let requestOrigin = "";
  try {
    requestOrigin = new URL(raw).origin;
  } catch {
    return false;
  }
  if (requestOrigin !== origin) return false;
  if (Array.isArray(input.mediaTypes)) {
    for (const type of input.mediaTypes) {
      if (type !== "video") return false;
    }
  }
  if (typeof input.mediaType === "string" && input.mediaType !== "video") return false;
  return true;
}
