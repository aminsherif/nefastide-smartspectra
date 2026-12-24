import assert from "node:assert/strict";
import test from "node:test";
import { ASL_NOTE, DRAFT_BADGE, PRACTICE_CARDS, cardsFor } from "./cards.mjs";
import { roundCue, summarizeRound } from "./round.mjs";

/**
 * @param {"up" | "lowered" | "shake" | "nod"} name
 * @param {"start" | "drop" | "end"} phase
 * @param {number} startMs
 * @param {number | null} dropMs
 * @param {number | null} endMs
 */
function event(name, phase, startMs, dropMs, endMs) {
  const tMs = phase === "drop" ? (dropMs ?? startMs) : phase === "end" ? (endMs ?? startMs) : startMs;
  return { name, phase, tMs, startMs, dropMs, endMs };
}

test("a correct brows-up signal names start, drop, and end", () => {
  const summary = summarizeRound({
    target: "up",
    events: [
      event("up", "start", 600, null, null),
      event("up", "drop", 600, 2100, null),
      event("up", "end", 600, 2100, 2400),
    ],
  });
  assert.equal(summary.kind, "seen");
  assert.equal(summary.text, "Brows went up at 0.6 s, dropped at 2.1 s, ended at 2.4 s.");
  assert.equal(summary.marks[0]?.dropMs, 2100);
  assert.equal(summary.marks[0]?.endMs, 2400);
  assert.equal(summary.text.includes("%"), false);
  assert.equal(/grade|score|emotion|hand/i.test(summary.text + summary.tip), false);
});

test("a late start asks to begin sooner", () => {
  const summary = summarizeRound({
    target: "lowered",
    events: [event("lowered", "start", 2500, null, null)],
  });
  assert.equal(summary.kind, "late");
  assert.match(summary.text, /Brows lowered at 2\.5 s/);
  assert.match(summary.tip, /sooner/);
});

test("a drop that comes back is not an ending", () => {
  const summary = summarizeRound({
    target: "up",
    events: [
      event("up", "start", 400, null, null),
      event("up", "drop", 400, 1000, null),
      event("up", "drop", 400, null, null),
    ],
  });
  assert.equal(summary.kind, "returned");
  assert.match(summary.text, /came back/);
  assert.equal(summary.text.includes("ended"), false);
  assert.equal(summary.marks[0]?.dropMs, null);
  assert.equal(summary.marks[0]?.endMs, null);
});

test("a different signal is named, and none says so", () => {
  const wrong = summarizeRound({
    target: "up",
    events: [event("nod", "start", 500, null, null)],
  });
  assert.equal(wrong.kind, "wrong");
  assert.match(wrong.text, /nod/);
  assert.equal(wrong.text.includes("Brows went up"), false);
  const none = summarizeRound({ target: "shake", events: [] });
  assert.equal(none.kind, "none");
  assert.equal(none.text, "No face signal showed up.");
  assert.equal(none.marks.length, 0);
});

test("shake and nod can both be described", () => {
  const summary = summarizeRound({
    target: "shake",
    events: [
      event("shake", "start", 200, null, null),
      event("shake", "drop", 200, 900, null),
      event("shake", "end", 200, 900, 1400),
      event("nod", "start", 300, null, null),
    ],
  });
  assert.equal(summary.kind, "seen");
  assert.equal(summary.text, "Head shake started at 0.2 s, dropped at 0.9 s, ended at 1.4 s.");
  assert.match(summary.other, /nod/);
  const nod = summarizeRound({
    target: "nod",
    events: [
      event("nod", "start", 100, null, null),
      event("nod", "end", 100, 800, 1200),
    ],
  });
  assert.match(nod.text, /Nod started at 0\.1 s/);
  assert.match(nod.text, /ended at 1\.2 s/);
});

test("the deck has six ASL cards and six draft EthSL cards", () => {
  const asl = cardsFor("ASL");
  const eth = cardsFor("EthSL");
  assert.equal(PRACTICE_CARDS.length, 12);
  assert.equal(asl.length, 6);
  assert.equal(eth.length, 6);
  assert.ok(asl.every((card) => card.draft === false));
  assert.ok(eth.every((card) => card.draft === true));
  assert.deepEqual(
    eth.map((card) => card.prompt),
    [
      "ቡና ይፈልጋሉ?",
      "ዛሬ ትምህርት አለ?",
      "መጸዳጃ ቤት የት ነው?",
      "ስምዎ ማን ነው?",
      "አልገባኝም።",
      "አዎ፣ ዝግጁ ነኝ።",
    ],
  );
  assert.equal(eth[0]?.meaning, "Do you want coffee?");
  assert.equal(DRAFT_BADGE, "Draft — awaiting signer review");
  assert.match(ASL_NOTE, /face only/);
  assert.match(ASL_NOTE, /not the hands/);
  assert.match(ASL_NOTE, /No signer has reviewed/);
  assert.equal(roundCue(0)?.text, "3");
  assert.equal(roundCue(1000)?.text, "2");
  assert.equal(roundCue(2000)?.text, "1");
  assert.equal(roundCue(3000)?.text, "Sign now");
  assert.equal(roundCue(3000)?.signNow, true);
  assert.equal(roundCue(6999)?.phase, "sign");
  assert.equal(roundCue(7000)?.phase, "done");
  // Three Cups counts from 2, and the signing time is the same.
  assert.deepEqual(
    [0, 999, 1000, 1999, 2000, 5999, 6000].map((ms) => roundCue(ms, 2000)?.text),
    ["2", "2", "1", "1", "Sign now", "Sign now", "Done"],
  );
});
