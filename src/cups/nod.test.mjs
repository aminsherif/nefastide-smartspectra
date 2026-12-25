// @ts-check
/**
 * What a nod for yes takes, with made-up heads at 24 and 30 pictures a second.
 * The rates in HANDOFF.md come from the same heads, only more of them. They
 * say nothing about a real camera or face.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { MAX_NOD_MS, NOD_DOWN, createNodCounter } from "../face-engine/nod.mjs";
import { MOVES, rates } from "./nod-sim.mjs";

const PEOPLE = 40;

for (const fps of [30, 24]) {
  test(`at ${fps} pictures a second two clear nods say yes`, () => {
    assert.ok((rates("two nods, 12 to 25 degrees", PEOPLE, fps).nod ?? 0) >= 95);
    assert.ok((rates("three nods, 12 to 25 degrees", PEOPLE, fps).nod ?? 0) >= 95);
  });

  test(`at ${fps} pictures a second nothing else says yes`, () => {
    for (const name of Object.keys(MOVES).filter((item) => !/nods/.test(item))) {
      assert.ok((rates(name, PEOPLE, fps).nod ?? 0) <= (name === "talking" ? 5 : 0), name);
    }
    assert.ok((rates("head shake", PEOPLE, fps).shake ?? 0) >= 95);
    assert.ok((rates("raised brows", PEOPLE, fps, "brows").up ?? 0) >= 95);
  });
}

/** @param {(t: number) => number} move how far down @param {number} [length] @param {number} [neutral] */
function most(move, length = 4000, neutral = 0.5) {
  const counter = createNodCounter();
  let count = 0;
  for (let t = 0; t < length; t += 33) count = Math.max(count, counter.add(t, 0.5 + move(t), neutral).count);
  return count;
}
/** @param {number} deep @param {number} beat @param {number} [from] */
const dips = (deep, beat, from = 300) => (/** @type {number} */ t) => (t < from ? 0 : (deep * (1 - Math.cos((2 * Math.PI * (t - from)) / beat))) / 2);
const upTo = (/** @type {(t: number) => number} */ move, /** @type {number} */ end) => (/** @type {number} */ t) => (t < end ? move(t) : 0);

test("a nod is counted down and up, against the person's own neutral head", () => {
  const deep = NOD_DOWN * 1.5;
  assert.equal(most(upTo(dips(deep, 700), 1000)), 1);
  assert.equal(most(upTo(dips(deep, 700), 1700)), 2);
  assert.equal(most(dips(NOD_DOWN * 0.8, 700)), 0, "too small");
  assert.equal(most(dips(deep, MAX_NOD_MS * 2.5), 9000), 0, "a slow lean, down and up");
  assert.equal(most(dips(deep, 200)), 0, "as quick as a jaw");
  assert.equal(most((t) => -dips(deep, 700)(t)), 0, "a chin that goes up and back is no nod");
  assert.equal(most((t) => (t < 700 ? dips(deep, 700, 0)(t) : t > 2700 && t < 3400 ? dips(deep, 700, 2700)(t) : 0)), 1, "two glances far apart are not two nods");
});
