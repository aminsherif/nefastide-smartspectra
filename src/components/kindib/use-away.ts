import { useRef, useState } from "react";
import { createAwayWatch, type AwayNotice, type AwayWords } from "@/cups/flow.mjs";

/** The timed message for a face, a picture, or an answer that is missing. It clears by itself. */
export function useAway(words: AwayWords) {
  const [watch] = useState(() => createAwayWatch(words));
  const [away, setAway] = useState<AwayNotice | null>(null);
  const shown = useRef("");

  function show(next: AwayNotice | null) {
    const id = next?.id ?? "";
    if (shown.current === id) return;
    shown.current = id;
    setAway(next);
  }

  return {
    away,
    /** The same answer as `away`, for code that runs between two renders. */
    isAway: () => shown.current !== "",
    heard: watch.heard,
    open(now: number) {
      watch.open(now);
      show(null);
    },
    reading(now: number) {
      const first = !watch.heard();
      watch.reading(now);
      if (first) show(null);
    },
    step(stepped: Parameters<typeof watch.step>[0], now: number) {
      show(watch.step(stepped, now));
    },
    clear() {
      watch.clear();
      show(null);
    },
  };
}
