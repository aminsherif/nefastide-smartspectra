// @ts-check
/**
 * Desktop save decisions that must not depend on Electron.
 * Remember-off leaves a stored key alone. The dialog title follows the file.
 */

import { SELF_TEST_FORMAT } from "../src/self-test/score.mjs";
import { RUN_REPORT_FORMAT } from "../src/cups/run-report.mjs";
import { SAMPLE_FORMAT } from "../src/judge/sample.mjs";

/**
 * @param {unknown} body
 * @param {{
 *   saveKey: (apiKey: string) => { ok: boolean, hasSavedKey?: boolean, message?: string },
 *   hasSavedKey: () => boolean,
 * }} vault
 */
export function applySaveKey(body, vault) {
  const record =
    body && typeof body === "object"
      ? /** @type {{ remember?: unknown, apiKey?: unknown }} */ (body)
      : {};
  if (record.remember === true) {
    return vault.saveKey(typeof record.apiKey === "string" ? record.apiKey : "");
  }
  return { ok: true, hasSavedKey: vault.hasSavedKey(), remembered: false };
}

/**
 * @param {unknown} payload
 */
export function saveDialogTitle(payload) {
  const format =
    payload && typeof payload === "object"
      ? /** @type {{ format?: unknown }} */ (payload).format
      : "";
  if (format === SAMPLE_FORMAT) return "Save sample";
  if (format === SELF_TEST_FORMAT) return "Save self test";
  if (format === RUN_REPORT_FORMAT) return "Save run report";
  return "Save camera test";
}
