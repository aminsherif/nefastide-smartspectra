import { useEffect } from "react";
import type { ErrorComponentProps } from "@tanstack/react-router";

function publicErrorLine(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const text = typeof message === "string" ? message.trim() : "";
  if (!text || text.length > 160) return "";
  if (/[\n\r]/.test(text) || text.includes("\\") || text.includes("/")) return "";
  return text;
}

export function AppErrorComponent({ error }: ErrorComponentProps) {
  const detail = publicErrorLine(error);
  useEffect(() => {
    const bridge = window.browsup;
    if (bridge && typeof bridge.stopLive === "function") void bridge.stopLive();
  }, []);
  return (
    <main
      className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16"
      role="alert"
    >
      <h1 className="font-serif text-4xl text-[#f4efe6]">BrowsUp</h1>
      <p className="mt-4 leading-relaxed text-[#d9d3c7]">
        This screen stopped. If a camera session was open, it was asked to stop.
      </p>
      {detail ? <p className="mt-3 text-sm text-[#c9c3b6]">{detail}</p> : null}
      <button
        type="button"
        className="mt-8 w-fit rounded-full bg-[#f4efe6] px-5 py-2.5 text-sm font-medium text-[#141820]"
        onClick={() => window.location.reload()}
      >
        Reload
      </button>
    </main>
  );
}
