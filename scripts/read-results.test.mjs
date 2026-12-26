// @ts-check
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { addBrowFrame, createBrowReader, holdNumbers, pooledSamples } from "../src/camera/brow-reading.mjs";
import { PROMPT_MS, judgeCameraTest, summarizeBrows, toSavedResult } from "../src/camera/brow-test.mjs";
import { createPointCheck, createPointMap } from "../src/camera/point-check.mjs";
import { toRunReport } from "../src/cups/run-report.mjs";
import { MIN_FROWN_GAP } from "../src/face-engine/engine.mjs";
import { explain } from "./read-results.mjs";

// Every file here is made up. The numbers come from a drawn face, not from a camera.

/** @type {Record<number, [number, number]>} */
const FACE = {
  1: [0, 40], 10: [0, -105], 33: [-60, 0], 55: [-17, -24], 105: [-52, -38], 133: [-24, 1], 152: [0, 120], 159: [-42, -6],
  234: [-95, 20], 263: [60, 0], 285: [17, -24], 334: [52, -38], 362: [24, 1], 386: [42, -6], 454: [95, 20],
};

/** @param {{ up?: number, squeeze?: number, down?: number, turn?: number, lid?: number }} [move] */
function face(move = {}) {
  const points = Array.from({ length: 478 }, (_, index) => ({ x: 320 + (index % 7), y: 240 + (index % 5) }));
  for (const [key, [x, y]] of Object.entries(FACE)) {
    const index = Number(key);
    const brow = [55, 105, 285, 334].includes(index);
    const lid = [159, 386].includes(index);
    points[index] = {
      x: 320 + (index === 55 || index === 285 ? x * (1 - (move.squeeze ?? 0)) : x) + (index === 1 ? (move.turn ?? 0) * 190 : 0),
      y: 240 + y - (brow ? (move.up ?? 0) - (move.down ?? 0) : 0) + (lid ? (move.lid ?? 0) : 0),
    };
  }
  return points;
}

const CYCLE = /** @type {const} */ (["neutral", "raise", "neutral", "lower"]);
const GOOD = { raise: { up: 9 }, lower: { squeeze: 0.1, down: 4 } };

/**
 * A saved Camera test, made by the same code as the real one.
 * @param {{ raise?: object, lower?: object, order?: (points: { x: number, y: number }[]) => { x: number, y: number }[], moved?: number, fps?: number, ended?: string, errors?: object[], map?: boolean, phone?: boolean }} [run]
 */
function cameraTest(run = {}) {
  const reader = createBrowReader();
  const check = createPointCheck();
  const map = createPointMap();
  const size = { width: 640, height: 480 };
  for (let hold = 0; hold < 22; hold += 1) {
    const kind = CYCLE[hold % 4];
    for (let frame = 0; frame < 60; frame += 1) {
      const move = kind === "raise" ? (run.raise ?? GOOD.raise) : kind === "lower" ? (run.lower ?? GOOD.lower) : {};
      const turn = kind !== "neutral" ? (run.moved ?? 0) : 0;
      const points = (run.order ?? ((list) => list))(face({ turn, ...move }));
      check.add({ points, ...size, units: "pixels" });
      map.add(kind, points, size);
      addBrowFrame(reader, hold * PROMPT_MS + 2_000 + frame * 33, kind, points);
    }
  }
  const brows = summarizeBrows(pooledSamples(reader));
  const ended = run.ended ?? "finished";
  const errors = run.errors ?? [];
  const points = check.report();
  const averageFps = run.fps ?? 29.6;
  return toSavedResult({
    ended,
    fps: { average: averageFps, lowest: 24 },
    camera: { mode: "vga-30", given: { width: 640, height: 480 }, measuredFps: 29.9, phone: run.phone },
    errors,
    pointCheck: points,
    brows: { ...brows, framesLeftOut: [...reader.holds.values()].reduce((sum, hold) => sum + hold.moved, 0), holds: holdNumbers(reader) },
    judgment: judgeCameraTest({ ended, averageFps, error14: errors.length > 0, browRaisePct: brows.raisePct, browLowerPct: brows.lowerPct, points }),
    ...(run.map ? { pointMap: map.read() } : {}),
  });
}

/** @param {unknown} file */
function read(file) {
  const found = explain(JSON.parse(JSON.stringify(file)));
  assert.ok(found);
  return { ...found, all: found.findings.map((item) => `${item.what} ${item.act} ${item.look}`).join("\n") };
}

test("a good camera test has nothing to change", () => {
  const found = read(cameraTest());
  assert.equal(found.title, "Camera test: passed.");
  assert.deepEqual(found.findings, []);
  assert.equal(found.good.length, 4);
});

test("wrong points come first, and the map gives the right numbers", () => {
  const shifted = read(cameraTest({ order: (list) => list.map((_, at) => list[(at + list.length - 3) % list.length]), map: true }));
  assert.match(shifted.findings[0].what, /wrong places/);
  assert.match(shifted.findings[0].act, /off by 3: use n plus 3/);
  assert.match(shifted.findings[0].look, /USED_LANDMARKS in src\/face-engine\/geometry\.mjs, line \d+.*seen\.mjs/);
  assert.equal(shifted.findings.length, 1, "brow numbers from wrong points are not explained");
  assert.match(read(cameraTest({ order: (list) => list.slice().reverse(), map: true })).all, /backwards: point n is number 477 minus n/);
  assert.match(read(cameraTest({ order: (list) => list.slice().reverse() })).all, /with the map box ticked/);
  assert.match(read(cameraTest({ order: (list) => list.map(({ x, y }) => ({ x: 640 - x, y })) })).all, /Left and right are swapped.*Swap the numbers/);
});

test("a slow camera is named with its frame rate, and the mark stays", () => {
  const found = read(cameraTest({ fps: 17.2 }));
  assert.match(found.findings[0].what, /17\.2 frames per second and needs 25.*started at 29\.9/);
  assert.match(found.findings[0].look, /camera-mode\.mjs.*vga-30, 640 by 480\. Do not change the 25/);
  const stopped = read(cameraTest({ ended: "error", errors: [{ code: 14 }], fps: 14 }));
  assert.match(stopped.findings[0].what, /Error 14/);
  assert.equal(stopped.title, "Camera test: did not finish.");
});

test("a fast camera on a slow computer is not called a slow camera", () => {
  // The numbers of a real failed check on December 25, 2026, in a made-up file. That version saved no more than this.
  const before = { ...cameraTest(), ended: "check", errors: [{ code: 14, during: "check" }, { code: 14, during: "check" }], fps: { average: 29.46, lowest: 28, sdkPerSecond: 12.96 }, judgment: null };
  const old = read(before);
  assert.match(old.findings[0].what, /computer was too slow for SmartSpectra, and SmartSpectra stopped with Error 14\. The camera is not the reason: it gave 29\.5.*kept up with 13\.0/);
  assert.match(old.findings[0].act, /Best performance.*More light or another camera does not help/);
  assert.doesNotMatch(old.findings[0].what, /camera is too slow/);
  const line = { second: 0, camera: 29.5, offered: 29.4, taken: 13, pageLagMs: 12, sdkCpu: 14.2, onBattery: true, speedLimit: 70 };
  const now = read({ ...before, speed: { cameraFps: 29.5, offeredFps: 29.4, takenFps: 13, lines: [line] } });
  assert.match(now.findings[0].what, /on its battery\. Windows held the processor back to 70%.*14\.2%/);
  assert.match(now.findings[0].look, /dropped inside SmartSpectra/);
  const page = read({ ...before, speed: { cameraFps: 29.5, offeredFps: 13.2, takenFps: 13, lines: [{ ...line, pageLagMs: 480 }] } });
  assert.match(page.findings[0].what, /handed over only 13\.2.*late by up to 480 ms/);
  assert.match(page.findings[0].look, /own page was too slow/);
  // A run report from that version kept the speed of SmartSpectra under the name of the camera.
  const cups = { ...run([]), errors: [{ code: 14, during: "calibration" }], fps: { average: 13 }, speed: undefined };
  assert.match(read(cups).findings[0].what, /computer was too slow.*gave 29\.8.*13\.0/);
  const phone = read(cameraTest({ fps: 17.2, phone: true }));
  assert.match(phone.findings[0].act, /router/);
  assert.match(read({ ...before, fps: {} }).findings[0].what, /cannot say if the camera or the computer/);
});

test("a weak raise and a weak lowering each name their own number", () => {
  const raise = read(cameraTest({ raise: { up: 3 } }));
  assert.equal(raise.findings.length, 1);
  assert.match(raise.findings[0].what, /raise is weak: \d+\.\d%.*Hold by hold/);
  assert.match(raise.findings[0].look, /MIN_BROW_RAISE_PCT in src\/camera\/brow-test\.mjs, line \d+/);
  assert.match(read(cameraTest({ raise: { up: 1, lid: 5 } })).all, /half shut or looking down/);
  const lower = read(cameraTest({ lower: { squeeze: 0.02, down: 6 } }));
  assert.equal(lower.findings.length, 1);
  assert.match(lower.findings[0].what, /lowering is weak: 2\.0%.*did come down by \d+/);
  assert.match(lower.findings[0].look, /MIN_BROW_LOWER_PCT.*"The frown mark" in HANDOFF\.md/);
  assert.match(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "HANDOFF.md"), "utf8"), /^#+ .*The frown mark$/m);
});

test("a lowering that passes here and is too small for Practice is told", () => {
  const found = read(cameraTest({ lower: { squeeze: 0.06, down: 4 } }));
  assert.equal(found.title, "Camera test: passed.");
  // The frown comes 0.017 closer here. A lower mark would have nothing to tell.
  if (MIN_FROWN_GAP <= 0.017) return assert.deepEqual(found.findings, []);
  assert.match(found.all, /Practice and Live mirror ask for more.*Three Cups needs no frown.*MIN_FROWN_GAP in src\/face-engine\/engine\.mjs, line \d+/s);
});

test("a moved head says which way", () => {
  const found = read(cameraTest({ moved: 0.2 }));
  assert.match(found.findings[0].what, /Your head moved in 1\d of 22 holds.*turned to one side/);
  assert.match(found.findings[0].look, /MAX_TURN/);
});

test("a brow that was never read because the head moved gets the right advice", () => {
  const found = read(cameraTest({ raise: { up: 9, turn: 0.2 } }));
  assert.match(found.findings[0].what, /always when you raise/);
  assert.match(found.all, /raise was not measured, because your head moved in every one of those holds.*Keep your chin level/s);
});

test("a dim room and an error say what to do", () => {
  const file = cameraTest({ fps: 21, errors: [{ code: "camera-silent" }] });
  const dim = { ...file, check: { items: [{ id: "light", status: "warn", text: "The light is dim, so turn on a lamp in front of your face." }] } };
  assert.match(read(dim).findings[0].what, /The 15 second check said: The light is dim/);
  assert.match(read(dim).findings[0].act, /^Put a lamp/);
  assert.match(read(file).findings[0].act, /^Plug in the charger/);
  assert.match(read(file).findings[1].act, /Close Teams, Zoom.*restart the laptop.*Restart Camera/);
});

test("a check that did not pass says why", () => {
  const file = toSavedResult({ ended: "check", check: { items: [{ id: "key", status: "fail", text: "SmartSpectra refused the key." }] } });
  const found = read(file);
  assert.equal(found.title, "Camera test: did not start.");
  assert.match(found.findings[0].what, /refused the key/);
});

const PROFILE = {
  medians: { neutralRaise: 0.8, upRaise: 1, loweredRaise: 0.7, neutralInner: 0.28, loweredInner: 0.25, neutralOpening: 0.2, loweredOpening: 0.18 },
  noise: { raise: 0.01, inner: 0.002, opening: 0.01 },
  thresholds: { upEnter: 0.92, upExit: 0.87, lowRaiseEnter: 0.74, lowRaiseExit: 0.77, lowInnerEnter: 0.262, lowInnerExit: 0.27 },
};

/** @param {[number, string | null, object?][]} lines @param {object} [more] */
function run(lines, more = {}) {
  return toRunReport({
    source: "camera",
    finished: true,
    reached: 2,
    camera: { mode: "vga-30", measuredFps: 29.8, given: { width: 640, height: 480 } },
    sdkPerSecond: 28.8,
    speed: { cameraFps: 29.3, offeredFps: 29.2, takenFps: 28.9, lines: [] },
    calibration: PROFILE,
    pointCheck: { verdict: "ok", faults: [] },
    lines: lines.map(([cup, said, line]) => ({ cup, said, lost: false, reason: "", readings: 110, ...line })),
    errors: [],
    ...more,
  });
}

test("a good run has nothing to change", () => {
  const found = read(run([[0, "up"], [1, "nod"], [2, "shake"]]));
  assert.equal(found.title, "Three Cups: finished.");
  assert.deepEqual(found.findings, []);
  assert.match(found.good[0], /3 of 3 cups served, 3 at the first try/);
});

test("each cup that went wrong names its number", () => {
  const weak = { strongest: { up: 0.41, lowered: 0.38, shake: 0.05, nod: 0.03 } };
  const found = read(run([[0, "neutral", weak], [0, "up"], [1, "neutral", weak], [2, "nod", weak]]));
  assert.equal(found.findings.length, 3);
  assert.match(found.findings[0].what, /Abol: the guest needed a brow raise and saw neutral face\. The most you reached was 41%.*takes 60%.*after 2 tries/);
  assert.match(found.findings[0].look, /ENTER_FRAC in src\/face-engine\/engine\.mjs, line \d+/);
  assert.match(found.findings[1].what, /Tona.*needed a nod.*Your head moved 12% of what one nod takes/);
  assert.match(found.findings[2].what, /head shake and saw nod\. Your head hardly moved/);
  const short = read(run([[0, "neutral", { strongest: { up: 0.9, lowered: 0, shake: 0, nod: 0 } }], [1, "nod"], [2, "shake"]]));
  assert.match(short.findings[0].what, /big enough \(90%.*did not last 250 ms/);
});

/** A file from before the nod replaced the frown. @param {[number, string | null, object?][]} lines @param {object} [more] */
function oldRun(lines, more) {
  const file = run(lines, more);
  const { nod: _nod, ...rest } = file;
  return { ...rest, cups: file.cups.map((cup, at) => (at === 1 ? { ...cup, line: "SUGAR WHERE", targetFace: "lowered brows" } : cup)) };
}

test("a missed nod is told how many were seen", () => {
  const of = (/** @type {object} */ more) => read(run([[1, "neutral", more]])).findings.find((item) => /needed a nod/.test(item.what));
  assert.match(of({ nods: 1, strongest: { up: 0, lowered: 0, shake: 0, nod: 0.6 } })?.what ?? "", /saw one nod, and it takes 2 in a row/);
  assert.match(of({ nods: 0, strongest: { up: 0, lowered: 0, shake: 0, nod: 0.6 } })?.what ?? "", /did not go down and up again quickly/);
  assert.match(of({ nods: 0 })?.look ?? "", /NOD_DOWN in src\/face-engine\/nod\.mjs, line \d+/);
});

test("a cup is told what helps: a level chin, or in an old file a frown or a new calibration", () => {
  const of = (/** @type {number} */ cup, /** @type {object} */ strongest) =>
    read(oldRun([[cup, "neutral", { strongest: { up: 0, lowered: 0, shake: 0, nod: 0, ...strongest } }]])).findings.find((item) => /the guest needed/.test(item.what));
  assert.match(of(0, { up: 0.1, nod: 0.9 })?.act ?? "", /Look straight at the camera/);
  assert.match(of(0, { up: 0.1 })?.what ?? "", /hardly moved: 10%/);
  assert.match(of(1, { lowered: 0.1 })?.act ?? "", /Squeeze your brows together and down/);
  // This calibrated frown is 0.03. Less than half of it would be refused as a calibration.
  assert.match(of(1, { lowered: 0.4 })?.act ?? "", /Frown harder in the line/);
  const big = { ...PROFILE, medians: { ...PROFILE.medians, loweredInner: 0.2 } };
  const again = read(oldRun([[1, "neutral", { strongest: { up: 0, lowered: 0.5, shake: 0, nod: 0 } }]], { calibration: big }));
  assert.match(again.all, /Press Recalibrate and frown there as you do in the line/);
});

test("a run with a lost face, a slow camera, or wrong points says that first", () => {
  assert.match(read(run([[0, null, { lost: true, reason: "I lost the face. Look at the camera." }]])).findings[0].what, /face was lost in 1 of 1 tries/);
  assert.match(read(run([[0, "neutral"]], { speed: { cameraFps: 16, takenFps: 15.8 } })).findings[0].what, /16\.0 frames per second/);
  const wrong = read(run([[0, "neutral"]], { pointCheck: { verdict: "wrong", faults: ["brows", "sides"] } }));
  assert.equal(wrong.findings.length, 1);
  assert.match(wrong.findings[0].what, /wrong places/);
  assert.match(read(run([[0, "up"]], { source: "buttons" })).findings[0].what, /buttons/);
});

test("a calibration that keeps failing says which movement was too small", () => {
  const measured = { samples: { neutral: 40, up: 40, lowered: 40 }, neutralRaise: 0.8, upRaise: 0.95, loweredRaise: 0.7, neutralInner: 0.28, loweredInner: 0.268, upNeeds: 0.02, loweredRaiseNeeds: 0.02, innerNeeds: 0.02 };
  const refused = { reason: "Brows lowered needs more.", measured };
  const stuck = { finished: false, reached: 0, calibration: null };
  const frown = read(run([], { ...stuck, refused: [refused, refused] }));
  assert.equal(frown.findings.length, 1);
  assert.match(frown.findings[0].what, /refused 2 times\. Your inner brows came closer by 0\.012, and it takes 0\.020\.$/);
  assert.match(frown.findings[0].look, /MIN_FROWN_GAP.*"The frown mark" in HANDOFF\.md/);
  const without = read({ ...oldRun([], { ...stuck, refused: [refused, refused, refused] }), frownNotRead: true });
  assert.match(without.findings[0].what, /refused 3 times, and you went on without the frown\./);
  const shaky = read(run([], { ...stuck, refused: [{ ...refused, measured: { ...measured, loweredInner: 0.25, upNeeds: 0.2 } }] }));
  assert.match(shaky.findings[0].what, /refused once\. Your raised brows went up 0\.150, and it takes 0\.200\. .*jumped/);
  assert.match(shaky.findings[0].act, /^Keep your head still/);
  const both = read(run([], { ...stuck, refused: [{ ...refused, measured: { ...measured, innerNeeds: 0.03 } }] }));
  assert.match(both.findings[0].act, /^Squeeze your brows/, "a small frown is not blamed on jumping readings");
  const few = read(run([], { ...stuck, refused: [{ reason: "Not enough", measured: { samples: { neutral: 40, up: 3, lowered: 40 } } }] }));
  assert.match(few.findings[0].what, /too few face readings/);
});

test("the command reads files from disk and refuses others", () => {
  const folder = mkdtempSync(join(tmpdir(), "kindib results "));
  const script = join(dirname(fileURLToPath(import.meta.url)), "read-results.mjs");
  const ask = (/** @type {string[]} */ ...args) =>
    spawnSync(process.execPath, [script, ...args], { encoding: "utf8", timeout: 20_000, cwd: folder, env: { ...process.env, HOME: folder, USERPROFILE: folder } });
  try {
    assert.equal(ask().status, 1);
    writeFileSync(join(folder, "kindib-camera-test-1.json"), JSON.stringify(cameraTest({ raise: { up: 3 } })));
    writeFileSync(join(folder, "kindib-three-cups-1.json"), JSON.stringify(run([[0, "up"], [1, "nod"], [2, "shake"]])));
    const both = ask();
    assert.equal(both.status, 0, both.stderr);
    assert.match(both.stdout, /Camera test: did not pass\.[\s\S]*raise is weak[\s\S]*Three Cups: finished\.[\s\S]*Nothing went wrong/);
    writeFileSync(join(folder, "other.json"), "{}");
    writeFileSync(join(folder, "broken.json"), "{");
    const other = ask(join(folder, "other.json"), join(folder, "broken.json"));
    assert.equal(other.status, 1);
    assert.match(other.stdout, /not a saved Camera test[\s\S]*could not be read/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("a weak frown with half shut eyes on a small face says both, also when the file is from an older version", () => {
  const file = cameraTest({ lower: { squeeze: 0.02, lid: 6 } });
  const old = read(file);
  assert.match(old.all, /half shut in \d of \d frowns/);
  assert.match(old.all, /Keep your eyes open, and squeeze only your brows/);
  assert.doesNotMatch(old.all, /face was small/);
  const small = read({ ...file, brows: { ...file.brows, eyeSteps: 74 } });
  assert.match(small.all, /74 pixels between the outer eye corners, and 100 is good/);
  assert.match(small.all, /Come closer/);
});

test("a run in which only the frown failed says that Three Cups still works", () => {
  const weak = read(cameraTest({ lower: { squeeze: 0.005 } }));
  assert.match(weak.all, /did not pass\. Three Cups does not need the frown/);
  assert.doesNotMatch(read(cameraTest({ lower: { squeeze: 0.005 }, raise: { up: 1 } })).all, /does not stop Three Cups/);
});
