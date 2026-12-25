import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { focusIsFree } from "@/design/a11y.mjs";
import { buttonClass } from "./screen";

/** Holding Enter down is one press. Without this it would run through every step. */
function oneStep(event: KeyboardEvent) {
  if (event.repeat && event.key === "Enter") event.preventDefault();
}

/**
 * The next step of the story. It takes the focus only when nobody is using it,
 * so Enter keeps the story going and a person on another button stays there.
 * What just happened is announced on its own, so taking the focus does not hide it.
 */
export function NextButton({
  describedBy,
  className = "",
  onClick,
  children,
}: {
  describedBy?: string;
  className?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const button = ref.current;
    if (!button || !focusIsFree(document)) return;
    button.focus({ preventScroll: true });
    // With a zoomed page the button can be outside the window. The focus must be seen.
    const { top, bottom } = button.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) button.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <button ref={ref} type="button" aria-describedby={describedBy} className={`${buttonClass("primary")} ${className}`} onClick={onClick} onKeyDown={oneStep}>
      {children}
    </button>
  );
}
