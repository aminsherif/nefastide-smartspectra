// @ts-check
/**
 * Asks once before the app closes with a Three Cups run that was not saved.
 * It can never keep the app open by itself: closing again while the question is
 * up counts as an answer, and so does a question that cannot be shown.
 */

export const CLOSE_QUESTION = Object.freeze({
  type: /** @type {const} */ ("question"),
  title: "Kindib",
  message: "Your Three Cups run is not saved.",
  detail: "To keep it, go back, open Three Cups, and press Save run report. Closing forgets it.",
  buttons: ["Go back", "Close without saving"],
  defaultId: 0,
  cancelId: 0,
  noLink: true,
});

/** @param {{ ask: () => Promise<boolean> }} options `ask` answers true to close */
export function createCloseGuard({ ask }) {
  let unsaved = false;
  let asking = false;
  let free = false;
  return {
    /** @param {unknown} on */
    setUnsaved(on) {
      unsaved = on === true;
    },
    /** The next window starts with nothing to lose. */
    reset() {
      unsaved = false;
      asking = false;
      free = false;
    },
    /** Never ask again, for example while Windows shuts down. */
    letGo() {
      free = true;
    },
    /**
     * For the window's close event and the app's quit event.
     * @param {{ preventDefault: () => void }} event
     * @param {() => void} goOn does the same close or quit again
     * @returns {boolean} true while the app has to wait for the answer
     */
    hold(event, goOn) {
      if (free || !unsaved) return false;
      if (asking) {
        free = true;
        return false;
      }
      event.preventDefault();
      asking = true;
      /** @param {boolean} close */
      const answer = (close) => {
        // Closed in the meantime, or a new window has started.
        if (!asking || free) return;
        asking = false;
        if (!close) return;
        free = true;
        goOn();
      };
      void ask().then(answer, () => answer(true));
      return true;
    },
  };
}
