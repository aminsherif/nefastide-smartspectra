import { useState } from "react";
import { PRIVACY_DOC_URL } from "@/consent-gate.mjs";
import type { ThemeId } from "./prefs";
import { useFocusHeading } from "./focus-heading";
import { AppHeader, Screen, ThemePicker, buttonClass } from "./screen";

export function ConsentGate({
  onAccept,
  onJudge,
  theme,
  onTheme,
}: {
  onAccept: () => void;
  onJudge?: () => void;
  theme?: ThemeId;
  onTheme?: (theme: ThemeId) => void;
}) {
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
    <Screen wide>
      <AppHeader
        right={theme && onTheme ? <ThemePicker value={theme} onChange={onTheme} compact /> : null}
      />
      <h1 ref={headingRef} tabIndex={-1} className="mt-4 text-4xl text-ink">
        BrowsUp
      </h1>
      <p className="mt-4 leading-relaxed text-muted">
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
        <label className="flex items-start gap-3 text-sm leading-relaxed text-ink">
          <input
            type="checkbox"
            className="mt-1"
            checked={adult}
            onChange={(event) => setAdult(event.target.checked)}
          />
          I am 18 or older.
        </label>
        <label className="flex items-start gap-3 text-sm leading-relaxed text-ink">
          <input
            type="checkbox"
            className="mt-1"
            checked={camera}
            onChange={(event) => setCamera(event.target.checked)}
          />
          I agree that the webcam may be used for face landmarks and talking detection.
        </label>
        <div className="rounded-lg border border-line-subtle bg-panel px-4 py-4 text-sm leading-relaxed text-muted">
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
          <button type="button" className="mt-3 text-accent underline" onClick={openPrivacy}>
            SDK privacy note
          </button>
        </div>
        <button
          type="submit"
          disabled={!adult || !camera}
          className={`mt-2 w-fit ${buttonClass("primary")} disabled:cursor-not-allowed disabled:opacity-40`}
        >
          Continue
        </button>
      </form>
      {onJudge ? (
        <button
          type="button"
          className={`mt-6 w-fit ${buttonClass("secondary")}`}
          onClick={onJudge}
        >
          Judge mode (no camera)
        </button>
      ) : null}
    </Screen>
  );
}
