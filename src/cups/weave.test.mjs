import assert from "node:assert/strict";
import test from "node:test";
import { meterMarks } from "../mirror/sentence.mjs";
import { FACES } from "./story.mjs";
import {
  CLOTH_ROWS,
  PANEL_COLUMNS,
  SAMPLE_CLOTH,
  TONE_COLORS,
  TONE_MARKS,
  clothCells,
  clothFaces,
  clothSource,
  pickedMeters,
  clothSummary,
  describeCloth,
  markPath,
  pickedPanel,
  weavePanel,
} from "./weave.mjs";

/** @param {number} ms @param {(at: number) => object} read @param {number} [every] */
function readings(ms, read, every = 40) {
  /** @type {any[]} */
  const list = [];
  for (let tMs = 0; tMs < ms; tMs += every) list.push({ tMs, up: 0, lowered: 0, face: "neutral", ...read(tMs) });
  return list;
}

test("the cloth grows with the line and stops at its edge", () => {
  assert.deepEqual(weavePanel([], 4000), []);
  assert.equal(weavePanel(readings(2000, () => ({})), 4000).length, PANEL_COLUMNS / 2);
  assert.equal(weavePanel(readings(5000, () => ({})), 4000).length, PANEL_COLUMNS);
});

test("raised and lowered brows weave in opposite directions, when they happened", () => {
  const panel = weavePanel(
    readings(4000, (at) => (at < 1000 ? {} : at < 2500 ? { up: 1, face: "up" } : { lowered: 1, face: "lowered" })),
    4000,
  );
  assert.deepEqual(panel[5], { level: 0, face: "neutral" });
  assert.deepEqual(panel[25], { level: 1, face: "up" });
  assert.deepEqual(panel[50], { level: -1, face: "lowered" });
});

test("a slow camera leaves no holes, and a lost face leaves bare thread", () => {
  assert.equal(weavePanel(readings(4000, () => ({}), 100), 4000).includes(null), false);
  const lost = weavePanel(readings(4000, () => ({})).filter((item) => item.tMs < 1000 || item.tMs > 3000), 4000);
  assert.equal(lost[10] === null, false);
  assert.equal(lost[30], null);
  assert.equal(lost[50] === null, false);
});

test("two people who move differently get different cloth, and it is mirrored", () => {
  const early = clothCells(weavePanel(readings(4000, (at) => (at < 1500 ? { up: 1, face: "up" } : {})), 4000));
  const late = clothCells(weavePanel(readings(4000, (at) => (at > 2500 ? { up: 1, face: "up" } : {})), 4000));
  assert.notDeepEqual(early, late);
  const keys = new Set(early.map((cell) => `${cell.x},${cell.y},${cell.tone}`));
  for (const cell of early) assert.ok(keys.has(`${cell.x},${CLOTH_ROWS - 1 - cell.y},${cell.tone}`));
});

test("each face has its own pattern and every stitch stays on the cloth", () => {
  const seen = new Set();
  for (const face of FACES) {
    const cells = clothCells(pickedPanel(face), PANEL_COLUMNS);
    seen.add(JSON.stringify(cells.map((cell) => [cell.x, cell.y])));
    for (const cell of cells) {
      assert.ok(cell.y >= 0 && cell.y < CLOTH_ROWS && Number.isInteger(cell.y));
      assert.ok(cell.x >= PANEL_COLUMNS && cell.x < PANEL_COLUMNS * 2);
    }
  }
  assert.equal(seen.size, FACES.length);
});

test("the cloth is described from its own stitches", () => {
  assert.equal(
    describeCloth(SAMPLE_CLOTH),
    "Woven cloth, 3 of 3 cups woven. Abol: raised brows. Tona: lowered brows. Baraka: head shake.",
  );
  assert.equal(
    describeCloth([pickedPanel("neutral"), [], [null, null]]),
    "Woven cloth, 1 of 3 cups woven. Abol: neutral face. Tona: not woven. Baraka: not woven.",
  );
  assert.equal(describeCloth([]), "Woven cloth, 0 of 3 cups woven. Abol: not woven. Tona: not woven. Baraka: not woven.");
});

test("the description keeps the order of the faces and admits a lost face", () => {
  const panel = weavePanel(
    readings(4000, (at) => (at < 1200 ? { up: 1, face: "up" } : { lowered: 1, face: "lowered" })).filter(
      (item) => item.tMs < 2000 || item.tMs > 3000,
    ),
    4000,
  );
  const [cup] = clothSummary([panel]);
  assert.deepEqual(cup, { name: "Abol", woven: true, bare: "", faces: ["up", "lowered"], gaps: true });
  assert.match(describeCloth([panel]), /Abol: raised brows, then lowered brows, with bare thread where no face was read\./);
  assert.deepEqual(clothFaces([panel]), ["up", "lowered"]);
});

test("every tone has its own stitch, so none depends on color", () => {
  const tones = /** @type {(keyof typeof TONE_MARKS)[]} */ (Object.keys(TONE_MARKS));
  assert.deepEqual([...tones].sort(), Object.keys(TONE_COLORS).sort());
  assert.equal(new Set(tones.map((tone) => markPath(tone, 0, 0))).size, tones.length);
  assert.equal(TONE_COLORS.rim, TONE_COLORS.lowered);
  assert.notDeepEqual(TONE_MARKS.rim, TONE_MARKS.lowered);
  for (const tone of tones) {
    for (const [x, y] of TONE_MARKS[tone]) assert.ok(x >= -0.1 && x <= 1.1 && y >= -0.1 && y <= 1.1, tone);
  }
  assert.equal(markPath("neutral", 2, 3), "M2.2 3.2L2.72 3.2L2.72 3.72L2.2 3.72z");
});

test("a saved cloth says whether a camera made it", () => {
  const picked = clothSource(true);
  const live = clothSource(false);
  assert.equal(picked.label, "Simulated");
  assert.match(picked.note, /no camera/);
  assert.match(picked.file, /simulated/);
  assert.equal(live.label, "Live");
  assert.equal(/live|webcam/i.test(Object.values(picked).join(" ")), false);
  assert.equal(/simulated/i.test(Object.values(live).join(" ")), false);
});

test("the simulated table edge passes only the mark of the picked face", () => {
  const marks = meterMarks();
  const names = /** @type {const} */ (["up", "lowered", "shake", "nod"]);
  for (const face of FACES) {
    assert.ok(names.every((name) => pickedMeters(face, 0)[name] === 0));
    const done = pickedMeters(face, PANEL_COLUMNS);
    for (const name of names) assert.equal(done[name] >= marks[name], name === face, `${face} ${name}`);
  }
});

test("a cloth says that the frown was not read", () => {
  const cloth = [pickedPanel("up"), [], pickedPanel("shake")];
  assert.match(describeCloth(cloth, true), /2 of 3 cups woven\. .*Tona: frown not read\./);
  assert.deepEqual(clothSummary([], true).map((cup) => cup.bare), ["not woven", "frown not read", "not woven"]);
});
