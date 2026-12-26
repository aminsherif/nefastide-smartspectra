/**
 * Draws public/og.jpg, the picture shown when the public page is shared.
 *
 *   npx vite build --config vite.desktop.config.ts
 *   npx electron scripts/share-picture.mjs
 *
 * It opens the built Home screen and frames its own coffee scene, so the card
 * always matches the app. Run `npm run pages` after it to copy the picture to docs/.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { app, BrowserWindow } from "electron";
import { startStaticServer } from "../electron/static-server.mjs";

const WIDTH = 1200;
const HEIGHT = 630;

app.setPath("userData", mkdtempSync(path.join(tmpdir(), "kindib-share-")));
app.commandLine.appendSwitch("force-device-scale-factor", "1");
app.commandLine.appendSwitch("force-prefers-reduced-motion");

const CSS = `
  html { scrollbar-gutter: auto !important; overflow: hidden !important; }
  .cup-stage { position: fixed !important; inset: 0; z-index: 9; aspect-ratio: auto !important; max-height: none !important; border-radius: 0 !important; }
  .cup-window, .cup-rounds { display: none !important; }
  .cup-hero { top: 40px !important; left: 56px !important; width: 480px !important; }
  .cup-hero > * { display: none !important; }
  .cup-hero > .share { display: block !important; margin: 0; color: var(--ink); font-family: var(--font-serif); }
  .share-name { font-size: 138px; font-weight: 800; line-height: 1; letter-spacing: -0.02em; }
  .share-line { padding-top: 14px; font-size: 46px; font-weight: 700; line-height: 1.12; white-space: pre; }
`;

/** Runs in the page. The table cloth is redrawn with square stitches so it reads on a small card. */
function frame() {
  const scene = document.querySelector(".cup-scene");
  const cloth = scene.querySelector('g[transform^="translate(50 "]');
  const table = scene.querySelector('rect[fill="var(--s-cloth)"]');
  scene.setAttribute("viewBox", "-12 0 806 423.15");
  for (const [name, value] of Object.entries({ x: -20, width: 900, height: 100 })) table.setAttribute(name, value);
  while (table.nextElementSibling !== cloth) table.nextElementSibling.remove();
  cloth.setAttribute("transform", "translate(-26 345) scale(4.6)");
  const hero = document.querySelector(".cup-hero");
  for (const [kind, text] of [
    ["name", "Kindib"],
    ["line", "In sign language,\nyour eyebrows ask\nthe question."],
  ]) {
    const line = document.createElement("div");
    line.className = `share share-${kind}`;
    line.textContent = text;
    hero.append(line);
  }
  return document.fonts.ready.then(() => true);
}

async function run() {
  const site = await startStaticServer("desktop-dist");
  const win = new BrowserWindow({ width: WIDTH, height: HEIGHT, useContentSize: true, frame: false });
  const js = (code) => win.webContents.executeJavaScript(code);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 700));
  await win.loadURL(`${site.origin}/desktop.html`);
  await settle();
  await js(`document.querySelectorAll('input[type="checkbox"]').forEach((box) => box.click())`);
  await js(`[...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "Continue").click()`);
  await settle();
  await win.webContents.insertCSS(CSS);
  await js(`(${frame})()`);
  await settle();
  const picture = await win.webContents.capturePage({ x: 0, y: 0, width: WIDTH, height: HEIGHT });
  const size = picture.getSize();
  if (size.width !== WIDTH || size.height !== HEIGHT) throw new Error(`The picture is ${size.width} by ${size.height}.`);
  writeFileSync("public/og.jpg", picture.toJPEG(90));
  await site.close();
  console.log("wrote public/og.jpg");
}

app
  .whenReady()
  .then(run)
  .then(
    () => app.exit(0),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
