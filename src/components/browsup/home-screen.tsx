import { Screen, Wordmark } from "./screen";

export function HomeScreen({ onSettings }: { onSettings: () => void }) {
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
      <button
        type="button"
        className="mt-8 w-fit rounded-full bg-[#f4efe6] px-5 py-2.5 text-sm font-medium text-[#141820]"
        onClick={onSettings}
      >
        Settings
      </button>
    </Screen>
  );
}
