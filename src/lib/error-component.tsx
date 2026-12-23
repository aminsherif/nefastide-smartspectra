import { useEffect } from "react";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { stopActiveSession } from "@/camera/active-session.mjs";
import { useFocusHeading } from "@/components/browsup/focus-heading";
import { buttonClass } from "@/components/browsup/screen";

function publicErrorLine(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const text = typeof message === "string" ? message.trim() : "";
  if (!text || text.length > 160) return "";
  if (/[\n\r]/.test(text) || text.includes("\\") || text.includes("/")) return "";
  return text;
}

export function AppErrorComponent({ error }: ErrorComponentProps) {
  const detail = publicErrorLine(error);
  const headingRef = useFocusHeading();
  useEffect(() => {
    void stopActiveSession();
  }, []);
  return (
    <main
      className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16"
      role="alert"
    >
      <h1 ref={headingRef} tabIndex={-1} className="text-4xl text-ink">
        BrowsUp
      </h1>
      <p className="mt-4 leading-relaxed text-muted">
        This screen stopped. If a camera session was open, it was asked to stop.
      </p>
      {detail ? <p className="mt-3 text-sm text-muted">{detail}</p> : null}
      <button
        type="button"
        className={`${buttonClass("primary")} w-fit mt-8`}
        onClick={() => window.location.reload()}
      >
        Reload
      </button>
    </main>
  );
}
