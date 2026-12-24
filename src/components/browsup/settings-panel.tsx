import { useEffect, useState, type FormEvent } from "react";
import type { Prefs, ThemeId } from "./prefs";
import { useFocusHeading } from "./focus-heading";
import { Screen, ThemePicker, Wordmark, buttonClass } from "./screen";

type CameraChoice = { id: string; name: string };

export function SettingsPanel({
  prefs,
  draftKey,
  onDraftKey,
  onChange,
  onBack,
  theme,
  onTheme,
}: {
  prefs: Prefs;
  draftKey: string;
  onDraftKey: (value: string) => void;
  onChange: (next: Prefs) => void;
  onBack: () => void;
  theme: ThemeId;
  onTheme: (theme: ThemeId) => void;
}) {
  const headingRef = useFocusHeading();
  const desktop = Boolean(window.browsup?.isDesktop);
  const [remember, setRemember] = useState(false);
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [keyNote, setKeyNote] = useState("");
  const [cameras, setCameras] = useState<CameraChoice[]>([]);
  const [cameraNote, setCameraNote] = useState(desktop ? "Looking for cameras." : "");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);

  useEffect(() => {
    const bridge = window.browsup;
    if (!bridge?.isDesktop) return undefined;
    let cancel = false;
    void bridge.keyStatus().then((result) => {
      if (cancel || !result.ok) return;
      setHasSavedKey(result.hasSavedKey);
    });
    const list = navigator.mediaDevices?.enumerateDevices?.bind(navigator.mediaDevices);
    if (!list) {
      setCameraNote("Cameras could not be listed.");
      return () => {
        cancel = true;
      };
    }
    void list()
      .then((devices) => {
        if (cancel) return;
        const videos = devices.filter((device) => device.kind === "videoinput");
        setCameras(
          videos.map((device, index) => ({
            id: device.deviceId,
            name: device.label || `Camera ${index + 1}`,
          })),
        );
        setCameraNote(
          videos.length === 0
            ? "No camera was found."
            : "Names appear after the camera has been allowed once.",
        );
      })
      .catch(() => {
        if (!cancel) {
          setCameras([]);
          setCameraNote("Cameras could not be listed.");
        }
      });
    return () => {
      cancel = true;
    };
  }, []);

  async function saveKey(event: FormEvent) {
    event.preventDefault();
    const bridge = window.browsup;
    if (!bridge?.saveKey) {
      setKeyNote("Key storage is available in the desktop app.");
      return;
    }
    const result = await bridge.saveKey({ apiKey: draftKey, remember });
    if (!result.ok) {
      setKeyNote(
        result.message === "key-store-unavailable"
          ? "This computer cannot encrypt a saved key."
          : "The key was not saved.",
      );
      return;
    }
    setHasSavedKey(Boolean(result.hasSavedKey));
    if (!remember) {
      setKeyNote("Using this key for this session only. Any saved key is unchanged.");
      return;
    }
    if (result.hasSavedKey) onDraftKey("");
    setKeyNote(
      result.hasSavedKey ? "The key is saved on this device." : "No key is saved on this device.",
    );
  }

  async function clearSavedKey() {
    const result = await window.browsup?.clearKey();
    if (result?.ok) {
      setHasSavedKey(false);
      setKeyNote("The saved key was removed.");
    }
  }

  return (
    <Screen wide max="max-w-3xl">
      <header className="flex items-center justify-between gap-2 border-b border-line-subtle pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <Wordmark />
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl text-ink">
            Settings
          </h1>
        </div>
        <button type="button" className={buttonClass("secondary")} onClick={onBack}>
          Back
        </button>
      </header>
      <div className="mt-3 grid grid-cols-1 items-start gap-3 md:grid-cols-2">
        <div className="grid gap-3">
          <section className="rounded-xl border border-line-subtle bg-panel p-4">
            <h2 className="text-base font-semibold text-ink">Color theme</h2>
            <p className="mt-1 text-sm text-muted">The choice stays on this device with your other settings.</p>
            <div className="mt-3">
              <ThemePicker value={theme} onChange={onTheme} cards />
            </div>
          </section>
          <section className="rounded-xl border border-line-subtle bg-panel p-4">
            <h2 className="text-base font-semibold text-ink">Data and agreement</h2>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className={buttonClass("secondary")}
                onClick={() => {
                  onDraftKey("");
                  onChange({ ...prefs, adultConfirmed: false, cameraConsent: false });
                }}
              >
                Withdraw agreement
              </button>
              <p className="text-sm text-muted">Esc goes back.</p>
            </div>
          </section>
        </div>
        <div className="grid gap-3">
          <form className="rounded-xl border border-line-subtle bg-panel p-4" onSubmit={(event) => void saveKey(event)}>
            <h2 className="text-base font-semibold text-ink">API key</h2>
            <p className="mt-1 text-sm leading-snug text-muted">
              A remembered API key is encrypted by the desktop app. It is not written into page storage.
            </p>
            <p className="mt-2 text-sm text-muted">
              {hasSavedKey ? "A key is already saved on this device." : "No key is saved on this device."}
              {keyNote ? ` ${keyNote}` : ""}
            </p>
            <label className="mt-3 block text-sm text-ink" htmlFor="api-key">
              API key
            </label>
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              value={draftKey}
              onChange={(event) => onDraftKey(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-ink"
            />
            <label className="mt-3 flex min-h-10 items-center gap-3 text-sm text-ink">
              <input
                type="checkbox"
                className="shrink-0"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
              />
              Remember the key on this device
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="submit" className={buttonClass("primary")}>
                Save key
              </button>
              <button type="button" className={buttonClass("secondary")} onClick={() => void clearSavedKey()}>
                Remove saved key
              </button>
            </div>
          </form>
          <section className="rounded-xl border border-line-subtle bg-panel p-4">
            <h2 className="text-base font-semibold text-ink">Camera</h2>
            <p className="mt-1 text-sm text-muted">Camera choice is stored on this device under browsup.prefs.</p>
            <label className="mt-3 block text-sm text-ink" htmlFor="camera">
              Camera
            </label>
            <select
              id="camera"
              value={prefs.cameraId}
              onChange={(event) => onChange({ ...prefs, cameraId: event.target.value })}
              className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-ink"
            >
              <option value="">Default camera</option>
              {cameras.map((camera) => (
                <option key={camera.id || camera.name} value={camera.id}>
                  {camera.name}
                </option>
              ))}
            </select>
            {cameraNote ? <p className="mt-2 text-sm text-muted">{cameraNote}</p> : null}
            {!desktop ? (
              <p className="mt-2 text-sm text-muted">The camera list is available in the desktop app.</p>
            ) : null}
          </section>
        </div>
      </div>
    </Screen>
  );
}
