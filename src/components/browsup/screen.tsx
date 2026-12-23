import type { ReactNode } from "react";

export function Screen({ children, tight = false }: { children: ReactNode; tight?: boolean }) {
  return (
    <main
      className={
        tight
          ? "mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-6 py-4"
          : "mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-6 py-8"
      }
    >
      {children}
    </main>
  );
}

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#1c1814" />
      <path
        d="M6 13.5c2.4-3.2 5-3.2 7.4 0"
        fill="none"
        stroke="#e8c37a"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M18.6 13.5c2.4-3.2 5-3.2 7.4 0"
        fill="none"
        stroke="#e8c37a"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="9.7" cy="18.2" r="1.35" fill="#f7f3ea" />
      <circle cx="22.3" cy="18.2" r="1.35" fill="#f7f3ea" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <p className="wordmark">
      <Mark />
      <span>BrowsUp</span>
    </p>
  );
}

export function SignalMeter({
  label,
  value,
  mark,
}: {
  label: string;
  value: number;
  mark: number;
}) {
  const level = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const cut = Number.isFinite(mark) ? Math.max(0, Math.min(1, mark)) : 0;
  const words = level >= cut ? "above your mark" : "below your mark";
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(level * 100)}
      aria-valuetext={words}
    >
      <div className="flex items-baseline justify-between gap-3 text-sm text-ink">
        <span>{label}</span>
        <span>{words}</span>
      </div>
      <div className="relative mt-1 h-3 rounded-full bg-track" aria-hidden="true">
        <div className="h-3 rounded-full bg-ink" style={{ width: `${level * 100}%` }} />
        <span
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-paper bg-accent"
          style={{ left: `${cut * 100}%` }}
        />
      </div>
    </div>
  );
}
