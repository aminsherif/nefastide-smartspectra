import { useRef, useState } from "react";
import { pictureWords } from "@/camera/picture.mjs";
import { createAwayWatch, type AwayNotice, type AwayWords } from "@/cups/flow.mjs";
import { lookAt } from "./look-at";

/** The timed message for a face, a picture, or an answer that is missing. It clears by itself. */
export function useAway(words: AwayWords | undefined, videoRef: { current: HTMLVideoElement | null }) {
  const [watch] = useState(() =>
    createAwayWatch(words, () => {
      const light = lookAt(videoRef.current);
      return { picture: light != null, cause: pictureWords(light) };
    }),
  );
  const [away, setAway] = useState<AwayNotice | null>(null);
  const shown = useRef("");

  function show(next: AwayNotice | null) {
    // The cause can change while the face is still away.
    const words = next ? `${next.id} ${next.detail}` : "";
    if (shown.current === words) return;
    shown.current = words;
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
