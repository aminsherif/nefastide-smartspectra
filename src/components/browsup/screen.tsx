import type { ReactNode } from "react";
import { THEMES, THEME_IDS, type ThemeId } from "@/design/themes.mjs";

export function Screen({
  children,
  tight = false,
  wide = false,
  max = "",
}: {
  children: ReactNode;
  tight?: boolean;
  wide?: boolean;
  max?: string;
}) {
  const width = max || (wide ? "max-w-4xl" : "max-w-2xl");
  return (
    <main
      className={
        tight
          ? `screen-tight mx-auto flex w-full ${width} flex-col px-5 py-3`
          : `mx-auto flex min-h-dvh w-full ${width} flex-col justify-start px-6 py-5`
      }
    >
      {children}
    </main>
  );
}

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="var(--raised)" stroke="var(--line)" strokeWidth="1" />
      <path
        d="M6 13.5c2.4-3.2 5-3.2 7.4 0"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M18.6 13.5c2.4-3.2 5-3.2 7.4 0"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="9.7" cy="18.2" r="1.2" fill="var(--ink)" />
      <circle cx="22.3" cy="18.2" r="1.2" fill="var(--ink)" />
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

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line-subtle bg-raised px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted">
      {children}
    </kbd>
  );
}

// Class strings live beside the components. Fast refresh does not need this helper.
// eslint-disable-next-line react-refresh/only-export-components
export function buttonClass(kind: "primary" | "secondary" | "ghost" = "primary") {
  // Unavailable buttons change color and border instead of fading, so the label stays at least 4.5:1.
  const base =
    "rounded-lg px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:border-dashed disabled:border-line disabled:bg-raised disabled:text-muted";
  if (kind === "secondary") return `${base} border border-line bg-panel text-ink hover:bg-raised`;
  if (kind === "ghost") return `${base} text-muted hover:bg-raised hover:text-ink`;
  return `${base} border border-accent bg-accent text-accent-ink`;
}

export function ThemePicker({
  value,
  onChange,
  compact = false,
  cards = false,
  nowrap = false,
}: {
  value: ThemeId;
  onChange: (theme: ThemeId) => void;
  compact?: boolean;
  cards?: boolean;
  nowrap?: boolean;
}) {
  const blurbs: Record<ThemeId, string> = {
    paper: "Daylight light",
    slate: "Graphite dark",
    forest: "Calm pine dark",
    contrast: "Pure black high contrast",
  };
  if (cards) {
    return (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Color theme">
        {THEME_IDS.map((id) => {
          const theme = THEMES[id];
          const selected = value === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              className={
                selected
                  ? "rounded-xl border border-accent bg-raised p-3 text-left"
                  : "rounded-xl border border-line-subtle bg-panel p-3 text-left hover:border-line hover:bg-raised"
              }
              onClick={() => onChange(id)}
            >
              <span className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-ink">{theme.label}</span>
                <span className="flex gap-1" aria-hidden="true">
                  <span className="h-3 w-3 rounded-full border border-line ring-1 ring-ink/35" style={{ background: theme.paper }} />
                  <span className="h-3 w-3 rounded-full border border-line ring-1 ring-ink/35" style={{ background: theme.panel }} />
                  <span className="h-3 w-3 rounded-full border border-line ring-1 ring-ink/35" style={{ background: theme.accent }} />
                </span>
              </span>
              <span className="mt-1 block text-xs text-muted">{blurbs[id]}</span>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className={`flex min-w-0 gap-1 ${nowrap ? "flex-nowrap" : "flex-wrap"}`} role="group" aria-label="Color theme">
      {THEME_IDS.map((id) => {
        const theme = THEMES[id];
        const selected = value === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            title={theme.note}
            className={
              selected
                ? `inline-flex items-center gap-1.5 rounded-md border border-line bg-raised px-2 py-1 text-xs font-medium text-ink max-sm:gap-1 max-sm:px-1.5 ${nowrap ? "max-sm:px-1 max-sm:text-[11px]" : ""}`
                : `inline-flex items-center gap-1.5 rounded-md border border-line-subtle bg-panel px-2 py-1 text-xs text-muted hover:bg-raised hover:text-ink max-sm:gap-1 max-sm:px-1.5 ${nowrap ? "max-sm:px-1 max-sm:text-[11px]" : ""}`
            }
            onClick={() => onChange(id)}
          >
            <span
              className={`inline-block h-2.5 w-2.5 rounded-sm border border-line-subtle ${nowrap ? "max-sm:hidden" : ""}`}
              style={{ background: theme.accent }}
              aria-hidden="true"
            />
            {compact && id === "contrast" ? "Contrast" : theme.label}
          </button>
        );
      })}
    </div>
  );
}

export function AppHeader({
  right,
  subtitle,
  wide = false,
}: {
  right?: ReactNode;
  subtitle?: ReactNode;
  wide?: boolean;
}) {
  return (
    <header
      className={`flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line-subtle pb-3 ${wide ? "max-w-4xl" : ""}`}
    >
      <div className="min-w-0">
        <Wordmark />
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {right ? (
        <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:justify-end">{right}</div>
      ) : null}
    </header>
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
        <span className="text-muted">{words}</span>
      </div>
      <div className="relative mt-1 h-2 rounded-md bg-track" aria-hidden="true">
        <div className="h-2 rounded-md bg-accent" style={{ width: `${level * 100}%` }} />
        <span
          className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-paper bg-ink"
          style={{ left: `${cut * 100}%` }}
        />
      </div>
    </div>
  );
}
