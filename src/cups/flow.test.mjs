import assert from "node:assert/strict";
import test from "node:test";
import { ANSWER_MS, AWAY_MS, FIRST_READING_MS, STEP_GAP_MS, awayNotice, createAwayWatch, createStepGate, kindibWords, resumeAt, waitingLine } from "./flow.mjs";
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
  // A restart would only begin the wait again, so nothing asks for one until SmartSpectra has had its time.
  const waiting = awayNotice({ ...start, silentMs: FIRST_READING_MS });
  assert.equal(waiting?.id, "waiting");
  assert.match(waiting?.detail ?? "", /goes on by itself/);
  assert.equal(awayNotice({ ...start, silentMs: ANSWER_MS - 1 })?.id, "waiting");
  const never = awayNotice({ ...start, silentMs: ANSWER_MS });
  assert.equal(never?.id, "no-answer");
  assert.match(never?.detail ?? "", /internet connection, then press Restart Camera/);
  // A camera that never sent a picture is not the fault of the internet.
  const blank = awayNotice({ ...start, silentMs: FIRST_READING_MS, picture: false });
  assert.equal(blank?.id, "no-picture");
  assert.match(blank?.detail ?? "", /phone, unlock it.*press Restart Camera/);
});

test("the reason for a missing face comes from the picture, and is looked for again", () => {
  let looks = 0;
  let cause = "There is a bright window behind you.";
  const watch = createAwayWatch(kindibWords("Practice goes on."), () => ((looks += 1), { picture: true, cause }));
  const lost = { status: "blocked", reason: "I lost the face.", codeName: "kNoFaceFound" };
  watch.open(0);
  let shown = watch.step(lost, 0);
  const run = (/** @type {number} */ from, /** @type {number} */ to) => {
    for (let now = from; now <= to; now += 33) {
      watch.reading(now);
      shown = watch.step(lost, now);
    }
  };
  run(0, AWAY_MS + 100);
  assert.equal(shown?.detail, "There is a bright window behind you. Practice goes on.");
  cause = "";
  run(AWAY_MS + 100, AWAY_MS + 3000);
  assert.match(shown?.detail ?? "", /whole face in view.*eye level/);
  assert.ok(looks <= 3, `${looks} looks`);
});

test("every camera screen gets the same three messages in its own words", () => {
  const words = kindibWords("Practice goes on when your face is back.");
  const watch = createAwayWatch(words);
  const lost = { status: "blocked", reason: "I lost the face. Look at the camera.", codeName: "kNoFaceFound" };
  watch.open(1000);
  assert.equal(watch.heard(), false);
  assert.equal(watch.step(lost, 1500), null);
  assert.equal(watch.step(lost, 1000 + FIRST_READING_MS)?.id, "waiting");
  // The first reading ends the wait, and the time without a face starts from there.
  watch.reading(10_000);
  assert.equal(watch.step(lost, 10_000), null);
  watch.reading(10_000 + AWAY_MS);
  const face = watch.step(lost, 10_000 + AWAY_MS);
  assert.equal(face?.id, "no-face");
  assert.equal(face?.title, "Kindib can't see your face.");
  assert.match(face?.detail ?? "", /privacy shutter.*Practice goes on when your face is back\.$/);
  // No reading at all is a camera problem, not a face problem.
  assert.equal(watch.step(lost, 10_000 + 2 * AWAY_MS)?.id, "no-picture");
  watch.reading(30_000);
  assert.equal(watch.step({ status: "ok" }, 30_000), null);
  assert.equal(watch.step(lost, 30_100), null);
  // A finished round starts the count again.
  watch.clear();
  watch.reading(30_100 + AWAY_MS);
  assert.equal(watch.step(lost, 30_100 + AWAY_MS), null);
});

test("the message names the button that is on the screen", () => {
  const seen = { heard: true, silentMs: AWAY_MS, blockedMs: AWAY_MS, reason: "", codeName: "" };
  assert.match(awayNotice(seen)?.detail ?? "", /press Restart Camera\.$/);
  assert.match(awayNotice(seen, kindibWords("", "Stop and start again"))?.detail ?? "", /press Stop and start again\.$/);
});

test("a run that was left says where it goes on", () => {
  const story = startStory();
  assert.equal(waitingLine(story), null);
  assert.match(waitingLine(nextCup(speak(story, "up").story))?.detail ?? "", /Tona, the second cup/);
});
