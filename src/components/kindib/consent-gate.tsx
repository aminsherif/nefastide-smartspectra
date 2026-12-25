import { useState } from "react";
import { PRIVACY_DOC_URL } from "@/consent-gate.mjs";
import { startStory } from "@/cups/story.mjs";
import { SAMPLE_CLOTH } from "@/cups/weave.mjs";
import { CupRounds, CupScene } from "./cup-scene";
import { QuickMotionSwitch } from "./comfort";
import { useFocusHeading } from "./focus-heading";
import { Wordmark, buttonClass } from "./screen";

/** An untouched table, for the picture on this page. */
const STORY = startStory();

export function ConsentGate({
  onAccept,
  onJudge,
}: {
  onAccept: () => void;
  onJudge?: () => void;
}) {
  const headingRef = useFocusHeading();
  const [adult, setAdult] = useState(false);
  const [camera, setCamera] = useState(false);

  function openPrivacy() {
    const bridge = window.kindib;
    if (bridge?.openDoc) {
      void bridge.openDoc(PRIVACY_DOC_URL);
      return;
    }
    window.open(PRIVACY_DOC_URL, "_blank", "noopener,noreferrer");
  }

  return (
    <main className="cup-page">
      <header className="cup-bar">
        <Wordmark />
        {/* Beside the picture that moves, and away from the two boxes, so it cannot pass for an agreement. */}
        <div className="flex flex-wrap gap-2">
          <QuickMotionSwitch />
          {onJudge ? (
            <button type="button" className={buttonClass("secondary")} onClick={onJudge}>
              Judge mode (no camera)
            </button>
          ) : null}
        </div>
      </header>
      <section className="cup-stage">
        <CupScene story={STORY} mood="waiting" cloth={SAMPLE_CLOTH} />
        <div className="cup-hero">
          <h1 ref={headingRef} tabIndex={-1}>
            Before the coffee, two questions.
          </h1>
        </div>
        <CupRounds place="wall" />
      </section>
      <CupRounds place="below" />
      <div className="mt-3 grid items-start gap-x-10 gap-y-5 md:grid-cols-2">
        <form
          className="flex min-w-0 flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (adult && camera) onAccept();
          }}
        >
          <label className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-base leading-snug text-ink">
            <input type="checkbox" className="shrink-0" checked={adult} onChange={(event) => setAdult(event.target.checked)} />
            I am 18 or older.
          </label>
          <label className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-base leading-snug text-ink">
            <input type="checkbox" className="shrink-0" checked={camera} onChange={(event) => setCamera(event.target.checked)} />
            I agree that the webcam may be used for face landmarks and talking detection.
          </label>
          <div>
            <button type="submit" disabled={!adult || !camera} className={buttonClass("primary")}>
              Continue
            </button>
          </div>
        </form>
        <div className="text-base leading-snug text-ink">
          <ul className="grid list-disc gap-0.5 pl-5">
            <li>The camera is off until you press Start.</li>
            <li>This app does not save webcam video, and it adds no upload of its own.</li>
            <li>It can save your face points, a dot outline with no picture, only if you tick a box in Camera test or press Save sample.</li>
            <li>Kindib reads your face only. It does not judge hands, emotions, or health.</li>
          </ul>
          <div className="flex flex-wrap items-start gap-x-6">
            <details className="text-sm text-muted open:w-full">
              <summary className="cursor-pointer py-3 font-semibold text-ink">What the SmartSpectra SDK sends</summary>
              <p className="mt-2">
                Kindib turns SDK telemetry off, so the SDK starts no telemetry session. Your API key is still checked by the SmartSpectra
                server. In the SDK, telemetry is on by default. When it is on, it sends session summaries and device-readiness reports to
                Presage over the same authenticated TLS channel. Those reports do not include raw video frames or measured physiological
                values.
              </p>
            </details>
            <button type="button" className="min-h-11 text-sm text-ink underline underline-offset-[3px]" onClick={openPrivacy}>
              SDK privacy note
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
