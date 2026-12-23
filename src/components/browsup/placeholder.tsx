import { useFocusHeading } from "./focus-heading";
import { Screen, Wordmark } from "./screen";

export function SquintPlaceholder() {
  const headingRef = useFocusHeading();
  return (
    <Screen>
      <Wordmark />
      <h1 ref={headingRef} tabIndex={-1} className="mt-3 font-serif text-5xl text-ink">
        SquintLens
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-[#d9d3c7]">
        A reading comfort tool. Text can grow when you squint or lean closer. It does not measure
        eyesight, diagnose vision, or suggest treatment.
      </p>
      <p className="mt-8 rounded-2xl border border-[#3a3428] bg-[#1c1814] px-5 py-4 text-base text-[#e7c27a]">
        The desktop app opens the camera. This page does not.
      </p>
      <p className="mt-6 text-sm leading-relaxed text-[#c9c3b6]">
        This page does not open a camera, save video, or load the SmartSpectra SDK. The simulated
        sample, with no camera and no API key, is the judge page.
      </p>
    </Screen>
  );
}
