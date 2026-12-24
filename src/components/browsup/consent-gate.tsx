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
    <Screen tight wide>
      <AppHeader
        right={theme && onTheme ? <ThemePicker value={theme} onChange={onTheme} compact /> : null}
      />
      <div className="mt-4 grid min-h-0 flex-1 grid-cols-1 items-start gap-6 md:grid-cols-[1.1fr_0.9fr]">
        <form
          className="flex min-w-0 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (adult && camera) onAccept();
          }}
        >
          <h1 ref={headingRef} tabIndex={-1} className="text-3xl text-ink">
            BrowsUp
          </h1>
          <p className="text-sm leading-snug text-muted">
            This app is for adults. It is a webcam practice mirror for American Sign Language and
            Ethiopian Sign Language. The face carries grammar, such as raised eyebrows for a yes or no
            question. BrowsUp reads only the face. It does not judge hands, emotions, or health.
          </p>
          <label className="flex min-h-10 items-center gap-3 rounded-xl border border-line-subtle bg-panel px-4 py-3 text-sm leading-snug text-ink">
            <input
              type="checkbox"
              className="shrink-0"
              checked={adult}
              onChange={(event) => setAdult(event.target.checked)}
            />
            I am 18 or older.
          </label>
          <label className="flex min-h-10 items-center gap-3 rounded-xl border border-line-subtle bg-panel px-4 py-3 text-sm leading-snug text-ink">
            <input
              type="checkbox"
              className="shrink-0"
              checked={camera}
              onChange={(event) => setCamera(event.target.checked)}
            />
            I agree that the webcam may be used for face landmarks and talking detection.
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!adult || !camera}
              className={`${buttonClass("primary")} disabled:cursor-not-allowed disabled:opacity-40`}
            >
              Continue
            </button>
            {onJudge ? (
              <button type="button" className={buttonClass("secondary")} onClick={onJudge}>
                Judge mode (no camera)
              </button>
            ) : null}
          </div>
        </form>
        <aside className="rounded-xl border border-line-subtle bg-panel px-4 py-4 text-sm leading-snug text-muted">
          <h2 className="text-base font-semibold text-ink">Privacy and telemetry</h2>
          <p className="mt-2">This app does not save webcam video.</p>
          <p className="mt-2">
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
        </aside>
      </div>
    </Screen>
  );
}
