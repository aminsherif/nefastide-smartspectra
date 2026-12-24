import { useEffect, useState } from "react";
import { createTableSound } from "@/cups/sound.mjs";
import { readPrefs, writeSoundPref } from "./prefs";

/** The table sounds and the saved choice to hear them. */
export function useTableSound() {
  const [soundOn, setSoundOn] = useState(() => readPrefs().soundOn);
  const [sound] = useState(() => createTableSound(soundOn));

  useEffect(() => {
    const close = () => sound.close();
    // Closing the window does not unmount the page, so let go of the sound device here too.
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      close();
    };
  }, [sound]);

  function toggle() {
    sound.setOn(!soundOn);
    setSoundOn(!soundOn);
    writeSoundPref(!soundOn);
  }

  return { sound, soundOn, toggle };
}
