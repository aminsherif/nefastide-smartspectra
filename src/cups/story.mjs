// @ts-check
/**
 * Three Cups. You host a coffee ceremony and sign one line for each cup.
 * The guest answers what your face said, so a wrong face has a consequence
 * and not a mark. Only the face is read. The hands are never checked.
 */

/** @typedef {"up" | "lowered" | "shake" | "nod"} HeadOrBrow */
/** @typedef {HeadOrBrow | "neutral"} FaceSaid */
/** @typedef {"waiting" | "asking" | "pleased" | "puzzled" | "leaving"} Mood */
/** @typedef {{ heard: string, guest: string, mood: Mood, why: string }} Reaction */
/**
 * @typedef {{
 *   id: "abol" | "tona" | "baraka",
 *   name: string,
 *   amharic: string,
 *   order: string,
 *   round: string,
 *   rule: string,
 *   goal: string,
 *   line: string,
 *   wants: HeadOrBrow,
 *   reads: "brows" | "head",
 *   retry: string,
 *   reactions: Record<FaceSaid, Reaction>,
 * }} Cup
 */

/** Fewer readings than this in one line means the guest did not really see you. */
export const MIN_LINE_FRAMES = 20;

/** @type {FaceSaid[]} */
export const FACES = ["neutral", "up", "lowered", "shake", "nod"];

/** @type {Record<FaceSaid, string>} */
export const FACE_NAME = {
  neutral: "neutral face",
  up: "raised brows",
  lowered: "lowered brows",
  shake: "head shake",
  nod: "nod",
};

export const CUPS_NOTE =
  "American Sign Language in an Ethiopian setting. No signer has checked this scene. Kindib reads your face only, not your hands.";

/** What the three cups are, for a person who has never seen an Ethiopian coffee ceremony. */
export const CEREMONY_LINE =
  "In Ethiopia, coffee is served in three rounds. Staying for the third is part of being a good guest.";
/** Why they are in this game. */
export const ROUNDS_TITLE = "Three rounds, three face rules:";

/** @type {Cup[]} */
export const CUPS = [
  {
    id: "abol",
    name: "Abol",
    amharic: "አቦል",
    order: "First cup",
    round: "first",
    rule: "Raised brows ask a yes or no question.",
    goal: "Ask if your guest wants coffee.",
    line: "YOU WANT COFFEE",
    wants: "up",
    reads: "brows",
    retry: "Ask again",
    reactions: {
      up: {
        heard: "Do you want coffee?",
        guest: "Yes, please!",
        mood: "pleased",
        why: "Your raised brows made it a yes or no question.",
      },
      neutral: {
        heard: "You want coffee.",
        guest: "Oh, do I?",
        mood: "puzzled",
        why: "With a neutral face the same signs are a statement. Raise your brows to ask.",
      },
      lowered: {
        heard: "A question, but not a yes or no one.",
        guest: "Sorry, what are you asking me?",
        mood: "puzzled",
        why: "Lowered brows go with words like WHERE and WHAT. Raise them for yes or no.",
      },
      shake: {
        heard: "You don't want coffee.",
        guest: "I don't? I was hoping for some.",
        mood: "puzzled",
        why: "A head shake makes the line negative. Keep your head still and raise your brows.",
      },
      nod: {
        heard: "Yes, you want coffee.",
        guest: "You seem very sure about me.",
        mood: "puzzled",
        why: "A nod agrees with the line. It does not ask. Raise your brows to ask.",
      },
    },
  },
  {
    id: "tona",
    name: "Tona",
    amharic: "ቶና",
    order: "Second cup",
    round: "second",
    rule: "Lowered brows go with WHERE.",
    goal: "Ask your guest where the sugar is.",
    line: "SUGAR WHERE",
    wants: "lowered",
    reads: "brows",
    retry: "Ask again",
    reactions: {
      lowered: {
        heard: "Where is the sugar?",
        guest: "Right there, by the pot.",
        mood: "pleased",
        why: "Your lowered brows went with WHERE and asked the question.",
      },
      neutral: {
        heard: "Sugar. Where.",
        guest: "Are you asking me?",
        mood: "puzzled",
        why: "The sign WHERE is there, but your face is not asking. Frown: pull your brows down and together.",
      },
      up: {
        heard: "Where is the sugar? I'll tell you.",
        guest: "Go on, tell me. Where is it?",
        mood: "puzzled",
        why: "Raised brows on WHERE can look like a question you answer yourself. Lower them.",
      },
      shake: {
        heard: "No sugar.",
        guest: "No sugar? I'll have it plain, then.",
        mood: "puzzled",
        why: "A head shake reads as a no. Keep your head still and lower your brows.",
      },
      nod: {
        heard: "Yes, sugar.",
        guest: "Yes, please. But where is it?",
        mood: "puzzled",
        why: "A nod agrees. It does not ask. Lower your brows to ask.",
      },
    },
  },
  {
    id: "baraka",
    name: "Baraka",
    amharic: "በረካ",
    order: "Third cup",
    round: "third, the blessing",
    rule: "A head shake says no.",
    goal: "Your guest asks if the coffee is finished. Tell them no.",
    line: "NO",
    wants: "shake",
    reads: "head",
    retry: "Answer again",
    reactions: {
      shake: {
        heard: "No, it isn't finished.",
        guest: "Then I'll stay for baraka.",
        mood: "pleased",
        why: "Your head shake said no, so your guest stayed for the last cup.",
      },
      nod: {
        heard: "Yes, it's finished.",
        guest: "Then I should go. Thank you for the coffee.",
        mood: "leaving",
        why: "Your nod said yes, so your guest got up. Shake your head to say no.",
      },
      neutral: {
        heard: "No answer.",
        guest: "I'll ask again. Is it finished?",
        mood: "asking",
        why: "Your face did not answer. Shake your head to say no.",
      },
      up: {
        heard: "A question back.",
        guest: "I asked you first. Is it finished?",
        mood: "asking",
        why: "Raised brows ask. Shake your head to answer no.",
      },
      lowered: {
        heard: "A question back.",
        guest: "What is it? Is it finished or not?",
        mood: "asking",
        why: "Lowered brows ask too. Shake your head to answer no.",
      },
    },
  },
];

/**
 * @param {unknown} value
 * @returns {value is HeadOrBrow}
 */
function isSignal(value) {
  return value === "up" || value === "lowered" || value === "shake" || value === "nod";
}

/**
 * What the face said during one line. The face engine already waited for each
 * signal to hold, so the one that lasted longest wins. A question is read from
 * the brows first and an answer from the head first, because people often move
 * both. Null means the face was not seen well enough to answer.
 * @param {{
 *   reads: "brows" | "head",
 *   events: { name: unknown, phase: unknown, startMs: number, endMs: number | null }[],
 *   frames: number,
 *   lineMs: number,
 *   lost?: boolean,
 * }} input
 * @returns {FaceSaid | null}
 */
export function faceSaid(input) {
  if (input.lost === true || !(input.frames >= MIN_LINE_FRAMES)) return null;
  /** @type {Record<HeadOrBrow, number>} */
  const held = { up: 0, lowered: 0, shake: 0, nod: 0 };
  /** @type {Partial<Record<HeadOrBrow, number>>} */
  const open = {};
  for (const event of input.events) {
    if (!isSignal(event.name)) continue;
    if (event.phase === "start") open[event.name] = event.startMs;
    const from = open[event.name];
    if (event.phase === "end" && from != null) {
      held[event.name] += Math.max(1, (event.endMs ?? input.lineMs) - from);
      delete open[event.name];
    }
  }
  for (const name of /** @type {HeadOrBrow[]} */ (Object.keys(open))) {
    held[name] += Math.max(1, input.lineMs - (open[name] ?? 0));
  }
  /** @param {HeadOrBrow} a @param {HeadOrBrow} b @returns {HeadOrBrow | null} */
  const longer = (a, b) => (held[a] === 0 && held[b] === 0 ? null : held[a] >= held[b] ? a : b);
  const brows = longer("up", "lowered");
  const head = longer("shake", "nod");
  return (input.reads === "head" ? (head ?? brows) : (brows ?? head)) ?? "neutral";
}

/**
 * @typedef {{
 *   index: number,
 *   said: (FaceSaid | null)[][],
 *   served: boolean[],
 *   over: boolean,
 *   noFrown?: boolean,
 * }} Story
 */

/** `noFrown` means that the calibration could not read a frown, so the cup that needs one is left out. */
const FROWN_CUP = CUPS.findIndex((cup) => cup.wants === "lowered");

/** After this many calibrations refused only for the frown, a person may go on without it. */
export const FROWN_TRIES = 3;

/** The way on, under the reason of the last refusal. */
export const FROWN_OFFER = `Or go on without the frown. ${CUPS[FROWN_CUP].name}, the cup that needs it, is then left out and never counts as served.`;

/** Said before the first cup, so nobody waits for that cup. */
export const FROWN_CUP_AHEAD = `Your frown is not read, so ${CUPS[FROWN_CUP].name} will be left out.`;

/** Said after it, and in the ending. */
export const FROWN_CUP_OUT = `Kindib could not read your frown, so ${CUPS[FROWN_CUP].name} was left out.`;

/** The cup was left out because the frown was not read. A cup that was served before stays served. @param {Story} story @param {number} at */
export function leftOut(story, at) {
  return story.noFrown === true && at === FROWN_CUP && !story.served[at];
}

/**
 * A calibration has just been taken. Once the ceremony is past the cup for the
 * frown, a later calibration does not change what happened to it.
 * @param {Story} story
 * @param {boolean} frownRead
 * @returns {Story}
 */
export function afterCalibration(story, frownRead) {
  if (story.over || story.index > FROWN_CUP) return story;
  const next = { ...story, noFrown: !frownRead };
  return next.noFrown && next.index === FROWN_CUP ? nextCup(next) : next;
}

/** @returns {Story} */
export function startStory() {
  return { index: 0, said: CUPS.map(() => []), served: CUPS.map(() => false), over: false };
}

/** @param {Story} story */
export function currentCup(story) {
  return CUPS[Math.min(story.index, CUPS.length - 1)];
}

/**
 * What just happened to the cup, in words.
 * @param {Story} story
 * @returns {string}
 */
export function cupCue(story) {
  const cup = CUPS[story.index];
  if (story.said[story.index].at(-1) === cup.wants) return `Coffee poured. ${cup.name} is served.`;
  return story.served[story.index] ? `No new coffee. ${cup.name} was served.` : "No coffee poured. The cup stays empty.";
}

/**
 * The guest reacts to one line. A cup that was served stays served.
 * An unseen face changes nothing except the record.
 * @param {Story} story
 * @param {FaceSaid | null} said
 * @returns {{ story: Story, reaction: Reaction | null, served: boolean }}
 */
export function speak(story, said) {
  if (story.over) return { story, reaction: null, served: false };
  const cup = currentCup(story);
  const served = said === cup.wants;
  return {
    story: {
      ...story,
      said: story.said.map((list, at) => (at === story.index ? [...list, said] : list)),
      served: story.served.map((done, at) => (at === story.index ? done || served : done)),
    },
    reaction: said == null ? null : cup.reactions[said],
    served,
  };
}

/** @param {Story} story @returns {Story} */
export function nextCup(story) {
  if (story.over) return story;
  if (story.index >= CUPS.length - 1) return { ...story, over: true };
  const next = { ...story, index: story.index + 1 };
  return leftOut(next, next.index) ? nextCup(next) : next;
}

/**
 * Every answer a guest can give: each face before the cup is served, each other
 * face after it, and the right face after each other one. The last two set two
 * faces side by side, in the order they were made. A screen uses them to keep
 * room for the longest one.
 * @returns {{ story: Story, reaction: Reaction }[]}
 */
export function everyAnswer() {
  return CUPS.flatMap((cup, index) => {
    const start = { ...startStory(), index };
    const served = speak(start, cup.wants).story;
    const others = FACES.filter((face) => face !== cup.wants).map((face) => speak(start, face).story);
    return FACES.flatMap((face) =>
      (face === cup.wants ? [start, ...others] : [start, served]).map((from) => ({
        story: speak(from, face).story,
        reaction: cup.reactions[face],
      })),
    );
  });
}

/**
 * How the guest looks now. At the end, a guest who was sent away stays away.
 * @param {Story} story
 * @param {Reaction | null} reaction
 * @returns {Mood}
 */
export function guestMood(story, reaction) {
  if (story.over) {
    const at = CUPS.length - 1;
    if (story.served[at]) return "pleased";
    return story.said[at].at(-1) === "nod" ? "leaving" : "waiting";
  }
  if (reaction) return reaction.mood;
  return currentCup(story).id === "baraka" ? "asking" : "waiting";
}

/**
 * How the guest looks while you are still signing. This is only a look. The
 * answer still waits for the end of the line, so nobody gets up to leave yet.
 * @param {Story} story
 * @param {FaceSaid} seen
 * @returns {Mood}
 */
export function liveMood(story, seen) {
  if (story.over || seen === "neutral") return guestMood(story, null);
  return seen === currentCup(story).wants ? "pleased" : "puzzled";
}

/**
 * Two different faces on the same line, and what the guest understood each
 * time. One of the two is the face that worked. Null until both were seen.
 * @param {Story} story
 * @returns {{ line: string, rows: { face: FaceSaid, heard: string }[] } | null}
 */
export function sameSigns(story) {
  if (story.over) return null;
  const cup = currentCup(story);
  const seen = story.said[story.index];
  const last = seen.at(-1);
  if (last == null) return null;
  const before = seen.filter((said) => said != null && said !== last && (said === cup.wants || last === cup.wants)).at(-1);
  if (before == null) return null;
  return { line: cup.line, rows: [before, last].map((face) => ({ face, heard: cup.reactions[face].heard })) };
}

/**
 * What to show beside a served cup. Two faces the guest saw, or, when the first
 * face was right, what the same line says without it. `untried` marks that one.
 * @param {Story} story
 * @returns {{ line: string, rows: { face: FaceSaid, heard: string, untried?: boolean }[] } | null}
 */
export function twoMeanings(story) {
  const pair = sameSigns(story);
  if (pair || story.over) return pair;
  const cup = currentCup(story);
  if (story.said[story.index].at(-1) !== cup.wants) return null;
  /** @type {FaceSaid} */
  const other = cup.reads === "head" ? "nod" : "neutral";
  return {
    line: cup.line,
    rows: [
      { face: other, heard: cup.reactions[other].heard, untried: true },
      { face: cup.wants, heard: cup.reactions[cup.wants].heard },
    ],
  };
}

/** @param {Story} story */
export function endingLine(story) {
  const cups = story.served.filter(Boolean).length;
  if (leftOut(story, FROWN_CUP)) return `${cups === 0 ? "No cup was" : cups === 1 ? "One cup was" : "Two cups were"} served. ${FROWN_CUP_OUT}`;
  if (cups === CUPS.length) return "All three cups were served. Your guest stayed to the end.";
  if (cups === 0) return "No cup was served this time. The pot is still warm.";
  return `${cups === 1 ? "One cup was" : "Two cups were"} served. The pot is still warm.`;
}

/**
 * One row per cup about what the guest saw and answered. No score and no percent.
 * `faces` is the end of the list of tries, without repeats in a row. `answer` is
 * the guest's own words to the face that worked, or to the last one seen.
 * @param {Story} story
 */
export function storyRecord(story) {
  return CUPS.map((cup, at) => {
    const said = story.said[at];
    const seen = said.filter((face) => face != null);
    const answered = story.served[at] ? cup.wants : seen.at(-1);
    return {
      id: cup.id,
      name: cup.name,
      order: cup.order,
      line: cup.line,
      wants: cup.wants,
      served: story.served[at],
      leftOut: leftOut(story, at),
      tries: said.length,
      faces: said.filter((face, index) => index === 0 || face !== said[index - 1]).slice(-3),
      answer: answered ? cup.reactions[answered].guest : "",
      saw: leftOut(story, at)
        ? "Left out. Your frown was not read."
        : said.length === 0
          ? "Skipped."
          : `Your guest saw: ${said.map((face) => (face == null ? "face not seen" : FACE_NAME[face])).join(", then ")}.`,
    };
  });
}
