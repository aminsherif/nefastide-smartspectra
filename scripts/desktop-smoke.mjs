/**
 * Opens the real desktop app with Chromium's fake webcam and a made-up key.
 *
 *   npx electron scripts/desktop-smoke.mjs
 *
 * KINDIB_SMOKE_SHOTS is the folder for the screenshot.
 *
 * It proves that the native SmartSpectra library loads, that the window, both
 * preloads and the camera path work, and that a failed check is saved as a
 * report. The fake webcam has no face and the key is not real, so it cannot
 * pass the camera test and says nothing about a real camera or face.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { app, BrowserWindow, dialog } from "electron";

const require = createRequire(import.meta.url);
const shots = path.resolve(process.env.KINDIB_SMOKE_SHOTS || "smoke-shots");
const folder = mkdtempSync(path.join(tmpdir(), "kindib-smoke-"));
const reportFile = path.join(folder, "report.json");

app.setPath("userData", path.join(folder, "profile"));
app.commandLine.appendSwitch("use-fake-device-for-media-stream", "device-count=1,fps=30");
process.env.SMARTSPECTRA_API_KEY = "smoke-test-not-a-real-key";
dialog.showSaveDialog = async () => ({ canceled: false, filePath: reportFile });

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {string} what @param {() => Promise<unknown>} read */
async function until(what, read, limitMs) {
  const end = Date.now() + limitMs;
  for (;;) {
    const value = await read().catch(() => false);
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await wait(250);
  }
}

async function run() {
  const { SmartSpectraSDK } = require("@smartspectra/node-sdk");
  const cameras = SmartSpectraSDK.availableCameras();
  assert.ok(Array.isArray(cameras));
  console.log(`ok - SmartSpectra ${SmartSpectraSDK.version} native library loaded on ${process.platform}-${process.arch}`);

  await import("../electron/main.mjs");
  const win = await until("the window", async () => BrowserWindow.getAllWindows()[0], 60_000);
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const text = () => js("document.body.innerText");
  const click = (label) =>
    until(
      `the ${label} button`,
      () =>
        js(`(() => {
          const button = [...document.querySelectorAll("button")].find(
            (item) => item.textContent.trim().startsWith(${JSON.stringify(label)}) && !item.disabled);
          button?.click();
          return Boolean(button);
        })()`),
      20_000,
    );
  const shoot = async (name) => {
    mkdirSync(shots, { recursive: true });
    writeFileSync(path.join(shots, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  };

  await until("the first screen", async () => (await text()).length > 40, 30_000);
  assert.equal(await js("Boolean(window.kindib?.isDesktop && window.__smartspectraBridge)"), true);
  const versions = await js("window.kindib.versions()");
  assert.equal(versions.ok, true);
  assert.equal(versions.sdk, SmartSpectraSDK.version);
  console.log("ok - the window opened with both preloads");

  await js(`document.querySelectorAll('input[type="checkbox"]').forEach((box) => box.checked || box.click())`);
  await click("Continue");
  await until("Home", async () => /Key ready/.test(await text()), 20_000);
  await js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", bubbles: true }))`);
  await click("Start camera test");
  await until("the preview", () => js("document.querySelector('video')?.videoWidth > 0"), 40_000);
  console.log("ok - the fake webcam opened through the app");
  await until("a plain result", async () => /The test did not start/.test(await text()), 120_000);
  await until("the camera released", () => js("!document.querySelector('video')?.srcObject"), 15_000);
  await shoot("camera-check");
  await click("Save results");
  await until("the saved line", async () => /Saved:/.test(await text()), 10_000);

  const report = JSON.parse(readFileSync(reportFile, "utf8"));
  console.log(JSON.stringify(report, null, 2));
  assert.equal(report.judgment.overall === "pass", false);
  assert.ok(report.failReasons.length > 0);
  assert.ok(report.check.items.some((item) => item.status === "fail" && item.text));
  assert.ok(report.camera.given.width > 0);
  assert.ok(report.camera.measuredFps > 0);
  assert.equal(JSON.stringify(report).includes("smoke-test"), false);
  console.log("ok - the failed check was explained and saved");

  // The same window has to be able to open the camera again.
  await click("Check again");
  await until("the second preview", () => js("document.querySelector('video')?.videoWidth > 0"), 40_000);
  console.log("ok - the camera started again without closing the app");

  // Three Cups makes its own sounds. Every sound device it opened has to be let go when the screen closes.
  await js(`(() => {
    window.smokeAudio = [];
    const Real = window.AudioContext;
    window.AudioContext = class extends Real { constructor(...args) { super(...args); window.smokeAudio.push(this); } };
  })()`);
  const press = (key) => js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(key)}, bubbles: true }))`);
  // Three Cups starts the camera on its own screen, and is left open for the close below.
  await click("Home");
  await until("Home again", async () => /Three Cups/.test(await text()) && /Judge mode/.test(await text()), 20_000);
  await js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "3", bubbles: true }))`);
  await until("Three Cups", async () => /Host a coffee ceremony/.test(await text()), 10_000);
  for (const visit of [1, 2]) {
    await click("Try it without a camera");
    await click("Raised brows");
    await until("the served cup", async () => /Coffee poured/.test(await text()), 10_000);
    assert.equal(await js("window.smokeAudio.length"), visit);
    await press("Escape");
    await until("the sound to close", () => js("window.smokeAudio.every((item) => item.state === 'closed')"), 10_000);
    await until("Three Cups again", async () => /Host a coffee ceremony/.test(await text()), 10_000);
  }
  console.log("ok - Three Cups closed its sound each time");
  await click("Start");
  await until("the Three Cups preview", () => js("document.querySelector('video')?.videoWidth > 0"), 40_000);
  await shoot("three-cups");
  console.log("ok - Three Cups opened the camera");

  // The made-up key is refused, so this run has an error to report. It has no lines and must not claim any.
  await click("Save run report");
  await until("the saved run", async () => /Saved:/.test(await text()), 10_000);
  const run = JSON.parse(readFileSync(reportFile, "utf8"));
  console.log(JSON.stringify(run, null, 2));
  assert.equal(run.format, "kindib-three-cups-v1");
  assert.equal(run.app.version, require("../package.json").version);
  assert.equal(run.finished, false);
  assert.ok(run.errors.length > 0);
  assert.ok(run.cups.every((cup) => cup.result === "not reached" && cup.tries.length === 0));
  assert.equal(JSON.stringify(run).includes("smoke-test"), false);
  console.log("ok - the run report was saved without inventing a result");

  // Close with the camera starting and a sound playing, the busiest moment there is.
  // A refused key ends the camera within a second, so the page notes the first picture itself.
  await js(`document.addEventListener("loadedmetadata", () => { window.smokePicture = true; }, true)`);
  await press("Escape");
  await until("Home once more", async () => /Judge mode/.test(await text()), 20_000);
  await press("3");
  await click("Start");
  await until("the camera once more", () => js("window.smokePicture === true"), 40_000);
  await js(`(() => {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    tone.connect(audio.destination);
    tone.start();
  })()`);
}

const guard = setTimeout(() => {
  console.error("not ok - the desktop smoke test hung");
  app.exit(1);
}, 280_000);

app.whenReady().then(run).then(
  () => {
    clearTimeout(guard);
    // Leave the way a person does, with the camera still on. A crash here fails the job.
    setTimeout(() => {
      console.error("not ok - the app did not close");
      app.exit(1);
    }, 20_000).unref();
    app.once("will-quit", () => console.log("ok - the app closed with the camera and a sound on"));
    BrowserWindow.getAllWindows()[0]?.close();
  },
  async (error) => {
    console.error("not ok -", error);
    try {
      const win = BrowserWindow.getAllWindows()[0];
      console.error(await win?.webContents.executeJavaScript("document.body.innerText"));
      const image = await win?.webContents.capturePage();
      mkdirSync(shots, { recursive: true });
      if (image) writeFileSync(path.join(shots, "failed.png"), image.toPNG());
    } catch (reason) {
      console.error("no page to show:", reason);
    }
    app.exit(1);
  },
);
