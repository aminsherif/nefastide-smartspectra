import assert from "node:assert/strict";
import test from "node:test";
import {
  CEREMONY_LINE,
  CUPS,
  FACES,
  MIN_LINE_FRAMES,
  cupCue,
  currentCup,
  afterCalibration,
  endingLine,
  leftOut,
  everyAnswer,
  faceSaid,
  guestMood,
  liveMood,
  nextCup,
  sameSigns,
  speak,
  startStory,
  storyRecord,
  twoMeanings,
} from "./story.mjs";
import { createFaceEngine, CALIBRATION_MS } from "../face-engine/engine.mjs";
import { calibrationCue, poseForPrompt } from "../mirror/sentence.mjs";

/** @param {string} name @param {number} startMs @param {number | null} endMs */
function held(name, startMs, endMs) {
  const start = { name, phase: "start", startMs, endMs: null };
  return endMs == null ? [start] : [start, { name, phase: "end", startMs, endMs }];
}
/** @param {any[]} events @param {"brows" | "head"} [reads] */
const read = (events, reads = "brows") => faceSaid({ reads, events, frames: 90, lineMs: 4000 });

test("every cup has a reaction for every face, and exactly one serves it", () => {
  assert.deepEqual(CUPS.map((cup) => cup.wants), ["up", "lowered", "shake"]);
  for (const cup of CUPS) {
    assert.deepEqual(Object.keys(cup.reactions).sort(), [...FACES].sort());
    const pleased = FACES.filter((face) => cup.reactions[face].mood === "pleased");
    assert.deepEqual(pleased, [cup.wants]);
    for (const face of FACES) {
      const reaction = cup.reactions[face];
      assert.ok(reaction.heard && reaction.guest && reaction.why);
      assert.doesNotMatch(Object.values(reaction).join(" "), /correct|incorrect|score|%/i);
    }
  }
});

test("no movement is a neutral face, and an unseen face is not", () => {
  assert.equal(read([]), "neutral");
  assert.equal(faceSaid({ reads: "brows", events: [], frames: MIN_LINE_FRAMES - 1, lineMs: 4000 }), null);
  assert.equal(
    faceSaid({ reads: "brows", events: held("up", 0, null), frames: 90, lineMs: 4000, lost: true }),
    null,
  );
});

test("the signal held longest is what the guest saw", () => {
  assert.equal(read(held("up", 500, null)), "up");
  assert.equal(read([...held("lowered", 0, 400), ...held("up", 900, 3900)]), "up");
  assert.equal(read([...held("up", 0, 300), ...held("lowered", 500, null)]), "lowered");
  assert.equal(read([...held("up", 0, 600), ...held("lowered", 700, 1600), ...held("up", 1700, 2500)]), "up");
});

test("a question is read from the brows and an answer from the head", () => {
  const both = [...held("up", 0, 1500), ...held("nod", 200, 3000)];
  assert.equal(read(both, "brows"), "up");
  assert.equal(read(both, "head"), "nod");
  const no = [...held("lowered", 0, null), ...held("shake", 500, 1800)];
  assert.equal(read(no, "head"), "shake");
  assert.equal(read(held("shake", 0, 900), "brows"), "shake");
});

test("a flat face leaves the cup empty and raised brows fill it", () => {
  const flat = speak(startStory(), "neutral");
  assert.equal(flat.served, false);
  assert.equal(flat.reaction?.guest, "Oh, do I?");
  assert.deepEqual(flat.story.served, [false, false, false]);
  const asked = speak(flat.story, "up");
  assert.equal(asked.served, true);
  assert.deepEqual(asked.story.served, [true, false, false]);
  assert.deepEqual(asked.story.said[0], ["neutral", "up"]);
});

test("a nod sends the guest away and a head shake keeps them", () => {
  const last = nextCup(nextCup(startStory()));
  assert.equal(currentCup(last).id, "baraka");
  assert.equal(speak(last, "nod").reaction?.mood, "leaving");
  assert.equal(speak(last, "shake").served, true);
  assert.equal(guestMood(last, null), "asking");
  assert.equal(guestMood(nextCup(speak(last, "nod").story), null), "leaving");
  assert.equal(guestMood(nextCup(speak(last, "shake").story), null), "pleased");
  assert.equal(guestMood(nextCup(last), null), "waiting");
});

test("the guest looks up while you sign but never leaves before the line ends", () => {
  for (let story = startStory(); !story.over; story = nextCup(story)) {
    const { wants } = currentCup(story);
    assert.equal(liveMood(story, "neutral"), guestMood(story, null));
    for (const face of FACES) {
      if (face !== "neutral") assert.equal(liveMood(story, face), face === wants ? "pleased" : "puzzled");
    }
  }
});

test("the same signs are compared only after two faces, one of them the right one", () => {
  const first = speak(startStory(), "neutral").story;
  assert.equal(sameSigns(startStory()), null);
  assert.equal(sameSigns(first), null);
  assert.equal(sameSigns(speak(first, "nod").story), null);
  const both = speak(speak(first, null).story, "up").story;
  assert.deepEqual(sameSigns(both), {
    line: "YOU WANT COFFEE",
    rows: [
      { face: "neutral", heard: "You want coffee." },
      { face: "up", heard: "Do you want coffee?" },
    ],
  });
  assert.equal(sameSigns(speak(both, null).story), null);
  assert.deepEqual(sameSigns(speak(both, "neutral").story)?.rows.map((row) => row.face), ["up", "neutral"]);
  assert.equal(sameSigns(nextCup(both)), null);
});

test("a served cup always shows two meanings, and says which face was not tried", () => {
  let story = startStory();
  for (const cup of CUPS) {
    assert.equal(twoMeanings(story), null);
    const pair = twoMeanings(speak(story, cup.wants).story);
    assert.equal(pair?.line, cup.line);
    assert.deepEqual(pair?.rows.map((row) => row.untried === true), [true, false]);
    assert.equal(pair?.rows[1].face, cup.wants);
    for (const row of pair?.rows ?? []) assert.equal(row.heard, cup.reactions[row.face].heard);
    story = nextCup(speak(story, cup.wants).story);
  }
  assert.equal(twoMeanings(story), null);
  const wrong = speak(startStory(), "neutral").story;
  assert.equal(twoMeanings(wrong), null);
  const both = speak(wrong, "up").story;
  assert.deepEqual(twoMeanings(both), sameSigns(both));
});

test("an unseen face gets no reaction and serves nothing", () => {
  const unseen = speak(startStory(), null);
  assert.equal(unseen.reaction, null);
  assert.equal(unseen.served, false);
  assert.match(storyRecord(unseen.story)[0].saw, /face not seen/);
});

test("the story ends after the third cup and says what was served", () => {
  let story = startStory();
  for (const cup of CUPS) story = nextCup(speak(story, cup.wants).story);
  assert.equal(story.over, true);
  assert.match(endingLine(story), /All three cups/);
  assert.equal(nextCup(story), story);
  assert.equal(speak(story, "up").reaction, null);
  const skipped = nextCup(nextCup(nextCup(speak(startStory(), "up").story)));
  assert.match(endingLine(skipped), /^One cup was served/);
  assert.deepEqual(storyRecord(skipped).map((row) => row.served), [true, false, false]);
  assert.equal(storyRecord(skipped)[2].saw, "Skipped.");
  assert.match(endingLine(nextCup(nextCup(nextCup(startStory())))), /^No cup/);
});

/** A made-up face. @param {{ raise?: number, lower?: number, turn?: number, nod?: number }} move */
function points(move) {
  const list = Array.from({ length: 478 }, () => ({ x: 320, y: 240 }));
  const brow = 24 * (1 + (move.raise ?? 0));
  const inner = 28 * (1 - (move.lower ?? 0));
  /** @type {[number, number, number][]} */
  const put = [
    [33, -48, 0], [133, -16, 0], [362, 16, 0], [263, 48, 0], [159, -32, -5], [386, 32, -5],
    [105, -32, -5 - brow], [334, 32, -5 - brow], [55, -inner / 2, -20], [285, inner / 2, -20],
    [10, 0, -60], [152, 0, 100], [234, -65, 10], [454, 65, 10],
    [1, (move.turn ?? 0) * 130, 40 + (move.nod ?? 0) * 160],
  ];
  for (const [at, x, y] of put) list[at] = { x: 320 + x, y: 240 + y };
  return list;
}

test("made-up faces go through the real face engine to the right guest", () => {
  const engine = createFaceEngine();
  let tMs = 0;
  const poses = { neutral: {}, up: { raise: 0.3 }, lowered: { raise: -0.2, lower: 0.12 } };
  for (; tMs < CALIBRATION_MS + 40; tMs += 40) {
    const cue = calibrationCue(Math.min(tMs, CALIBRATION_MS));
    if (cue) engine.calibrate({ tMs, points: points(poses[cue.phase]), stable: true, reset: false }, cue.phase);
  }
  assert.equal(engine.finishCalibration().ok, true);
  /** @param {(at: number) => object} move @param {"brows" | "head"} reads */
  const line = (move, reads) => {
    engine.reset();
    const origin = tMs;
    /** @type {any[]} */
    const events = [];
    let frames = 0;
    for (; tMs - origin < 4000; tMs += 40, frames += 1) {
      const out = engine.push({ tMs, points: points(move(tMs - origin)), stable: true, reset: false });
      for (const event of out.events) {
        events.push({ ...event, startMs: event.startMs - origin, endMs: event.endMs == null ? null : event.endMs - origin });
      }
    }
    return faceSaid({ reads, events, frames, lineMs: 4000 });
  };
  const swing = (/** @type {number} */ at) => 0.08 * Math.sin((at / 600) * 2 * Math.PI);
  assert.equal(line(() => ({}), "brows"), "neutral");
  assert.equal(line((at) => (at > 600 && at < 3000 ? poses.up : {}), "brows"), "up");
  assert.equal(line((at) => (at > 600 ? poses.lowered : {}), "brows"), "lowered");
  assert.equal(line((at) => (at > 500 && at < 2300 ? { turn: swing(at) } : {}), "head"), "shake");
  assert.equal(line((at) => (at > 500 && at < 2300 ? { nod: swing(at) } : {}), "head"), "nod");
});

test("the drawing shows the same face the calibration asks for", () => {
  for (const at of [0, 0.1, 0.4, 0.9].map((part) => part * CALIBRATION_MS)) {
    const cue = calibrationCue(at);
    assert.ok(cue);
    assert.equal(poseForPrompt(cue.text), cue.phase);
  }
});

test("every sound has words that say the same thing", () => {
  const wrong = speak(startStory(), "neutral").story;
  assert.equal(cupCue(wrong), "No coffee poured. The cup stays empty.");
  const poured = speak(wrong, "up").story;
  assert.equal(cupCue(poured), "Coffee poured. Abol is served.");
  assert.equal(cupCue(speak(poured, "nod").story), "No new coffee. Abol was served.");
});

test("the ending keeps each cup's faces and the guest's answer, with nothing made up", () => {
  let story = startStory();
  for (const face of /** @type {const} */ (["neutral", "neutral", null, "up"])) story = speak(story, face).story;
  story = nextCup(speak(nextCup(story), "nod").story);
  const [abol, tona, baraka] = storyRecord(nextCup(story));
  assert.equal(abol.tries, 4);
  assert.deepEqual(abol.faces, ["neutral", null, "up"]);
  assert.equal(abol.answer, CUPS[0].reactions.up.guest);
  assert.equal(tona.served, false);
  assert.equal(tona.answer, CUPS[1].reactions.nod.guest);
  assert.deepEqual([baraka.tries, baraka.faces, baraka.answer], [0, [], ""]);
  const after = speak(speak(startStory(), "up").story, "nod").story;
  assert.equal(storyRecord(after)[0].answer, CUPS[0].reactions.up.guest);
});

test("the room kept for the guest's answer covers every answer a player can get", () => {
  /** @param {import("./story.mjs").Story} story */
  const words = (story) => {
    const pair = twoMeanings(story);
    // Which of the two faces stands first does not change the height.
    const rows = pair?.rows.map((row) => row.heard).sort() ?? [];
    return JSON.stringify([story.index, story.said[story.index].at(-1), pair ? "" : cupCue(story), rows]);
  };
  const kept = new Set(everyAnswer().map(({ story }) => words(story)));
  for (let index = 0; index < CUPS.length; index += 1) {
    for (const one of FACES) {
      const first = speak({ ...startStory(), index }, one);
      assert.ok(kept.has(words(first.story)), `${index} ${one}`);
      for (const two of FACES) {
        const second = speak(first.story, two).story;
        // Two wrong faces show no pair, so the last one reads like a first one.
        assert.ok(kept.has(words(second)), `${index} ${one} ${two}`);
      }
    }
  }
});

test("every cup says which round it is and which face rule it stands for", () => {
  assert.match(CEREMONY_LINE, /three rounds/);
  assert.match(CEREMONY_LINE, /third is part of being a good guest/);
  assert.deepEqual(CUPS.map((cup) => cup.round), ["first", "second", "third, the blessing"]);
  const words = { up: /^Raised brows .*yes or no question/, lowered: /^Lowered brows .*WHERE/, shake: /^A head shake .*no\.$/, nod: /never/ };
  for (const cup of CUPS) assert.match(cup.rule, words[cup.wants]);
});

test("without a frown the second cup is left out and never counts as served", () => {
  let story = afterCalibration(startStory(), false);
  assert.equal(story.index, 0);
  story = nextCup(speak(story, "up").story);
  assert.equal(story.index, 2, "the ceremony goes from the first cup to the third");
  story = nextCup(speak(story, "shake").story);
  assert.equal(story.over, true);
  assert.deepEqual(story.served, [true, false, true]);
  assert.equal(endingLine(story), "Two cups were served. Kindib could not read your frown, so Tona was left out.");
  assert.deepEqual(storyRecord(story).map((cup) => cup.leftOut), [false, true, false]);
  assert.equal(storyRecord(story)[1].saw, "Left out. Your frown was not read.");
});

test("a new calibration changes the frown cup only while the ceremony is not past it", () => {
  const without = afterCalibration(startStory(), false);
  assert.equal(nextCup(afterCalibration(without, true)).index, 1, "a frown read later brings the cup back");
  const past = nextCup(without);
  assert.equal(leftOut(afterCalibration(past, true), 1), true, "it was left out, and that stays true");

  const atCup = nextCup(startStory());
  assert.equal(afterCalibration(atCup, false).index, 2);
  const served = afterCalibration(speak(atCup, "lowered").story, false);
  assert.deepEqual([served.index, leftOut(served, 1), served.served[1]], [2, false, true]);

  const skipped = nextCup(atCup);
  assert.equal(leftOut(afterCalibration(skipped, false), 1), false, "a cup the person skipped stays skipped");
});
