// @ts-check
/**
 * The SmartSpectra library calls back into this process from its own threads.
 * On Windows, leaving while one is still running crashes the app, so the app
 * waits for every session to close before it quits.
 */

export const CLOSE_LIMIT_MS = 4000;

/**
 * @typedef {{ start: (...args: any[]) => any, destroy: () => any }} Session
 */

/**
 * Remembers each session that starts until it has fully closed.
 * @param {{ prototype: any }} Sdk
 */
export function trackSessions(Sdk) {
  /** @type {Set<Session>} */
  const live = new Set();
  const start = Sdk.prototype.start;
  const destroy = Sdk.prototype.destroy;

  /** @this {Session} @param {any[]} args */
  Sdk.prototype.start = function (...args) {
    live.add(this);
    return start.apply(this, args);
  };
  /** @this {Session} */
  Sdk.prototype.destroy = function () {
    const done = destroy.apply(this);
    const forget = () => live.delete(this);
    Promise.resolve(done).then(forget, forget);
    return done;
  };

  return {
    count: () => live.size,
    /**
     * Closes what is left. True when everything closed inside the limit.
     * @param {number} [limitMs]
     * @returns {Promise<boolean>}
     */
    async closeAll(limitMs = CLOSE_LIMIT_MS) {
      const closing = [...live].map(async (session) => session.destroy());
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timer;
      const late = new Promise((resolve) => {
        timer = setTimeout(() => resolve(false), limitMs);
      });
      const closed = Promise.allSettled(closing).then(() => true);
      const result = await Promise.race([closed, late]);
      clearTimeout(timer);
      // Callbacks that were already queued run before the app leaves.
      await new Promise((resolve) => setTimeout(resolve, 50));
      return result === true;
    },
  };
}
