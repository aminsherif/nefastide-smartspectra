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

/** The question about an unsaved run. It answers "Go back" until the end. */
const questions = [];
let closeAnswer = 0;
dialog.showMessageBox = async (_window, options) => {
  questions.push(options);
  return { response: closeAnswer, checkboxChecked: false };
};

/** A page that crashed or threw. Without this the script would only see a timeout, or nothing at all. */
let pageProblem = "";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {string} what @param {() => Promise<unknown>} read */
async function until(what, read, limitMs) {
  const end = Date.now() + limitMs;
  /** @type {unknown} */
  let reason;
  for (;;) {
    try {
      const value = await read();
      if (value) return value;
      reason = undefined;
    } catch (error) {
      reason = error;
    }
    if (pageProblem) throw new Error(`${pageProblem}, while waiting for ${what}`);
    if (Date.now() > end) throw new Error(`Timed out: ${what}`, { cause: reason });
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
  win.webContents.on("render-process-gone", (_event, details) => {
    // Closing the window at the end also ends the page, and that is a clean exit.
    if (details.reason !== "clean-exit") pageProblem = `The page process ended: ${details.reason}`;
  });
  win.webContents.on("console-message", (_event, _level, message) => {
    if (/^Uncaught /.test(message)) pageProblem ||= `The page threw: ${message}`;
  });
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const text = () => js("document.body.innerText");
  const click = (label) =>
    until(
      `the ${label} button`,
      () =>
        js(`(() => {
          const ready = [...document.querySelectorAll("button")].filter((item) => !item.disabled);
          const label = ${JSON.stringify(label)};
          // The whole label first, so "Start" can never press "Start over".
          const button = ready.find((item) => item.textContent.trim() === label)
            ?? ready.find((item) => item.textContent.trim().startsWith(label + " "));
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
  // The button is unavailable while the camera runs, so the keyboard has to be left somewhere useful.
  await js(`[...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "Check again").focus()`);
  await click("Check again");
  await until("the second preview", () => js("document.querySelector('video')?.videoWidth > 0"), 40_000);
  assert.equal(await js("document.activeElement.tagName"), "H1");
  console.log("ok - the focus went to the title when its button became unavailable");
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
  // The first visit is silent, because sound starts off. The second turns it on, and the third finds it still on.
  // Every visit has to show the same captions, and only a visit with sound may open a sound device.
  for (const visit of ["muted", "turned on", "kept on"]) {
    await click("Try it without a camera");
    const before = await js("window.smokeAudio.length");
    assert.equal(await js(`document.querySelector('[role="switch"]').textContent`), visit === "kept on" ? "Sound on" : "Sound off");
    if (visit === "turned on") await click("Sound off");
    const caption = (words) =>
      until(`the caption [${words}], ${visit}`, () => js(`document.querySelector(".sound-caption").textContent === "[${words}]"`), 10_000);
    await click("Neutral face");
    await caption("two low notes");
    await click("Raised brows");
    await until("the served cup", async () => /Coffee poured/.test(await text()), 10_000);
    await caption("coffee pours");
    await caption("cup clinks");
    assert.equal((await js("window.smokeAudio.length")) - before, visit === "muted" ? 0 : 1, visit);
    await press("Escape");
    await until("the sound to close", () => js("window.smokeAudio.every((item) => item.state === 'closed')"), 10_000);
    await until("Three Cups again", async () => /Host a coffee ceremony/.test(await text()), 10_000);
  }
  assert.equal(await js("window.smokeAudio.length"), 2);
  console.log("ok - Three Cups started muted, showed every caption with the sound off and on, and closed its sound each time");
  // The title has the focus here. Losing it must not move anything, or a real click on Start would miss.
  const places = `JSON.stringify([...document.querySelectorAll("header *, button")].map((item) => { const box = item.getBoundingClientRect(); return [box.x, box.y]; }))`;
  assert.equal(await js("document.activeElement.tagName"), "H1");
  const held = await js(places);
  await js("document.activeElement.blur()");
  assert.equal(await js(places), held);
  console.log("ok - the first click cannot move the page");
  await click("Start");
  await until("the Three Cups preview", () => js("document.querySelector('video')?.videoWidth > 0"), 40_000);
  await shoot("three-cups");
  console.log("ok - Three Cups opened the camera");

  // Whatever stopped it, the wall says so once, in plain words, with one main button and a way on without a camera.
  const wall = String(await until("the message on the wall", () => js(`document.querySelector("#cup-wall") && /^(Restart Camera|Open Settings)$/.test(document.querySelector("main button.bg-accent")?.textContent) ? document.querySelector("#cup-wall").innerText : ""`), 60_000));
  console.log(`the wall says: ${wall.replace(/\s+/g, " ")}`);
  assert.doesNotMatch(wall, /undefined|\bat \S+:\d+|smoke-test|exception/i);
  assert.equal(await js(`[...document.querySelectorAll("main button.bg-accent")].filter((item) => item.offsetParent).length`), 1);
  assert.match(String(await js(`document.querySelector("main button.bg-accent").textContent`)), /^(Restart Camera|Open Settings)$/);
  console.log("ok - the failure is one plain message with one main button");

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
  // Closing with an unsaved run asks first. Going back has to leave the whole app working, also after Quit.
  await js("window.kindib.unsavedRun(true)");
  for (const [name, leave] of [["close", () => win.close()], ["quit", () => app.quit()]]) {
    const before = questions.length;
    leave();
    await until(`the question after ${name}`, async () => questions.length === before + 1, 5000);
    await wait(500);
    assert.equal(win.isDestroyed(), false);
    assert.equal(await js("fetch(location.href).then((page) => page.ok)"), true, name);
  }
  assert.match(questions[0].message, /not saved/);
  closeAnswer = 1;
  console.log("ok - an unsaved run was asked about, and going back kept the app open");
  if (pageProblem) throw new Error(pageProblem);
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
    app.once("will-quit", () => {
      // Two times back, and once "Close without saving". The quit that follows does not ask again.
      if (questions.length !== 3) {
        console.error(`not ok - asked ${questions.length} times`);
        app.exit(1);
        return;
      }
      console.log("ok - the app closed with the camera and a sound on");
    });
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
