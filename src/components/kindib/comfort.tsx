import { useId, useState } from "react";
import { motionIsCalm } from "@/design/comfort.mjs";
import { applyTheme } from "@/design/themes.mjs";
import { readThemePref, writeComfort, writeThemePref, type ThemeId } from "./prefs";
import { ThemePicker } from "./screen";
import { useComfort, useSystemCalm } from "./use-comfort";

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

/** For the public page, which has no Settings screen. It stays closed until someone needs it. */
export function ComfortDetails() {
  const [theme, setTheme] = useState(readThemePref);

  function chooseTheme(next: ThemeId) {
    setTheme(next);
    applyTheme(next, document);
    try {
      writeThemePref(next);
    } catch {
      /* the colors are already on the page */
    }
  }

  return (
    <details className="mt-4 text-sm text-ink">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center underline underline-offset-4">Colors, keys, and motion</summary>
      <div className="grid max-w-xl gap-3 pb-2">
        <ThemePicker value={theme} onChange={chooseTheme} cards />
        <ShortcutSwitch />
        <MotionSwitch />
      </div>
    </details>
  );
}
