import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { USED_LANDMARKS } from "../camera/brow-test.mjs";
import { seenLines } from "./seen.mjs";

const SIZE = { width: 640, height: 480 };
const points = () => Array.from({ length: 478 }, (_, at) => ({ x: at, y: at / 2 }));

test("the brow lines are mirrored like the picture and scaled to it", () => {
  assert.deepEqual(seenLines(points(), "brows", SIZE, SIZE), [
    [{ x: 535, y: 52.5 }, { x: 585, y: 27.5 }],
    [{ x: 355, y: 142.5 }, { x: 306, y: 167 }],
  ]);
  const half = seenLines(points(), "brows", { width: 1280, height: 960 }, SIZE);
  assert.deepEqual(half[0][0], { x: 640 - 52.5, y: 26.25 });
});

test("the head cup adds the line the nose moves along", () => {
  assert.equal(seenLines(points(), "brows", SIZE, SIZE).length, 2);
  assert.equal(seenLines(points(), "head", SIZE, SIZE).length, 3);
});

test("a missing point draws nothing instead of a line to the corner", () => {
  const broken = points();
  // @ts-expect-error a reading can miss a point
  broken[55] = undefined;
  assert.deepEqual(seenLines(broken, "brows", SIZE, SIZE), []);
  for (const none of [null, undefined, [], "x"]) assert.deepEqual(seenLines(none, "head", SIZE, SIZE), []);
  assert.deepEqual(seenLines(points(), "brows", { width: 0, height: 0 }, SIZE), []);
});

test("every point drawn is one the rules read", () => {
  const source = readFileSync(new URL("./seen.mjs", import.meta.url), "utf8");
  const drawn = [...source.matchAll(/\[([\d, ]+)\]/g)].flatMap((match) => match[1].split(",").map(Number));
  assert.equal(drawn.length, 7);
  for (const index of drawn) assert.ok(USED_LANDMARKS.includes(index), String(index));
});
