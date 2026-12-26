/**
 * Plays Three Cups from the calibration to the end, with a nod for the second cup: a still face, one nod,
 * a head shake, and then two nods. It keeps to the times of the script in RECORDING.md and reads the saved report.
 * A stand-in for SmartSpectra sends drawn points. Nothing here is a real face.
 *
 *   npx electron scripts/nod-smoke.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { face } from "../src/camera/made-face.mjs";
import { openKindib, play, prepare, until, wait } from "./smoke-tools.mjs";

let doing = "neutral";
let since = 0;
/** @param {string} next */
const does = (next) => {
  doing = next;
  since = Date.now();
};
/** The phone stands above and beside the screen, so the resting head is turned and tipped a little. */
const points = () => {
  const t = Date.now() - since;
  const nods = doing === "nod" ? 2 : doing === "one nod" ? 1 : 0;
  const dip = t < nods * 700 ? (1 - Math.cos((2 * Math.PI * t) / 700)) / 2 : 0;
  return face({
    scale: 13,
    yaw: 12 + (doing === "shake" ? 14 * Math.sin(Date.now() / 90) : 0),
    pitch: 6 + 18 * dip,
    lift: doing === "up" ? 0.6 : 0,
  }).map(({ x, y }) => ({ x: Math.round(x + Math.random()), y: Math.round(y + Math.random()) }));
};
const { reportFile } = prepare({ workMs: 15, points }, "device-count=1,fps=30");

async function run() {
  const { js, text, press, click, reads, shoot } = await openKindib();
  const learning = setInterval(async () => {
    const next = /Raise your eyebrows/.test(await text().catch(() => "")) ? "up" : "neutral";
    if (next !== doing) does(next);
  }, 80);
  await press("3");
  await click("Start");
  await reads(/Hold\s+\d/, 20_000);
  const began = Date.now();
  await reads(/Sign the line/, 12_000);
  assert.ok(Date.now() - began < 6_500, "the calibration is two faces of 2.5 seconds");
  clearInterval(learning);
  does("neutral");
  await wait(400);
  assert.doesNotMatch(await text(), /frown|lowered/i);

  /** From here the clock of the video runs. The rail and the brows take the first 9 seconds. */
  const start = Date.now() - 9_000;
  const till = (/** @type {number} */ second) => wait(Math.max(0, start + second * 1000 - Date.now()));
  const inTime = (/** @type {number} */ second) => assert.ok(Date.now() - start < second * 1000, `${((Date.now() - start) / 1000).toFixed(1)} seconds, and the script says ${second}`);
  /** @param {string} button @param {string} move @param {RegExp} answer */
  const line = async (button, move, answer) => {
    // A press within half a second of the last one is taken as a double-click.
    await wait(600);
    await click(button);
    await reads(/Sign\s+4/, 6_000);
    await wait(500);
    does(move);
    await reads(answer, 9_000);
    does("neutral");
  };
  await till(10);
  await line("Sign the line", "neutral", /Oh, do I\?/);
  inTime(21);
  await till(21);
  await line("Ask again", "up", /Yes, please/);
  inTime(32);
  await till(32);
  await click("Next cup");
  await reads(/Your guest asks if there is sugar\. Tell them yes\.[^]*SUGAR\s+Nod twice/);
  await shoot("nod-1-ready");
  await till(34);
  await line("Sign the line", "nod", /Good\. I like it sweet/);
  inTime(44);
  await wait(1_500);
  await shoot("nod-2-served");
  await till(44);
  await click("Next cup");
  await till(46);
  await line("Sign the line", "shake", /Then I'll stay for baraka/);
  inTime(56);
  await till(56);
  await click("Finish");
  await reads(/All three cups were served/);
  await wait(1_000);
  await shoot("nod-3-end");
  console.log("ok - all three cups fit the times of the script in RECORDING.md");

  // Once more for the second cup alone: everything that is not a nod for yes.
  await wait(600);
  await click("Start over");
  await line("Sign the line", "up", /Yes, please/);
  await wait(600);
  await click("Next cup");
  await line("Sign the line", "neutral", /Sugar\? Is that a yes\?/);
  assert.match(await text(), /No coffee poured/);
  await shoot("nod-4-still");
  await line("Answer again", "one nod", /Kindib saw one nod\. Nod twice/);
  assert.match(await text(), /Is that a yes\?/);
  await shoot("nod-5-one");
  await line("Answer again", "shake", /No sugar\? I'll have it plain/);
  await wait(600);
  await click("Answer again");
  await reads(/Sign\s+4/, 6_000);
  does("nod");
  await reads(/Once more/, 3_000);
  await shoot("nod-6-once-more");
  await reads(/Guest sees: nod/, 3_000);
  await reads(/Good\. I like it sweet/, 6_000);
  does("neutral");
  console.log("ok - a still face, one nod, and a shake are not a yes, and two nods are");

  await wait(600);
  await click("Next cup");
  await line("Sign the line", "nod", /Then I should go/);
  await wait(600);
  await click("Finish");
  await click("Save run report");
  await reads(/Saved:/);
  const report = await until("the report", () => JSON.parse(readFileSync(reportFile, "utf8")));
  assert.deepEqual([report.cups[1].line, report.cups[1].targetFace, report.cups[1].served], ["SUGAR", "nod", true]);
  assert.deepEqual(report.cups[1].tries.map((/** @type {{ detected: string }} */ item) => item.detected), ["neutral face", "neutral face", "head shake", "nod"]);
  assert.deepEqual([report.cups[1].tries[0].nods, report.cups[1].tries[1].nods, report.cups[1].tries[3].nods >= 2], [0, 1, true]);
  assert.equal(report.calibration.medians.loweredInner, null);
  assert.equal(await js(`document.querySelectorAll(".ceremony li").length`), 3);
  console.log("ok - the saved report says the same, and that no frown was measured");
}

play("the nod smoke test", run, 175_000);
