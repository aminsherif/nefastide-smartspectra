import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CALIBRATION_MS, createFaceEngine } from "../face-engine/engine.mjs";
import { DRAFT_BADGE } from "../practice/cards.mjs";
import { pushRecentSentence } from "./history.mjs";
import {
  ETHSL_NEUTRAL,
  LOOKING_TEXT,
  LOWERED_SENTENCE,
  NEUTRAL_SENTENCE,
  NOD_SENTENCE,
  SHAKE_SENTENCE,
  UP_SENTENCE,
  announceLine,
  calibrationCue,
  calibrationSummary,
  mirrorAfterCalibration,
  sentenceFor,
  spokenSentence,
} from "./sentence.mjs";

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

test("the statement and the question can be told apart without hearing the question mark", () => {
  const plain = (/** @type {string} */ text) => spokenSentence(text).replace(/[?.!,]/g, "");
  const all = [NEUTRAL_SENTENCE, UP_SENTENCE, LOWERED_SENTENCE, SHAKE_SENTENCE, NOD_SENTENCE];
  assert.equal(new Set(all.map(plain)).size, 5);
  assert.equal(spokenSentence(NEUTRAL_SENTENCE), "Neutral, statement. YOU LIKE COFFEE.");
  assert.equal(spokenSentence(UP_SENTENCE), "Brows up, yes/no question. YOU LIKE COFFEE?");
  assert.equal(spokenSentence(LOOKING_TEXT), LOOKING_TEXT);
});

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
  assert.equal(calibrationCue(CALIBRATION_MS / 3 + 50)?.phase, "up");
  assert.equal(calibrationCue((CALIBRATION_MS * 2) / 3 + 50)?.phase, "lowered");
  assert.equal(calibrationCue(CALIBRATION_MS)?.phase, "lowered");
  assert.equal(calibrationCue(CALIBRATION_MS + 1), null);
});

test("recent sentences keep five changes, newest first", () => {
  let list = pushRecentSentence([], { text: "YOU LIKE COFFEE." }, 0);
  list = pushRecentSentence(list, { text: "YOU LIKE COFFEE." }, 12_000);
  assert.equal(list.length, 1);
  assert.equal(list[0].label, "0:00");
  list = pushRecentSentence(list, { text: "YOU LIKE COFFEE?" }, 12_000);
  list = pushRecentSentence(list, { text: "WHAT COFFEE YOU LIKE?" }, 20_000);
  list = pushRecentSentence(list, { text: "YOU NOT LIKE COFFEE." }, 30_000);
  list = pushRecentSentence(list, { text: "YES, YOU LIKE COFFEE!" }, 40_000);
  list = pushRecentSentence(list, { text: "YOU LIKE COFFEE." }, 75_000);
  assert.deepEqual(
    list.map((item) => item.text),
    [
      "YOU LIKE COFFEE.",
      "YES, YOU LIKE COFFEE!",
      "YOU NOT LIKE COFFEE.",
      "WHAT COFFEE YOU LIKE?",
      "YOU LIKE COFFEE?",
    ],
  );
  assert.equal(list[0].label, "1:15");
  assert.equal(list.at(-1)?.label, "0:12");
  assert.equal(pushRecentSentence(list, { text: "   " }, 80_000), list);
});

test("EthSL maps each face state to a draft card, and ASL stays the coffee set", () => {
  assert.equal(sentenceFor("neutral", 0, null, "ASL").text, NEUTRAL_SENTENCE);
  assert.equal(sentenceFor("up", 0, null, "ASL").text, UP_SENTENCE);
  assert.equal(sentenceFor("lowered", 0, null, "ASL").text, LOWERED_SENTENCE);
  assert.equal(sentenceFor("shake", 0, null, "ASL").text, SHAKE_SENTENCE);
  assert.equal(sentenceFor("nod", 0, null, "ASL").text, NOD_SENTENCE);
  assert.equal(sentenceFor("up", 0, null, "ASL").draft, false);
  const up = sentenceFor("up", 0, null, "EthSL");
  assert.equal(up.amharic, "ቡና ይፈልጋሉ?");
  assert.equal(up.gloss, "Do you want coffee?");
  assert.equal(up.draft, true);
  const lowered = sentenceFor("lowered", 0, null, "EthSL");
  assert.equal(lowered.amharic, "ስምዎ ማን ነው?");
  assert.equal(lowered.gloss, "What is your name?");
  const shake = sentenceFor("shake", 0, null, "EthSL");
  assert.equal(shake.amharic, "አልገባኝም።");
  assert.equal(shake.gloss, "I don't understand.");
  const held = sentenceFor("shake", 0, null, "EthSL");
  assert.equal(sentenceFor("neutral", 500, held.held, "EthSL").amharic, "አልገባኝም።");
  const nod = sentenceFor("nod", 0, null, "EthSL");
  assert.equal(nod.amharic, "አዎ፣ ዝግጁ ነኝ።");
  assert.equal(nod.gloss, "Yes, I'm ready.");
  const neutral = sentenceFor("neutral", 0, null, "EthSL");
  assert.equal(neutral.text, ETHSL_NEUTRAL);
  assert.equal(neutral.amharic, "");
  assert.equal(DRAFT_BADGE, "Draft — awaiting signer review");
  const summary = calibrationSummary({
    medians: { neutralRaise: 0, upRaise: 1, loweredRaise: -1 },
    thresholds: { upEnter: 0.6, lowRaiseEnter: -0.6 },
  });
  assert.equal(
    summary,
    "Calibrated to your face. Your marks sit at 60% of your brow raise and 60% of your brow lowering.",
  );
  assert.equal(calibrationSummary(null), "Calibrated to your face.");
  const mirror = readFileSync(join(root, "src/components/kindib/live-mirror.tsx"), "utf8");
  assert.match(mirror, /language === "EthSL" \? <DraftMark/);
  // A draft line keeps its mark in the list after a switch to ASL.
  assert.match(mirror, /item\.draft \? <DraftMark/);
  assert.equal(pushRecentSentence([], { text: up.text, draft: up.draft }, 0)[0]?.draft, true);
  assert.equal(pushRecentSentence([], { text: UP_SENTENCE, draft: false }, 0)[0]?.draft, false);
  assert.match(mirror, /lang="am"/);
  assert.match(mirror, /Noto Sans Ethiopic/);
  assert.match(mirror, /Recent sentences/);
  assert.match(mirror, /cueLabel/);
  assert.equal(mirror.includes("kindib.prefs"), false);
  assert.equal(mirror.includes("toFixed"), false);
});
