import type { describeCameraFailure } from "@/tracking/failures.mjs";
import { NextButton } from "./next-button";

export type CameraFailure = ReturnType<typeof describeCameraFailure>;

/** Always on the page, so a screen reader hears the problem when it comes. The button is not part of the message. */
export function CameraProblem({
  failure,
  onRestart,
  onSettings,
}: {
  failure: CameraFailure | null;
  onRestart: () => void;
  onSettings: () => void;
}) {
  return (
    <div className={failure ? "mt-4 rounded-2xl border border-line bg-panel px-5 py-4" : undefined}>
      <div aria-live="polite">
        {failure ? (
          <>
            <p id="camera-problem" className="text-lg text-ink">
              {failure.title}
            </p>
            {failure.detail ? <p className="mt-2 text-sm text-muted">{failure.detail}</p> : null}
            <ul className="mt-3 list-disc pl-5 text-sm text-muted">
              {failure.fixes.map((fix) => (
                <li key={fix}>{fix}</li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
      {failure ? (
        <NextButton
          key={failure.id}
          describedBy="camera-problem"
          className="mt-4"
          onClick={failure.action === "settings" ? onSettings : onRestart}
        >
          {failure.actionLabel}
        </NextButton>
      ) : null}
    </div>
  );
}
