import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { FACE_FOUND, trackingLiveLine } from "./a11y.mjs";
import { contrast } from "./contrast.mjs";
import { TOKENS } from "./tokens.mjs";

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

test("text is 4.5:1 and large text and controls are 3:1", () => {
  assert.ok(contrast(TOKENS.ink, TOKENS.paper) >= 4.5);
  assert.ok(contrast(TOKENS.muted, TOKENS.paper) >= 4.5);
  assert.ok(contrast(TOKENS.ink, TOKENS.panel) >= 4.5);
  assert.ok(contrast(TOKENS.muted, TOKENS.panel) >= 4.5);
  assert.ok(contrast(TOKENS.accent, TOKENS.paper) >= 3);
  assert.ok(contrast(TOKENS.accentInk, TOKENS.accent) >= 4.5);
  assert.ok(contrast(TOKENS.line, TOKENS.paper) >= 3);
  assert.ok(contrast(TOKENS.ink, TOKENS.track) >= 3);
});

test("secondary borders are at least 3:1 against the page background", () => {
  const border = "#8d7f6c";
  assert.ok(contrast(border, "#141820") >= 3);
  assert.ok(contrast("#3a3428", "#141820") < 3);
  /** @type {string[]} */
  const files = [];
  /**
   * @param {string} dir
   */
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".tsx")) files.push(full);
    }
  };
  walk(join(root, "src"));
  assert.ok(files.length > 0);
  for (const file of files) {
    assert.equal(readFileSync(file, "utf8").includes("border-[#3a3428]"), false, file);
  }
});

test("a recovered face clears the problem and says face found once", () => {
  const lost = "I lost the face. Look at the camera.";
  const many = "I can only follow one face. Ask the other person to step out of view.";
  assert.deepEqual(trackingLiveLine("", true, lost), { text: lost, speak: true });
  assert.deepEqual(trackingLiveLine(lost, true, lost), { text: lost, speak: false });
  assert.deepEqual(trackingLiveLine(lost, false, ""), { text: FACE_FOUND, speak: true });
  assert.deepEqual(trackingLiveLine(FACE_FOUND, false, ""), { text: FACE_FOUND, speak: false });
  assert.deepEqual(trackingLiveLine(many, false, ""), { text: FACE_FOUND, speak: true });
  assert.equal(FACE_FOUND, "Face found.");
});

test("the name, the live line, and the meters stay in the screens", () => {
  const wordmark = readFileSync(join(root, "src/components/browsup/screen.tsx"), "utf8");
  assert.match(wordmark, /BrowsUp/);
  assert.equal(wordmark.includes("Face practice mirror"), false);
  assert.match(wordmark, /above your mark/);
  assert.match(wordmark, /below your mark/);
  assert.equal(wordmark.includes("toFixed"), false);
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  assert.match(styles, /prefers-reduced-motion/);
  for (const rel of [
    "src/components/browsup/practice-screen.tsx",
    "src/components/browsup/self-test-screen.tsx",
    "src/components/browsup/live-mirror.tsx",
  ]) {
    const source = readFileSync(join(root, rel), "utf8");
    assert.match(source, /trackingLiveLine/, rel);
    assert.match(source, /FACE_FOUND/, rel);
  }
  const selfTest = readFileSync(join(root, "src/components/browsup/self-test-screen.tsx"), "utf8");
  assert.match(selfTest, /function showResults[\s\S]{0,180}releaseCamera/);
  assert.match(selfTest, /className="instruction"/);
  const generate = readFileSync(join(root, "src/judge/generate.mjs"), "utf8");
  assert.match(generate, /function liveliness/);
  assert.equal(/breathe/i.test(generate), false);
  const mirror = readFileSync(join(root, "src/components/browsup/live-mirror.tsx"), "utf8");
  assert.equal(mirror.includes("Your mark"), false);
  assert.equal(mirror.includes("toFixed"), false);
});
