import { useFocusHeading } from "./focus-heading";
import { Screen, Wordmark } from "./screen";

export function BrowsUpPlaceholder() {
  const headingRef = useFocusHeading();
  return (
    <Screen>
      <Wordmark />
      <h1 ref={headingRef} tabIndex={-1} className="mt-3 font-serif text-5xl text-ink">
        BrowsUp
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-[#d9d3c7]">
        A webcam practice mirror for learning American Sign Language and Ethiopian Sign Language
        that reads only the face.
      </p>
      <p className="mt-8 rounded-2xl border border-[#8d7f6c] bg-[#1c1814] px-5 py-4 text-base text-[#e7c27a]">
        The desktop app opens the camera. This page does not.
      </p>
      <p className="mt-6 text-sm leading-relaxed text-[#c9c3b6]">
        This page is a placeholder. It does not open a camera, save video, or load the SmartSpectra
        SDK.
      </p>
    </Screen>
  );
}
