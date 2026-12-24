import { buttonClass } from "./screen";

export function SoundSwitch({ soundOn, onToggle }: { soundOn: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={soundOn} aria-label="Sound" className={buttonClass("ghost")} onClick={onToggle}>
      {soundOn ? "Sound on" : "Sound off"}
    </button>
  );
}

/**
 * The sound of the moment as a caption. It shows whether the sound is on or
 * off. A screen reader gets the same news from the guest's answer.
 */
export function SoundCaption({ text }: { text: string }) {
  return (
    <p className="sound-caption" aria-hidden="true">
      {text ? <span>[{text}]</span> : null}
    </p>
  );
}
