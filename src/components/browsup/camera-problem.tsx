import type { describeCameraFailure } from "@/tracking/failures.mjs";

export type CameraFailure = ReturnType<typeof describeCameraFailure>;

export function CameraProblem({
  failure,
  onRestart,
  onHome,
}: {
  failure: CameraFailure | null;
  onRestart: () => void;
  onHome: () => void;
}) {
  if (!failure) return null;
  return (
    <section className="mt-4 rounded-2xl border border-[#8d7f6c] bg-[#1c1814] px-5 py-4" aria-live="polite">
      <p className="text-lg text-[#f4efe6]">{failure.title}</p>
      {failure.detail ? <p className="mt-2 text-sm text-[#d9d3c7]">{failure.detail}</p> : null}
      <ul className="mt-3 list-disc pl-5 text-sm text-[#d9d3c7]">
        {failure.fixes.map((fix) => (
          <li key={fix}>{fix}</li>
        ))}
      </ul>
      <button
        type="button"
        className="mt-4 rounded-full bg-[#f4efe6] px-4 py-2 text-sm font-medium text-[#141820]"
        onClick={failure.action === "home" ? onHome : onRestart}
      >
        {failure.actionLabel}
      </button>
    </section>
  );
}
