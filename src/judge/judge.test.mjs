import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { meterMarks } from "../mirror/sentence.mjs";
import { shapeSignalChart } from "../practice/signal-chart.mjs";
import { generateSample } from "./generate.mjs";
import { runSample } from "./play.mjs";
import { judgeAccess, loadSample, sampleLabel, toSavedSample } from "./sample.mjs";

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

test("a missing source is a simulated sample, and only recorded says recorded", () => {
  assert.equal(sampleLabel(undefined), "SIMULATED SAMPLE");
  assert.equal(sampleLabel(""), "SIMULATED SAMPLE");
  assert.equal(sampleLabel("simulated"), "SIMULATED SAMPLE");
  assert.equal(sampleLabel("recorded"), "RECORDED SAMPLE");
  const saved = toSavedSample({
    format: "browsup-sample-v1",
    sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: 10 }],
    frames: [{ tMs: 0, points: [] }],
  });
  assert.equal(saved.label, "SIMULATED SAMPLE");
  assert.equal(saved.note.includes("No video"), true);
  assert.equal("apiKey" in saved, false);
  assert.equal("image" in saved, false);
});

test("the loader rejects a bad file and a picture", () => {
  assert.equal(loadSample(null).ok, false);
  assert.equal(loadSample({ format: "other" }).ok, false);
  assert.equal(
    loadSample({
      format: "browsup-sample-v1",
      image: "data:image/jpeg,abc",
      sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: 10 }],
      frames: [{ tMs: 0, points: [] }],
    }).ok,
    false,
  );
  assert.equal(
    loadSample({
      format: "browsup-sample-v1",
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
  assert.ok(end >= 60000 && end <= 90000);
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
  assert.equal(run.findings?.practiceKind, "returned");
  assert.match(run.findings?.practiceText ?? "", /came back/);
  assert.equal(run.findings?.lost, "not scored");
  assert.equal(run.findings?.lostRight, false);
  assert.equal(run.findings?.lostWrong, false);
  assert.equal(run.findings?.failedCalibration, true);
  assert.ok((run.findings?.failedReason ?? "").length > 0);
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
    "src/components/browsup/judge-screen.tsx",
    "src/replay-main.tsx",
  ];
  for (const rel of files) {
    const text = readFileSync(join(root, rel), "utf8");
    assert.equal(/getUserMedia|sessionKey|createFaceSession|@smartspectra|fetch\(/.test(text), false, rel);
  }
  const app = readFileSync(join(root, "src/components/browsup/browsup-app.tsx"), "utf8");
  const judgeAt = app.indexOf('screen === "judge"');
  const consentAt = app.indexOf("if (!consented)");
  assert.ok(judgeAt > -1 && consentAt > judgeAt);
  assert.match(readFileSync(join(root, "src/components/browsup/consent-gate.tsx"), "utf8"), /Judge mode \(no camera\)/);
});

test("the signal chart is numbers and a threshold, not a grade", () => {
  const chart = shapeSignalChart({
    signal: "up",
    threshold: meterMarks().up,
    samples: [
      { tMs: 0, up: 0.2, lowered: 0, shake: 0, nod: 0 },
      { tMs: 1000, up: 0.8, lowered: 0, shake: 0, nod: 0 },
    ],
    marks: { startMs: 250, dropMs: 1200, endMs: null },
  });
  assert.equal(chart.threshold, meterMarks().up);
  assert.equal(chart.points.length, 2);
  assert.match(chart.text, /Threshold 0.60/);
  assert.match(chart.text, /0.80 at 1.0 s/);
  assert.match(chart.text, /Start 0.3 s/);
  assert.equal(chart.text.includes("%"), false);
  assert.equal(/grade|score|percent/i.test(chart.text), false);
  const empty = shapeSignalChart({ signal: "nod", samples: [] });
  assert.equal(empty.points.length, 0);
  assert.match(empty.text, /No samples/);
});
