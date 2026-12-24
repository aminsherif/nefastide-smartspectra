// @ts-check
/**
 * Small sounds for the coffee table. They are made in the browser, so there is
 * no sound file. Nothing is recorded and the microphone is never used.
 */

/** When each part of a sound is heard, in milliseconds after it is asked for. */
const POUR_MS = 800;
const CLINK_MS = 2250;
const LOW_NOTES_MS = 50;

/**
 * The captions for each sound, at the moment the sound is heard. The sound
 * itself is timed with the same numbers. An empty text clears the caption.
 * @type {Record<"pour" | "wrong", { atMs: number, text: string }[]>}
 */
export const SOUND_CAPTIONS = {
  pour: [
    { atMs: POUR_MS, text: "coffee pours" },
    { atMs: CLINK_MS, text: "cup clinks" },
    { atMs: CLINK_MS + 1800, text: "" },
  ],
  wrong: [
    { atMs: LOW_NOTES_MS, text: "two low notes" },
    { atMs: LOW_NOTES_MS + 2000, text: "" },
  ],
};

/**
 * @param {boolean} [startOn]
 * @returns {{ pour: () => void, wrong: () => void, setOn: (on: boolean) => void, close: () => void }}
 */
export function createTableSound(startOn = false) {
  /** @type {AudioContext | null} */
  let ctx = null;
  let on = startOn;
  /** Everything playing or waiting to play. @type {Set<AudioScheduledSourceNode>} */
  const live = new Set();

  /** Stop at once, and drop what is still queued so it cannot play later. */
  function silence() {
    for (const source of live) {
      try {
        source.disconnect();
        source.stop();
      } catch {
        /* a source that never started cannot be stopped, and is quiet already */
      }
    }
    live.clear();
  }

  /** @param {AudioScheduledSourceNode} source */
  function track(source) {
    live.add(source);
    source.onended = () => live.delete(source);
  }

  /** Each new sound replaces the last one, as the picture does. */
  function open() {
    if (!on || typeof AudioContext === "undefined") return null;
    silence();
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    return ctx;
  }

  /** Let the sound device go. The next sound opens a new one. */
  function close() {
    silence();
    const old = ctx;
    ctx = null;
    try {
      void old?.close().catch(() => undefined);
    } catch {
      /* already gone */
    }
  }

  /** A computer with no working sound device must not stop the story. @param {() => void} play */
  const safely = (play) => () => {
    try {
      play();
    } catch {
      // The picture and the words carry the same news. Half a sound must not stay behind.
      close();
    }
  };

  /** @param {AudioContext} audio @param {number} pitch @param {number} at @param {number} length @param {number} loud */
  function note(audio, pitch, at, length, loud) {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.frequency.value = pitch;
    level.gain.setValueAtTime(0.0001, at);
    level.gain.exponentialRampToValueAtTime(loud, at + 0.008);
    level.gain.exponentialRampToValueAtTime(0.0001, at + length);
    tone.connect(level).connect(audio.destination);
    track(tone);
    tone.start(at);
    tone.stop(at + length);
  }

  return {
    /** Runs with the picture: the stream starts at 0.8 s and stops at 1.9 s. */
    pour: safely(() => {
      const audio = open();
      if (!audio) return;
      const start = audio.currentTime + POUR_MS / 1000;
      const clink = audio.currentTime + CLINK_MS / 1000;
      const length = 1.15;
      const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
      const data = noise.getChannelData(0);
      for (let at = 0; at < data.length; at += 1) data[at] = Math.random() * 2 - 1;
      const source = audio.createBufferSource();
      source.buffer = noise;
      // A filling cup sounds higher as the space above the coffee gets smaller.
      const cup = audio.createBiquadFilter();
      cup.type = "bandpass";
      cup.Q.value = 3.5;
      cup.frequency.setValueAtTime(480, start);
      cup.frequency.exponentialRampToValueAtTime(1500, start + length);
      const level = audio.createGain();
      level.gain.setValueAtTime(0.0001, start);
      level.gain.exponentialRampToValueAtTime(0.22, start + 0.12);
      level.gain.setValueAtTime(0.22, start + length - 0.2);
      level.gain.exponentialRampToValueAtTime(0.0001, start + length);
      source.connect(cup).connect(level).connect(audio.destination);
      track(source);
      source.start(start);
      note(audio, 1870, clink, 0.5, 0.07);
      note(audio, 2790, clink, 0.3, 0.035);
    }),
    /** Two soft low notes. It is a question from the guest, not a buzzer. */
    wrong: safely(() => {
      const audio = open();
      if (!audio) return;
      const start = audio.currentTime + LOW_NOTES_MS / 1000;
      note(audio, 262, start, 0.28, 0.08);
      note(audio, 311, start + 0.22, 0.42, 0.08);
    }),
    setOn(next) {
      on = next;
      if (!on) silence();
    },
    close,
  };
}
