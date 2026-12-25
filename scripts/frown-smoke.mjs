/**
 * Opens the app with a made-up face that SmartSpectra's stand-in sends as whole pixels, small and low in the picture.
 * The person comes closer and frowns with the eyes half shut in Camera test. Three Cups asks for no frown,
 * refuses a raise that is too small, and takes the next one. Nothing here is a real face.
 *
 *   npx electron scripts/frown-smoke.mjs
 */
import assert from "node:assert/strict";
import { face } from "../src/camera/made-face.mjs";
import { openKindib, play, prepare, wait } from "./smoke-tools.mjs";

const FAR = { scale: 8, down: 130 };
const NEAR = { scale: 13, down: 0 };
let seat = FAR;
let raises = false;
let doing = "neutral";
const plan = {
  workMs: 15,
  points: () => {
    const pose = doing === "up" ? { lift: raises ? 0.6 : 0 } : doing === "lowered" ? { frown: 0.1, squint: 0.3 } : {};
    return face({ ...pose, scale: seat.scale }).map(({ x, y }) => ({ x: Math.round(x + Math.random() * 0.6), y: Math.round(y + seat.down + Math.random() * 0.6) }));
  },
};
prepare(plan, "device-count=1,fps=30");

async function run() {
  const { js, text, press, click, reads, shoot } = await openKindib();
  const row = () => js(`[...document.querySelectorAll(".preflight > div")].find((item) => /size and place/.test(item.textContent))?.querySelector("dd").textContent ?? ""`);

  // The drawn person does what the screen asks, so the resting face stays a resting face.
  const timer = setInterval(async () => {
    const now = await text().catch(() => "");
    doing = /Raise your eyebrows/.test(now) ? "up" : /Frown:/.test(now) ? "lowered" : "neutral";
  }, 80);
  await press("c");
  await click("Start camera test");
  await reads(/Come closer/, 20_000);
  await reads(/small in the picture.*The test starts when that is good/, 25_000);
  await shoot("frown-check-small");
  seat = NEAR;
  await reads(/Hold\. Kindib is measuring|Settle, then hold/, 15_000);
  assert.equal(await row(), "Good for a frown");
  console.log("ok - the check asks a small face to come closer, says when it is good, and starts by itself");
  // The first frown starts after 24 seconds.
  await reads(/Keep your eyes open while you frown/, 35_000);
  await shoot("frown-test-eyes");
  console.log("ok - half shut eyes are named while the person frowns");
  await click("Stop");
  seat = FAR;
  await click("Home");
  await reads(/Judge mode/);

  await press("3");
  await click("Start");
  await reads(/Before your guest learns your face\s+Your face is small/, 20_000);
  assert.doesNotMatch(await text(), /Hold\s+\d/);
  await shoot("frown-cups-small");
  seat = NEAR;
  await reads(/Hold\s+\d[^]*Good\. Stay there/, 5_000);
  await reads(/did not go up enough to read/, 10_000);
  await shoot("frown-cups-refused");
  assert.doesNotMatch(await text(), /frown|Go on without/i);
  raises = true;
  await click("Try again");
  await reads(/Sign the line/, 12_000);
  assert.doesNotMatch(await text(), /frown/i);
  console.log("ok - Three Cups asks for a closer face, names a raise that is too small, takes the next one, and never asks for a frown");

  // Nobody is locked out: a face that stays small gets its calibration after the wait.
  seat = FAR;
  await click("Recalibrate");
  await reads(/Your face is small/, 10_000);
  await wait(15_000);
  await reads(/Hold\s+\d/, 12_000);
  clearInterval(timer);

  // The larger picture is off until it is ticked, and then the camera really gives it.
  const size = () => js(`document.querySelector("video")?.videoWidth ?? 0`);
  assert.equal(await size(), 640);
  await click("Home");
  await reads(/Judge mode/);
  await press("3");
  await reads(/Larger picture, 1280 by 720/);
  await js(`[...document.querySelectorAll("label")].find((item) => /Larger picture/.test(item.textContent)).click()`);
  await shoot("frown-larger-choice");
  await click("Start");
  await reads(/Your face is small/, 20_000);
  assert.equal(await size(), 1280);
  assert.equal(JSON.parse(await js(`localStorage.getItem("kindib.prefs")`)).largePicture, true);
  console.log("ok - the larger picture is a choice, and the usual one stays the default");
  console.log("ok - a face that stays small is not locked out");
}

play("the frown smoke test", run, 175_000);
