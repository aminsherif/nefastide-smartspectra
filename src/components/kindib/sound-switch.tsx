import { buttonClass } from "./screen";

export function SoundSwitch({ soundOn, onToggle }: { soundOn: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={buttonClass("ghost")} aria-pressed={soundOn} onClick={onToggle}>
      {soundOn ? "Sound on" : "Sound off"}
    </button>
  );
}
