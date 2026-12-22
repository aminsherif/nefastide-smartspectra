// @ts-check

/**
 * Spoken breath cues and the status lines that must not cut them off.
 * A missing device voice is decided here too, so the screen can show captions.
 */

/**
 * @typedef {"phase" | "status"} SpeechKind
 * @typedef {{ text: string, locale: "en" | "am" | "om", kind: SpeechKind }} SpeechItem
 * @typedef {{ current: SpeechItem | null, queue: SpeechItem[] }} SpeechState
 */

/**
 * @param {unknown} locale
 * @returns {"en" | "am" | "om"}
 */
function speechLocale(locale) {
  if (locale === "am" || locale === "om") return locale;
  return "en";
}

/**
 * @param {unknown} item
 * @returns {SpeechItem | null}
 */
function asSpeechItem(item) {
  if (!item || typeof item !== "object") return null;
  const record = /** @type {{ text?: unknown, locale?: unknown, kind?: unknown }} */ (item);
  const text = typeof record.text === "string" ? record.text.trim() : "";
  if (!text) return null;
  return {
    text,
    locale: speechLocale(record.locale),
    kind: record.kind === "phase" ? "phase" : "status",
  };
}

/** @returns {SpeechState} */
export function emptySpeechState() {
  return { current: null, queue: [] };
}

/** Status lines waiting on a breath cue. Older ones drop so a live session cannot recite a stale pile. */
export const STATUS_QUEUE_CAP = 3;

/**
 * Phase cues speak now. They may interrupt a status line.
 * A status line waits behind a phase cue instead of cancelling it.
 * A status line may still replace another status line.
 * @param {SpeechState | null | undefined} state
 * @param {unknown} item
 * @returns {{ state: SpeechState, cancel: boolean, speak: SpeechItem | null }}
 */
export function planSpeech(state, item) {
  const current = asSpeechItem(state?.current);
  /** @type {SpeechItem[]} */
  const queue = [];
  for (const entry of Array.isArray(state?.queue) ? state.queue : []) {
    const next = asSpeechItem(entry);
    if (next) queue.push(next);
  }
  const incoming = asSpeechItem(item);
  if (!incoming) return { state: { current, queue }, cancel: false, speak: null };

  if (incoming.kind === "phase") {
    return {
      state: { current: incoming, queue: queue.filter((entry) => entry.kind === "status") },
      cancel: current != null,
      speak: incoming,
    };
  }

  if (current?.kind === "phase") {
    const tail = queue[queue.length - 1];
    if (tail && tail.kind === "status" && tail.text === incoming.text) {
      return { state: { current, queue }, cancel: false, speak: null };
    }
    const waiting = [...queue.filter((entry) => entry.kind === "status"), incoming];
    return {
      state: { current, queue: waiting.slice(-STATUS_QUEUE_CAP) },
      cancel: false,
      speak: null,
    };
  }

  if (current?.kind === "status" && current.text === incoming.text && queue.length === 0) {
    return { state: { current, queue }, cancel: false, speak: null };
  }
  if (current) {
    return { state: { current: incoming, queue: [] }, cancel: true, speak: incoming };
  }
  return { state: { current: incoming, queue }, cancel: false, speak: incoming };
}

/**
 * The current utterance finished. The next queued line may speak.
 * @param {SpeechState | null | undefined} state
 * @returns {{ state: SpeechState, speak: SpeechItem | null }}
 */
export function speechFinished(state) {
  /** @type {SpeechItem[]} */
  const queue = [];
  for (const entry of Array.isArray(state?.queue) ? state.queue : []) {
    const next = asSpeechItem(entry);
    if (next) queue.push(next);
  }
  const speak = queue.shift() ?? null;
  return { state: { current: speak, queue }, speak };
}

/**
 * @param {unknown} lang
 * @returns {string}
 */
function langTag(lang) {
  return String(lang || "")
    .trim()
    .toLowerCase();
}

/**
 * Voices whose language tag can speak this locale.
 * An exact tag wins over a same-language sibling.
 * @param {unknown} voices
 * @param {unknown} lang
 * @returns {unknown[]}
 */
export function voicesForLang(voices, lang) {
  const tag = langTag(lang);
  if (!tag) return [];
  const base = tag.split("-")[0] ?? tag;
  const list = Array.isArray(voices) ? voices : [];
  return list.filter((voice) => {
    if (!voice || typeof voice !== "object") return false;
    const voiceLang = langTag(/** @type {{ lang?: unknown }} */ (voice).lang);
    if (!voiceLang) return false;
    return voiceLang === tag || voiceLang === base || voiceLang.startsWith(`${base}-`);
  });
}

/**
 * Prefer an exact language tag, then any voice for that language.
 * @param {unknown} voices
 * @param {unknown} lang
 * @returns {{ lang?: string, name?: string } | null}
 */
export function pickVoice(voices, lang) {
  const tag = langTag(lang);
  const matches = voicesForLang(voices, lang);
  const exact = matches.find((voice) => {
    return langTag(/** @type {{ lang?: unknown }} */ (voice).lang) === tag;
  });
  const chosen = exact ?? matches[0] ?? null;
  if (!chosen || typeof chosen !== "object") return null;
  const record = /** @type {{ lang?: unknown, name?: unknown }} */ (chosen);
  return {
    lang: typeof record.lang === "string" ? record.lang : undefined,
    name: typeof record.name === "string" ? record.name : undefined,
  };
}

/**
 * @param {unknown} voices
 * @param {unknown} lang
 */
export function hasMatchingVoice(voices, lang) {
  return voicesForLang(voices, lang).length > 0;
}

/**
 * Show the captions note only after the voice list has been read,
 * when spoken cues are on and this language has no voice.
 * A list that has not loaded yet is not a warning.
 * @param {{ checked?: unknown, speechOn?: unknown, voices?: unknown, lang?: unknown } | null | undefined} input
 */
export function showCaptionFallback(input) {
  if (!input || input.checked !== true || input.speechOn !== true) return false;
  return !hasMatchingVoice(input.voices, input.lang);
}
