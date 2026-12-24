import { useId, useSyncExternalStore } from "react";
import { motionIsCalm } from "@/design/comfort.mjs";
import { onTheme, systemWantsContrast, writeComfort, writeThemePref } from "./prefs";
import { ThemePicker, buttonClass } from "./screen";
import { useComfort, useSystemCalm, useThemePick } from "./use-comfort";

function Switch({ label, note, checked, disabled, onChange }: { label: string; note: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const noteId = useId();
  return (
    <div>
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-ink">
        <input
          type="checkbox"
          role="switch"
          className="shrink-0"
          checked={checked}
          disabled={disabled}
          aria-describedby={noteId}
          onChange={(event) => onChange(event.target.checked)}
        />
        {label}
      </label>
      <p id={noteId} className="text-sm leading-snug text-muted">
        {note}
      </p>
    </div>
  );
}

export function ShortcutSwitch() {
  const { shortcutsOn } = useComfort();
  return (
    <Switch
      label="Single-key shortcuts"
      note="Letters, numbers, and other single keys. When this is off, Tab, Esc, and Enter or Space on a button still work."
      checked={shortcutsOn}
      onChange={(on) => writeComfort({ shortcutsOn: on })}
    />
  );
}

export function MotionSwitch() {
  const { calmMotion } = useComfort();
  const systemCalm = useSystemCalm();
  return (
    <Switch
      label="Reduce motion"
      note={systemCalm ? "Your system asks for less motion, so it is already reduced here." : "Stops the guest's blink, the steam, and other movement in the pictures."}
      checked={motionIsCalm(calmMotion, systemCalm)}
      disabled={systemCalm}
      onChange={(on) => writeComfort({ calmMotion: on })}
    />
  );
}

/** The same choice as one button, for the agreement screen. Not needed when the system already asks for less motion. */
export function QuickMotionSwitch() {
  const { calmMotion } = useComfort();
  if (useSystemCalm()) return null;
  return (
    <button type="button" role="switch" aria-checked={calmMotion} className={buttonClass("secondary")} onClick={() => writeComfort({ calmMotion: !calmMotion })}>
      Reduce motion
      {/* A screen reader says the state of a switch itself. */}
      <span aria-hidden="true">: {calmMotion ? "on" : "off"}</span>
    </button>
  );
}

const systemColorsOn = () => window.matchMedia("(forced-colors: active)").matches;

/** The four themes, the way back to the system setting, and a line that says when the system had a part in the colors. */
export function ThemeChoice() {
  const pick = useThemePick();
  const systemColors = useSyncExternalStore(onTheme, systemColorsOn);
  const systemContrast = useSyncExternalStore(onTheme, systemWantsContrast);
  return (
    <div>
      <ThemePicker value={pick} onChange={writeThemePref} cards />
      <p role="status" className="text-sm leading-snug text-muted [&:not(:empty)]:mt-2">
        {systemColors
          ? "Your system's contrast colors are on, so the page uses those. The theme you pick here shows when they are off."
          : systemContrast && pick === "system"
            ? "Your system asks for more contrast, so High contrast is on. Pick any theme to change it."
            : ""}
      </p>
    </div>
  );
}

/** For the public page, which has no Settings screen. It stays closed until someone needs it. */
export function ComfortDetails() {
  return (
    <details className="mt-4 text-sm text-ink">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center underline underline-offset-4">Colors, keys, and motion</summary>
      <div className="grid max-w-xl gap-3 pb-2">
        <ThemeChoice />
        <ShortcutSwitch />
        <MotionSwitch />
      </div>
    </details>
  );
}
