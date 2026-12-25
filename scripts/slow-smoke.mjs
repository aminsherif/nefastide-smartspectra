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
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { app, BrowserWindow, dialog } from "electron";
import { face } from "../src/camera/made-face.mjs";
import { explain } from "./read-results.mjs";
import { standIn } from "./stand-in-sdk.mjs";

const { SmartSpectraSDK } = createRequire(import.meta.url)("@smartspectra/node-sdk");
const cameraFps = Number(process.argv.find((word) => word.startsWith("--camera="))?.slice(9) || 30);
const shots = path.resolve(process.env.KINDIB_SMOKE_SHOTS || "smoke-shots");
const folder = mkdtempSync(path.join(tmpdir(), "kindib-slow-"));
const reportFile = path.join(folder, "report.json");

app.setPath("userData", path.join(folder, "profile"));
app.commandLine.appendSwitch("use-fake-device-for-media-stream", `device-count=1,fps=${cameraFps}`);
process.env.SMARTSPECTRA_API_KEY = "made-up-for-the-stand-in";
dialog.showSaveDialog = async () => ({ canceled: false, filePath: reportFile });
dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });

/** @type {Record<string, { x: number, y: number }[]>} */
const FACES = { neutral: face(), up: face({ lift: 0.6 }), lowered: face({ frown: 0.5 }) };
let made = "neutral";
/** @type {import("./stand-in-sdk.mjs").Plan} */
const plan = {
  // About 72 ms for each picture gives 10 to 15 a second. A real laptop that was too slow had 13.
  workMs: 72,
  points: () => FACES[made].map((point) => ({ x: point.x + Math.random() * 0.1, y: point.y + Math.random() * 0.1 })),
};
const counted = standIn(SmartSpectraSDK, plan);

const wait = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {string} what @param {() => unknown} read @param {number} [limitMs] */
async function until(what, read, limitMs = 20_000) {
  for (const end = Date.now() + limitMs; ; ) {
    const value = await Promise.resolve(read()).catch(() => null);
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await wait(150);
  }
}

async function run() {
  await import("../electron/main.mjs");
  const win = /** @type {import("electron").BrowserWindow} */ (await until("the window", async () => BrowserWindow.getAllWindows()[0], 60_000));
  const js = (/** @type {string} */ code) => win.webContents.executeJavaScript(code, true);
  const text = async () => String(await js("document.body.innerText"));
  const press = (/** @type {string} */ key) => js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(key)}, bubbles: true }))`);
  const click = (/** @type {string} */ label) =>
    until(`the ${label} button`, () =>
      js(`(() => { const button = [...document.querySelectorAll("button")].find((item) => !item.disabled && item.textContent.trim() === ${JSON.stringify(label)}); button?.click(); return Boolean(button); })()`),
    );
  const shoot = async (/** @type {string} */ name) => {
    mkdirSync(shots, { recursive: true });
    writeFileSync(path.join(shots, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const save = async (/** @type {string} */ label) => {
    await click(label);
    await until("the saved line", async () => /Saved:/.test(await text()));
    const file = JSON.parse(readFileSync(reportFile, "utf8"));
    assert.equal(JSON.stringify(file).includes("made-up"), false);
    return file;
  };

  await until("the first screen", async () => (await text()).length > 40, 30_000);
  await js(`document.querySelectorAll('input[type="checkbox"]').forEach((box) => box.checked || box.click())`);
  await click("Continue");
  await until("Home", async () => /Key ready/.test(await text()));

  // The check, with Error 14 after 12 seconds.
  plan.stopAfterMs = 12_000;
  await press("c");
  await click("Start camera test");
  await until("the check to stop", async () => /The test did not start/.test(await text()), 60_000);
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
  const follow = setInterval(async () => {
    const now = await text().catch(() => "");
    const learning = /seconds left/.test(now);
    made = learning && /Raise your eyebrows/.test(now) ? "up" : learning && /Frown:/.test(now) ? "lowered" : /Your face weaves/.test(now) ? "up" : "neutral";
  }, 100);
  await click("Home");
  await until("Home again", async () => /Judge mode/.test(await text()));
  await press("3");
  await click("Start");
  await until("the warning", async () => /This computer is slow now: SmartSpectra keeps up with 1\d of (29|30)/.test(await text()), 40_000);
  assert.deepEqual(counted.metrics, [11], "Three Cups asks for the face points only");
  await click("Sign the line");
  await until("the guest's answer", async () => /Coffee poured/.test(await text()), 30_000);
  await shoot("slow-three-cups");
  clearInterval(follow);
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
  await until("the next cup's place", async () => /Next cup/.test(await text()), 40_000);
  console.log("ok - Error 14 in Three Cups names the computer, and Restart Camera goes on from the same cup");
}

const guard = setTimeout(() => {
  console.error("not ok - the slow smoke test hung");
  app.exit(1);
}, 170_000);

app.whenReady().then(run).then(
  () => {
    clearTimeout(guard);
    app.exit(0);
  },
  async (error) => {
    console.error("not ok -", error);
    const win = BrowserWindow.getAllWindows()[0];
    console.error(await win?.webContents.executeJavaScript("document.body.innerText").catch(() => ""));
    app.exit(1);
  },
);
