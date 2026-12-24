import { useEffect, useRef, useState } from "react";
import { announceWait } from "@/design/a11y.mjs";

/** The text for a live region, at most one new line for each gap. The latest line is always said. */
export function useCalm(text: string, gapMs: number) {
  const [said, setSaid] = useState("");
  const lastRef = useRef<number | null>(null);
  useEffect(() => {
    if (text === said) return undefined;
    const timer = window.setTimeout(
      () => {
        // An empty region says nothing, so it does not count.
        if (text) lastRef.current = performance.now();
        setSaid(text);
      },
      text ? announceWait(lastRef.current, performance.now(), gapMs) : 0,
    );
    return () => window.clearTimeout(timer);
  }, [text, said, gapMs]);
  return said;
}
