import { useEffect, useRef, useState } from "react";
import { readLargePicture, writeLargePicture } from "./prefs";
import { PHONE_HELP, cameraInUse, cameraList, cameraNote, listChange } from "@/camera/camera-list.mjs";

type Camera = { id: string; name: string };
export type CameraInUse = { name: string; usedDefault: boolean };

/** The cameras of this computer. A new one shows up by itself. */
function useCameras(running: boolean) {
  const [cameras, setCameras] = useState<Camera[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [news, setNews] = useState("");
  const before = useRef<Camera[] | null>(null);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!window.kindib?.isDesktop || !media?.enumerateDevices) return undefined;
    let open = true;
    const list = () => {
      media.enumerateDevices().then(
        (devices) => {
          if (!open) return;
          const found = cameraList(devices);
          const change = listChange(before.current, found);
          before.current = found;
          if (change) setNews(change);
          setFailed(false);
          setCameras((old) => (JSON.stringify(old) === JSON.stringify(found) ? old : found));
        },
        () => open && setFailed(true),
      );
    };
    list();
    media.addEventListener("devicechange", list);
    // Windows does not always tell the page about a phone, so look again when a person comes back from its settings.
    window.addEventListener("focus", list);
    return () => {
      open = false;
      media.removeEventListener("devicechange", list);
      window.removeEventListener("focus", list);
    };
  }, [running]);
  return { cameras, failed, news };
}

/**
 * The list of cameras while the camera is off, and its name while it is on. Changing it needs the
 * camera off, because a list that is walked through by keyboard would start every camera on the way.
 */
export function CameraChoice({
  cameraId,
  onChange,
  inUse = null,
  onStop,
  busy = false,
  phoneHelp = true,
}: {
  cameraId: string;
  onChange: (cameraId: string) => void;
  /** The camera that is on now. */
  inUse?: CameraInUse | null;
  onStop?: () => unknown;
  busy?: boolean;
  phoneHelp?: boolean;
}) {
  const running = inUse != null;
  const { cameras, failed, news } = useCameras(running);
  const [large, setLarge] = useState(readLargePicture);
  const selectRef = useRef<HTMLSelectElement>(null);
  const goToList = useRef(false);
  useEffect(() => {
    if (running || busy || !goToList.current) return;
    goToList.current = false;
    selectRef.current?.focus();
  }, [running, busy]);
  if (!window.kindib?.isDesktop) return null;
  const known = !cameraId || !cameras || cameras.some((camera) => camera.id === cameraId);
  const note = cameraNote({ cameras, chosen: cameraId, failed });
  return (
    <div className="mt-3 max-w-xl text-sm">
      {running ? (
        <p className="flex flex-wrap items-center gap-x-4 text-muted">
          <span className="break-all">{cameraInUse(inUse)}</span>
          {onStop ? (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                goToList.current = true;
                void onStop();
              }}
            >
              Change camera
            </button>
          ) : null}
        </p>
      ) : (
        <>
          <label className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink">
            Camera
            <select
              ref={selectRef}
              value={cameraId}
              disabled={busy}
              onChange={(event) => onChange(event.target.value)}
              className="min-h-11 min-w-0 max-w-full flex-1 rounded-lg border border-line bg-paper px-3 py-2 text-ink"
            >
              <option value="">Default camera</option>
              {cameras?.map((camera) => (
                <option key={camera.id || camera.name} value={camera.id}>
                  {camera.name}
                </option>
              ))}
              {known ? null : <option value={cameraId}>The camera you chose, not connected</option>}
            </select>
          </label>
          <label className="mt-1 flex min-h-11 items-center gap-3 text-ink">
            <input
              type="checkbox"
              checked={large}
              disabled={busy}
              onChange={(event) => {
                writeLargePicture(event.target.checked);
                setLarge(event.target.checked);
              }}
            />
            Larger picture, 1280 by 720. Not tested yet: it may read small brows better, or be too slow.
          </label>
          {note ? <p className="mt-1 font-semibold text-ink">{note}</p> : null}
          {phoneHelp && cameras && !cameras.some((camera) => /virtual camera/i.test(camera.name)) ? <p className="mt-1 text-muted">{PHONE_HELP}</p> : null}
        </>
      )}
      <p role="status" className="sr-only">
        {news}
      </p>
    </div>
  );
}
