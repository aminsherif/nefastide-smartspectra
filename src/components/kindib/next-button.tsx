import { useLayoutEffect, useRef, type ReactNode } from "react";
import { focusIsFree } from "@/design/a11y.mjs";
import { buttonClass } from "./screen";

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
    if (focusIsFree(document)) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <button ref={ref} type="button" aria-describedby={describedBy} className={`${buttonClass("primary")} ${className}`} onClick={onClick}>
      {children}
    </button>
  );
}
