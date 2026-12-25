/** What the smoke scripts with the stand-in for SmartSpectra share: a clean profile, a made-up key, and hands for the window. */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { app, BrowserWindow, dialog } from "electron";
import { face } from "../src/camera/made-face.mjs";
import { standIn } from "./stand-in-sdk.mjs";

const { SmartSpectraSDK } = createRequire(import.meta.url)("@smartspectra/node-sdk");

export const wait = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {string} what @param {() => unknown} read @param {number} [limitMs] */
export async function until(what, read, limitMs = 20_000) {
  for (const end = Date.now() + limitMs; ; ) {
    const value = await Promise.resolve().then(read).catch(() => null);
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await wait(150);
  }
}

/** Before the app starts. @param {import("./stand-in-sdk.mjs").Plan} plan @param {string} webcam a setting for Chromium's fake webcam */
export function prepare(plan, webcam) {
  const folder = mkdtempSync(path.join(tmpdir(), "kindib-smoke-"));
  const reportFile = path.join(folder, "report.json");
  app.setPath("userData", path.join(folder, "profile"));
  app.commandLine.appendSwitch("use-fake-device-for-media-stream", webcam);
  process.env.SMARTSPECTRA_API_KEY = "made-up-for-the-stand-in";
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: reportFile });
  dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
  return { reportFile, counted: standIn(SmartSpectraSDK, plan) };
}

/** Opens the app and goes through the agreement to Home. */
export async function openKindib() {
  await import("../electron/main.mjs");
  const win = /** @type {import("electron").BrowserWindow} */ (await until("the window", () => BrowserWindow.getAllWindows()[0], 60_000));
  const js = (/** @type {string} */ code) => win.webContents.executeJavaScript(code, true);
  const text = async () => String(await js("document.body.innerText"));
  const hands = {
    js,
    text,
    /** @param {string} key */
    press: (key) => js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(key)}, bubbles: true }))`),
    /** @param {string} label */
    click: (label) =>
      until(`the ${label} button`, () =>
        js(`(() => { const button = [...document.querySelectorAll("button")].find((item) => !item.disabled && item.textContent.trim() === ${JSON.stringify(label)}); button?.click(); return Boolean(button); })()`),
      ),
    /** @param {RegExp} words @param {number} [limitMs] */
    reads: (words, limitMs) => until(`the words ${words}`, async () => words.test(await text()), limitMs),
    /** @param {string} name */
    async shoot(name) {
      const shots = path.resolve(process.env.KINDIB_SMOKE_SHOTS || "smoke-shots");
      mkdirSync(shots, { recursive: true });
      writeFileSync(path.join(shots, `${name}.png`), (await win.webContents.capturePage()).toPNG());
    },
  };
  await until("the first screen", async () => (await text()).length > 40, 30_000);
  await js(`document.querySelectorAll('input[type="checkbox"]').forEach((box) => box.checked || box.click())`);
  await hands.click("Continue");
  await hands.reads(/Key ready/);
  return hands;
}

/** @param {string} name @param {() => Promise<void>} run @param {number} limitMs */
export function play(name, run, limitMs) {
  const guard = setTimeout(() => {
    console.error(`not ok - ${name} hung`);
    app.exit(1);
  }, limitMs);
  app.whenReady().then(run).then(
    () => {
      clearTimeout(guard);
      // Leave the way a person does. app.exit() skips the app's own clean-up, and on Windows that
      // can crash while the camera is on, after every check has passed. A crash here still fails.
      setTimeout(() => {
        console.error(`not ok - ${name}: the app did not close`);
        app.exit(1);
      }, 20_000).unref();
      app.once("will-quit", () => console.log("ok - the app closed"));
      BrowserWindow.getAllWindows()[0]?.close();
    },
    async (error) => {
      console.error("not ok -", error);
      console.error(await BrowserWindow.getAllWindows()[0]?.webContents.executeJavaScript("document.body.innerText").catch(() => ""));
      app.exit(1);
    },
  );
}

/** @type {Record<string, { x: number, y: number }[]>} */
const FACES = { neutral: face(), up: face({ lift: 0.6 }), lowered: face({ frown: 0.5 }) };
let made = "neutral";

/** The made-up face as it is now, with a little noise. */
export function madeFace() {
  return FACES[made].map((point) => ({ x: point.x + Math.random() * 0.1, y: point.y + Math.random() * 0.1 }));
}

/** The made-up face does what Three Cups asks for, and raises its brows in a line. @param {() => Promise<string>} text */
export function followScreen(text) {
  const timer = setInterval(async () => {
    const now = await text().catch(() => "");
    const learning = /seconds left/.test(now);
    made = learning && /Raise your eyebrows/.test(now) ? "up" : learning && /Frown:/.test(now) ? "lowered" : /Your face weaves/.test(now) ? "up" : "neutral";
  }, 100);
  return () => clearInterval(timer);
}
