/**
 * Plays Kindib against a stand-in for SmartSpectra that is slow on purpose, with Chromium's fake webcam.
 *
 *   npx electron scripts/slow-smoke.mjs                 a fast camera on a slow computer
 *   npx electron scripts/slow-smoke.mjs --camera=14     a slow camera
 *
 * It checks what the app says and saves, and that Three Cups still works with 13 readings a second.
 * SmartSpectra itself is replaced (`stand-in-sdk.mjs`) and the face is made up, so it says nothing
 * about a real camera, face or computer. KINDIB_SMOKE_SHOTS is the folder for the screenshots.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { explain } from "./read-results.mjs";
import { followScreen, madeFace, openKindib, play, prepare, until } from "./smoke-tools.mjs";

const cameraFps = Number(process.argv.find((word) => word.startsWith("--camera="))?.slice(9) || 30);

/** @type {import("./stand-in-sdk.mjs").Plan} */
const plan = {
  // About 72 ms for each picture gives 10 to 15 a second. A real laptop that was too slow had 13.
  workMs: 72,
  points: madeFace,
};
const { reportFile, counted } = prepare(plan, `device-count=1,fps=${cameraFps}`);

async function run() {
  const { js, text, press, click, reads, shoot } = await openKindib();
  const save = async (/** @type {string} */ label) => {
    await click(label);
    await reads(/Saved:/);
    const file = JSON.parse(readFileSync(reportFile, "utf8"));
    assert.equal(JSON.stringify(file).includes("made-up"), false);
    return file;
  };

  // The check, with Error 14 after 12 seconds.
  plan.stopAfterMs = 12_000;
  await press("c");
  await click("Start camera test");
  await reads(/The test did not start/, 60_000);
  const problem = (await text()).split("The test did not start")[1].split("\nCamera\n")[0];
  await shoot(`slow-${cameraFps}-check`);
  const file = await save("Save results");
  const { speed, errors, computer } = file;
  console.log(JSON.stringify({ problem, fps: file.fps, computer, speed: { ...speed, definition: undefined }, errors, camera: file.camera, failReasons: file.failReasons }, null, 1));
  assert.deepEqual(errors.map((/** @type {{ code: number }} */ error) => error.code), [14], "Error 14 is said at once, and nothing starts again by itself");
  assert.ok(errors[0].atSecond >= 10);
  assert.ok(Math.abs(speed.cameraFps - cameraFps) < 2, `the camera gave ${speed.cameraFps}`);
  assert.ok(Math.abs(speed.offeredFps - cameraFps) < 2, `${speed.offeredFps} were offered`);
  assert.equal(speed.slow, cameraFps < 25 ? "camera" : "computer");
  assert.ok(speed.takenFps < 15, `${speed.takenFps} were taken`);
  assert.ok(speed.lines.length >= 2 && speed.lines.some((/** @type {{ sdkCpu: number }} */ line) => line.sdkCpu != null));
  assert.ok(computer.processor && computer.threads > 0);
  assert.ok(file.failReasons.length > 0);
  const said = explain(file)?.findings[0]?.what ?? "";
  if (cameraFps < 25) {
    assert.match(problem, /The camera gives 1\d\.\d frames per second and needs 25/);
    assert.match(said, /camera is too slow/);
    console.log("ok - a slow camera is called a slow camera, on the screen and by read-results");
    return;
  }
  assert.match(problem, /camera is fast enough, but this computer is too slow for SmartSpectra/);
  assert.doesNotMatch(problem, /lamp|light/);
  assert.match(said, /computer was too slow/);
  console.log("ok - a slow computer is not blamed on the camera, on the screen and by read-results");

  // Three Cups at the same speed. The made-up face does what the screen asks for.
  plan.stopAfterMs = undefined;
  const stopFollowing = followScreen(text);
  await click("Home");
  await reads(/Judge mode/);
  await press("3");
  await click("Start");
  await reads(/This computer is slow now: SmartSpectra keeps up with 1\d of (29|30)/, 40_000);
  assert.deepEqual(counted.metrics, [11], "Three Cups asks for the face points only");
  await click("Sign the line");
  await reads(/Coffee poured/, 30_000);
  await shoot("slow-three-cups");
  stopFollowing();
  console.log("ok - Three Cups warned about the speed and still read the raised brows");

  // Then SmartSpectra gives up.
  plan.stopAfterMs = 0;
  const wall = String(await until("the wall", async () => { const now = String(await js(`document.querySelector("#cup-wall")?.innerText ?? ""`)); return /too slow for SmartSpectra/.test(now) && now; }));
  assert.match(wall, /Best performance/);
  await shoot("slow-three-cups-stopped");
  const cups = await save("Save run report");
  assert.equal(cups.errors.at(-1).code, 14);
  assert.ok(cups.errors.at(-1).cameraFps > 25 && cups.errors.at(-1).takenFps < 15);
  assert.ok(cups.fps.average > 25 && cups.fps.sdkPerSecond < 15);
  assert.match(explain(cups)?.findings[0]?.what ?? "", /computer was too slow/);
  // It has to work again without closing the app.
  plan.stopAfterMs = undefined;
  plan.workMs = 20;
  await click("Restart Camera");
  await reads(/Next cup/, 40_000);
  console.log("ok - Error 14 in Three Cups names the computer, and Restart Camera goes on from the same cup");
}

play("the slow smoke test", run, 170_000);
