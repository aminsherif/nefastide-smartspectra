/**
 * Opens the app with a made-up face that SmartSpectra's stand-in sends as whole pixels, small and low in the picture.
 * The person comes closer, frowns with the eyes half shut, and then with open eyes. Nothing here is a real face.
 *
 *   npx electron scripts/frown-smoke.mjs
 */
import assert from "node:assert/strict";
import { face } from "../src/camera/made-face.mjs";
import { openKindib, play, prepare, wait } from "./smoke-tools.mjs";

const FAR = { scale: 8, down: 130 };
const NEAR = { scale: 13, down: 0 };
let seat = FAR;
let squints = true;
let doing = "neutral";
const plan = {
  workMs: 15,
  points: () => {
    const pose = doing === "up" ? { lift: 0.6 } : doing === "lowered" ? { frown: squints ? 0.1 : 0.5, squint: squints ? 0.3 : 0 } : {};
    return face({ ...pose, scale: seat.scale }).map(({ x, y }) => ({ x: Math.round(x + Math.random() * 0.6), y: Math.round(y + seat.down + Math.random() * 0.6) }));
  },
};
prepare(plan, "device-count=1,fps=30");

async function run() {
  const { js, text, press, click, reads, shoot } = await openKindib();
  const row = () => js(`[...document.querySelectorAll(".preflight > div")].find((item) => /size and place/.test(item.textContent))?.querySelector("dd").textContent ?? ""`);

  await press("c");
  await click("Start camera test");
  await reads(/Come closer/, 20_000);
  await reads(/small in the picture.*The test starts when that is good/, 25_000);
  await shoot("frown-check-small");
  seat = NEAR;
  await reads(/Hold\. Kindib is measuring|Settle, then hold/, 15_000);
  assert.equal(await row(), "Good for a frown");
  console.log("ok - the check asks a small face to come closer, says when it is good, and starts by itself");
  // The first frown starts after 24 seconds. Its first 2 seconds are for settling.
  doing = "lowered";
  await reads(/Keep your eyes open while you frown/, 35_000);
  await shoot("frown-test-eyes");
  console.log("ok - half shut eyes are named while the person frowns");
  await click("Stop");
  doing = "neutral";
  seat = FAR;
  await click("Home");
  await reads(/Judge mode/);

  const timer = setInterval(async () => {
    const now = await text().catch(() => "");
    doing = !/seconds left/.test(now) ? "neutral" : /Raise your eyebrows/.test(now) ? "up" : /Frown:/.test(now) ? "lowered" : "neutral";
  }, 80);
  await press("3");
  await click("Start");
  await reads(/Before your guest learns your face\s+Your face is small/, 20_000);
  assert.doesNotMatch(await text(), /seconds left/);
  await shoot("frown-cups-small");
  seat = NEAR;
  await reads(/seconds left\s+Good, your face is large enough now/, 5_000);
  await reads(/Frown:[^]*Keep your eyes open while you frown/, 15_000);
  await shoot("frown-cups-eyes");
  await reads(/Your eyes closed while you frowned/, 10_000);
  await shoot("frown-cups-refused");
  squints = false;
  await click("Try again");
  await reads(/Sign the line/, 20_000);
  console.log("ok - Three Cups asks for a closer face, names the eyes, and takes the next frown");

  // Nobody is locked out: a face that stays small gets its calibration after the wait.
  seat = FAR;
  await click("Recalibrate");
  await reads(/Your face is small/, 10_000);
  await wait(15_000);
  await reads(/seconds left/, 12_000);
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
