import assert from "node:assert/strict";
import test from "node:test";
import { describeCameraFailure } from "../tracking/failures.mjs";
import { VALIDATION } from "../tracking/guard.mjs";
import { CHECK_MS, faceSlots, judgePrecheck, pictureLight } from "./precheck.mjs";

/** @param {number} fps */
function stamps(fps) {
  /** @type {number[]} */
  const list = [];
  for (let at = 0; at <= CHECK_MS; at += 1000 / fps) list.push(at);
  return list;
}

function good() {
  return {
    startMs: 0,
    endMs: CHECK_MS,
    answered: true,
    cameraStamps: stamps(30),
    faceTimes: stamps(15),
    faceShares: [0.2, 0.2, 0.2],
    lights: [{ mean: 120, spread: 50 }],
    codes: /** @type {unknown[]} */ ([VALIDATION.kOk]),
  };
}

/** @param {ReturnType<typeof judgePrecheck>} result */
function failed(result) {
  return result.items.filter((item) => item.status === "fail").map((item) => item.id);
}

test("a good camera, key, light and face pass with nothing to fix", () => {
  const result = judgePrecheck(good());
  assert.equal(result.ready, true);
  assert.deepEqual(result.problems, []);
  assert.ok(result.fps != null && result.fps > 29);
});

test("a closed shutter gives the shutter sentence and nothing else", () => {
  const black = judgePrecheck({
    ...good(),
    lights: [{ mean: 3, spread: 2 }],
    faceTimes: [],
    cameraStamps: stamps(15),
    codes: [VALIDATION.kTooDark],
  });
  assert.equal(black.ready, false);
  assert.equal(black.problems.length, 1);
  assert.match(black.problems[0], /privacy shutter/);
  assert.deepEqual(failed(black), ["picture"]);
});

test("each start problem names its own fix", () => {
  const read = (/** @type {any} */ input) => {
    const id = describeCameraFailure(input).id;
    const result = judgePrecheck({ failureId: id, failureCode: input.code });
    assert.equal(result.ready, false);
    assert.equal(result.problems.length, 1);
    return result.problems[0];
  };
  const lines = [
    read({ code: "key-missing" }),
    read({ code: 2 }),
    read({ code: 4 }),
    read({ code: 5 }),
    read({ code: "camera-busy" }),
    read({ code: "permission-denied" }),
    read({ code: 14 }),
    read({ code: 8 }),
  ];
  assert.equal(new Set(lines).size, lines.length);
  for (const line of lines) assert.equal(line.split(/[.?!](?:\s|$)/).filter(Boolean).length, 1, line);
});

test("a rate under 25 or a missing face stops the test before it starts", () => {
  const slow = judgePrecheck({ ...good(), cameraStamps: stamps(15) });
  assert.deepEqual(failed(slow), ["fps"]);
  assert.match(slow.problems[0], /needs 25/);
  const empty = judgePrecheck({ ...good(), faceTimes: [] });
  assert.deepEqual(failed(empty), ["face"]);
  const crowd = judgePrecheck({
    ...good(),
    faceTimes: [],
    codes: [VALIDATION.kMultipleFacesFound],
  });
  assert.match(crowd.problems[0], /Two faces/);
  const silent = judgePrecheck({ ...good(), answered: false, faceTimes: [], codes: [] });
  assert.deepEqual(failed(silent), ["key"]);
  assert.match(silent.problems[0], /internet/);
  assert.deepEqual(failed(judgePrecheck({ ...good(), cameraStamps: [] })), ["camera"]);
});

test("dim light and a small face are shown but do not block a camera that keeps up", () => {
  const dim = judgePrecheck({ ...good(), lights: [{ mean: 35, spread: 20 }], faceShares: [0.05] });
  assert.equal(dim.ready, true);
  assert.equal(dim.problems.length, 2);
});

test("brightness and face slots are measured from the samples", () => {
  assert.deepEqual(pictureLight(new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255])), {
    mean: 0,
    spread: 0,
  });
  const half = pictureLight(new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]));
  assert.ok(half != null && Math.abs(half.mean - 127.5) < 0.01 && half.spread > 100);
  assert.equal(pictureLight(null), null);
  assert.equal(faceSlots([100, 200, 600], 0, 2000), 0.5);
  assert.equal(faceSlots([], 0, 0), 0);
});
