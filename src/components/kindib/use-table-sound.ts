import { useEffect, useState } from "react";
import { createTableSound } from "@/cups/sound.mjs";
import { readPrefs, writeSoundPref } from "./prefs";

/** The table sounds and the saved choice to hear them. */
export function useTableSound() {
  const [soundOn, setSoundOn] = useState(() => readPrefs().soundOn);
  const [sound] = useState(() => createTableSound(soundOn));

  useEffect(() => () => sound.close(), [sound]);

  function toggle() {
    sound.setOn(!soundOn);
    setSoundOn(!soundOn);
    writeSoundPref(!soundOn);
  }

  return { sound, soundOn, toggle };
}
