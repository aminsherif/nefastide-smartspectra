import type { MouseEvent, ReactNode } from "react";
import { THEMES, THEME_IDS, type ThemeId, type ThemePick } from "@/design/themes.mjs";

export function Screen({ children, width = "max-w-2xl" }: { children: ReactNode; width?: string }) {
  return <main className={`mx-auto flex min-h-dvh w-full ${width} flex-col justify-start px-6 py-5`}>{children}</main>;
}

function Mark() {
  return (
    <svg width={28} height={28} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="3" fill="var(--accent)" />
      <path
        d="M6 13.5c2.4-3.2 5-3.2 7.4 0"
        fill="none"
        stroke="var(--accent-ink)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M18.6 13.5c2.4-3.2 5-3.2 7.4 0"
        fill="none"
        stroke="var(--accent-ink)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="9.7" cy="18.2" r="1.6" fill="var(--accent-ink)" />
      <circle cx="22.3" cy="18.2" r="1.6" fill="var(--accent-ink)" />
    </svg>
  );
}

/** The second press of a double-click would select a word near the button that has just changed. */
// eslint-disable-next-line react-refresh/only-export-components
export function noStraySelection(event: MouseEvent) {
  if (event.detail > 1) event.preventDefault();
}

export function Wordmark() {
  return (
    <p className="wordmark">
      <Mark />
      <span>Kindib</span>
    </p>
  );
}

/** A short result, such as a saved file. The region is always on the page, so a screen reader hears it fill. */
export function StatusLine({ text, className = "text-sm font-semibold text-ink" }: { text: string; className?: string }) {
  return (
    <p role="status" className={`break-all [&:not(:empty)]:mt-2 ${className}`}>
      {text}
    </p>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="border-b border-current px-0.5 font-sans text-sm font-medium text-muted">
      {children}
    </kbd>
  );
}

// Class strings live beside the components. Fast refresh does not need this helper.
// eslint-disable-next-line react-refresh/only-export-components
export function buttonClass(kind: "primary" | "secondary" | "ghost" = "primary") {
  // Unavailable buttons change color and border instead of fading, so the label stays at least 4.5:1.
  const base =
    "min-h-11 whitespace-nowrap rounded px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:border-dashed disabled:border-line disabled:bg-raised disabled:text-muted";
  if (kind === "secondary") return `${base} border border-line bg-panel text-ink hover:bg-raised`;
  if (kind === "ghost") return `${base} text-muted hover:bg-raised hover:text-ink`;
  return `${base} border border-accent bg-accent text-accent-ink`;
}

export function ThemePicker({
  value,
  onChange,
  cards = false,
}: {
  value: ThemePick;
  onChange: (pick: ThemePick) => void;
  cards?: boolean;
}) {
  const blurbs: Record<ThemeId, string> = {
    paper: "Cream and espresso ink",
    slate: "Dusk, with lamplight",
    forest: "Highland green",
    contrast: "Black, white and one yellow",
  };
  if (cards) {
    const cardClass = (selected: boolean) =>
      selected
        ? "rounded-xl border border-accent bg-raised p-3 text-left"
        : "rounded-xl border border-line bg-panel p-3 text-left hover:border-accent hover:bg-raised";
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
              className={cardClass(selected)}
              onClick={() => onChange(id)}
            >
              <span className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-ink">{theme.label}</span>
                <span className="own-colors flex gap-1" aria-hidden="true">
                  <span className="h-3 w-3 rounded-full border border-line ring-1 ring-ink/35" style={{ background: theme.paper }} />
                  <span className="h-3 w-3 rounded-full border border-line ring-1 ring-ink/35" style={{ background: theme.panel }} />
                  <span className="h-3 w-3 rounded-full border border-line ring-1 ring-ink/35" style={{ background: theme.accent }} />
                </span>
              </span>
              <span className="mt-1 block text-sm text-muted">{blurbs[id]}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={value === "system"}
          className={`${cardClass(value === "system")} sm:col-span-2`}
          onClick={() => onChange("system")}
        >
          <span className="block text-sm font-semibold text-ink">Follow system</span>
          <span className="mt-1 block text-sm text-muted">Paper, or High contrast when your system asks</span>
        </button>
      </div>
    );
  }
  const words: Record<ThemePick, string> = {
    paper: THEMES.paper.label,
    slate: THEMES.slate.label,
    forest: THEMES.forest.label,
    contrast: "Contrast",
    system: "System",
  };
  const picks: ThemePick[] = [...THEME_IDS, "system"];
  return (
    <div className="flex min-w-0 flex-wrap gap-x-3 max-sm:gap-x-1" role="group" aria-label="Color theme">
      {picks.map((id) => {
        const selected = value === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            title={id === "system" ? "Follow the system's contrast setting" : THEMES[id].note}
            className={`min-h-11 min-w-11 border-b-2 px-1 py-1 text-sm max-sm:px-0.5 ${
              selected ? "border-accent font-semibold text-ink" : "border-line text-muted hover:text-ink"
            }`}
            onClick={() => onChange(id)}
          >
            {words[id]}
          </button>
        );
      })}
    </div>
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
      <div className="own-colors relative mt-1 h-2 rounded-md bg-track" aria-hidden="true">
        <div className="h-2 rounded-md bg-accent" style={{ width: `${level * 100}%` }} />
        <span
          className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-paper bg-ink"
          style={{ left: `${cut * 100}%` }}
        />
      </div>
    </div>
  );
}
