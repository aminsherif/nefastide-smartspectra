import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { CUPS } from "../cups/story.mjs";
import { applyMotion, comfortFrom, mayShortcut, motionIsCalm } from "./comfort.mjs";
import { prefsWithTheme } from "./themes.mjs";

const folder = new URL("../components/kindib/", import.meta.url);
const screen = (/** @type {string} */ name) => readFileSync(new URL(name, folder), "utf8");

test("shortcuts start on and motion follows the system, and a choice is kept", () => {
  assert.deepEqual(comfortFrom({}), { shortcutsOn: true, calmMotion: false });
  assert.deepEqual(comfortFrom({ shortcutsOn: "no", calmMotion: "yes" }), { shortcutsOn: true, calmMotion: false });
  // A theme change or a sound change writes all the choices again.
  const kept = prefsWithTheme({ shortcutsOn: false, calmMotion: true }, "forest");
  assert.equal(kept.shortcutsOn, false);
  assert.equal(kept.calmMotion, true);
  assert.match(screen("kindib-app.tsx"), /writePrefs\(\{ \.\.\.next, soundOn: readPrefs\(\)\.soundOn, \.\.\.readComfort\(\) \}\)/);
});

test("a single key works only with the switch on and no Ctrl, Alt, or Cmd", () => {
  assert.equal(mayShortcut(true, {}), true);
  assert.equal(mayShortcut(false, {}), false);
  for (const held of ["ctrlKey", "altKey", "metaKey"]) assert.equal(mayShortcut(true, { [held]: true }), false);
});

test("every page-wide key goes through the switch, except Esc", () => {
  const listeners = readdirSync(folder).filter((name) => name.endsWith(".tsx") && /addEventListener\("keydown"/.test(screen(name)));
  assert.ok(listeners.length >= 7);
  for (const name of listeners) {
    const page = screen(name);
    // Each listener is either only about Esc, or asks the switch.
    for (const part of page.split("const onKey = (event: KeyboardEvent) => {").slice(1)) {
      const body = part.slice(0, part.indexOf('window.addEventListener("keydown"'));
      assert.match(body, /if \(event\.key !== "Escape"\) return;|mayShortcut\(shortcutsOn, event\)/, name);
    }
  }
  const judge = screen("judge-screen.tsx");
  assert.ok(judge.indexOf("if (!mayShortcut(shortcutsOn, event)) return;") < judge.indexOf('if (event.key === "?") {'));
  assert.match(judge, /event\.key === "\?" && shortcutsOn/);
});

test("a shortcut that is off is not offered", () => {
  for (const line of screen("home-screen.tsx").split("\n")) {
    if (line.includes("<Kbd>")) assert.match(line, /shortcutsOn \? <Kbd>/);
  }
  assert.match(screen("three-cups-preview.tsx"), /aria-keyshortcuts=\{shortcutsOn \?/);
  assert.match(screen("three-cups-preview.tsx"), /shortcutsOn \? ", or press 1 to 5"/);
});

test("the motion switch can only make it calmer than the system asks", () => {
  assert.equal(motionIsCalm(false, false), false);
  assert.equal(motionIsCalm(true, false), true);
  assert.equal(motionIsCalm(false, true), true);
  assert.equal(motionIsCalm(true, true), true);
  /** @type {{ documentElement: { dataset: Record<string, string | undefined> } }} */
  const page = { documentElement: { dataset: {} } };
  applyMotion(true, page);
  assert.equal(page.documentElement.dataset.motion, "calm");
  applyMotion(false, page);
  assert.equal("motion" in page.documentElement.dataset, false);
});

test("both switches are in Settings and on the public page, which has no Settings", () => {
  for (const name of ["ShortcutSwitch", "MotionSwitch"]) {
    assert.match(screen("settings-panel.tsx"), new RegExp(`<${name} />`));
    assert.match(screen("comfort.tsx").split("export function ComfortDetails")[1], new RegExp(`<${name} />`));
  }
  assert.match(screen("three-cups-preview.tsx"), /liveUrl \? <ComfortDetails \/>/);
  for (const entry of ["replay-main.tsx", "desktop-main.tsx"]) {
    assert.match(readFileSync(new URL(`../${entry}`, import.meta.url), "utf8"), /applyMotion\(readComfort\(\)\.calmMotion, document\);\s*const root/);
  }
});

test("the public page offers the four themes, and keeps the choice", () => {
  const details = screen("comfort.tsx").split("export function ComfortDetails")[1];
  assert.match(details, /<ThemePicker value=\{theme\} onChange=\{chooseTheme\} cards \/>/);
  assert.match(details, /applyTheme\(next, document\);[\s\S]*writeThemePref\(next\)/);
});

test("the notes under each screen are not small print", () => {
  // They say what Kindib cannot do and which key goes home, so they are 14 px like the other text.
  for (const name of ["cup-scene.tsx", "camera-test.tsx", "live-mirror.tsx", "practice-screen.tsx", "self-test-screen.tsx"]) {
    assert.match(screen(name), /<p className="mt-6 [^"]*\btext-sm\b[^"]*text-muted">/, name);
    assert.doesNotMatch(screen(name), /<p className="mt-6 [^"]*\btext-xs\b/, name);
  }
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".tsx"))) assert.doesNotMatch(screen(name), /text-\[(?:\d|1[01])px\]/, name);
});

test("the first cup asks for the wrong face first, in the room the longest answer keeps", () => {
  const preview = screen("three-cups-preview.tsx");
  const line = /const FIRST_TRY = "([^"]+)"/.exec(preview)?.[1] ?? "";
  assert.match(line, /neutral face first, then raised brows/);
  const longest = Math.max(...CUPS.flatMap((cup) => Object.values(cup.reactions).map((reaction) => reaction.why.length)));
  assert.ok(line.length <= longest);
  assert.match(preview, /story\.index === 0 \? FIRST_TRY/);
  assert.equal(CUPS[0].wants, "up");
});
