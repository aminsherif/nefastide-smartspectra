import { useLayoutEffect, useRef } from "react";
import { focusWasLost } from "@/design/a11y.mjs";

/**
 * The title takes the focus when a screen opens. It takes it again when the
 * control in use goes away or is disabled and no next step has taken over.
 */
export function useFocusHeading() {
  const ref = useRef<HTMLHeadingElement>(null);
  const lastRef = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const onFocus = (event: FocusEvent) => {
      lastRef.current = event.target as HTMLButtonElement;
    };
    document.addEventListener("focusin", onFocus);
    ref.current?.focus({ preventScroll: true });
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  // After every render, and after the next button of the story has had its turn.
  useLayoutEffect(() => {
    if (focusWasLost(document, lastRef.current)) ref.current?.focus({ preventScroll: true });
  });
  return ref;
}
