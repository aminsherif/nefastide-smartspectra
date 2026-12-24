import { useEffect, useRef, useState } from "react";
import { SOUND_CAPTIONS, createTableSound } from "@/cups/sound.mjs";
import { readPrefs, writeSoundPref } from "./prefs";

/** The table sounds with their captions, and the saved choice to hear them. */
export function useTableSound() {
  const [soundOn, setSoundOn] = useState(() => readPrefs().soundOn);
  const [sound] = useState(() => createTableSound(soundOn));
  const [caption, setCaption] = useState("");
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef;
    const close = () => sound.close();
    // Closing the window does not unmount the page, so let go of the sound device here too.
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      timers.current.forEach((timer) => window.clearTimeout(timer));
      close();
    };
  }, [sound]);

  /** Play a sound and show its captions at the same moments. Sound off changes only what is heard. */
  function play(name: "pour" | "wrong") {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    setCaption("");
    sound[name]();
    timersRef.current = SOUND_CAPTIONS[name].map((step) => window.setTimeout(() => setCaption(step.text), step.atMs));
  }

  function toggle() {
    sound.setOn(!soundOn);
    setSoundOn(!soundOn);
    writeSoundPref(!soundOn);
  }

  return { play, caption, soundOn, toggle };
}
