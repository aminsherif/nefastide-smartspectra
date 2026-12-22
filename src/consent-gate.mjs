// @ts-check
/**
 * What may run before the person has agreed.
 * Package facts never open a camera. Discovery and readiness do.
 */

/**
 * @param {{ adultConfirmed?: unknown, cameraConsent?: unknown } | null | undefined} opts
 * @returns {boolean}
 */
export function cameraConsentGiven(opts) {
  if (!opts) return false;
  return opts.adultConfirmed === true && opts.cameraConsent === true;
}

/**
 * @param {{ adultOk?: unknown, consent?: unknown, listed?: unknown, count?: unknown, failed?: unknown }} input
 * @returns {"sdkCamerasHeld" | "sdkCamerasUnavailable" | "sdkCamerasNone" | "count"}
 */
export function cameraListNote(input) {
  if (input?.adultOk !== true || input?.consent !== true) return "sdkCamerasHeld";
  if (input?.failed === true) return "sdkCamerasUnavailable";
  if (input?.listed !== true) return "sdkCamerasHeld";
  const count = Number(input?.count);
  if (!Number.isFinite(count) || count <= 0) return "sdkCamerasNone";
  return "count";
}

/** The only external document this app will open. */
export const PRIVACY_DOC_URL =
  "https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy";

/** The zero-install page. The repository path stays because the repo is not renamed. */
export const PUBLIC_SAMPLE_URL = "https://aminsherif.github.io/nefastide-smartspectra/";

/** The old Pages account. It 404s and must not remain in the public links. */
export const RETIRED_SAMPLE_HOST = "aminmohammed2k7-lgtm.github.io";
