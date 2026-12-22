// @ts-check

/** @type {(() => Promise<unknown> | unknown) | null} */
let stopImpl = null;

/**
 * Remember the open session's stop function. Pass null to clear.
 * @param {(() => Promise<unknown> | unknown) | null} fn
 */
export function registerSessionStop(fn) {
  stopImpl = typeof fn === "function" ? fn : null;
}

/**
 * @param {(() => Promise<unknown> | unknown) | null} fn
 */
export function clearSessionStop(fn) {
  if (stopImpl === fn) stopImpl = null;
}

/** Stop the open session, if one registered itself. */
export function stopActiveSession() {
  const fn = stopImpl;
  if (!fn) return Promise.resolve();
  return Promise.resolve(fn());
}
