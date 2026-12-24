import assert from "node:assert/strict";
import test from "node:test";
import { AWAY_MS, FIRST_READING_MS, STEP_GAP_MS, awayNotice, createStepGate, resumeAt, waitingLine } from "./flow.mjs";
import { CUPS, nextCup, speak, startStory } from "./story.mjs";

test("a double-click takes one step, and the next real click still works", () => {
  const gate = createStepGate();
  assert.equal(gate(0), true);
  assert.equal(gate(120), false);
  assert.equal(gate(STEP_GAP_MS - 1), false);
  assert.equal(gate(STEP_GAP_MS), true);
});

test("a camera that comes back never asks for a served cup again", () => {
  let story = startStory();
  assert.equal(resumeAt(story).mode, "ready");
  story = speak(story, "neutral").story;
  assert.equal(resumeAt(story).mode, "ready");
  story = speak(story, "up").story;
  assert.deepEqual(resumeAt(story), { mode: "reply", reaction: CUPS[0].reactions.up });
  // Another face on a served cup, or a lost one, does not take the cup away.
  assert.equal(resumeAt(speak(story, "nod").story).reaction, CUPS[0].reactions.nod);
  assert.equal(resumeAt(speak(story, null).story).reaction, CUPS[0].reactions.up);
  assert.equal(resumeAt(nextCup(story)).mode, "ready");
  assert.equal(resumeAt(nextCup(nextCup(nextCup(story)))).mode, "over");
});

test("the wall tells no answer, no picture, and no face apart", () => {
  const seen = { heard: true, silentMs: 0, blockedMs: 0, reason: "I lost the face. Look at the camera.", codeName: "kNoFaceFound" };
  assert.equal(awayNotice(seen), null);
  assert.equal(awayNotice({ ...seen, blockedMs: AWAY_MS - 1 }), null);
  const face = awayNotice({ ...seen, blockedMs: AWAY_MS });
  assert.equal(face?.id, "no-face");
  assert.match(face?.detail ?? "", /privacy shutter/);
  const two = awayNotice({ ...seen, blockedMs: AWAY_MS, codeName: "kMultipleFacesFound", reason: "I can only follow one face." });
  assert.match(two?.detail ?? "", /^I can only follow one face\./);
  assert.doesNotMatch(two?.detail ?? "", /shutter/);
  assert.equal(awayNotice({ ...seen, blockedMs: AWAY_MS, silentMs: AWAY_MS })?.id, "no-picture");
  // The key is checked before the first reading, so the start gets more time and no word about a face.
  const start = { ...seen, heard: false, blockedMs: AWAY_MS, silentMs: FIRST_READING_MS - 1 };
  assert.equal(awayNotice(start), null);
  assert.equal(awayNotice({ ...start, silentMs: FIRST_READING_MS })?.id, "no-answer");
});

test("a run that was left says where it goes on", () => {
  const story = startStory();
  assert.equal(waitingLine(story), null);
  assert.match(waitingLine(nextCup(speak(story, "up").story))?.detail ?? "", /Tona, the second cup/);
});
