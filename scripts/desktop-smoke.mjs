/**
 * Opens the real desktop app with Chromium's fake webcam and a made-up key.
 *
 *   npx electron scripts/desktop-smoke.mjs
 *
 * KINDIB_SMOKE_SHOTS is the folder for the screenshot.
 * KINDIB_SMOKE_KEY_CHECKED=1 fails the run if SmartSpectra never answered about
 * the key. Without it, a computer that cannot reach the server checks the
 * "no answer" message instead, and the output says so.
 *
 * It proves that the native SmartSpectra library loads, that the window, both
 * preloads and the camera path work, that a failed check is saved as a report,
 * and that a refused key is named on the screen with a way on. The fake webcam has no face and the key is not real, so it cannot
 * pass the camera test and says nothing about a real camera or face.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { app, BrowserWindow, dialog } from "electron";
import { describeCameraFailure } from "../src/tracking/failures.mjs";

const require = createRequire(import.meta.url);
const shots = path.resolve(process.env.KINDIB_SMOKE_SHOTS || "smoke-shots");
const folder = mkdtempSync(path.join(tmpdir(), "kindib-smoke-"));
const reportFile = path.join(folder, "report.json");

app.setPath("userData", path.join(folder, "profile"));
app.commandLine.appendSwitch("use-fake-device-for-media-stream", "device-count=1,fps=30");
process.env.SMARTSPECTRA_API_KEY = "smoke-test-not-a-real-key";
dialog.showSaveDialog = async () => ({ canceled: false, filePath: reportFile });

/** Electron can fetch a spelling dictionary from Google at startup. Kindib turns that off. */
const dictionaries = [];
app.on("session-created", (made) => {
  made.on("spellcheck-dictionary-download-begin", (_event, language) => dictionaries.push(language));
});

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

  // Asking for the picture every 250 ms can miss it. The SDK checks the key inside start(), which holds this
  // process, and a quick refusal takes the picture away before the next look. So the page counts them itself.
  await js(`(() => {
    window.smokePictures = 0;
    document.addEventListener("loadedmetadata", ({ target }) => {
      if (target.srcObject instanceof MediaStream && target.videoWidth > 0) window.smokePictures += 1;
    }, true);
  })()`);
  /** Presses the button, and waits for a camera picture that was not there before. */
  const openCamera = async (label, what) => {
    const before = Number(await js("window.smokePictures"));
    await click(label);
    await until(what, () => js(`window.smokePictures > ${before}`), 40_000);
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
  await openCamera("Start camera test", "the preview");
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

  // The key is made up, so the server refuses it with error 2. Only a computer that cannot reach the server gets another answer.
  const code = report.errors[0]?.code;
  const refused = code === 2;
  assert.ok(refused || code === 5 || code === 6, `the made-up key ended with error ${code}`);
  if (!refused) {
    assert.notEqual(process.env.KINDIB_SMOKE_KEY_CHECKED, "1", `SmartSpectra did not check the key (error ${code})`);
    console.log(`note - SmartSpectra could not be reached (error ${code}), so the refused key was not checked here`);
  }
  assert.ok(report.failReasons.some((line) => line.includes(describeCameraFailure({ code }).title)));

  // The same window has to be able to open the camera again.
  // The button is unavailable while the camera runs, so the keyboard has to be left somewhere useful.
  await js(`[...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "Check again").focus()`);
  await openCamera("Check again", "the second preview");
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
  await openCamera("Start", "the Three Cups preview");
  await shoot("three-cups");
  console.log("ok - Three Cups opened the camera");

  // Whatever stopped it, the wall says so once, in plain words, with one main button and a way on without a camera.
  const problem = describeCameraFailure({ code });
  const checkWall = async () => {
    // With no answer from the server, the app first says it is still waiting. The final message is the one to check.
    const wall = String(await until(`the wall to say "${problem.title}"`, async () => {
      const said = String(await js(`document.querySelector("#cup-wall")?.innerText ?? ""`)).replace(/\s+/g, " ").trim();
      return said.startsWith(problem.title) ? said : "";
    }, 60_000));
    console.log(`the wall says: ${wall}`);
    assert.equal(wall, `${problem.title} ${problem.fixes.join(" ")}`);
    await until("the main button", async () => problem.actionLabel === await js(`document.querySelector("main button.bg-accent")?.textContent.trim()`), 10_000);
    assert.doesNotMatch(wall, /undefined|\bat \S+:\d+|smoke-test|exception/i);
    assert.equal(await js(`[...document.querySelectorAll("main button.bg-accent")].filter((item) => item.offsetParent).length`), 1);
    // The buttons are unavailable until the camera is let go.
    const buttons = [problem.actionLabel, "Try it without a camera", "Save run report"].join(", ");
    await until(`the buttons ${buttons}`, async () => buttons === await js(`[...document.querySelector("main button.bg-accent").closest(".action-row").querySelectorAll("button")].filter((item) => item.offsetParent && !item.disabled).map((item) => item.textContent.trim()).join(", ")`), 15_000);
    await until("the camera released", () => js("!document.querySelector('video')?.srcObject"), 15_000);
  };
  await checkWall();
  await shoot("three-cups-stopped");
  if (refused) {
    assert.equal(problem.title, "The API key was rejected.");
    assert.equal(problem.actionLabel, "Open Settings");
    console.log("ok - the refused key was named, with Open Settings, Try it without a camera, and Save run report");
  }
  console.log("ok - the failure is one plain message with one main button");

  // The made-up key is refused, so this run has an error to report. It has no lines and must not claim any.
  await click("Save run report");
  await until("the saved run", async () => /Saved:/.test(await text()), 10_000);
  const run = JSON.parse(readFileSync(reportFile, "utf8"));
  console.log(JSON.stringify(run, null, 2));
  assert.equal(run.format, "kindib-three-cups-v1");
  assert.equal(run.app.version, require("../package.json").version);
  assert.equal(run.finished, false);
  assert.equal(run.errors[0]?.code, code);
  assert.ok(run.cups.every((cup) => cup.result === "not reached" && cup.tries.length === 0));
  assert.equal(JSON.stringify(run).includes("smoke-test"), false);
  console.log("ok - the run report was saved without inventing a result");

  // The main button has to lead somewhere. A refused key goes to Settings. Anything else starts the camera again.
  if (refused) {
    await click("Open Settings");
    await until("Settings", () => js(`document.querySelector("h1")?.textContent.trim() === "Settings" && Boolean(document.querySelector('input[type="password"]'))`), 20_000);
    await click("Back");
    await until("Home after Settings", async () => /Judge mode/.test(await text()), 20_000);
    await press("3");
    await openCamera("Start", "the camera after Settings");
  } else {
    await openCamera("Restart Camera", "the camera after Restart Camera");
  }
  await checkWall();
  // The other way on needs no key. It opens the simulated game, says so, and a guest answers.
  await click("Try it without a camera");
  await until("the game without a camera", async () => /Simulated/i.test(await text()), 20_000);
  assert.equal(await js("document.querySelector('video')"), null);
  await click("Neutral face");
  await click("Raised brows");
  await until("the served cup after a failure", async () => /Coffee poured/.test(await text()), 10_000);
  await press("Escape");
  await until("Three Cups after the game", async () => /Host a coffee ceremony/.test(await text()), 10_000);
  console.log(`ok - ${problem.actionLabel} and Try it without a camera both lead on from the failure`);

  // Close with the camera starting and a sound playing, the busiest moment there is.
  await press("Escape");
  await until("Home once more", async () => /Judge mode/.test(await text()), 20_000);
  await press("3");
  await openCamera("Start", "the camera once more");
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
  assert.deepEqual(dictionaries, []);
  console.log("ok - no spelling dictionary was asked for");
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
