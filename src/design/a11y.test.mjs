import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { FACE_FOUND, announceWait, focusIsFree, focusWasLost, trackingLiveLine } from "./a11y.mjs";
import { CONTRAST_PAIRS, contrast } from "./contrast.mjs";
import { applyTheme, normalizeTheme, prefsWithTheme, THEME_IDS, THEMES } from "./themes.mjs";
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

test("every theme meets the text and control contrast bars", () => {
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  for (const id of THEME_IDS) {
    const theme = THEMES[id];
    for (const pair of CONTRAST_PAIRS) {
      for (const back of pair.on) {
        const ratio = contrast(theme[pair.ink], theme[back]);
        assert.ok(ratio >= pair.least, `${id} ${pair.ink}/${back} is ${ratio.toFixed(2)} for ${pair.use}`);
      }
    }
    assert.ok(contrast(theme.ink, theme.paper) >= 4.5, `${id} ink/paper`);
    assert.ok(contrast(theme.muted, theme.paper) >= 4.5, `${id} muted/paper`);
    assert.ok(contrast(theme.ink, theme.panel) >= 4.5, `${id} ink/panel`);
    assert.ok(contrast(theme.muted, theme.panel) >= 4.5, `${id} muted/panel`);
    assert.ok(contrast(theme.ink, theme.raised) >= 4.5, `${id} ink/raised`);
    assert.ok(contrast(theme.accentInk, theme.accent) >= 4.5, `${id} accent ink`);
    assert.ok(contrast(theme.accent, theme.paper) >= 3, `${id} accent/paper`);
    assert.ok(contrast(theme.line, theme.paper) >= 3, `${id} line/paper`);
    assert.ok(contrast(theme.line, theme.panel) >= 3, `${id} line/panel`);
    assert.ok(contrast(theme.ink, theme.track) >= 3, `${id} ink/track`);
    assert.ok(contrast(theme.canvasInk, theme.canvasBg) >= 4.5, `${id} canvas ink`);
    assert.ok(contrast(theme.canvasAccent, theme.canvasBg) >= 3, `${id} canvas accent`);
    assert.match(styles, new RegExp(`\\[data-theme="${id}"\\]`));
  }
  assert.equal(normalizeTheme("nope"), "forest");
  assert.equal(normalizeTheme("forest"), "forest");
  const fake = {
    documentElement: { dataset: /** @type {Record<string, string>} */ ({}), style: { colorScheme: "" } },
    querySelector: () => null,
  };
  assert.equal(applyTheme("contrast", /** @type {Document} */ (/** @type {unknown} */ (fake))), "contrast");
  assert.equal(fake.documentElement.dataset.theme, "contrast");
  assert.equal(fake.documentElement.style.colorScheme, "dark");
  assert.equal(applyTheme("missing", undefined), "forest");
});

test("every text color a screen uses has a 4.5:1 rule on every surface", () => {
  const surfaces = ["paper", "panel", "raised"];
  /** @type {Set<string>} */
  const used = new Set();
  for (const folder of ["src/components/kindib", "src/lib"]) {
    for (const name of readdirSync(join(root, folder))) {
      const source = readFileSync(join(root, folder, name), "utf8");
      for (const match of source.matchAll(/\btext-(ink|muted|accent-ink|accent|line-subtle|line|track|ok|warn|danger|paper|panel|raised)\b/g)) used.add(match[1]);
    }
  }
  assert.ok(used.has("ink") && used.has("muted"));
  for (const color of used) {
    const ink = color.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    const covered = CONTRAST_PAIRS.filter((pair) => pair.ink === ink && pair.least >= 4.5).flatMap((pair) => pair.on);
    for (const back of ink === "accentInk" ? ["accent"] : surfaces) {
      assert.ok(covered.some((on) => on === back), `text-${color} on ${back} has no 4.5:1 rule`);
    }
  }
});

test("a theme write keeps consent and camera choice", () => {
  const next = prefsWithTheme(
    { adultConfirmed: true, cameraConsent: true, cameraId: "cam-1", theme: "paper", extra: "no" },
    "forest",
  );
  assert.equal(next.theme, "forest");
  assert.equal(next.adultConfirmed, true);
  assert.equal(next.cameraConsent, true);
  assert.equal(next.cameraId, "cam-1");
  assert.equal("extra" in next, false);
  const fallback = prefsWithTheme(next, "nope");
  assert.equal(fallback.theme, "forest");
  assert.equal(fallback.cameraId, "cam-1");
  assert.equal(fallback.adultConfirmed, true);
  const screen = readFileSync(join(root, "src/components/kindib/prefs.ts"), "utf8");
  assert.match(screen, /writeThemePref/);
  assert.match(screen, /prefsWithTheme/);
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

test("screens do not hardcode hex colors", () => {
  /** @type {string[]} */
  const files = [];
  /**
   * @param {string} dir
   */
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else files.push(full);
    }
  };
  walk(join(root, "src/components"));
  walk(join(root, "src/lib"));
  assert.ok(files.length > 0);
  const hex = /#[0-9a-f]{3,8}\b/i;
  for (const file of files) {
    assert.equal(hex.test(readFileSync(file, "utf8")), false, file);
  }
});

test("screens do not keep the old dark gold palette", () => {
  const banned = ["#f4efe6", "#e7c27a", "#c9c3b6", "#141820", "#1c1814", "#3a3428"];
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
  walk(join(root, "src/components"));
  walk(join(root, "src/lib"));
  assert.ok(files.length > 0);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const color of banned) {
      assert.equal(text.includes(color), false, `${file} ${color}`);
    }
  }
});

test("headings take focus and shortcuts open as a dialog", () => {
  for (const rel of [
    "src/components/kindib/home-screen.tsx",
    "src/components/kindib/judge-screen.tsx",
    "src/components/kindib/live-mirror.tsx",
    "src/components/kindib/practice-screen.tsx",
    "src/components/kindib/three-cups.tsx",
    "src/components/kindib/three-cups-preview.tsx",
  ]) {
    const source = readFileSync(join(root, rel), "utf8");
    assert.match(source, /useFocusHeading/, rel);
    assert.match(source, /tabIndex=\{-1\}/, rel);
  }
  const judge = readFileSync(join(root, "src/components/kindib/judge-screen.tsx"), "utf8");
  assert.match(judge, /role="dialog"/);
  assert.match(judge, /aria-modal="true"/);
  assert.match(judge, /aria-labelledby="keyboard-shortcuts-title"/);
  assert.match(judge, /aria-expanded=\{helpOpen\}/);
  assert.match(judge, /inert=\{helpOpen\}/);
  assert.match(judge, /event\.key === "Tab"/);
  assert.match(judge, /wasHelpOpenRef\.current && !helpOpen/);
  assert.equal((judge.match(/helpButtonRef\.current\?\.focus/g) ?? []).length, 1);
  const practice = readFileSync(join(root, "src/components/kindib/practice-screen.tsx"), "utf8");
  assert.match(practice, /deck-choice/);
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  assert.match(styles, /\.deck-choice:focus-visible/);
  assert.match(styles, /input\[type="checkbox"\][\s\S]{0,120}1\.5rem/);
  const settings = readFileSync(join(root, "src/components/kindib/settings-panel.tsx"), "utf8");
  const back = settings.indexOf("onClick={onBack}");
  const camera = settings.indexOf("<CameraChoice");
  const heading = settings.indexOf("tabIndex={-1}");
  assert.ok(heading > 0 && heading < back);
  assert.ok(back > 0 && back < camera);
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
  const wordmark = readFileSync(join(root, "src/components/kindib/screen.tsx"), "utf8");
  assert.match(wordmark, /Kindib/);
  assert.equal(wordmark.includes("Face practice mirror"), false);
  assert.match(wordmark, /above your mark/);
  assert.match(wordmark, /below your mark/);
  assert.equal(wordmark.includes("toFixed"), false);
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  assert.match(styles, /prefers-reduced-motion/);
  for (const rel of [
    "src/components/kindib/practice-screen.tsx",
    "src/components/kindib/self-test-screen.tsx",
    "src/components/kindib/live-mirror.tsx",
    "src/components/kindib/three-cups.tsx",
  ]) {
    const source = readFileSync(join(root, rel), "utf8");
    assert.match(source, /trackingLiveLine/, rel);
    assert.match(source, /FACE_FOUND/, rel);
  }
  const selfTest = readFileSync(join(root, "src/components/kindib/self-test-screen.tsx"), "utf8");
  assert.match(selfTest, /function showResults[\s\S]{0,180}releaseCamera/);
  assert.match(selfTest, /className="instruction"/);
  const generate = readFileSync(join(root, "src/judge/generate.mjs"), "utf8");
  assert.match(generate, /function liveliness/);
  assert.equal(/breathe/i.test(generate), false);
  const mirror = readFileSync(join(root, "src/components/kindib/live-mirror.tsx"), "utf8");
  assert.equal(mirror.includes("Your mark"), false);
  assert.equal(mirror.includes("toFixed"), false);
});

test("the mark is a diamond and labels do not fade", () => {
  const screen = readFileSync(join(root, "src/components/kindib/screen.tsx"), "utf8");
  assert.match(screen, /h-2\.5 w-2\.5 -translate-x-1\/2 -translate-y-1\/2 rotate-45 border border-paper bg-ink/);
  const mirror = readFileSync(join(root, "src/components/kindib/live-mirror.tsx"), "utf8");
  assert.match(mirror, /role="status"\s+className="[^"]*border-accent bg-raised[^"]*text-ink"[\s\S]{0,120}Camera on/);
  for (const name of readdirSync(join(root, "src/components/kindib"))) {
    const source = readFileSync(join(root, "src/components/kindib", name), "utf8");
    assert.equal(/disabled:opacity-/.test(source), false, name);
    // Anything with a hover state is a control, so its border uses the 3:1 line token.
    assert.equal(/border-line-subtle[^"`]*hover:/.test(source), false, name);
  }
  for (const id of THEME_IDS) {
    const theme = THEMES[id];
    assert.ok(contrast(theme.ink, theme.raised) >= 4.5, id);
    assert.ok(contrast(theme.muted, theme.raised) >= 4.5, id);
    for (const back of [theme.paper, theme.panel, theme.raised]) {
      assert.ok(contrast(theme.accent, back) >= 3, id);
    }
    assert.ok(contrast(theme.line, theme.paper) >= 3, id);
    assert.ok(contrast(theme.line, theme.panel) >= 3, id);
  }
});

test("the focus mark on a title takes no room, so the first click cannot miss its button", () => {
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  const rules = [...styles.matchAll(/([^{}]*h1\[tabindex="-1"\]:focus[^{}]*)\{([^}]*)\}/g)];
  assert.ok(rules.length >= 2);
  for (const [, selector, body] of rules) {
    assert.doesNotMatch(body, /padding|margin|border(-\w+)?-width|font|display/, selector);
    if (selector.includes("::before") && !body.includes("content: none")) assert.match(body, /position: absolute/);
  }
});

test("a control that Tab scrolls into view keeps room for its whole focus ring", () => {
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  const rule = /^:focus-visible \{([^}]*)\}/m.exec(styles)?.[1] ?? "";
  const size = (/** @type {string} */ name) => Number(new RegExp(`${name}: (\\d+)px`).exec(rule)?.[1]);
  assert.ok(size("scroll-margin") > size("outline") + size("outline-offset"));
});

test("sound is off until someone turns it on, and either choice is kept", () => {
  assert.equal(prefsWithTheme({}, "paper").soundOn, false);
  assert.equal(prefsWithTheme({ soundOn: "yes" }, "paper").soundOn, false);
  for (const soundOn of [true, false]) {
    const saved = JSON.parse(JSON.stringify(prefsWithTheme({ soundOn }, "paper")));
    assert.equal(prefsWithTheme(saved, "forest").soundOn, soundOn);
  }
});

test("the next step never takes the focus from a control someone is using", () => {
  assert.equal(focusIsFree({ activeElement: null }), true);
  assert.equal(focusIsFree({ activeElement: { tagName: "BODY" } }), true);
  assert.equal(focusIsFree({ activeElement: { tagName: "H1" } }), true);
  assert.equal(focusIsFree({ activeElement: { tagName: "BUTTON" } }), false);
  const live = readFileSync(join(root, "src/components/kindib/three-cups.tsx"), "utf8");
  assert.equal(live.includes("autoFocus"), false);
});

const screens = join(root, "src/components/kindib");
const screen = (/** @type {string} */ name) => readFileSync(join(screens, name), "utf8");

test("the focus moves only when the control that had it is gone", () => {
  const body = {};
  const control = (more = {}) => ({ isConnected: true, disabled: false, closest: () => null, ...more });
  const there = control();
  assert.equal(focusWasLost({ activeElement: body, body }, null), false);
  // A click on an empty part of the page is the person's own choice.
  assert.equal(focusWasLost({ activeElement: body, body }, there), false);
  assert.equal(focusWasLost({ activeElement: there, body }, there), false);
  for (const gone of [{ isConnected: false }, { disabled: true }, { closest: () => ({}) }]) {
    const last = control(gone);
    assert.equal(focusWasLost({ activeElement: body, body }, last), true);
    assert.equal(focusWasLost({ activeElement: null, body }, last), true);
    // Something else has already taken over, such as the next step.
    assert.equal(focusWasLost({ activeElement: control(), body }, last), false);
  }
  // A browser can leave the focus on a disabled button for a moment.
  const off = control({ disabled: true });
  assert.equal(focusWasLost({ activeElement: off, body }, off), true);
  assert.equal(focusIsFree({ activeElement: { tagName: "BUTTON", disabled: true } }), true);
});

test("every screen watches its focus, and every problem and retry offers the next step", () => {
  const all = readdirSync(screens).filter((name) => /<main\b|<Screen\b/.test(screen(name)) && name !== "screen.tsx");
  assert.ok(all.length >= 11);
  for (const name of all) {
    assert.match(screen(name), /useFocusHeading\(\)/, name);
    assert.equal((screen(name).match(/<h1\b/g) ?? []).length, 1, name);
  }
  assert.match(screen("focus-heading.ts"), /focusWasLost\(document, lastRef\.current\)/);
  assert.match(screen("camera-problem.tsx"), /<NextButton/);
  for (const name of ["three-cups.tsx", "live-mirror.tsx", "practice-screen.tsx", "self-test-screen.tsx"]) {
    assert.match(screen(name), /<NextButton onClick=\{[^\n]*\}>\s*Try again/, name);
  }
});

test("lines that change quickly are said once for each gap, and the first at once", () => {
  assert.equal(announceWait(null, 5000, 1500), 0);
  assert.equal(announceWait(5000, 5100, 1500), 1400);
  assert.equal(announceWait(5000, 9000, 1500), 0);
  assert.match(screen("judge-screen.tsx"), /useCalm\(liveLine, 1500\)/);
  assert.match(screen("judge-screen.tsx"), /aria-live="polite" aria-atomic="true">\s*\{calmLine\}/);
  assert.match(screen("live-mirror.tsx"), /useCalm\(cue, 1500\)/);
});

test("results, problems, and refused calibrations land in regions that are already on the page", () => {
  assert.match(screen("screen.tsx"), /role="status"/);
  // A region that is added together with its words is often not read out.
  const problem = screen("camera-problem.tsx");
  assert.doesNotMatch(problem, /return null/);
  assert.match(problem, /<div aria-live="polite">\s*\{failure \?/);
  for (const name of ["live-mirror.tsx", "practice-screen.tsx", "self-test-screen.tsx", "camera-test.tsx"]) {
    assert.doesNotMatch(screen(name), /failure \? \(\s*<CameraProblem/, name);
    assert.match(screen(name), /<StatusLine text=/, name);
  }
  assert.match(screen("settings-panel.tsx"), /<StatusLine text=\{keyNote\}/);
  assert.match(screen("live-mirror.tsx"), /clearRecent\(\);\s*setNote\(CLEARED_NOTE\)/);
  for (const name of ["three-cups.tsx", "live-mirror.tsx", "practice-screen.tsx", "self-test-screen.tsx"]) {
    assert.match(screen(name), /mode === "retry"( && running)?\s*\? note/, name);
  }
});

test("names and states are said once, and a drawing or picture has a role for its name", () => {
  for (const name of readdirSync(screens).filter((file) => file.endsWith(".tsx"))) {
    const source = screen(name);
    for (const [tag] of source.matchAll(/<canvas\b[^>]*>/g)) assert.match(tag, /role="img"/, name);
    // "Hide numbers, pressed" says the state twice, and the two contradict each other.
    assert.doesNotMatch(source, /aria-pressed=[^>]*>\s*\{\w+ \? "(Hide|Stop)/, name);
    // Every button has words, or a label when it shows only a sign.
    for (const [, tag, body] of source.matchAll(/<button\b((?:[^>]|=>)*)>([\s\S]*?)<\/button>/g)) {
      const words = body.replace(/<svg[\s\S]*?<\/svg>|<\/?[^>]*>/g, "").trim();
      assert.ok(words || /aria-label/.test(tag), `${name}: ${tag}`);
    }
  }
});

test("reduced motion ends every animation at its final state", () => {
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  const block = styles.slice(styles.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
  // Once for the system setting, and once for the switch in the app.
  const [system, own] = block.split("/* The Reduce motion switch.");
  assert.match(own, /\[data-motion="calm"\] \*,\s*\[data-motion="calm"\] \*::before,\s*\[data-motion="calm"\] \*::after/);
  for (const part of [system, own]) for (const rule of ["animation-delay: 0s", "animation-duration: 0.01ms", "animation-iteration-count: 1", "transition-delay: 0s", "transition-duration: 0.01ms"]) {
    assert.ok(part.includes(`${rule} !important`), rule);
  }
  assert.match(block, /\*,\s*\*::before,\s*\*::after/);
  // Nothing else in the sheet may outrank it.
  assert.doesNotMatch(styles.slice(0, styles.length - block.length), /(animation|transition)[^;]*!important/);
  // The cloth is woven by a timer, which the style rule cannot stop.
  assert.match(screen("three-cups-preview.tsx"), /motionIsCalm\(calmMotion, systemIsCalm\(\)\)\) \{\s*put\(panel\)/);
});

test("the stylesheet and the theme list hold the same colors", () => {
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  const colors = Object.keys(THEMES.paper).filter((key) => /^#/.test(String(THEMES.paper[/** @type {"ink"} */ (key)])));
  assert.equal(colors.length, 17);
  for (const id of THEME_IDS) {
    const block = styles.slice(styles.indexOf(`[data-theme="${id}"] {`)).split("}")[0];
    for (const key of colors) {
      const name = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      const value = THEMES[id][/** @type {"ink"} */ (key)];
      assert.ok(block.includes(`  --${name}: ${value};`), `${id} ${name}`);
      if (key.startsWith("canvas")) assert.ok(block.includes(`  --color-${name}: ${value};`), `${id} color-${name}`);
    }
  }
});

test("words and outlines can be read in every room at every hour", () => {
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  for (const id of THEME_IDS) {
    for (const hour of ["the first cup", "the second cup", "the third cup"]) {
      const at = styles.indexOf(`/* ${id}: ${hour}`);
      assert.ok(at > 0, `${id} ${hour}`);
      const block = styles.slice(at).split("}")[0];
      const read = (/** @type {string} */ name) => /** @type {RegExpExecArray} */ (new RegExp(`--s-${name}: (#[0-9a-f]{6});`).exec(block))[1];
      for (const back of ["wall", "wall-low"]) {
        assert.ok(contrast(read("say"), read(back)) >= 4.5, `${id} ${hour} say/${back}`);
        assert.ok(contrast(read("say-soft"), read(back)) >= 4.5, `${id} ${hour} say-soft/${back}`);
      }
      assert.ok(contrast(read("contour"), read("wall")) >= 3, `${id} ${hour} contour/wall`);
    }
  }
});

test("the button into the game can be read in every theme, at rest and under the pointer", () => {
  const styles = readFileSync(join(root, "src/styles.css"), "utf8");
  const from = styles.slice(styles.indexOf("/* The button into the game."));
  const colors = [...from.matchAll(/--s-go: (#[0-9a-f]{6});\s+--s-go-lit: (#[0-9a-f]{6});\s+--s-go-ink: (#[0-9a-f]{6});/g)].slice(0, 3);
  assert.equal(colors.length, 3);
  for (const [, go, lit, ink] of colors) {
    assert.ok(contrast(ink, go) >= 4.5, go);
    assert.ok(contrast(ink, lit) >= 4.5, lit);
  }
  // It has to stand out from the wall behind it too: Paper, then Forest and Slate, then High contrast.
  for (const [at, id] of [[0, "paper"], [1, "forest"], [1, "slate"], [2, "contrast"]]) {
    const wall = /--s-wall: (#[0-9a-f]{6});/.exec(styles.slice(styles.indexOf(`/* ${id}: the first cup`)))?.[1] ?? "";
    assert.ok(contrast(colors[Number(at)][1], wall) >= 3, `${id} button on the wall`);
  }
  const rule = styles.slice(styles.indexOf(".play-tag {"), styles.indexOf(".home-row {"));
  assert.doesNotMatch(rule, /animation|underline/);
  const home = readFileSync(join(root, "src/components/kindib/home-screen.tsx"), "utf8");
  assert.match(home, /className="play-tag" aria-keyshortcuts=\{shortcutsOn \? "3" : undefined\}/);
});

test("the scene is drawn with one outline and a few line weights", () => {
  const scene = readFileSync(join(root, "src/components/kindib/cup-scene.tsx"), "utf8").split("export function FaceIcon")[0];
  assert.ok((scene.match(/<Inked>/g) ?? []).length >= 8);
  const weights = new Set([...scene.matchAll(/strokeWidth="([\d.]+)"/g)].map((match) => Number(match[1])));
  const thin = [...weights].filter((weight) => weight <= 6).sort((a, b) => a - b);
  assert.deepEqual(thin, [2.5, 3, 5, 6]);
});
