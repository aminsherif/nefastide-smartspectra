import { Screen, Wordmark } from "./screen";

export function BrowsUpPlaceholder() {
  return (
    <Screen>
      <Wordmark />
      <h1 className="mt-3 font-serif text-5xl tracking-tight text-[#f4efe6]">BrowsUp</h1>
      <p className="mt-4 text-lg leading-relaxed text-[#d9d3c7]">
        A webcam practice mirror for learning American Sign Language and Ethiopian Sign Language
        that reads only the face.
      </p>
      <p className="mt-8 rounded-2xl border border-[#3a3428] bg-[#1c1814] px-5 py-4 text-base text-[#e7c27a]">
        Camera test coming next
      </p>
      <p className="mt-6 text-sm leading-relaxed text-[#c9c3b6]">
        This page is a placeholder. It does not open a camera, save video, or load the SmartSpectra
        SDK. The desktop app is in progress.
      </p>
    </Screen>
  );
}
