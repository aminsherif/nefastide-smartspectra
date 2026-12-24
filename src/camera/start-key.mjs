// @ts-check
/**
 * Two calls that every camera screen makes to the desktop side. They wait, and
 * the person can leave the screen in the meantime.
 */

/**
 * Reads the key for one camera start. "closed" means that the screen was left
 * while the key was read: the camera must stay off, and there is nobody to tell.
 * @param {{
 *   typed: string,
 *   load: () => Promise<{ ok: boolean, apiKey?: string, message?: string } | undefined> | undefined,
 *   isOpen: () => boolean,
 * }} from
 * @returns {Promise<{ apiKey: string, problem: "" | "closed" | "consent-required" | "key-unreadable" | "key-missing" }>}
 */
export async function readStartKey({ typed, load, isOpen }) {
  let apiKey = typed.trim();
  /** @type {"" | "consent-required" | "key-unreadable" | "key-missing"} */
  let problem = "";
  if (!apiKey) {
    try {
      const loaded = await load();
      apiKey = loaded?.apiKey?.trim() ?? "";
      if (!loaded?.ok) problem = loaded?.message === "consent-required" ? "consent-required" : "key-unreadable";
      else if (!apiKey) problem = "key-missing";
    } catch {
      problem = "key-unreadable";
    }
  }
  if (!isOpen()) return { apiKey: "", problem: "closed" };
  return problem ? { apiKey: "", problem } : { apiKey, problem };
}

/**
 * One save window at a time, so a double-click cannot open two. The second call
 * gets null, which means: say nothing. A failed call is an answer, not an error.
 * @template T
 * @param {(payload: unknown) => Promise<T> | undefined} send
 * @returns {(payload: unknown) => Promise<T | { ok: false, path?: string, message: string } | null>}
 */
export function createSaver(send) {
  let open = false;
  return async (payload) => {
    if (open) return null;
    open = true;
    try {
      return (await send(payload)) ?? { ok: false, message: "not-saved" };
    } catch {
      return { ok: false, message: "not-saved" };
    } finally {
      open = false;
    }
  };
}
