// @ts-check
/**
 * How Three Cups gets from one step to the next, and back after a problem.
 * The other camera screens use the same messages for a face that is not seen.
 * Time comes from the caller.
 */
import { FACE_IN_VIEW } from "../camera/picture.mjs";
import { CUPS, currentCup } from "./story.mjs";

/** A double-click takes one step. The next button often stands where the last one was. */
export const STEP_GAP_MS = 500;

/**
 * From the press to "Sign now". The line is under the camera picture before the press, with
 * no time limit, so this only has to cover moving from the keyboard to signing.
 */
export const LINE_COUNTDOWN_MS = 2000;

/** With no usable face for this long, the wall says what to do. */
export const AWAY_MS = 5000;

/** The first reading takes longer, because the key is checked first. After this the wall says why it waits. */
export const FIRST_READING_MS = 8000;

/** SmartSpectra itself gives up after about 30 seconds of starting. Until then a restart would only begin the wait again. */
export const ANSWER_MS = 35_000;

/** How often the reason for a missing face is looked for again. */
export const LOOK_AGAIN_MS = 2000;

/**
 * What a screen calls its own side of the message.
 * @typedef {{ title: string, goesOn: string, button: string }} AwayWords
 * @typedef {{ id: "waiting" | "no-answer" | "no-picture" | "no-face", title: string, detail: string }} AwayNotice
 * `waiting` ends by itself, so it has no button.
 * @typedef {{ picture: boolean, cause: string }} PictureNow `picture` is false while the camera sends none, and `cause` says why no face is found
 */

export const RESTART_LABEL = "Restart Camera";

const GUEST_WORDS = Object.freeze({
  title: "Your guest can't see your face.",
  goesOn: "The ceremony goes on when your face is back.",
  button: RESTART_LABEL,
});

/** @param {string} goesOn @param {string} [button] @returns {AwayWords} */
export function kindibWords(goesOn, button = RESTART_LABEL) {
  return { title: "Kindib can't see your face.", goesOn, button };
}

/**
 * @param {number} [gapMs]
 * @returns {(now: number) => boolean} true when this step may be taken
 */
export function createStepGate(gapMs = STEP_GAP_MS) {
  let last = -Infinity;
  return (now) => {
    if (now - last < gapMs) return false;
    last = now;
    return true;
  };
}

/**
 * Where the ceremony goes on once the camera is back. A served cup stays served,
 * so nobody has to sign that line again.
 * @param {import("./story.mjs").Story} story
 * @returns {{ mode: "over" | "reply" | "ready", reaction: import("./story.mjs").Reaction | null }}
 */
export function resumeAt(story) {
  if (story.over) return { mode: "over", reaction: null };
  if (!story.served[story.index]) return { mode: "ready", reaction: null };
  const cup = currentCup(story);
  return { mode: "reply", reaction: cup.reactions[story.said[story.index].at(-1) ?? cup.wants] };
}

/**
 * What the wall says while no line can be signed. Null means it is too early to
 * say anything. It clears by itself when the face is back.
 * @param {{ heard: boolean, silentMs: number, blockedMs: number, reason: string, codeName: string } & Partial<PictureNow>} seen
 * `heard` is false until the first reading of this camera start, and `silentMs`
 * is the time since the last reading of any kind, with or without a face.
 * @param {AwayWords} [words]
 * @returns {AwayNotice | null}
 */
export function awayNotice(seen, words = GUEST_WORDS) {
  if (!seen.heard) {
    if (seen.silentMs < FIRST_READING_MS) return null;
    if (seen.picture === false) {
      return {
        id: "no-picture",
        title: "The camera is on, but it sends no picture.",
        detail: `If it is a phone, unlock it and check that Windows still shows it as connected. Then press ${words.button}.`,
      };
    }
    if (seen.silentMs < ANSWER_MS) {
      return {
        id: "waiting",
        title: "SmartSpectra is still getting ready.",
        detail: "It checks your key over the internet first. On a slow connection that can take half a minute. Kindib goes on by itself.",
      };
    }
    return {
      id: "no-answer",
      title: "SmartSpectra has not answered.",
      detail: `Check the internet connection, then press ${words.button}.`,
    };
  }
  if (seen.silentMs >= AWAY_MS) {
    return {
      id: "no-picture",
      title: "The camera picture stopped.",
      detail: `Check that the camera is plugged in, or that the phone is unlocked and connected, and that no other app is using it. If the picture does not come back, press ${words.button}.`,
    };
  }
  if (seen.blockedMs < AWAY_MS) return null;
  const dark = seen.codeName === "kNoFaceFound" || seen.codeName === "kTooDark";
  // The picture was looked at and nothing is wrong with it, so the light is not the first thing to try.
  const unknown = seen.picture !== true ? "Open the camera's privacy shutter, add light, and look at the camera." : seen.codeName === "kTooDark" ? "Turn on a lamp in front of your face." : FACE_IN_VIEW;
  return {
    id: "no-face",
    title: words.title,
    detail: `${dark ? seen.cause || unknown : seen.reason} ${words.goesOn}`,
  };
}

/**
 * Keeps the times `awayNotice` needs, for one camera start.
 * @param {AwayWords} [words]
 * @param {() => PictureNow} [look] looks at the camera picture. Asked only while something is missing.
 */
export function createAwayWatch(words, look) {
  /** @type {PictureNow | undefined} */
  let picture;
  let lookedAt = -Infinity;
  let heard = false;
  let lastReading = 0;
  /** @type {number | null} */
  let blockedSince = null;
  return {
    /** The camera has just started. @param {number} now */
    open(now) {
      heard = false;
      lastReading = now;
      blockedSince = null;
      picture = undefined;
      lookedAt = -Infinity;
    },
    /** A reading arrived, with or without a face. @param {number} now */
    reading(now) {
      lastReading = now;
      if (heard) return;
      // Until now there was no face to lose.
      heard = true;
      blockedSince = null;
    },
    heard: () => heard,
    /** Nothing is waiting for a face any more. */
    clear() {
      blockedSince = null;
    },
    /**
     * @param {{ status?: string, reason?: string, codeName?: string }} stepped the result of the tracking guard
     * @param {number} now
     * @returns {AwayNotice | null}
     */
    step(stepped, now) {
      if (stepped.status !== "blocked") {
        blockedSince = null;
        return null;
      }
      blockedSince ??= now;
      if (look && now - blockedSince >= AWAY_MS - 100 && now - lookedAt >= LOOK_AGAIN_MS) {
        lookedAt = now;
        picture = look();
      }
      return awayNotice(
        {
          heard,
          silentMs: now - lastReading,
          blockedMs: now - blockedSince,
          reason: stepped.reason || "",
          codeName: stepped.codeName || "",
          ...picture,
        },
        words,
      );
    },
  };
}

/** The wall before the camera is on. A run that was left keeps its place. @param {import("./story.mjs").Story} story */
export function waitingLine(story) {
  if (!story.said.some((list) => list.length > 0)) return null;
  const cup = CUPS[story.index];
  return { title: "Your guest is still here.", detail: `Press Start to go on with ${cup.name}, the ${cup.order.toLowerCase()}.` };
}
