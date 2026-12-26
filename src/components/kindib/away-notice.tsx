import { useEffect, useRef } from "react";
import { RESTART_LABEL, type AwayNotice as Notice } from "@/cups/flow.mjs";
import { NextButton } from "./next-button";

/** One message and one button while the camera sees nobody. The message leaves by itself when the face is back. */
export function AwayNotice({
  away,
  label = RESTART_LABEL,
  onRestart,
}: {
  away: Notice | null;
  label?: string;
  onRestart: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = away?.id;
  useEffect(() => {
    // In a narrow window the camera picture is further down, and the message would come out of sight.
    if (id) ref.current?.scrollIntoView({ block: "nearest" });
  }, [id]);
  return (
    <div ref={ref} className="scroll-mt-4">
      {/* Always on the page, so a screen reader hears the message when it comes. */}
      <div aria-live="polite" id="away-notice">
        {away ? (
          <div className="mt-2 max-w-xl">
            <p className="cup-quote">{away.title}</p>
            <p className="mt-2 text-base leading-snug text-ink">{away.detail}</p>
          </div>
        ) : null}
      </div>
      {away && away.id !== "waiting" ? (
        <NextButton key={away.id} describedBy="away-notice" className="mt-3" onClick={onRestart}>
          {label}
        </NextButton>
      ) : null}
    </div>
  );
}
