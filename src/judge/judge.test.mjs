import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { CALIBRATION_MS, createFaceEngine } from "../face-engine/engine.mjs";
import {
  LOWERED_SENTENCE,
  NEUTRAL_SENTENCE,
  NOD_SENTENCE,
  SHAKE_SENTENCE,
  UP_SENTENCE,
  grammarSignalForSentence,
  meterMarks,
} from "../mirror/sentence.mjs";
import { shapeSignalChart } from "../practice/signal-chart.mjs";
import { spaceAction, timelineDirection } from "./controls.mjs";
import { SAMPLE_DT_MS, generateSample } from "./generate.mjs";
import { frameIndexAtTime, nearestFrameIndex, runSample, scaledPlaybackMs, stepPlaybackSpeed, stepTimeline } from "./play.mjs";
import {
  MAX_SAMPLE_FRAMES,
  buildRecordedSample,
  compactFrame,
  judgeAccess,
  loadSample,
  profileSummary,
  sampleLabel,
  toSavedSample,
} from "./sample.mjs";

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

test("only a recorded source says recorded, and a simulated file is saved as simulated", () => {
  assert.equal(sampleLabel(undefined), "SIMULATED SAMPLE");
  assert.equal(sampleLabel(""), "SIMULATED SAMPLE");
  assert.equal(sampleLabel("simulated"), "SIMULATED SAMPLE");
  assert.equal(sampleLabel("recorded"), "RECORDED SAMPLE");
  const saved = toSavedSample({
    format: "kindib-sample-v1",
    source: "simulated",
    sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: 10 }],
    frames: [{ tMs: 0, points: [] }],
  });
  assert.equal(saved.label, "SIMULATED SAMPLE");
  assert.equal(saved.note.includes("No video"), true);
  assert.equal("apiKey" in saved, false);
  assert.equal("image" in saved, false);
});

test("loadSample labels a minimal recorded sample", () => {
  const loaded = loadSample({
    format: "kindib-sample-v1",
    source: "recorded",
    sections: [{ id: "a", title: "Recorded", kind: "mirror", startMs: 0, endMs: 10 }],
    frames: [{ tMs: 0, points: [] }],
  });
  assert.equal(loaded.ok, true);
  if (!loaded.ok) return;
  assert.equal(loaded.sample.source, "recorded");
  assert.equal(loaded.sample.label, "RECORDED SAMPLE");
});

test("buildRecordedSample keeps a recorded clip and its profile, and drops pictures", () => {
  const empty = buildRecordedSample({ frames: [] });
  assert.equal(/** @type {unknown[]} */ (empty.frames).length, 0);
  assert.equal(/** @type {unknown[]} */ (empty.sections).length, 0);
  const face = makeBrows(8);
  const frames = [compactFrame(0, face), compactFrame(260, face), compactFrame(261, face)];
  const profile = calibrateProfile();
  assert.ok(profile);
  const saved = buildRecordedSample({ frames, profile, title: "Brows up" });
  assert.equal(saved.source, "recorded");
  assert.equal(saved.label, "RECORDED SAMPLE");
  const section = /** @type {{ kind?: string, title?: string }} */ (
    /** @type {unknown[]} */ (saved.sections)[0]
  );
  assert.equal(section.kind, "mirror");
  assert.equal(section.title, "Brows up");
  assert.deepEqual(/** @type {{ profile?: unknown }} */ (saved).profile, profile);
  assert.equal("image" in saved, false);
  assert.equal("video" in saved, false);
  assert.equal("jpeg" in saved, false);
  assert.equal("apiKey" in saved, false);
  const played = runSample(saved);
  assert.equal(played.ok, true);
  assert.equal(played.label, "RECORDED SAMPLE");
  assert.ok(played.findings?.sentences.includes(UP_SENTENCE));
  const without = runSample(buildRecordedSample({ frames, title: "Brows up" }));
  assert.equal(without.findings?.sentences.includes(UP_SENTENCE), false);
  const dropped = loadSample({
    format: "kindib-sample-v1",
    source: "recorded",
    profile: "not-a-profile",
    sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: 10 }],
    frames: [{ tMs: 0, points: [] }],
  });
  assert.equal(dropped.ok, true);
  if (!dropped.ok) return;
  assert.equal("profile" in dropped.sample, false);
  assert.equal("profile" in toSavedSample(dropped.sample), false);
});

test("recorded clips that start on a camera clock are shifted to 0", () => {
  const face = makeBrows(0);
  const frames = [
    compactFrame(5_000_000, face),
    compactFrame(5_000_100, face),
    compactFrame(5_000_250, face),
  ];
  const saved = buildRecordedSample({ frames, title: "Camera test" });
  const savedFrames = /** @type {{ tMs: number }[]} */ (saved.frames);
  const savedSection = /** @type {{ startMs: number, endMs: number }} */ (
    /** @type {unknown[]} */ (saved.sections)[0]
  );
  assert.deepEqual(
    savedFrames.map((frame) => frame.tMs),
    [0, 100, 250],
  );
  assert.equal(savedSection.startMs, 0);
  assert.equal(savedSection.endMs, 250);
  assert.equal(frames[0].tMs, 5_000_000);
  const tiny = buildRecordedSample({
    frames: [compactFrame(5_000_000, face), compactFrame(5_000_040, face)],
    title: "Short",
  });
  assert.equal(
    /** @type {{ endMs: number }} */ (/** @type {unknown[]} */ (tiny.sections)[0]).endMs,
    100,
  );

  const loaded = loadSample({
    format: "kindib-sample-v1",
    source: "recorded",
    sections: [{ id: "recorded-mirror", title: "Camera test", kind: "mirror", startMs: 0, endMs: 5_000_250 }],
    frames: [
      { tMs: 5_000_000, points: [] },
      { tMs: 5_000_250, points: [] },
    ],
  });
  assert.equal(loaded.ok, true);
  if (!loaded.ok) return;
  const loadedFrames = /** @type {{ tMs: number }[]} */ (loaded.sample.frames);
  const loadedSection = /** @type {{ endMs: number }} */ (
    /** @type {unknown[]} */ (loaded.sample.sections)[0]
  );
  assert.deepEqual(
    loadedFrames.map((frame) => frame.tMs),
    [0, 250],
  );
  assert.equal(loadedSection.endMs, 250);

  const offset = loadSample({
    format: "kindib-sample-v1",
    source: "recorded",
    sections: [
      { id: "a", title: "A", kind: "mirror", startMs: 5_000_000, endMs: 5_000_100 },
      { id: "b", title: "B", kind: "practice", startMs: 5_000_100, endMs: 5_000_200, signal: "up" },
    ],
    frames: [
      { tMs: 5_000_000, points: [] },
      { tMs: 5_000_050, points: [] },
    ],
  });
  assert.equal(offset.ok, true);
  if (!offset.ok) return;
  const offsetFrames = /** @type {{ tMs: number }[]} */ (offset.sample.frames);
  const offsetSections = /** @type {{ startMs: number, endMs: number }[]} */ (offset.sample.sections);
  assert.deepEqual(
    offsetFrames.map((frame) => frame.tMs),
    [0, 50],
  );
  assert.equal(offsetSections[0].startMs, 0);
  assert.equal(offsetSections[0].endMs, 100);
  assert.equal(offsetSections[1].startMs, 100);
  assert.equal(offsetSections[1].endMs, 200);

  const multi = loadSample({
    format: "kindib-sample-v1",
    source: "simulated",
    sections: [
      { id: "a", title: "A", kind: "calibration", startMs: 0, endMs: 100 },
      { id: "b", title: "B", kind: "mirror", startMs: 100, endMs: 200 },
    ],
    frames: [
      { tMs: 5_000, points: [] },
      { tMs: 5_050, points: [] },
    ],
  });
  assert.equal(multi.ok, true);
  if (!multi.ok) return;
  assert.equal(/** @type {{ tMs: number }} */ (/** @type {unknown[]} */ (multi.sample.frames)[0]).tMs, 5_000);
  assert.equal(
    /** @type {{ startMs: number, endMs: number }} */ (/** @type {unknown[]} */ (multi.sample.sections)[0]).startMs,
    0,
  );
  assert.equal(
    /** @type {{ startMs: number, endMs: number }} */ (/** @type {unknown[]} */ (multi.sample.sections)[1]).endMs,
    200,
  );
});

test("playback time matches the frame clock at 30 fps and at 20 fps", () => {
  const fps20 = Array.from({ length: 41 }, (_, index) => index * 50);
  const fps30 = Array.from({ length: 61 }, (_, index) => Math.round((index * 1000) / 30));
  const elapsed = 1000;
  assert.equal(fps20[frameIndexAtTime(fps20, fps20[0] + elapsed)], elapsed);
  assert.equal(fps30[frameIndexAtTime(fps30, fps30[0] + elapsed)], elapsed);
  const start = 10;
  const hop = 500;
  assert.equal(fps20[frameIndexAtTime(fps20, fps20[start] + hop)] - fps20[start], hop);
  const at30 = frameIndexAtTime(fps30, fps30[start] + hop);
  assert.ok(Math.abs(fps30[at30] - (fps30[start] + hop)) < 1000 / 30);
});

test("a mirror clip with points and no profile does not say the points are missing", () => {
  const face = makeBrows(8);
  const frames = [compactFrame(0, face), compactFrame(260, face)];
  const played = runSample(buildRecordedSample({ frames, title: "Brows up" }));
  assert.equal(played.ok, true);
  const view = played.views.find((item) => item.points.some(Boolean));
  assert.ok(view);
  assert.match(view?.why ?? "", /no calibration profile/);
  assert.equal((view?.why ?? "").includes("points are missing"), false);
  const blank = runSample(
    buildRecordedSample({
      frames: [compactFrame(0, []), compactFrame(260, [])],
      title: "No face",
    }),
  );
  const missing = blank.views.find((item) => item.why.includes("points are missing"));
  assert.ok(missing);
});

test("an incomplete calibration profile is dropped and not called included", () => {
  const loaded = loadSample({
    format: "kindib-sample-v1",
    source: "recorded",
    profile: { medians: { neutralRaise: 1 } },
    sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: 100 }],
    frames: [{ tMs: 0, points: [] }],
  });
  assert.equal(loaded.ok, true);
  if (!loaded.ok) return;
  assert.equal("profile" in loaded.sample, false);
  assert.equal(loaded.sample.profileStatus, "incomplete");
  assert.equal(profileSummary(loaded.sample), "incomplete calibration profile ignored");
  assert.equal(profileSummary({ source: "recorded" }), "no calibration profile");
  assert.equal(profileSummary({ source: "simulated" }), "calibrates during playback");
  const profile = calibrateProfile();
  assert.ok(profile);
  const kept = loadSample({
    format: "kindib-sample-v1",
    source: "recorded",
    profile,
    sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: 100 }],
    frames: [{ tMs: 0, points: [] }],
  });
  assert.equal(kept.ok, true);
  if (!kept.ok) return;
  assert.equal(profileSummary(kept.sample), "calibration profile included");
});

test("loadSample rejects more than 25,000 frames", () => {
  const frames = Array.from({ length: MAX_SAMPLE_FRAMES + 1 }, (_, index) => ({ tMs: index, points: [] }));
  const loaded = loadSample({
    format: "kindib-sample-v1",
    source: "simulated",
    sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: frames.length }],
    frames,
  });
  assert.equal(loaded.ok, false);
  if (loaded.ok) return;
  assert.equal(loaded.reason, "The sample has too many frames (max 25,000).");
  const screen = readFileSync(join(root, "src/components/kindib/judge-screen.tsx"), "utf8");
  assert.match(screen, /The sample file is too large \(max 25 MB\)\./);
  assert.match(screen, /Press Play to watch the sentence change\./);
  assert.match(screen, /frameIndexAtTime/);
});

test("the loader rejects a bad file and a picture", () => {
  assert.equal(loadSample(null).ok, false);
  assert.equal(loadSample({ format: "other" }).ok, false);
  assert.equal(
    loadSample({
      format: "kindib-sample-v1",
      source: "simulated",
      image: "data:image/jpeg,abc",
      sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: 10 }],
      frames: [{ tMs: 0, points: [] }],
    }).ok,
    false,
  );
  assert.equal(
    loadSample({
      format: "kindib-sample-v1",
      source: "simulated",
      sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: 10 }],
      frames: [{ tMs: 5, points: [] }, { tMs: 1, points: [] }],
    }).ok,
    false,
  );
});

test("the generator is repeatable", () => {
  const first = generateSample(8);
  const second = generateSample(8);
  assert.deepEqual(first, second);
  assert.notDeepEqual(generateSample(8), generateSample(9));
  assert.ok(first.frames.length > 60);
  const end = first.sections.at(-1)?.endMs ?? 0;
  assert.ok(end >= 83000 && end <= 87000, String(end));
});

test("the shipped sample matches the generator and the engine", () => {
  const file = JSON.parse(readFileSync(join(root, "src/judge/sample-data.json"), "utf8"));
  assert.deepEqual(file, generateSample(8));
  const run = runSample(file);
  assert.equal(run.ok, true);
  assert.equal(run.findings?.calibrationOk, true);
  assert.deepEqual(run.findings?.sentences, [
    "YOU LIKE COFFEE.",
    "YOU LIKE COFFEE?",
    "WHAT COFFEE YOU LIKE?",
    "YOU NOT LIKE COFFEE.",
    "YES, YOU LIKE COFFEE!",
  ]);
  assert.equal(run.findings?.practiceKind, "seen");
  assert.match(run.findings?.practiceText ?? "", /went up/);
  assert.match(run.findings?.practiceText ?? "", /ended/);
  assert.equal(run.findings?.lost, "not scored");
  assert.equal(run.findings?.lostRight, false);
  assert.equal(run.findings?.lostWrong, false);
  assert.equal(run.findings?.failedCalibration, true);
  assert.match(run.findings?.failedReason ?? "", /not go up enough|too small to read/);
  assert.doesNotMatch(run.findings?.failedReason ?? "", /shorter than/);
});

test("a file saved with the longer calibration still calibrates on its own poses", () => {
  const file = generateSample(8);
  const first = file.sections[0];
  const now = CALIBRATION_MS;
  const before = 10_000;
  // Stretch the poses to 10 seconds, the way older files hold them.
  const old = {
    ...file,
    sections: [{ ...first, endMs: first.endMs + before - now }],
    frames: file.frames
      .filter((frame) => frame.tMs < first.endMs)
      .map((frame) => ({ ...frame, tMs: frame.tMs <= now ? (frame.tMs * before) / now : frame.tMs + before - now })),
  };
  const run = runSample(old);
  assert.equal(run.findings?.calibrationOk, true);
});

test("judge mode does not ask for a camera, a key, or the network", () => {
  assert.deepEqual(judgeAccess(), {
    camera: false,
    apiKey: false,
    network: false,
    consentRequired: false,
  });
  const files = [
    "src/judge/sample.mjs",
    "src/judge/generate.mjs",
    "src/judge/play.mjs",
    "src/components/kindib/judge-screen.tsx",
    "src/replay-main.tsx",
  ];
  for (const rel of files) {
    const text = readFileSync(join(root, rel), "utf8");
    assert.equal(/getUserMedia|sessionKey|createFaceSession|@smartspectra/.test(text), false, rel);
    const fetches = text.match(/fetch\(/g) ?? [];
    if (rel === "src/components/kindib/judge-screen.tsx") {
      // Same-origin sample asset only. Judge mode still opens no camera, key, or API.
      assert.deepEqual(fetches, ["fetch("]);
      assert.match(text, /import sampleDataUrl from "@\/judge\/sample-data\.json\?url"/);
      assert.match(text, /fetch\(sampleDataUrl,\s*\{[^}]*signal/);
      assert.match(text, /new AbortController\(\)/);
      assert.match(text, /Loading simulated sample…/);
      assert.match(text, /Retry/);
    } else {
      assert.deepEqual(fetches, [], rel);
    }
  }
  const app = readFileSync(join(root, "src/components/kindib/kindib-app.tsx"), "utf8");
  const judgeAt = app.indexOf('screen === "judge"');
  const consentAt = app.indexOf("if (!consented)");
  assert.ok(judgeAt > -1 && consentAt > judgeAt);
  assert.match(readFileSync(join(root, "src/components/kindib/consent-gate.tsx"), "utf8"), /Judge mode \(no camera\)/);
});

test("the signal chart is one line, not a raw series or a grade", () => {
  const threshold = meterMarks().up;
  const normal = shapeSignalChart({
    signal: "up",
    threshold,
    samples: [
      { tMs: 0, up: 0.2, lowered: 0, shake: 0, nod: 0 },
      { tMs: 300, up: 0.8, lowered: 0, shake: 0, nod: 0 },
      { tMs: 1200, up: 0.4, lowered: 0, shake: 0, nod: 0 },
      { tMs: 2000, up: 0.1, lowered: 0, shake: 0, nod: 0 },
    ],
    marks: { startMs: 300, dropMs: 1200, endMs: 2000 },
  });
  assert.equal(normal.threshold, threshold);
  assert.equal(normal.points.length, 4);
  assert.match(normal.text, /Crossed your mark at 0\.3 s/);
  assert.match(normal.text, /dropped back below at 1\.2 s/);
  assert.match(normal.text, /ended at 2\.0 s/);
  assert.equal(normal.text.includes("%"), false);
  assert.equal(/grade|score|percent/i.test(normal.text), false);
  assert.doesNotMatch(normal.text, /\d\.\d\d at /);

  const returned = shapeSignalChart({
    signal: "up",
    threshold,
    returned: true,
    samples: [
      { tMs: 0, up: 0.1 },
      { tMs: 400, up: 0.9 },
      { tMs: 1000, up: 0.2 },
      { tMs: 1600, up: 0.95 },
    ],
    marks: { startMs: 400, dropMs: null, endMs: null },
  });
  assert.match(returned.text, /Crossed your mark at 0\.4 s/);
  assert.match(returned.text, /came back/);
  assert.doesNotMatch(returned.text, /dropped at none/);
  assert.doesNotMatch(returned.text, /ended at none/);
  assert.doesNotMatch(returned.text, /1\.0 s/);
  assert.doesNotMatch(returned.text, /\d\.\d\d at /);

  const already = shapeSignalChart({
    signal: "up",
    threshold,
    samples: [
      { tMs: 0, up: 0.9 },
      { tMs: 800, up: 0.4 },
    ],
    marks: { startMs: null, dropMs: null, endMs: null },
  });
  assert.match(already.text, /Already on at the start/);
  assert.match(already.text, /stayed above your mark/);
  assert.doesNotMatch(already.text, /start none/i);
  assert.doesNotMatch(already.text, /Threshold crossed/);

  const scoredDrop = shapeSignalChart({
    signal: "up",
    threshold,
    samples: [
      { tMs: 0, up: 0.2 },
      { tMs: 600, up: 0.9 },
      { tMs: 1400, up: 0.3 },
      { tMs: 2000, up: 0.9 },
      { tMs: 2800, up: 0.2 },
    ],
    marks: { startMs: 600, dropMs: 2800, endMs: 2900 },
  });
  assert.equal(scoredDrop.marks.dropMs, 2800);
  assert.match(scoredDrop.text, /dropped back below at 2\.8 s/);
  assert.match(scoredDrop.text, /ended at 2\.9 s/);
  assert.doesNotMatch(scoredDrop.text, /1\.4 s/);

  const none = shapeSignalChart({
    signal: "nod",
    threshold: meterMarks().nod,
    samples: [{ tMs: 0, nod: 0.01 }],
  });
  assert.equal(none.points.length, 1);
  assert.match(none.text, /It did not cross your mark/);
  assert.doesNotMatch(none.text, /0\.01/);
  assert.equal(none.text.includes("No samples"), false);
});

test("judge results stay up for four seconds and each section is real", () => {
  const run = runSample(generateSample(8));
  assert.equal(run.ok, true);
  const views = run.views;
  for (const id of ["calibration", "practice", "not-scored", "failed-calibration"]) {
    const rows = views.filter((view) => view.sectionId === id && view.holding);
    assert.ok(rows.length >= 2, id);
    const firstRow = rows[0];
    const lastRow = rows.at(-1);
    if (!firstRow || !lastRow) throw new Error(id);
    const span = lastRow.tMs - firstRow.tMs + SAMPLE_DT_MS;
    assert.ok(span >= 4000, `${id} ${span}`);
  }
  const practice = views.filter((view) => view.sectionId === "practice");
  assert.ok(practice.every((view) => view.hero === "YOU WANT WATER?"));
  const chart = practice.at(-1)?.chart;
  assert.ok(chart);
  const high = chart.points.some((point) => point.value >= chart.threshold);
  const dip = chart.points.some((point, index) => {
    const next = chart.points[index + 1];
    return point.value >= chart.threshold && next && next.value < chart.threshold;
  });
  const back = chart.points.some((point, index) => index > 20 && point.value >= chart.threshold);
  const lastPoint = chart.points.at(-1);
  if (!lastPoint) throw new Error("missing chart point");
  const ended = lastPoint.value < chart.threshold;
  assert.equal(high && dip && back && ended, true);
  assert.match(chart.text, /Crossed your mark at/);
  assert.doesNotMatch(chart.text, /\d\.\d\d at /);
  const heldPractice = practice.filter((view) => view.holding && /dropped at \d/.test(view.line));
  assert.ok(heldPractice.length > 0);
  for (const view of heldPractice) {
    const named = view.line.match(/dropped at (\d+\.\d) s/);
    const dropMs = view.chart?.marks.dropMs;
    assert.ok(named && view.chart && typeof dropMs === "number");
    assert.match(view.chart.text, new RegExp(`dropped back below at ${named[1]} s`));
    assert.equal((dropMs / 1000).toFixed(1), named[1]);
  }

  const lost = views.filter((view) => view.sectionId === "not-scored");
  const sawBlank = lost.some((view) => !view.points.some(Boolean) && view.line.includes("Sign now"));
  const sawMessage = lost.some((view) => !view.points.some(Boolean) && view.line.includes("lost the face"));
  const sawReturn = lost.some(
    (view) => view.points.some(Boolean) && view.line.includes("lost the face") && !view.line.startsWith("Not scored"),
  );
  const messageAt = lost.find((item) => item.line.includes("lost the face"));
  const sawRecovered = messageAt
    ? lost.some(
        (view) => view.points.some(Boolean) && view.line.startsWith("Sign now") && view.tMs > messageAt.tMs,
      )
    : false;
  assert.equal(sawBlank && sawMessage && sawReturn && sawRecovered, true);

  /**
   * @param {string} id
   * @param {string} sentence
   */
  function whyOf(id, sentence) {
    return views.some((view) => view.sectionId === id && view.hero === sentence && view.why.length > 0);
  }
  assert.equal(whyOf("neutral", "YOU LIKE COFFEE."), true);
  assert.equal(whyOf("brows-up", "YOU LIKE COFFEE?"), true);
  assert.match(
    views.find((view) => view.hero === "YOU LIKE COFFEE?")?.why ?? "",
    /Eyebrows are up, so this is a yes or no question/,
  );
  assert.equal(whyOf("brows-lowered", "WHAT COFFEE YOU LIKE?"), true);
  assert.equal(whyOf("shake", "YOU NOT LIKE COFFEE."), true);
  assert.equal(whyOf("nod", "YES, YOU LIKE COFFEE!"), true);

  for (const view of views) {
    const text = [view.line, view.hero, view.why, view.chart?.text ?? ""].join(" ");
    assert.doesNotMatch(text, /\d\.\d\d at /);
    assert.equal(text.includes("%"), false);
  }
});

test("Space plays only when focus is not a button or link", () => {
  assert.equal(spaceAction("BUTTON"), "native");
  assert.equal(spaceAction("button"), "native");
  assert.equal(spaceAction("A"), "native");
  assert.equal(spaceAction("a"), "native");
  assert.equal(spaceAction("SUMMARY"), "native", "Space opens the Colors control on the public page");
  assert.equal(spaceAction("INPUT"), "ignore");
  assert.equal(spaceAction("TEXTAREA"), "ignore");
  assert.equal(spaceAction("BODY"), "play");
  assert.equal(spaceAction("DIV"), "play");
  assert.equal(spaceAction(""), "play");
  const screen = readFileSync(join(root, "src/components/kindib/judge-screen.tsx"), "utf8");
  assert.match(screen, /spaceAction/);
  assert.match(screen, /SIMULATED SAMPLE|played\.label/);
  assert.match(readFileSync(join(root, "src/components/kindib/guest-canvas.ts"), "utf8"), /fillText\("No face"/);
  assert.match(screen, /aria-label="Sample sections"/);
  assert.match(screen, /sr-only">Sections</);
  assert.match(screen, /onBack \? "Esc goes home\. " : ""/);
  assert.match(screen, /rel="noreferrer"/);
});

test("judge mode announces a section or sentence change, not every frame", () => {
  const screen = readFileSync(join(root, "src/components/kindib/judge-screen.tsx"), "utf8");
  assert.match(screen, /aria-live="polite"/);
  assert.match(screen, /aria-atomic="true"/);
  assert.match(screen, /className="sr-only"/);
  assert.match(screen, /\[sectionId, hero, sectionTitle, sectionIndex\]/);
  assert.equal(screen.includes("view?.tMs, hero"), false);
  assert.equal(screen.includes("[index, view]"), false);
});

test("a scrub lands on the nearest frame and speed scales the clock", () => {
  const times = [0, 50, 100, 150];
  assert.equal(nearestFrameIndex(times, 0), 0);
  assert.equal(nearestFrameIndex(times, 24), 0);
  assert.equal(nearestFrameIndex(times, 25), 0);
  assert.equal(nearestFrameIndex(times, 26), 1);
  assert.equal(nearestFrameIndex(times, 100), 2);
  assert.equal(nearestFrameIndex(times, 999), 3);
  assert.equal(nearestFrameIndex([], 10), 0);
  assert.equal(scaledPlaybackMs(1000, 0.5), 500);
  assert.equal(scaledPlaybackMs(1000, 1), 1000);
  assert.equal(scaledPlaybackMs(1000, 2), 2000);
  assert.equal(scaledPlaybackMs(-5, 2), 0);
  assert.equal(stepPlaybackSpeed(1, -1), 0.5);
  assert.equal(stepPlaybackSpeed(1, 1), 2);
  assert.equal(stepPlaybackSpeed(0.5, -1), 0.5);
  assert.equal(stepPlaybackSpeed(2, 1), 2);
  const screen = readFileSync(join(root, "src/components/kindib/judge-screen.tsx"), "utf8");
  assert.match(screen, /aria-label="Sample timeline"/);
  assert.match(screen, /scaledPlaybackMs/);
  assert.match(screen, /ArrowLeft/);
  assert.match(screen, /0\.5×/);
});

test("grammar rows map each coffee sentence to one face signal", () => {
  assert.equal(grammarSignalForSentence(NEUTRAL_SENTENCE), "neutral");
  assert.equal(grammarSignalForSentence(UP_SENTENCE), "up");
  assert.equal(grammarSignalForSentence(LOWERED_SENTENCE), "lowered");
  assert.equal(grammarSignalForSentence(SHAKE_SENTENCE), "shake");
  assert.equal(grammarSignalForSentence(NOD_SENTENCE), "nod");
  assert.equal(grammarSignalForSentence("Looking for your face"), "");
  const screen = readFileSync(join(root, "src/components/kindib/judge-screen.tsx"), "utf8");
  assert.match(screen, /How the face changes the sentence/);
  assert.match(screen, /card\.draft \? <DraftMark/);
  assert.match(screen, /lang="am"/);
  assert.match(screen, /Keyboard shortcuts/);
  assert.match(screen, /Comma or period changes speed/);
  assert.match(screen, /\? lists shortcuts/);
  const replay = readFileSync(join(root, "replay.html"), "utf8");
  assert.match(
    replay,
    /property="og:url" content="https:\/\/aminsherif\.github\.io\/nefastide-smartspectra\/replay\.html"/,
  );
  assert.match(
    replay,
    /rel="canonical" href="https:\/\/aminsherif\.github\.io\/nefastide-smartspectra\/replay\.html"/,
  );
});

/**
 * @param {number} browLift
 * @param {number} [pinch]
 */
function makeBrows(browLift, pinch = 0) {
  /** @type {Record<number, [number, number]>} */
  const raw = {
    33: [0, 0],
    133: [20, 0],
    105: [10, -8 - browLift],
    159: [10, -2],
    362: [70, 0],
    263: [50, 0],
    334: [60, -8 - browLift],
    386: [60, -2],
    55: [16 + pinch, -6],
    285: [44 - pinch, -6],
    234: [-10, 10],
    454: [80, 10],
    10: [35, -50],
    152: [35, 70],
    1: [35, 20],
  };
  const points = Array.from({ length: 455 }, () => ({ x: 0, y: 0 }));
  for (const [key, pair] of Object.entries(raw)) {
    points[Number(key)] = { x: pair[0], y: pair[1] };
  }
  return points;
}

function calibrateProfile() {
  const engine = createFaceEngine();
  /** @type {["neutral" | "up" | "lowered", number, ReturnType<typeof makeBrows>][]} */
  const phases = [
    ["neutral", 0, makeBrows(0)],
    ["up", CALIBRATION_MS / 3, makeBrows(8)],
    ["lowered", (CALIBRATION_MS * 2) / 3, makeBrows(-4, 8)],
  ];
  for (const [phase, start, points] of phases) {
    for (let i = 0; i <= 30; i += 1) {
      const t = start + (CALIBRATION_MS * i) / 90;
      engine.calibrate({ tMs: t, points, stable: true, reset: false }, phase);
    }
  }
  const result = engine.finishCalibration();
  if (!result.ok) return null;
  return engine.getProfile();
}

test("an arrow key on the timeline always moves it, by a second or to the next frame", () => {
  const even = Array.from({ length: 101 }, (_, index) => index * 50);
  assert.equal(stepTimeline(even, 0, 1), 20);
  assert.equal(stepTimeline(even, 20, -1), 0);
  assert.equal(stepTimeline(even, 95, 1), 100);
  assert.equal(stepTimeline(even, 5, -1), 0);
  // Frames more than two seconds apart, where the nearest one is the one already shown.
  const gaps = [0, 5000, 10000];
  assert.equal(stepTimeline(gaps, 0, 1), 1);
  assert.equal(stepTimeline(gaps, 2, -1), 1);
  // It stops at both ends, and an empty sample stays at 0.
  assert.equal(stepTimeline(even, 100, 1), 100);
  assert.equal(stepTimeline(even, 0, -1), 0);
  assert.equal(stepTimeline([], 0, 1), 0);
  assert.deepEqual(["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown"].map(timelineDirection), [1, 1, -1, -1]);
  // The browser moves by these, and Tab has to leave.
  for (const key of ["Home", "End", "PageUp", "PageDown", "Tab", " "]) assert.equal(timelineDirection(key), 0, key);
});
