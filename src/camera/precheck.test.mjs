import assert from "node:assert/strict";
import test from "node:test";
import { describeCameraFailure } from "../tracking/failures.mjs";
import { VALIDATION } from "../tracking/guard.mjs";
import { CHECK_MS, faceSlots, judgePrecheck, pictureLight, preflightRows } from "./precheck.mjs";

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

/** @param {ReturnType<typeof preflightRows>} rows */
function words(rows) {
  return Object.fromEntries(rows.map((row) => [row.id, `${row.state}: ${row.word}`]));
}

test("nothing is called tested before it was measured", () => {
  const before = preflightRows();
  assert.deepEqual(before.map((row) => row.label), ["Camera", "Privacy shutter", "Light", "Your face", "Presage signal", "Frame rate"]);
  assert.ok(before.every((row) => row.state === "not-tested" && row.word === "Not tested"));
  const noKey = words(preflightRows({ check: judgePrecheck({ failureId: "key-missing" }) }));
  assert.equal(noKey.key, "fix: No key");
  for (const id of ["camera", "picture", "light", "face", "fps"]) assert.equal(noKey[id], "not-tested: Not tested", id);
  // With no picture and no code there was no light to read, and that is not a pass.
  const blind = words(preflightRows({ check: judgePrecheck({ ...good(), lights: [], codes: [] }) }));
  assert.equal(blind.light, "not-tested: Not tested");
  assert.equal(blind.picture, "not-tested: Not tested");
});

test("the finished check names the shutter, the light, the face and the signal in plain words", () => {
  const passed = preflightRows({ check: judgePrecheck(good()) });
  assert.ok(passed.every((row) => row.state === "ok"));
  const shut = words(preflightRows({ check: judgePrecheck({ ...good(), lights: [{ mean: 3, spread: 2 }] }) }));
  assert.equal(shut.picture, "fix: Closed or covered");
  assert.equal(shut.face, "not-tested: Not tested");
  const dim = words(preflightRows({ check: judgePrecheck({ ...good(), lights: [{ mean: 35, spread: 20 }], faceTimes: [] }) }));
  assert.equal(dim.light, "look: Needs a change");
  assert.equal(dim.face, "fix: Not found");
  const silent = words(preflightRows({ check: judgePrecheck({ ...good(), answered: false }) }));
  assert.equal(silent.key, "fix: No answer");
});

test("live rows say what is true now and never pass or fail anything", () => {
  const waiting = preflightRows({ live: { nowMs: 0 } });
  assert.ok(waiting.every((row) => row.state === "live"));
  assert.equal(words(waiting).face, "live: Waiting");
  const live = { nowMs: 5000, opened: true, answered: true, lights: [{ mean: 120, spread: 50 }], codes: [], faceTimes: [4800] };
  assert.equal(words(preflightRows({ live })).face, "live: Seen now");
  assert.equal(words(preflightRows({ live: { ...live, nowMs: 6000 } })).face, "live: Not seen now");
  assert.equal(words(preflightRows({ live: { ...live, lights: [{ mean: 3, spread: 2 }] } })).picture, "live: Black picture now");
  assert.ok(preflightRows({ live }).every((row) => !/\d/.test(row.word)));
});
