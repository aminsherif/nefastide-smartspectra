import { useLayoutEffect, useRef } from "react";
import { focusWasLost } from "@/design/a11y.mjs";

/**
 * Focus must be seen. On a zoomed page the title can be above the window, so for
 * a keyboard the page goes back to the top. A mouse keeps its place.
 */
export function focusTitle(title: HTMLElement | null) {
  if (!title) return;
  title.focus({ preventScroll: true });
  const { top, bottom } = title.getBoundingClientRect();
  if (title.matches(":focus-visible") && (top < 0 || bottom > window.innerHeight)) window.scrollTo(0, 0);
}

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
    // A new screen starts at its top, not where the last one was scrolled to.
    window.scrollTo(0, 0);
    focusTitle(ref.current);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  // After every render, and after the next button of the story has had its turn.
  useLayoutEffect(() => {
    if (focusWasLost(document, lastRef.current)) focusTitle(ref.current);
  });
  return ref;
}
