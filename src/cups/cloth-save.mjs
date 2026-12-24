// @ts-check
/**
 * What happened to a saved cloth. The desktop app hears how its save window
 * ended. A browser takes the file and does not tell the page the rest, so that
 * line does not say more than the page knows.
 * @typedef {"saved" | "handed-over" | "cancelled" | "failed"} ClothSave
 */

/** @type {Record<ClothSave, string>} */
const LINES = {
  saved: "Cloth picture saved.",
  "handed-over": "Your browser is saving the cloth picture.",
  cancelled: "Not saved.",
  failed: "The cloth picture was not saved. Press Save the cloth to try again.",
};

/** @param {ClothSave} result */
export function clothSaveLine(result) {
  return LINES[result];
}

/**
 * How Electron names the end of a download.
 * @param {unknown} state
 * @returns {ClothSave}
 */
export function downloadResult(state) {
  return state === "completed" ? "saved" : state === "cancelled" ? "cancelled" : "failed";
}

/**
 * Hand a picture over, and find out what became of it. `watch` is the desktop
 * app's news of finished downloads. A browser has none.
 * @param {{
 *   draw: () => Promise<Blob | null>,
 *   open: (blob: Blob) => string,
 *   send: (url: string) => void,
 *   watch?: (heard: (done: { url: string, state: string }) => void) => () => void,
 * }} steps
 * @returns {Promise<ClothSave>}
 */
export async function savePicture({ draw, open, send, watch }) {
  /** @type {(() => void) | undefined} */
  let stop;
  try {
    const blob = await draw();
    if (!blob) return "failed";
    const url = open(blob);
    if (!watch) {
      send(url);
      return "handed-over";
    }
    // Listen first, so a quick save cannot be missed.
    return await new Promise((resolve, reject) => {
      stop = watch((done) => {
        if (done.url === url) resolve(downloadResult(done.state));
      });
      try {
        send(url);
      } catch (error) {
        reject(error);
      }
    });
  } catch {
    return "failed";
  } finally {
    stop?.();
  }
}
