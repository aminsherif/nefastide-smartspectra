import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { CUPS } from "../cups/story.mjs";
import { applyMotion, comfortFrom, mayShortcut, motionIsCalm } from "./comfort.mjs";
import { DEFAULT_THEME, MORE_CONTRAST, THEMES, THEME_IDS, choiceFromPick, pickFromChoice, prefsWithTheme, themeToShow } from "./themes.mjs";

const folder = new URL("../components/kindib/", import.meta.url);
const screen = (/** @type {string} */ name) => readFileSync(new URL(name, folder), "utf8");

test("shortcuts start on and motion follows the system, and a choice is kept", () => {
  assert.deepEqual(comfortFrom({}), { shortcutsOn: true, calmMotion: false });
  assert.deepEqual(comfortFrom({ shortcutsOn: "no", calmMotion: "yes" }), { shortcutsOn: true, calmMotion: false });
  // A theme change or a sound change writes all the choices again.
  const kept = prefsWithTheme({ shortcutsOn: false, calmMotion: true }, "forest");
  assert.equal(kept.shortcutsOn, false);
  assert.equal(kept.calmMotion, true);
  assert.equal(prefsWithTheme({ largePicture: true }, "forest").largePicture, true);
  assert.equal(prefsWithTheme({}, "forest").largePicture, false);
  assert.match(screen("kindib-app.tsx"), /writePrefs\(\{ \.\.\.next, soundOn: readPrefs\(\)\.soundOn, largePicture: readPrefs\(\)\.largePicture, \.\.\.readComfort\(\), \.\.\.readThemeChoice\(\) \}\)/);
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
  assert.match(screen("three-cups-preview.tsx"), /shortcutsOn \? ", or press 1 to 4"/);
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

test("the public page and Settings offer the four themes, and keep the choice", () => {
  const comfort = screen("comfort.tsx");
  assert.match(comfort.split("export function ComfortDetails")[1], /<ThemeChoice \/>/);
  assert.match(screen("settings-panel.tsx"), /<ThemeChoice \/>/);
  assert.match(comfort, /<ThemePicker value=\{pick\} onChange=\{writeThemePref\} \/>/);
  assert.match(screen("prefs.ts"), /themeChoice = choiceFromPick\(pick\);[\s\S]*applyTheme\(readThemePref\(\), document\);[\s\S]*writePrefs\(\{ \.\.\.readPrefs\(\), \.\.\.themeChoice \}\)/);
});

test("High contrast is the default when the system asks for more contrast, and a picked theme stays", () => {
  const untouched = prefsWithTheme({}, undefined);
  assert.equal(untouched.themeChosen, false);
  assert.equal(themeToShow(untouched, false), "forest");
  assert.equal(themeToShow(untouched, true), "contrast");
  for (const theme of THEME_IDS) {
    const picked = prefsWithTheme({ themeChosen: true }, theme);
    for (const systemContrast of [true, false]) assert.equal(themeToShow(picked, systemContrast), theme);
  }
  // The setting can change on any screen, so the app itself has to watch it.
  for (const name of ["kindib-app.tsx", "replay-app.tsx"]) assert.match(screen(name), /^ {2}useTheme\(\);$/m, name);
  assert.deepEqual(MORE_CONTRAST, ["(prefers-contrast: more)", "(forced-colors: active)"]);
});

test("Forest is the default, and a saved choice from before it stays", () => {
  assert.equal(DEFAULT_THEME, "forest");
  // Paper was the default before. Nobody picked it here, so the new default shows.
  for (const old of [{ theme: "paper", themeChosen: false }, { theme: "paper" }]) {
    assert.deepEqual([prefsWithTheme(old, "paper").theme, prefsWithTheme(old, "paper").themeChosen], ["forest", false]);
  }
  for (const theme of THEME_IDS) assert.equal(prefsWithTheme({ theme, themeChosen: true }, theme).theme, theme);
  assert.equal(prefsWithTheme({ theme: "slate" }, "slate").theme, "slate");
  // Before the script runs, the page already has the default colors.
  // Windows checks the files out with other line ends.
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.match(styles, /:root,\n\[data-theme="forest"\] \{/);
  assert.ok(styles.indexOf(":root,\n") < styles.indexOf('[data-theme="paper"] {'), "a picked theme wins over :root");
  for (const page of ["desktop.html", "replay.html"]) {
    assert.ok(readFileSync(new URL(`../../${page}`, import.meta.url), "utf8").includes(`name="theme-color" content="${THEMES.forest.paper}"`), page);
  }
});

test("a stored theme counts as picked only when a person must have picked it", () => {
  // Files from before the field hold Paper for everyone, so Paper alone says nothing.
  assert.equal(prefsWithTheme({ theme: "paper" }, "paper").themeChosen, false);
  assert.equal(prefsWithTheme({ theme: "forest" }, "forest").themeChosen, true);
  assert.equal(prefsWithTheme({ theme: "nope" }, "nope").themeChosen, false);
  assert.equal(prefsWithTheme({ themeChosen: "yes" }, "paper").themeChosen, false);
  // Other choices write everything again, and must not turn the automatic theme into a picked one.
  const later = prefsWithTheme({ ...prefsWithTheme({}, "paper"), soundOn: true, calmMotion: true }, "paper");
  assert.equal(themeToShow(later, true), "contrast");
  assert.equal(prefsWithTheme(JSON.parse(JSON.stringify(prefsWithTheme({ themeChosen: true }, "paper"))), "paper").themeChosen, true);
});

/** Stores a pick over what was there, and reads it back the way the next start does. */
const afterReload = (/** @type {object} */ before, /** @type {import("./themes.mjs").ThemePick} */ pick) => {
  const choice = choiceFromPick(pick);
  const stored = JSON.parse(JSON.stringify(prefsWithTheme({ ...before, ...choice }, choice.theme)));
  return prefsWithTheme(stored, stored.theme);
};

test("a picked Paper is stored as picked, so more contrast never replaces it on the next start", () => {
  const paper = afterReload({}, "paper");
  assert.deepEqual([paper.theme, paper.themeChosen], ["paper", true]);
  assert.equal(themeToShow(paper, true), "paper");
  // Also when an older file, or the automatic High contrast, was there before.
  for (const before of [{ theme: "paper" }, prefsWithTheme({}, "paper")]) {
    assert.equal(themeToShow(prefsWithTheme(before, "paper"), true), "contrast");
    assert.equal(themeToShow(afterReload(before, "paper"), true), "paper");
  }
});

test("Follow system gives any picked theme back to the system setting, and keeps the other choices", () => {
  for (const theme of THEME_IDS) {
    const picked = afterReload({ adultConfirmed: true, cameraConsent: true, cameraId: "cam", soundOn: true, shortcutsOn: false }, theme);
    assert.equal(pickFromChoice(picked), theme);
    const following = afterReload(picked, "system");
    assert.equal(pickFromChoice(following), "system");
    assert.equal(themeToShow(following, true), "contrast");
    assert.equal(themeToShow(following, false), "forest");
    assert.deepEqual({ ...following, theme: 0, themeChosen: 0 }, { ...picked, theme: 0, themeChosen: 0 });
  }
});

test("the picker offers Follow system, and shows it as pressed while it decides", () => {
  const picker = screen("screen.tsx").split("export function ThemePicker")[1].split("export function SignalMeter")[0];
  assert.match(picker, /aria-pressed=\{value === "system"\}[\s\S]*onChange\("system"\)[\s\S]*>Follow system</);
  // The pick, not the theme on the page: automatic High contrast must not look like a picked one.
  assert.match(screen("comfort.tsx"), /const pick = useThemePick\(\);/);
  // Nowhere in a top bar: only Settings, and one closed control on the public page.
  const holds = (/** @type {RegExp} */ what) => readdirSync(folder).filter((file) => file.endsWith(".tsx") && what.test(screen(file)));
  assert.deepEqual(holds(/<ThemePicker /), ["comfort.tsx"]);
  assert.deepEqual(holds(/<ThemeChoice /), ["comfort.tsx", "settings-panel.tsx"]);
  assert.deepEqual(holds(/<ComfortDetails /).sort(), ["judge-screen.tsx", "three-cups-preview.tsx"]);
  assert.match(screen("judge-screen.tsx"), /onThreeCups \? <ComfortDetails \/>/);
});

test("buttons and links that act as buttons are at least 44 px high", () => {
  assert.match(screen("screen.tsx"), /const base =\s+"min-h-11 /);
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  for (const name of ["home-link", "text-link", "deck-choice", "face-choice"]) {
    const height = new RegExp(`^\\.${name} \\{[^}]*min-height: (\\d+)px`, "m").exec(styles);
    assert.ok(Number(height?.[1]) >= 44, name);
  }
  // A smaller minimum on a control would win or lose by the order of the stylesheet, so there is none.
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".tsx"))) {
    for (const [tag] of screen(name).matchAll(/<(?:button|label|input|select)\b[^>]*?className="[^"]*"/g)) assert.doesNotMatch(tag, /min-h-(?:[1-9]|10)\b/, name);
  }
});

test("the replay controls and Clear are at least 44 px wide too, at 320 px as well", () => {
  const judge = screen("judge-screen.tsx");
  assert.match(judge, /function toolClass[\s\S]{0,120}min-h-11 min-w-11/);
  assert.match(judge, /type="range"\s+className="[^"]*\bh-11 w-full/);
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(styles, /^\.text-link \{[^}]*min-width: 44px/m);
  // The nine parts have their names, two in a row on a phone.
  assert.match(judge, /className="deck-part"/);
  assert.match(styles, /^\.deck-parts \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/m);
  assert.match(styles, /^\.deck-part \{[^}]*min-height: 44px/m);
});

test("with the system's own colors, every page color is a system color and filled buttons keep their words", () => {
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const block = styles.slice(styles.indexOf("@media (forced-colors: active)")).split("@media (prefers-reduced-motion")[0];
  const page = block.slice(block.indexOf(":root[data-theme] {")).split("}")[0];
  const names = [...styles.slice(styles.indexOf('[data-theme="contrast"] {')).split("}")[0].matchAll(/^ {2}--(?!color-)([a-z-]+):/gm)].map((match) => match[1]);
  assert.equal(names.length, 17);
  for (const name of names) assert.match(page, new RegExp(`--${name}: (Canvas|CanvasText|Highlight|HighlightText);`), name);
  assert.match(block, /\.bg-accent,\s*\.face-choice\[aria-pressed="true"\],[\s\S]*forced-color-adjust: none/);
});

test("the notes under each screen are not small print", () => {
  // They say what Kindib cannot do and which key goes home, so they are 14 px like the other text.
  for (const name of ["cup-scene.tsx", "camera-test.tsx", "live-mirror.tsx", "practice-screen.tsx", "self-test-screen.tsx"]) {
    assert.match(screen(name), /<p className="mt-6 [^"]*\btext-sm\b[^"]*text-muted">/, name);
    assert.doesNotMatch(screen(name), /<p className="mt-6 [^"]*\btext-xs\b/, name);
  }
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".tsx"))) assert.doesNotMatch(screen(name), /text-\[(?:\d|1[0-3])px\]|\btext-xs\b|fontSize="1[0-3]"/, name);
});

test("no rule in the stylesheet sets words smaller than 14 px", () => {
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const sizes = [...styles.matchAll(/font-size: (?:clamp\()?([\d.]+)rem/g)].map((match) => Number(match[1]) * 16);
  assert.ok(sizes.length > 30);
  assert.ok(Math.min(...sizes) >= 14);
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
