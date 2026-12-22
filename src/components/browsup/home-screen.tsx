import { CameraMirror } from "./camera-mirror";
import type { Prefs } from "./prefs";
import { Screen, Wordmark } from "./screen";

export function HomeScreen({
  prefs,
  draftKey,
  onSettings,
}: {
  prefs: Prefs;
  draftKey: string;
  onSettings: () => void;
}) {
  return (
    <Screen>
      <Wordmark />
      <h1 className="mt-3 font-serif text-5xl tracking-tight text-[#f4efe6]">BrowsUp</h1>
      <p className="mt-4 text-lg leading-relaxed text-[#d9d3c7]">
        A webcam practice mirror for learning American Sign Language and Ethiopian Sign Language
        that reads only the face.
      </p>
      <CameraMirror
        cameraId={prefs.cameraId}
        draftKey={draftKey}
        adultConfirmed={prefs.adultConfirmed}
        cameraConsent={prefs.cameraConsent}
      />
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
