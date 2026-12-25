import { useEffect, useState } from "react";
import { slowWarning, type Speed } from "@/camera/speed.mjs";

const LOOK_MS = 3000;

/**
 * One line while the camera or the computer is slow. It comes after two slow looks and goes after two good ones,
 * and its numbers stay as they were first said, so a screen reader hears it once.
 */
export function useSlow(running: boolean, sessionRef: { current: { speedNow?: () => Speed } | null }) {
  const [line, setLine] = useState("");
  useEffect(() => {
    if (!running) return undefined;
    let before = "";
    const timer = window.setInterval(() => {
      const speed = sessionRef.current?.speedNow?.();
      const side = speed?.side ?? "";
      if (speed && side === before) {
        const next = slowWarning(speed);
        // The first words name the side.
        setLine((now) => (next && now.slice(0, 13) === next.slice(0, 13) ? now : next));
      }
      before = side;
    }, LOOK_MS);
    return () => {
      window.clearInterval(timer);
      setLine("");
    };
  }, [running, sessionRef]);
  return line;
}
