// @ts-check
/**
 * What Settings says after Save key. A key counts as saved only when the
 * desktop side says so. A failed call is an answer, not silence.
 */

export const KEY_BLANK = "Type a key first. Nothing was changed.";
export const KEY_SAVED = "The key is saved on this device.";
export const KEY_SESSION = "Using this key for this session only. Any saved key is unchanged.";
const STILL_WORKS = "The key in the box still works until you close Kindib.";
export const KEY_NOT_SAVED = `The key could not be saved. ${STILL_WORKS}`;
export const KEY_NOT_ENCRYPTED = `This computer cannot encrypt a saved key, so the key was not saved. ${STILL_WORKS}`;

/**
 * @param {{ apiKey: string, remember: boolean }} opts
 * @param {(opts: { apiKey: string, remember: boolean }) => Promise<{ ok: boolean, hasSavedKey?: boolean, message?: string } | undefined>} send
 * @returns {Promise<{ note: string, stored: boolean, hasSavedKey?: boolean }>} `hasSavedKey` is left out when it is not known to have changed.
 */
export async function requestSaveKey(opts, send) {
  if (!opts.apiKey.trim()) return { note: KEY_BLANK, stored: false };
  let result;
  try {
    result = await send(opts);
  } catch {
    /* the note below says it */
  }
  if (result?.ok === true && !opts.remember) return { note: KEY_SESSION, stored: false, hasSavedKey: result.hasSavedKey === true };
  if (result?.ok === true && result.hasSavedKey === true) return { note: KEY_SAVED, stored: true, hasSavedKey: true };
  return { note: result?.message === "key-store-unavailable" ? KEY_NOT_ENCRYPTED : KEY_NOT_SAVED, stored: false };
}
