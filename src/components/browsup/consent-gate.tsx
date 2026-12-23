import { useState } from "react";
import { PRIVACY_DOC_URL } from "@/consent-gate.mjs";
import { useFocusHeading } from "./focus-heading";
import { Screen, Wordmark } from "./screen";

export function ConsentGate({ onAccept, onJudge }: { onAccept: () => void; onJudge?: () => void }) {
  const headingRef = useFocusHeading();
  const [adult, setAdult] = useState(false);
  const [camera, setCamera] = useState(false);

  function openPrivacy() {
    const bridge = window.browsup;
    if (bridge?.openDoc) {
      void bridge.openDoc(PRIVACY_DOC_URL);
      return;
    }
    window.open(PRIVACY_DOC_URL, "_blank", "noopener,noreferrer");
  }

  return (
    <Screen>
      <Wordmark />
      <h1 ref={headingRef} tabIndex={-1} className="mt-3 font-serif text-4xl text-ink">
        BrowsUp
      </h1>
      <p className="mt-4 leading-relaxed text-[#d9d3c7]">
        This app is for adults. It is a webcam practice mirror for American Sign Language and
        Ethiopian Sign Language. The face carries grammar, such as raised eyebrows for a yes or no
        question. BrowsUp reads only the face. It does not judge hands, emotions, or health.
      </p>
      <form
        className="mt-8 flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (adult && camera) onAccept();
        }}
      >
        <label className="flex items-start gap-3 text-sm leading-relaxed text-[#f4efe6]">
          <input
            type="checkbox"
            className="mt-1"
            checked={adult}
            onChange={(event) => setAdult(event.target.checked)}
          />
          I am 18 or older.
        </label>
        <label className="flex items-start gap-3 text-sm leading-relaxed text-[#f4efe6]">
          <input
            type="checkbox"
            className="mt-1"
            checked={camera}
            onChange={(event) => setCamera(event.target.checked)}
          />
          I agree that the webcam may be used for face landmarks and talking detection.
        </label>
        <div className="rounded-2xl border border-[#2c3340] bg-[#1a1f29] px-4 py-4 text-sm leading-relaxed text-[#c9c3b6]">
          <p>This app does not save webcam video.</p>
          <p className="mt-3">
            The desktop app constructs the SmartSpectra SDK with telemetry off. The SDK privacy note
            says telemetry is on by default. When it is on, the SDK sends session summaries and
            device-readiness reports to Presage over the same authenticated TLS channel it uses for
            its other server requests. Those reports do not include raw video frames or measured
            physiological values. With telemetry disabled, the SDK starts no telemetry session. An
            API key is still used for server-validated authentication. This app does not add an
            upload of its own.
          </p>
          <button type="button" className="mt-3 text-[#e7c27a] underline" onClick={openPrivacy}>
            SDK privacy note
          </button>
        </div>
        <button
          type="submit"
          disabled={!adult || !camera}
          className="mt-2 w-fit rounded-full bg-[#f4efe6] px-5 py-2.5 text-sm font-medium text-[#141820] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Continue
        </button>
      </form>
      {onJudge ? (
        <button
          type="button"
          className="mt-6 w-fit rounded-full border border-[#f4efe6] px-5 py-2.5 text-sm font-medium text-[#f4efe6]"
          onClick={onJudge}
        >
          Judge mode (no camera)
        </button>
      ) : null}
    </Screen>
  );
}
