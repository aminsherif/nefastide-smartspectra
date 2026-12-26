import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { clothSaveLine, downloadResult, savePicture } from "./cloth-save.mjs";
import { CUPS, CUP_FACES, cupCue, speak, startStory } from "./story.mjs";
import { SOUND_CAPTIONS } from "./sound.mjs";

const source = (/** @type {string} */ file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const blob = new Blob(["cloth"]);
const steps = { draw: async () => blob, open: () => "blob:1", send: () => undefined };

test("the desktop app says saved only when the file was saved", async () => {
  for (const [state, result, line] of [
    ["completed", "saved", "Cloth picture saved."],
    ["cancelled", "cancelled", "Not saved."],
    ["interrupted", "failed", /was not saved.*try again/],
  ]) {
    /** @type {((done: { url: string, state: string }) => void) | undefined} */
    let heard;
    let stopped = 0;
    const done = savePicture({
      ...steps,
      watch: (listen) => {
        heard = listen;
        return () => {
          stopped += 1;
        };
      },
      // Another file that ends first is not this cloth.
      send: (url) => {
        heard?.({ url: "blob:other", state: "completed" });
        heard?.({ url, state: String(state) });
      },
    });
    assert.equal(await done, result);
    assert.equal(stopped, 1);
    if (typeof line === "string") assert.equal(clothSaveLine(downloadResult(state)), line);
    else assert.match(clothSaveLine(downloadResult(state)), /** @type {RegExp} */ (line));
  }
});

test("a browser does not tell the page the end, so the line does not claim it", async () => {
  assert.equal(await savePicture(steps), "handed-over");
  assert.doesNotMatch(clothSaveLine("handed-over"), /saved/);
});

test("a cloth that could not be drawn or handed over says so, and stops listening", async () => {
  const fail = () => {
    throw new Error("blocked");
  };
  let stopped = 0;
  const watch = () => () => {
    stopped += 1;
  };
  assert.equal(await savePicture({ ...steps, draw: async () => null }), "failed");
  assert.equal(await savePicture({ ...steps, draw: async () => fail() }), "failed");
  assert.equal(await savePicture({ ...steps, open: fail }), "failed");
  assert.equal(await savePicture({ ...steps, send: fail }), "failed");
  assert.equal(await savePicture({ ...steps, send: fail, watch }), "failed");
  assert.equal(stopped, 1);
});

test("the line lands in a region that is there first, and is emptied before each save", () => {
  const cloth = source("src/components/kindib/cloth.tsx");
  assert.match(cloth, /<p role="status"[^>]*>\s*\{saveLine\}/);
  assert.match(cloth, /setSaveLine\(""\);\s*const result = await saveCloth/);
  // The desktop side passes on how the download ended, not that it began.
  assert.match(source("electron/main.mjs"), /item\.once\("done"[\s\S]{0,140}kindib:download-done/);
});

test("every sound says nothing that the spoken answer leaves out", () => {
  // The captions are hidden from screen readers. The guest's answer is not, and it has the same news.
  assert.match(source("src/components/kindib/sound-switch.tsx"), /className="sound-caption" aria-hidden="true"/);
  for (let index = 0; index < CUPS.length; index += 1) {
    for (const face of CUP_FACES) {
      const { story } = speak({ ...startStory(), index }, face);
      const right = face === CUPS[index].wants;
      assert.match(cupCue(story), right ? /^Coffee poured\./ : /^No coffee poured\./);
    }
  }
  assert.deepEqual(SOUND_CAPTIONS.pour.map((step) => step.text), ["coffee pours", "cup clinks", ""]);
  assert.deepEqual(SOUND_CAPTIONS.wrong.map((step) => step.text), ["two low notes", ""]);
  // The switch says its own state, without a second announcement.
  assert.match(source("src/components/kindib/sound-switch.tsx"), /role="switch"\s*aria-checked=\{soundOn\}/);
});
