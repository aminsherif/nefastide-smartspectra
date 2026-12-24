import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { toRunReport } from "../cups/run-report.mjs";
import { SCOPE_NOTE } from "../practice/cards.mjs";
import { SOURCE_NOTE, clothSource } from "../cups/weave.mjs";
import { toSelfTestExport } from "../self-test/score.mjs";
import { SIMULATED_NOTE, buildRecordedSample, loadSample, sampleFileName, sampleOrigin, toSavedSample } from "./sample.mjs";

/** @param {string} path */
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const FILE = {
  format: "kindib-sample-v1",
  sections: [{ id: "a", title: "A", kind: "mirror", startMs: 0, endMs: 10 }],
  frames: [{ tMs: 0, points: [] }],
};

test("a sample file that does not state its source is refused, not guessed", () => {
  for (const source of [undefined, null, "", "live", "camera", "Recorded", 1]) {
    const loaded = loadSample({ ...FILE, source });
    assert.equal(loaded.ok, false, String(source));
    assert.match(loaded.ok ? "" : loaded.reason, /simulated or recorded/);
  }
});

test("a sample's label comes from its source, whatever label the file carries", () => {
  const simulated = toSavedSample({ ...FILE, source: "simulated", label: "RECORDED SAMPLE" });
  assert.deepEqual([simulated.source, simulated.label, simulated.note], ["simulated", "SIMULATED SAMPLE", SIMULATED_NOTE]);
  const recorded = buildRecordedSample({ frames: FILE.frames });
  assert.deepEqual([recorded.source, recorded.label], ["recorded", "RECORDED SAMPLE"]);
  assert.notEqual(recorded.note, SIMULATED_NOTE);
});

test("the built-in sample says it is generated, in the file and on the screen", () => {
  const file = JSON.parse(read("./sample-data.json"));
  assert.deepEqual([file.source, file.label, file.note], ["simulated", "SIMULATED SAMPLE", SIMULATED_NOTE]);
  assert.match(sampleOrigin("simulated", true), /Built-in/);
  assert.match(sampleOrigin("simulated", false), /Loaded file.*simulated/);
  assert.match(sampleOrigin("recorded", false), /Loaded file.*recording/);
  assert.match(sampleFileName("simulated"), /simulated/);
  assert.match(sampleFileName("recorded"), /recorded/);
});

test("live, recorded and simulated are explained in one line outside Judge mode", () => {
  for (const word of ["Live", "Recorded", "Simulated"]) assert.match(SOURCE_NOTE, new RegExp(`${word} is `));
  for (const file of ["three-cups.tsx", "three-cups-preview.tsx"]) {
    assert.match(read(`../components/kindib/${file}`), /\{SOURCE_NOTE\}/, file);
  }
});

test("the cloth, the run report and the self test say camera only when a camera run says so", () => {
  assert.deepEqual([clothSource(true).label, clothSource(false).label], ["Simulated", "Live"]);
  assert.equal(toRunReport({ source: "camera" }).label, clothSource(false).label);
  assert.equal(toSelfTestExport({ source: "camera" }).source, "camera");
  for (const source of [undefined, "", "buttons", "simulated", "Camera"]) {
    const run = toRunReport({ source });
    assert.equal(run.label, "Simulated", String(source));
    assert.notEqual(run.source, "camera");
    assert.equal(toSelfTestExport({ source }).label, "SIMULATED SAMPLE", String(source));
  }
});

test("the camera screen saves a live cloth and the button version a simulated one", () => {
  const live = read("../components/kindib/three-cups.tsx");
  const buttons = read("../components/kindib/three-cups-preview.tsx");
  assert.match(live, /<CeremonyRecord [^>]*picked=\{false\}/);
  assert.match(live, /clothSource\(false\)\.label/);
  assert.match(buttons, /<CeremonyRecord [^>]*picked \/>/);
  assert.match(buttons, /clothSource\(true\)\.label/);
  assert.doesNotMatch(buttons, /clothSource\(false\)|saveResult/);
});

test("the public headline says beside it what is ready and what is a draft", () => {
  assert.equal(SCOPE_NOTE, "ASL pairs are ready to try now. EthSL cards are drafts. No signer has reviewed either yet.");
  const buttons = read("../components/kindib/three-cups-preview.tsx");
  assert.match(buttons, /your eyebrows ask the question\.<\/span><\/p>\s*<p className="cup-scope">\{SCOPE_NOTE\}<\/p>/);
});

test("the DEV post draft keeps the official template, and says what the code does about telemetry", () => {
  const post = read("../../DEV_POST_DRAFT.md");
  const front = post.split("---")[1];
  assert.match(front, /^published: false$/m);
  assert.match(front, /^tags: devchallenge, presagechallenge$/m);
  const required = [
    "*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*",
    "## What I Built",
    "## Demo",
    "## Code",
    "## How It Responds to Human Signals",
    "## Prize Categories",
    "## Consent and Data Handling",
    "## Agent Session",
  ];
  const lines = post.split(/\r?\n/);
  const places = required.map((line) => lines.indexOf(line));
  assert.ok(places.every((place, at) => place > (places[at - 1] ?? 0)), `missing or out of order: ${places}`);
  assert.match(post, /starts the SDK with `enableTelemetry: false`/);
  const session = read("../camera/face-session.mjs");
  assert.match(session, /new sdkModule\.SmartSpectraSDK\(\{[^}]*enableTelemetry: false/);
  assert.doesNotMatch(session, /enableTelemetry: true/);
});
