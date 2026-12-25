/**
 * Plays Three Cups for a person whose frown cannot be read: three refusals, Go on without the frown,
 * Abol and Baraka, and the end. It keeps to the times of the 70 second script in RECORDING.md.
 * A stand-in for SmartSpectra sends drawn points. Nothing here is a real face.
 *
 *   npx electron scripts/two-cups-smoke.mjs
 */
import assert from "node:assert/strict";
import { face } from "../src/camera/made-face.mjs";
import { openKindib, play, prepare, wait } from "./smoke-tools.mjs";

let doing = "neutral";
const shake = () => face({ scale: 13, yaw: 14 * Math.sin(Date.now() / 90) });
prepare({ workMs: 15, points: () => (doing === "shake" ? shake() : face({ scale: 13, lift: doing === "up" ? 0.6 : 0 })) }, "device-count=1,fps=30");

async function run() {
  const { js, text, press, click, reads, shoot } = await openKindib();
  const said = () => js(`[...document.querySelectorAll('[role=status], [aria-live]')].map((item) => item.textContent).join(" ")`);
  const buttons = () => js(`[...document.querySelectorAll("button")].map((item) => item.textContent.trim())`);
  const learning = setInterval(async () => {
    doing = /Raise your eyebrows/.test(await text().catch(() => "")) ? "up" : "neutral";
  }, 80);
  await press("3");
  await click("Start");
  for (let tries = 1; tries <= 3; tries += 1) {
    await reads(/Squeeze your brows|pull your eyebrows down and together/, 20_000);
    await reads(/Try again/, 20_000);
    assert.equal((await buttons()).includes("Go on without the frown"), tries === 3, `try ${tries}`);
    if (tries < 3) await click("Try again");
  }
  await reads(/Or go on without the frown\. Tona, the cup that needs it, is then left out/);
  await wait(400);
  await shoot("two-1-offer");
  clearInterval(learning);
  doing = "neutral";
  await click("Go on without the frown");
  await reads(/Sign the line/);
  assert.match(await said(), /Tona will be left out/);
  assert.match(await text(), /frown not read/);
  assert.equal(await js(`document.querySelectorAll(".table-mark").length`), 1);
  await wait(400);
  await shoot("two-2-abol");
  console.log("ok - after three refusals the ceremony goes on, and says that Tona will be left out");

  // From here the clock of the video runs. The rail and the brows take the first 9 seconds.
  const start = Date.now() - 9_000;
  const till = (/** @type {number} */ second) => wait(Math.max(0, start + second * 1000 - Date.now()));
  const inTime = (/** @type {number} */ second) => assert.ok(Date.now() - start < second * 1000, `${((Date.now() - start) / 1000).toFixed(1)} seconds, and the script says ${second}`);
  await till(10);
  await click("Sign the line");
  await reads(/Oh, do I\?/, 12_000);
  inTime(21);
  await till(21);
  await click("Ask again");
  await wait(2_000);
  doing = "up";
  await reads(/Yes, please/, 12_000);
  doing = "neutral";
  inTime(32);
  await wait(1_500);
  await shoot("two-3-served");
  await till(32);
  await click("Next cup");
  await reads(/Baraka/);
  await wait(400);
  assert.match(await said(), /Tona was left out/);
  await shoot("two-4-baraka");
  await till(34);
  await click("Sign the line");
  await wait(2_000);
  doing = "shake";
  await reads(/Finish/, 12_000);
  doing = "neutral";
  inTime(44);
  await wait(1_200);
  await shoot("two-5-baraka-answer");
  await till(44);
  await click("Finish");
  await reads(/Two cups were served\./);
  await wait(1_500);
  const end = await text();
  assert.match(end, /Tona was left out/);
  assert.doesNotMatch(end, /three cups were served|Three cups were served/);
  await shoot("two-6-end");
  await click("Save the cloth");
  await wait(500);
  await shoot("two-7-saved");
  inTime(57);
  console.log("ok - both cups fit the times of the 70 second script, and the end counts two cups");
}

play("the two cups smoke test", run, 170_000);
