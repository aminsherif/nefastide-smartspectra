import assert from "node:assert/strict";
import { test } from "node:test";
import { SEAT_GOOD, seatWords } from "../camera/face-place.mjs";
import { TURN_PHONE } from "../camera/picture.mjs";
import { CUPS_CALIBRATION_MS } from "../face-engine/engine.mjs";
import { poseForPrompt, calibrationCue } from "../mirror/sentence.mjs";
import { SIGN_MS, roundCue } from "../practice/round.mjs";
import { LINE_COUNTDOWN_MS } from "./flow.mjs";
import { MAKE_FACE, glance, seatGlance } from "./glance.mjs";
import { CUPS } from "./story.mjs";

const NOW = { mode: "ready", heard: true, away: "", block: "", seating: false, seat: "", pose: /** @type {const} */ ("neutral"), leftMs: CUPS_CALIBRATION_MS, lineLeftMs: 0, cup: CUPS[0], chinUp: false, nods: 0 };

test("beside the picture stand the line, the face, and the seconds of the real clock", () => {
  for (const cup of CUPS) {
    const ready = glance({ ...NOW, cup });
    assert.deepEqual([ready.big, ready.small, ready.timer], [cup.line, MAKE_FACE[cup.wants], null]);
    const seen = [];
    for (let at = 0; at < LINE_COUNTDOWN_MS + SIGN_MS; at += 500) {
      const cue = roundCue(at, LINE_COUNTDOWN_MS);
      assert.ok(cue);
      const { timer, big } = glance({ ...NOW, cup, mode: cue.signNow ? "sign" : "count", lineLeftMs: cue.leftMs });
      assert.equal(big, cup.line);
      assert.ok(timer);
      if (!cue.signNow) assert.equal(String(timer.left), cue.text);
      seen.push(`${timer.word} ${timer.left}`);
    }
    assert.deepEqual([...new Set(seen)], ["Ready 2", "Ready 1", "Sign 4", "Sign 3", "Sign 2", "Sign 1"]);
  }
});

test("the calibration counts each face down on its own, on the same clock", () => {
  const seen = [];
  for (let at = 0; at < CUPS_CALIBRATION_MS; at += 100) {
    const cue = calibrationCue(at, CUPS_CALIBRATION_MS);
    assert.ok(cue);
    const { big, timer } = glance({ ...NOW, mode: "calibrate", pose: poseForPrompt(cue.text), leftMs: cue.leftMs });
    assert.ok(timer);
    seen.push(`${big} ${timer.left}`);
  }
  assert.deepEqual([...new Set(seen)], ["Still face", "Brows up"].flatMap((face) => [3, 2, 1].map((left) => `${face} ${left}`)));
});

test("what goes wrong is said beside the picture too, and every text is short", () => {
  assert.equal(glance({ ...NOW, mode: "sign", away: "Your guest can't see your face." }).big, "Your guest can't see your face.");
  assert.equal(glance({ ...NOW, mode: "sign", block: "No face found." }).small, "No face found.");
  assert.equal(glance({ ...NOW, mode: "sign", chinUp: true }).small, "Chin down");
  assert.equal(glance({ ...NOW, mode: "sign", cup: CUPS[2], chinUp: true }).small, "Shake your head");
  assert.deepEqual([0, 1, 2].map((nods) => glance({ ...NOW, mode: "sign", nods, cup: CUPS[1] }).small), ["Nod twice", "Once more", "Good"]);
  assert.equal(glance({ ...NOW, mode: "ready", nods: 1, cup: CUPS[1] }).small, "Nod twice");
  const seats = [
    { steps: 40, place: "", small: true },
    { steps: 200, place: "low", small: false },
    { steps: 200, place: "high", small: false },
    { steps: 200, place: "side", small: false },
  ].map((seat) => seatGlance(seatWords(/** @type {any} */ (seat))));
  assert.deepEqual(seats, ["Come closer", "Face too low", "Face too high", "Move to the middle"]);
  assert.equal(seatGlance(`${TURN_PHONE} Your face is larger that way.`), "Turn your phone sideways");
  assert.equal(seatGlance(SEAT_GOOD), "Good. Stay there.");
  for (const words of [...seats, ...Object.values(MAKE_FACE), ...CUPS.map((cup) => cup.line)]) assert.ok(words.split(" ").length <= 4, words);
});
