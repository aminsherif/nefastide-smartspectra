import assert from "node:assert/strict";
import test from "node:test";
import { createFaceEngine } from "../face-engine/engine.mjs";
import {
  LOOKING_TEXT,
  LOWERED_SENTENCE,
  NEUTRAL_SENTENCE,
  NOD_SENTENCE,
  SHAKE_SENTENCE,
  UP_SENTENCE,
  announceLine,
  calibrationCue,
  mirrorAfterCalibration,
  sentenceFor,
} from "./sentence.mjs";

test("each face state maps to one exact sentence", () => {
  assert.equal(sentenceFor("neutral", 0, null).sentence, NEUTRAL_SENTENCE);
  assert.equal(sentenceFor("neutral", 0, null).text, "YOU LIKE COFFEE.");
  assert.equal(sentenceFor("up", 0, null).sentence, UP_SENTENCE);
  assert.equal(sentenceFor("up", 0, null).text, "YOU LIKE COFFEE?");
  assert.equal(sentenceFor("lowered", 0, null).sentence, LOWERED_SENTENCE);
  assert.equal(sentenceFor("lowered", 0, null).text, "WHAT COFFEE YOU LIKE?");
  assert.equal(sentenceFor("shake", 0, null).sentence, SHAKE_SENTENCE);
  assert.equal(sentenceFor("shake", 0, null).text, "YOU NOT LIKE COFFEE.");
  assert.equal(sentenceFor("nod", 0, null).sentence, NOD_SENTENCE);
  assert.equal(sentenceFor("nod", 0, null).text, "YES, YOU LIKE COFFEE!");
});

test("a shake or nod sentence lingers about one second", () => {
  const shake = sentenceFor("shake", 200, null);
  assert.equal(sentenceFor("neutral", 1199, shake.held).sentence, SHAKE_SENTENCE);
  assert.equal(sentenceFor("neutral", 1200, shake.held).sentence, NEUTRAL_SENTENCE);
  const nod = sentenceFor("nod", 0, null);
  assert.equal(sentenceFor("up", 999, nod.held).sentence, NOD_SENTENCE);
  assert.equal(sentenceFor("up", 1000, nod.held).sentence, UP_SENTENCE);
  const raised = sentenceFor("up", 0, null);
  assert.equal(sentenceFor("neutral", 10, raised.held).sentence, NEUTRAL_SENTENCE);
});

test("unknown shows looking and not a sentence", () => {
  const held = sentenceFor("shake", 0, null).held;
  const lost = sentenceFor("unknown", 100, held);
  assert.equal(lost.sentence, null);
  assert.equal(lost.text, LOOKING_TEXT);
  assert.equal(lost.text, "Looking for your face");
  assert.equal(lost.held, null);
  assert.equal(sentenceFor("unknown", 2000, null).sentence, null);
});

test("announcements wait about one second between changes", () => {
  const first = announceLine(null, NEUTRAL_SENTENCE, 0);
  assert.equal(first.speak, true);
  const soon = announceLine(first, UP_SENTENCE, 999);
  assert.equal(soon.speak, false);
  assert.equal(soon.text, NEUTRAL_SENTENCE);
  const later = announceLine(soon, UP_SENTENCE, 1000);
  assert.equal(later.speak, true);
  assert.equal(later.text, UP_SENTENCE);
  assert.equal(announceLine(later, UP_SENTENCE, 1500).speak, false);
});

test("calibration failure keeps the engine reason and asks for a retry", () => {
  const engine = createFaceEngine();
  const failed = engine.finishCalibration();
  assert.equal(failed.ok, false);
  const view = mirrorAfterCalibration(failed);
  assert.equal(view.calibrated, false);
  assert.equal(view.mode, "retry");
  assert.equal(view.message, failed.reason);
  assert.match(view.message, /Try again/);
  assert.notEqual(view.mode, "live");
  const again = mirrorAfterCalibration({ ok: true });
  assert.equal(again.calibrated, true);
  assert.equal(again.mode, "live");
  assert.equal(calibrationCue(0)?.phase, "neutral");
  assert.equal(calibrationCue(3400)?.phase, "up");
  assert.equal(calibrationCue(6800)?.phase, "lowered");
  assert.equal(calibrationCue(10_000)?.phase, "lowered");
  assert.equal(calibrationCue(10_001), null);
});
