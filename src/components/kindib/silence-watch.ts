import { useEffect, useRef } from "react";
import { nextSilenceDelay } from "@/tracking/watchdog.mjs";

type Watch = Parameters<typeof nextSilenceDelay>[0];

/** Retimes the wall-clock watchdog. The watch itself lives in the caller. */
export function useSilenceWatch(
  active: boolean,
  generation: number,
  watchRef: { current: Watch },
  onTick: (wallMs: number) => void,
) {
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;
  useEffect(() => {
    if (!active) return undefined;
    let timer = 0;
    let stop = false;
    const run = () => {
      if (stop) return;
      onTickRef.current(performance.now());
      const delay = nextSilenceDelay(watchRef.current, performance.now());
      timer = window.setTimeout(run, delay);
    };
    timer = window.setTimeout(run, nextSilenceDelay(watchRef.current, performance.now()));
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [active, generation, watchRef]);
}
