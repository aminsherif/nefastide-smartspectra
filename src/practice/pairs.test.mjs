import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { GRAMMAR_CONTRAST, sentenceFor } from "../mirror/sentence.mjs";
import { DRAFT_BADGE, PRACTICE_CARDS, cardStartLine, cardsFor } from "./cards.mjs";
import { contrastDrill } from "./contrast.mjs";
import { coffeePair, facePair, sawFace } from "./pairs.mjs";

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

/** @param {string} line */
const signs = (line) => line.replace(/[^A-Z ]/g, "");

test("a card that starts is said with its line, and a draft is called a draft", () => {
  for (const card of [...PRACTICE_CARDS, ...contrastDrill("EthSL")]) {
    const line = cardStartLine(card);
    assert.ok(line.endsWith(card.instruction), card.id);
    assert.equal(line.startsWith("Draft card."), card.draft, card.id);
    // An English voice cannot read Amharic.
    if (card.draft) assert.doesNotMatch(line, /\p{Script=Ethiopic}/u, card.id);
  }
});

test("a pair says same signs only when the signs are the same", () => {
  for (const row of GRAMMAR_CONTRAST) {
    if (row.signal === "neutral") continue;
    const pair = coffeePair(/** @type {"up"} */ (row.signal));
    assert.deepEqual(pair.sides.map((side) => side.face), ["neutral", row.signal]);
    const same = signs(row.sentence) === signs(GRAMMAR_CONTRAST[0].sentence);
    assert.equal(pair.sameSigns, same, row.signal);
    assert.equal(/Same signs/.test(pair.change), same, row.signal);
    if (same) continue;
    // Both lines are shown, and the added sign is named.
    assert.deepEqual(pair.sides.map((side) => side.line), [GRAMMAR_CONTRAST[0].sentence, row.sentence]);
    const added = /the sign ([A-Z]+) is added/.exec(pair.change)?.[1] ?? "";
    assert.ok(signs(row.sentence).split(" ").includes(added), row.signal);
    assert.equal(signs(GRAMMAR_CONTRAST[0].sentence).split(" ").includes(added), false, row.signal);
  }
});

test("each card shows its own face and meaning, and two faces never mean the same", () => {
  for (const card of [...PRACTICE_CARDS, ...contrastDrill("ASL"), ...contrastDrill("EthSL")]) {
    const pair = facePair(card);
    assert.ok(pair.sides.some((side) => side.face === card.signal), card.id);
    assert.equal(new Set(pair.sides.map((side) => side.meaning)).size, pair.sides.length, card.id);
    if (card.language === "ASL") assert.ok(pair.change, card.id);
  }
});

test("an Ethiopian Sign Language card claims no comparison and is always a draft", () => {
  const cards = [...cardsFor("EthSL"), ...contrastDrill("EthSL")];
  assert.equal(cards.length, 11);
  for (const card of cards) {
    assert.equal(card.draft, true, card.id);
    const pair = facePair(card);
    assert.equal(pair.sides.length, 1, card.id);
    assert.equal(pair.sameSigns, false, card.id);
    assert.equal(pair.change, "", card.id);
  }
  for (const state of ["neutral", "up", "lowered", "shake", "nod"]) {
    assert.equal(sentenceFor(state, 0, null, "EthSL").draft, true, state);
  }
  // Marking a card as reviewed has to be done in the card data, never by a new label.
  for (const card of PRACTICE_CARDS) assert.equal(card.draft, card.language === "EthSL", card.id);
});

test("there is one draft label, and no screen claims a signer check", () => {
  assert.equal(DRAFT_BADGE, "Draft — awaiting signer review");
  /** @type {string[]} */
  const files = [];
  /** @param {string} dir */
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(tsx|ts|mjs)$/.test(name) && !name.endsWith(".test.mjs")) files.push(full);
    }
  };
  walk(join(root, "src"));
  let labels = 0;
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    labels += text.split("awaiting signer review").length - 1;
    assert.equal(/signer[- ](verified|approved|checked)|(verified|approved|reviewed) by (a|native|deaf)|native signer/i.test(text), false, file);
    // A screen that draws the cards has to draw their mark as well.
    if (file.endsWith(".tsx") && /cardsFor\("EthSL"\)|contrastDrill\("EthSL"\)/.test(text)) assert.match(text, /<DraftMark/, file);
  }
  assert.equal(labels, 1);
});

test("a round points at the face Kindib saw, and at nothing when it cannot say", () => {
  assert.equal(sawFace("up", "seen", false), "up");
  assert.equal(sawFace("up", "late", false), "up");
  assert.equal(sawFace("shake", "returned", false), "shake");
  assert.equal(sawFace("up", "none", false), "neutral");
  assert.equal(sawFace("neutral", "seen", false), "neutral");
  assert.equal(sawFace("up", "wrong", false), null);
  assert.equal(sawFace("up", "none", true), null);
});
