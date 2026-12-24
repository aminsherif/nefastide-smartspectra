// @ts-check
import assert from "node:assert/strict";
import test from "node:test";
import { createRecentSentences } from "./history.mjs";

/** @param {ReturnType<typeof createRecentSentences>} recent */
const lines = (recent) => recent.list().map((item) => `${item.label} ${item.text}`);

test("a camera restart keeps the recent sentences, and their clock goes on", () => {
  const recent = createRecentSentences();
  recent.frame(50_000);
  recent.push({ text: "YOU LIKE COFFEE." });
  recent.frame(62_000);
  recent.push({ text: "YOU LIKE COFFEE?" });
  recent.restart();
  assert.deepEqual(lines(recent), ["0:12 YOU LIKE COFFEE?", "0:00 YOU LIKE COFFEE."]);
  // The new camera session counts from its own zero.
  recent.frame(0);
  assert.equal(recent.push({ text: "YOU LIKE COFFEE?" }), false);
  recent.frame(3_000);
  assert.equal(recent.push({ text: "YOU LIKE COFFEE." }), true);
  assert.deepEqual(lines(recent), ["0:15 YOU LIKE COFFEE.", "0:12 YOU LIKE COFFEE?", "0:00 YOU LIKE COFFEE."]);
});

test("a second restart before any frame changes nothing", () => {
  const recent = createRecentSentences();
  recent.frame(1_000);
  recent.push({ text: "A" });
  recent.frame(9_000);
  recent.restart();
  recent.restart();
  recent.frame(500);
  recent.push({ text: "B" });
  assert.deepEqual(lines(recent), ["0:08 B", "0:00 A"]);
});

test("clearing empties the list and its clock, and a draft stays marked", () => {
  const recent = createRecentSentences();
  recent.frame(0);
  recent.frame(20_000);
  recent.push({ text: "A" });
  recent.clear();
  assert.deepEqual(recent.list(), []);
  recent.frame(90_000);
  recent.push({ text: "B", draft: true });
  assert.deepEqual(lines(recent), ["0:00 B"]);
  assert.equal(recent.list()[0].draft, true);
});
