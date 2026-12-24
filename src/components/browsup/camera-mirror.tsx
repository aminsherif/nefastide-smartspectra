import { useEffect, useRef, useState } from "react";
import { bindPageRelease, createFaceSession } from "@/camera/face-session.mjs";
import { cueFromValidation } from "@/quality-cues.mjs";
import { buttonClass } from "./screen";
import { fitCanvas } from "./fit-canvas";

const CUE_TEXT: Record<string, string> = {
  ready: "The face is in view.",
  faceCamera: "Face the camera.",
  onePerson: "Only one person should be in view.",
  faceSize: "Adjust the distance to the camera.",
  brighterLight: "Use brighter light.",
  softerLight: "Soften the light.",
  chestVisible: "Keep your face in the frame.",
  holdStill: "Hold still for a moment.",
  lowFps: "The camera is sending frames slowly.",
  moveBack: "Move a little farther from the camera.",
  moveCloser: "Move a little closer to the camera.",
  faceLower: "Lower your face in the frame.",
  faceHigher: "Raise your face in the frame.",
};

function errorText(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message && !message.includes("test-key")) return message;
  }
  return "The camera session stopped.";
}

export function CameraMirror({
  cameraId,
  draftKey,
  adultConfirmed,
  cameraConsent,
  compact = false,
}: {
  cameraId: string;
  draftKey: string;
  adultConfirmed: boolean;
  cameraConsent: boolean;
  compact?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<ReturnType<typeof createFaceSession> | null>(null);
  const unbindRef = useRef<(() => void) | null>(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [cue, setCue] = useState("");
  const [fps, setFps] = useState(0);
  const [talking, setTalking] = useState<boolean | null>(null);
  const desktop = Boolean(window.browsup?.isDesktop);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!live || !canvas || !video) return undefined;
    let frame = 0;
    let last = 0;
    const draw = (time: number) => {
      frame = window.requestAnimationFrame(draw);
      if (time - last < 1000 / 30) return;
      last = time;
      if (video.readyState < 2) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      fitCanvas(canvas, video);
      const width = canvas.width;
      const height = canvas.height;
      ctx.setTransform(-1, 0, 0, 1, width, 0);
      ctx.drawImage(video, 0, 0, width, height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [live]);

  useEffect(() => {
    return () => {
      unbindRef.current?.();
      unbindRef.current = null;
      const current = sessionRef.current;
      sessionRef.current = null;
      if (current) void current.stop();
    };
  }, []);

  function attachStream(stream: unknown) {
    const video = videoRef.current;
    if (!video) return;
    if (stream instanceof MediaStream) {
      video.srcObject = stream;
      void video.play().catch(() => undefined);
      return;
    }
    video.pause();
    video.srcObject = null;
  }

  async function start() {
    if (!desktop) {
      setNote("Open the desktop app to use the camera.");
      return;
    }
    if (adultConfirmed !== true || cameraConsent !== true) {
      setNote("Confirm the age and camera agreements first.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const typed = draftKey.trim();
      let apiKey = typed;
      if (!apiKey) {
        const result = await window.browsup?.sessionKey?.({
          adultConfirmed: true,
          cameraConsent: true,
        });
        if (!result?.ok) {
          setNote(
            result?.message === "consent-required"
              ? "Confirm the age and camera agreements first."
              : "The saved key could not be read.",
          );
          return;
        }
        apiKey = result.apiKey?.trim() ?? "";
      }
      if (!apiKey) {
        setNote("Add an API key before starting the camera.");
        return;
      }
      await sessionRef.current?.stop();
      unbindRef.current?.();
      const session = createFaceSession({
        onStream: attachStream,
        onFrame(frame) {
          setTalking(frame.talking);
        },
        onFps(value) {
          setFps(value);
        },
        onQuality(code) {
          const key = cueFromValidation(code, "");
          setCue(key ? (CUE_TEXT[key] ?? "") : "");
        },
        onStatus(status) {
          if (status === "running") setLive(true);
          if (status === "idle") {
            setLive(false);
            setTalking(null);
            attachStream(null);
          }
        },
        onError(info) {
          setNote(info.message);
          setLive(false);
        },
      });
      sessionRef.current = session;
      unbindRef.current = bindPageRelease(session, window);
      const result = await session.start({
        apiKey,
        deviceId: cameraId,
        adultConfirmed: true,
        cameraConsent: true,
      });
      if (!result.ok) setLive(false);
    } catch (error) {
      setNote(errorText(error));
      setLive(false);
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      await sessionRef.current?.stop();
      setLive(false);
      setTalking(null);
    } finally {
      setBusy(false);
    }
  }

  const showPreview = !compact || live;
  const status = (
    <p className="text-sm text-ink tabular">
      {live ? "Camera on." : "Camera off."}
      <span className="text-muted">
        {" · "}
        {talking == null ? "Talking: waiting." : talking ? "Talking: yes." : "Talking: no."}
        {" · "}
        Measured frame rate: {live && fps > 0 ? fps.toFixed(1) : "not measured"}.
      </span>
    </p>
  );

  if (compact) {
    return (
      <section className="relative mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-subtle bg-panel px-4 py-3">
        <div className="min-w-0">
          <video
            ref={videoRef}
            className="pointer-events-none absolute h-px w-px opacity-0"
            muted
            playsInline
            autoPlay
            aria-hidden="true"
          />
          {live ? (
            <canvas
              ref={canvasRef}
              width={640}
              height={480}
              className="mb-2 block h-16 w-auto max-w-full rounded-lg border border-line-subtle object-contain"
              aria-label="Mirrored camera preview"
            />
          ) : (
            <canvas ref={canvasRef} width={640} height={480} className="hidden" aria-hidden="true" />
          )}
          {status}
          <p className="mt-1 text-xs text-muted">Esc also stops the camera.</p>
          {cue ? <p className="mt-1 text-sm text-warn">{cue}</p> : null}
          {note ? <p className="mt-1 text-sm text-warn">{note}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass("primary")}
            onClick={() => void start()}
            disabled={busy || live}
          >
            Start
          </button>
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={() => void stop()}
            disabled={busy || !live}
          >
            Stop
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="mt-8">
      <div className="relative overflow-hidden rounded-xl border border-line-subtle bg-raised">
        <video
          ref={videoRef}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
          muted
          playsInline
          autoPlay
          aria-hidden="true"
        />
        <canvas
          ref={canvasRef}
          width={640}
          height={480}
          className="block aspect-[4/3] w-full object-contain"
          aria-label="Mirrored camera preview"
        />
      </div>
      <div className={showPreview ? "mt-2" : ""}>{status}</div>
      {cue ? <p className="mt-2 text-sm text-warn">{cue}</p> : null}
      {note ? <p className="mt-2 text-sm text-warn">{note}</p> : null}
      <div className="mt-2 flex flex-wrap gap-3">
        <button
          type="button"
          className={buttonClass("primary")}
          onClick={() => void start()}
          disabled={busy || live}
        >
          Start
        </button>
        <button
          type="button"
          className={buttonClass("secondary")}
          onClick={() => void stop()}
          disabled={busy || !live}
        >
          Stop
        </button>
      </div>
      <p className="mt-2 text-sm text-muted">Esc also stops the camera.</p>
    </div>
  );
}
