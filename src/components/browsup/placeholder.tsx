import { useFocusHeading } from "./focus-heading";
import { Screen, Wordmark } from "./screen";

export function BrowsUpPlaceholder() {
  const headingRef = useFocusHeading();
  return (
    <Screen>
      <Wordmark />
      <h1 ref={headingRef} tabIndex={-1} className="mt-3 text-5xl text-ink">
        BrowsUp
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">
        A webcam practice mirror for learning American Sign Language and Ethiopian Sign Language
        that reads only the face.
      </p>
      <p className="mt-8 rounded-2xl border border-line bg-panel px-5 py-4 text-base text-accent">
        The desktop app opens the camera. This page does not.
      </p>
      <p className="mt-6 text-sm leading-relaxed text-muted">
        This page is a placeholder. It does not open a camera, save video, or load the SmartSpectra
        SDK.
      </p>
    </Screen>
  );
}
