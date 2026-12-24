import { buttonClass } from "./screen";

/** It says what the sound is now. The picture says it too: waves for on, a cross for off. */
export function SoundSwitch({ soundOn, onToggle }: { soundOn: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={soundOn}
      aria-label="Sound"
      title={soundOn ? "Turn the sound off" : "Turn the sound on"}
      className={`${buttonClass("secondary")} sound-switch inline-flex items-center`}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9.5 V14.5 H6.5 L11.5 19 V5 L6.5 9.5 Z" fill="currentColor" />
        <path d={soundOn ? "M15 9 Q17.5 12 15 15 M18 6.5 Q22 12 18 17.5" : "M15.5 9.5 L20.5 14.5 M20.5 9.5 L15.5 14.5"} />
      </svg>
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
