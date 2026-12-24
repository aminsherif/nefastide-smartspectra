import type { describeCameraFailure } from "@/tracking/failures.mjs";
import { buttonClass } from "./screen";

export type CameraFailure = ReturnType<typeof describeCameraFailure>;

export function CameraProblem({
  failure,
  onRestart,
  onSettings,
}: {
  failure: CameraFailure | null;
  onRestart: () => void;
  onSettings: () => void;
}) {
  if (!failure) return null;
  return (
    <section className="mt-4 rounded-2xl border border-line bg-panel px-5 py-4" aria-live="polite">
      <p className="text-lg text-ink">{failure.title}</p>
      {failure.detail ? <p className="mt-2 text-sm text-muted">{failure.detail}</p> : null}
      <ul className="mt-3 list-disc pl-5 text-sm text-muted">
        {failure.fixes.map((fix) => (
          <li key={fix}>{fix}</li>
        ))}
      </ul>
      <button
        type="button"
        className={`${buttonClass("primary")} mt-4`}
        onClick={failure.action === "settings" ? onSettings : onRestart}
      >
        {failure.actionLabel}
      </button>
    </section>
  );
}
