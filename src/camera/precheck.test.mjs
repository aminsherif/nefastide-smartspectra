import assert from "node:assert/strict";
import test from "node:test";
import { describeCameraFailure } from "../tracking/failures.mjs";
import { VALIDATION } from "../tracking/guard.mjs";
import { CHECK_MS, WAIT_MS, faceSlots, judgePrecheck, latestCheck, needsSettings, nextAfterCheck, preflightRows, slowStartLine, testAdvice } from "./precheck.mjs";
import { pictureLight } from "./picture.mjs";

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
    read({ name: "NotFoundError" }),
    read({ code: "camera-silent" }),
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
  assert.deepEqual(before.map((row) => row.label), ["Camera", "Privacy shutter", "Light", "Your face", "Face size and place", "Presage signal", "Frame rate"]);
  assert.ok(before.every((row) => row.state === "not-tested" && row.word === "Not tested"));
  const noKey = words(preflightRows({ check: judgePrecheck({ failureId: "key-missing" }) }));
  assert.equal(noKey.key, "fix: No key");
  for (const id of ["camera", "picture", "light", "face", "seat", "fps"]) assert.equal(noKey[id], "not-tested: Not tested", id);
  // With no picture and no code there was no light to read, and that is not a pass.
  const blind = words(preflightRows({ check: judgePrecheck({ ...good(), lights: [], codes: [] }) }));
  assert.equal(blind.light, "not-tested: Not tested");
  assert.equal(blind.picture, "not-tested: Not tested");
});

test("the finished check names the shutter, the light, the face and the signal in plain words", () => {
  const passed = preflightRows({ check: judgePrecheck({ ...good(), seats: [{ steps: 120, place: "" }] }) });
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

test("a refused key is corrected where it came from", () => {
  const read = (/** @type {string} */ keyFrom) => judgePrecheck({ failureId: "key-rejected", failureCode: 2, keyFrom });
  assert.match(read("env").problems[0], /\.env file/);
  assert.match(read("saved").problems[0], /saved in Settings/);
  assert.equal(needsSettings(read("typed")), true);
  assert.equal(needsSettings(read("saved")), true);
  // Settings cannot change the file, and a slow server is not a wrong key.
  assert.equal(needsSettings(read("env")), false);
  assert.equal(needsSettings(judgePrecheck({ failureId: "offline", failureCode: 5 })), false);
  for (const from of ["env", "saved", "typed"]) assert.equal(words(preflightRows({ check: read(from) })).key, "fix: Key rejected");
});

test("Error 14 behind a closed shutter names the shutter, not the light", () => {
  const read = (/** @type {boolean} */ covered) => judgePrecheck({ failureId: "error14", failureCode: 14, covered }).problems[0];
  assert.match(read(true), /privacy shutter/);
  // Nothing was measured, so neither side is blamed.
  assert.match(read(false), /too few pictures/);
});

test("a slow computer is not blamed on the camera or the light", () => {
  // The numbers of a real failed check: the camera gave 29.5 and SmartSpectra took 13.
  const stopped = judgePrecheck({ failureId: "error14", failureCode: 14, cameraFps: 29.46 });
  assert.equal(stopped.ready, false);
  assert.equal(stopped.fps, 29.46);
  assert.match(stopped.problems[0], /camera is fast enough.*computer is too slow.*Best performance/);
  assert.doesNotMatch(stopped.problems[0], /light|lamp/);
  assert.equal(words(preflightRows({ check: stopped })).fps, "fix: Camera fast, computer slow");
  // Without Error 14 the check passes as before, and says it.
  const slow = judgePrecheck({ ...good(), takenFps: 13 });
  assert.equal(slow.ready, true);
  assert.match(slow.problems[0], /computer is too slow/);
  assert.deepEqual(judgePrecheck({ ...good(), takenFps: 29 }).problems, []);
  // A slow camera still fails, whatever SmartSpectra takes, and a phone is not told to buy a lamp.
  const camera = judgePrecheck({ failureId: "error14", failureCode: 14, cameraFps: 14 });
  assert.match(camera.problems[0], /camera gives 14\.0 frames per second and needs 25, so add light/);
  const phone = judgePrecheck({ failureId: "error14", failureCode: 14, cameraFps: 14, phone: true });
  assert.match(phone.problems[0], /over Wi-Fi.*router/);
  assert.doesNotMatch(phone.problems[0], /add light/);
  const now = { elapsedMs: 20_000, kind: "neutral", recentFps: 29, takenFps: 13, moved: false, raisePct: null, lowerPct: null };
  assert.match(testAdvice(now), /camera is fast enough.*only 13 pictures/);
  assert.match(testAdvice({ ...now, recentFps: 18 }), /camera is slow now: 18.*lamp/);
  assert.equal(testAdvice({ ...now, takenFps: 28 }), "");
});

test("the check waits for a face or an open shutter, and for nothing else", () => {
  const soon = { checkedMs: CHECK_MS, wasCovered: false };
  const noFace = judgePrecheck({ ...good(), faceTimes: [] });
  const shut = judgePrecheck({ ...good(), lights: [{ mean: 3, spread: 2 }] });
  assert.equal(nextAfterCheck(judgePrecheck(good()), soon), "test");
  assert.equal(nextAfterCheck(noFace, soon), "wait");
  assert.equal(nextAfterCheck(shut, soon), "wait");
  assert.equal(nextAfterCheck(noFace, { ...soon, checkedMs: CHECK_MS + WAIT_MS }), "stop");
  assert.equal(nextAfterCheck(judgePrecheck({ ...good(), cameraStamps: stamps(15) }), soon), "stop");
  assert.equal(nextAfterCheck(judgePrecheck({ ...good(), answered: false }), soon), "stop");
  // The camera chose its settings behind the shutter, so it opens again, whatever the rest says.
  assert.equal(nextAfterCheck(shut, { ...soon, wasCovered: true }), "wait");
  assert.equal(nextAfterCheck(judgePrecheck({ ...good(), cameraStamps: stamps(15) }), { ...soon, wasCovered: true }), "reopen");
});

test("someone who sits down late passes the check from the newest seconds", () => {
  const timed = (/** @type {number} */ from, /** @type {any} */ value) => stamps(4).map((at) => ({ at: at + from, value }));
  const seen = {
    startMs: 0,
    answered: true,
    cameraStamps: [...stamps(30), ...stamps(30).map((at) => at + CHECK_MS + 5)],
    faceTimes: /** @type {number[]} */ ([]),
    faceShares: timed(CHECK_MS, 0.2),
    lights: [...timed(0, { mean: 3, spread: 2 }), ...timed(CHECK_MS, { mean: 120, spread: 50 })],
    codes: [...timed(0, VALIDATION.kNoFaceFound), ...timed(CHECK_MS, VALIDATION.kOk)],
  };
  assert.deepEqual(failed(judgePrecheck(latestCheck(seen, CHECK_MS))), ["picture"]);
  const later = { ...seen, faceTimes: stamps(15).map((at) => at + CHECK_MS) };
  assert.equal(judgePrecheck(latestCheck(later, 2 * CHECK_MS)).ready, true);
});

test("a slow start says what it is waiting for, and a quick one says nothing", () => {
  assert.equal(slowStartLine("opening", 2000), "");
  assert.match(slowStartLine("opening", 7000), /shutter/);
  assert.match(slowStartLine("connect", 7000), /key/);
});

test("the 3 minutes give advice while it still helps, slow camera first", () => {
  const fine = { elapsedMs: 90_000, kind: "raise", recentFps: 30, moved: false, raisePct: 22, lowerPct: 7 };
  assert.equal(testAdvice(fine), "");
  assert.match(testAdvice({ ...fine, recentFps: 14.8, moved: true }), /14 frames per second.*lamp/);
  assert.match(testAdvice({ ...fine, moved: true }), /head/);
  assert.match(testAdvice({ ...fine, raisePct: 9 }), /rise 9%/);
  assert.equal(testAdvice({ ...fine, raisePct: 9, kind: "neutral" }), "");
  assert.equal(testAdvice({ ...fine, raisePct: 9, elapsedMs: 20_000 }), "");
  assert.match(testAdvice({ ...fine, kind: "lower", lowerPct: 3 }), /3%/);
  assert.equal(testAdvice({ ...fine, recentFps: null, raisePct: null }), "");
});

test("a missing face names the window, the lens, or the camera that sends nothing", () => {
  const nobody = { ...good(), faceTimes: [], faceShares: [], codes: [] };
  const window = judgePrecheck({ ...nobody, lights: [{ mean: 160, spread: 70, middle: 60, edge: 220 }] });
  assert.equal(window.problems.length, 1);
  assert.match(window.problems[0], /No face was found\. There is a bright window or lamp behind you.*Turn around/);
  assert.equal(window.items.find((item) => item.id === "light")?.status, "warn");
  assert.match(judgePrecheck({ ...nobody, lights: [{ mean: 120, spread: 50, sharp: 0.015 }] }).problems[0], /blurry\. Wipe the camera lens/);
  // The same picture with a face in it is good enough.
  assert.deepEqual(judgePrecheck({ ...good(), lights: [{ mean: 160, spread: 70, middle: 60, edge: 220 }] }).problems, []);
  const blank = (/** @type {boolean} */ phone) => judgePrecheck({ ...good(), cameraStamps: [], phone }).problems[0];
  assert.match(blank(false), /sends no picture, so unplug it/);
  assert.match(blank(true), /phone, unlock it/);
  assert.match(slowStartLine("connect", 7000, false), /no picture has come yet/);
});
