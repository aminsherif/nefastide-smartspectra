import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  LOWERED_SENTENCE,
  NEUTRAL_SENTENCE,
  NOD_SENTENCE,
  SHAKE_SENTENCE,
  UP_SENTENCE,
} from "../mirror/sentence.mjs";
import { ETHSL_DISCLAIMER, ruleLabel } from "./cards.mjs";
import { contrastDrill } from "./contrast.mjs";
import { missedCardIds, noteResult, resultStatus, sessionCounts, sessionLine } from "./progress.mjs";

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

test("each practice signal has one grammar rule", () => {
  assert.equal(ruleLabel("up"), "Yes/no question: brows up");
  assert.equal(ruleLabel("lowered"), "Wh-question: brows lowered");
  assert.equal(ruleLabel("shake"), "Negation: head shake");
  assert.equal(ruleLabel("nod"), "Affirmation: nod");
  assert.equal(ruleLabel("neutral"), "Statement: neutral face");
  assert.equal(ruleLabel("other"), "");
});

test("the contrast drill walks one idea from neutral to nod", () => {
  const asl = contrastDrill("ASL");
  assert.deepEqual(
    asl.map((card) => [card.prompt, card.signal]),
    [
      [NEUTRAL_SENTENCE, "neutral"],
      [UP_SENTENCE, "up"],
      [LOWERED_SENTENCE, "lowered"],
      [SHAKE_SENTENCE, "shake"],
      [NOD_SENTENCE, "nod"],
    ],
  );
  assert.ok(asl.every((card) => card.draft === false));
  const eth = contrastDrill("EthSL");
  assert.deepEqual(
    eth.map((card) => card.signal),
    ["neutral", "up", "lowered", "shake", "nod"],
  );
  assert.equal(eth[0]?.prompt, "Neutral face: statement.");
  assert.equal(eth[1]?.prompt, "ቡና ይፈልጋሉ?");
  assert.equal(eth[2]?.prompt, "ስምዎ ማን ነው?");
  assert.equal(eth[3]?.prompt, "አልገባኝም።");
  assert.equal(eth[4]?.prompt, "አዎ፣ ዝግጁ ነኝ።");
  assert.ok(eth.every((card) => card.draft === true));
  assert.equal(eth.length, 5);
});

test("session progress counts the latest try and retry skips seen cards", () => {
  let results = noteResult({}, "water", "seen");
  results = noteResult(results, "name", "unseen");
  results = noteResult(results, "ready", "not-scored");
  results = noteResult(results, "water", "unseen");
  assert.deepEqual(sessionCounts(results), { tried: 3, seen: 0, notScored: 1 });
  assert.equal(sessionLine(results), "This session: 3 cards tried, 0 seen, 1 not scored.");
  results = noteResult(results, "water", "seen");
  assert.deepEqual(sessionCounts(results), { tried: 3, seen: 1, notScored: 1 });
  assert.deepEqual(missedCardIds(results, ["ready", "water", "name", "extra"]), ["ready", "name"]);
  assert.equal(resultStatus("seen"), "seen");
  assert.equal(resultStatus("late"), "seen");
  assert.equal(resultStatus("returned"), "seen");
  assert.equal(resultStatus("wrong"), "unseen");
  assert.equal(resultStatus("none"), "unseen");
  assert.equal(resultStatus("none", true), "seen");
  assert.equal(resultStatus("seen", false), "unseen");
  const screen = readFileSync(join(root, "src/components/browsup/practice-screen.tsx"), "utf8");
  assert.match(screen, /ruleLabel/);
  assert.match(screen, /Grammar contrast/);
  assert.match(screen, /Retry missed/);
  assert.match(screen, /Contrast /);
  assert.match(screen, /ETHSL_DISCLAIMER/);
  assert.equal(screen.includes("localStorage"), false);
  assert.equal(ETHSL_DISCLAIMER, "Ethiopian Sign Language cards are drafts. A signer must check each one.");
});
