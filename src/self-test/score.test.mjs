import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  INCOMPLETE_TEXT,
  RESPOND_MS,
  SELF_TEST_DISCLAIMER,
  applyRepeat,
  buildPromptList,
  canRepeat,
  detectedAnswer,
  promptCue,
  repeatQueue,
  scoreTrials,
  selfTestLabel,
  shufflePrompts,
  toSelfTestExport,
} from "./score.mjs";

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

/**
 * @param {number} seed
 */
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

test("prompt counts are 24", () => {
  assert.equal(
    SELF_TEST_DISCLAIMER,
    "This measures how well BrowsUp read the face you made for each prompt, for one person on one camera. It is not a signing score.",
  );
  assert.equal(INCOMPLETE_TEXT, "This run is incomplete.");
  const list = buildPromptList();
  assert.equal(list.length, 24);
  assert.equal(list.filter((item) => item.signal === "up").length, 5);
  assert.equal(list.filter((item) => item.signal === "lowered").length, 5);
  assert.equal(list.filter((item) => item.signal === "shake").length, 5);
  assert.equal(list.filter((item) => item.signal === "nod").length, 5);
  assert.equal(list.filter((item) => item.signal === "neutral").length, 4);
  assert.equal(new Set(list.map((item) => item.id)).size, 24);
  assert.equal(RESPOND_MS, 3000);
  const cue = promptCue(1000);
  assert.equal(cue?.phase, "respond");
  assert.equal(promptCue(999)?.phase, "ready");
  assert.equal(promptCue(3999)?.phase, "respond");
  assert.equal(promptCue(4000)?.phase, "rest");
});

test("shuffle keeps the 24 prompts and repeats for the same seed", () => {
  const list = buildPromptList();
  const first = shufflePrompts(list, mulberry32(4));
  const second = shufflePrompts(list, mulberry32(4));
  assert.deepEqual(
    first.map((item) => item.id),
    second.map((item) => item.id),
  );
  assert.notDeepEqual(
    first.map((item) => item.id),
    list.map((item) => item.id),
  );
  assert.notDeepEqual(
    first.map((item) => item.id),
    shufflePrompts(list, mulberry32(9)).map((item) => item.id),
  );
  assert.equal(first.length, 24);
  assert.equal(first.filter((item) => item.signal === "neutral").length, 4);
});

test("the detected answer is the first held signal, or neutral", () => {
  assert.equal(detectedAnswer(["neutral", "unknown", "up", "nod"]), "up");
  assert.equal(detectedAnswer(["neutral", "unknown"]), "neutral");
  assert.equal(detectedAnswer([]), "neutral");
});

test("all correct scores 24 out of 24", () => {
  const trials = buildPromptList().map((item) => ({
    id: item.id,
    prompt: item.signal,
    detected: item.signal,
    notScored: false,
    detectionMs: item.signal === "neutral" ? null : 400,
  }));
  const score = scoreTrials(trials);
  assert.equal(score.correct, 24);
  assert.equal(score.scored, 24);
  assert.equal(score.notScored, 0);
  assert.equal(score.result, "scored");
  assert.equal(score.incomplete, false);
  assert.equal(score.summary, "24 correct out of 24 scored");
  assert.equal(score.confusion.up.up, 5);
  assert.equal(score.confusion.neutral.neutral, 4);
  assert.equal(score.confusion.up.nod, 0);
  assert.equal(score.medianDetectionMs, 400);
  assert.equal(JSON.stringify(score).includes("%"), false);
});

test("mixed answers fill the confusion table and leave not scored out", () => {
  const list = buildPromptList();
  const trials = list.map((item, index) => {
    if (index < 4) {
      return {
        id: item.id,
        prompt: item.signal,
        detected: null,
        notScored: true,
        detectionMs: null,
      };
    }
    if (index === 4) {
      return {
        id: item.id,
        prompt: item.signal,
        detected: "nod",
        notScored: false,
        detectionMs: 500,
      };
    }
    if (index === 5) {
      return {
        id: item.id,
        prompt: item.signal,
        detected: "up",
        notScored: false,
        detectionMs: 250,
      };
    }
    return {
      id: item.id,
      prompt: item.signal,
      detected: item.signal,
      notScored: false,
      detectionMs: item.signal === "neutral" ? null : 300,
    };
  });
  const score = scoreTrials(trials);
  assert.equal(score.scored, 20);
  assert.equal(score.notScored, 4);
  assert.equal(score.correct, 18);
  assert.equal(score.summary, "18 correct out of 20 scored");
  assert.equal(score.incomplete, true);
  assert.equal(score.confusion.up.nod, 1);
  assert.equal(score.confusion.lowered.up, 1);
  assert.equal(score.confusion.up.up, 0);
  assert.equal(score.perSignal.up.notScored, 4);
  assert.equal(score.perSignal.up.scored, 1);
  const exported = JSON.stringify(score);
  assert.equal(exported.includes("24 scored"), false);
  assert.equal(exported.includes("%"), false);
});

test("zero scored gives no result and not 0 or 100 percent", () => {
  const trials = buildPromptList().map((item) => ({
    id: item.id,
    prompt: item.signal,
    detected: null,
    notScored: true,
    detectionMs: 10,
  }));
  const score = scoreTrials(trials);
  assert.equal(score.result, "no result");
  assert.equal(score.summary, "no result");
  assert.equal(score.correct, 0);
  assert.equal(score.scored, 0);
  assert.equal(score.notScored, 24);
  assert.equal(score.medianDetectionMs, null);
  const text = JSON.stringify(toSelfTestExport({ source: "camera", trials, apiKey: "secret" }));
  assert.equal(text.includes("0%"), false);
  assert.equal(text.includes("100%"), false);
  assert.equal(text.includes("%"), false);
  assert.equal(text.includes("secret"), false);
  assert.match(text, /no result/);
});

test("export shape is numbers only, and simulated samples stay labeled", () => {
  const trials = buildPromptList().map((item) => ({
    id: item.id,
    prompt: item.signal,
    detected: item.signal,
    notScored: false,
    detectionMs: item.signal === "neutral" ? null : 200,
  }));
  const once = toSelfTestExport({
    source: "camera",
    trials,
    thresholds: { upEnter: 0.54, upExit: 0.4, extra: "nope" },
    averageFps: 29.5,
    appVersion: "1.0.0",
    sdkVersion: "3.5.0",
    date: "2026-12-23T00:00:00.000Z",
    apiKey: "secret-key",
    name: "Ada Lovelace",
    landmarks: [1, 2, 3],
    points: [{ x: 1, y: 2 }],
    video: "data:video/mp4,abc",
  });
  assert.equal(once.format, "browsup-self-test-v1");
  assert.equal(once.source, "camera");
  assert.equal(once.label, "");
  assert.equal(once.counts.correct, 24);
  assert.equal(once.counts.scored, 24);
  assert.equal(once.thresholds.upEnter, 0.54);
  assert.equal(once.averageFps, 29.5);
  assert.equal(once.timings.medianDetectionMs, 200);
  assert.equal("apiKey" in once, false);
  assert.equal("name" in once, false);
  assert.equal("landmarks" in once, false);
  assert.equal("points" in once, false);
  assert.equal("video" in once, false);
  assert.equal("trials" in once, false);
  assert.equal("percent" in once, false);
  const text = JSON.stringify(once);
  assert.equal(text.includes("secret"), false);
  assert.equal(text.includes("Ada"), false);
  assert.equal(text.includes("mp4"), false);
  assert.deepEqual(toSelfTestExport(once), once);
  const simulated = toSelfTestExport({ ...once, source: "simulated", trials });
  assert.equal(simulated.source, "simulated");
  assert.equal(simulated.label, "SIMULATED SAMPLE");
  assert.equal(selfTestLabel("simulated"), "SIMULATED SAMPLE");
  assert.equal(selfTestLabel("camera"), "");
  assert.equal(selfTestLabel(undefined), "");
});

test("one repeat replaces only the prompts that were not scored", () => {
  const trials = buildPromptList().map((item, index) => ({
    id: item.id,
    prompt: item.signal,
    detected: index === 0 ? null : item.signal,
    notScored: index === 0 || index === 7,
    detectionMs: null,
  }));
  assert.equal(canRepeat(trials, false), true);
  assert.equal(canRepeat(trials, true), false);
  const queue = repeatQueue(trials);
  assert.deepEqual(
    queue.map((item) => item.id),
    ["up-1", "lowered-3"],
  );
  const merged = applyRepeat(trials, [
    { id: "up-1", prompt: "up", detected: "up", notScored: false, detectionMs: 100 },
    { id: "lowered-3", prompt: "lowered", detected: null, notScored: true, detectionMs: null },
  ]);
  assert.equal(merged[0]?.notScored, false);
  assert.equal(merged[0]?.detected, "up");
  assert.equal(merged[7]?.notScored, true);
  assert.equal(merged[1]?.notScored, false);
});

test("the reading screen is after consent and camera screens use the shared watchdog", () => {
  const screen = readFileSync(join(root, "src/components/browsup/self-test-screen.tsx"), "utf8");
  const app = readFileSync(join(root, "src/components/browsup/browsup-app.tsx"), "utf8");
  const home = readFileSync(join(root, "src/components/browsup/home-screen.tsx"), "utf8");
  assert.match(screen, /SELF_TEST_DISCLAIMER/);
  assert.match(screen, /INCOMPLETE_TEXT/);
  assert.match(screen, /Pause/);
  assert.match(screen, /tickWatch/);
  assert.match(screen, /observeReading/);
  assert.equal(screen.includes("100%"), false);
  assert.equal(screen.includes("getUserMedia"), false);
  assert.match(home, /Read/);
  assert.match(home, /Camera test/);
  assert.match(home, /Settings/);
  const consentAt = app.indexOf("if (!consented)");
  const readAt = app.indexOf('screen === "reader"');
  assert.ok(consentAt > 0 && readAt > consentAt);
  for (const file of [
    "src/components/browsup/squint-reader.tsx",
    "src/components/browsup/practice-screen.tsx",
    "src/components/browsup/live-mirror.tsx",
    "src/components/browsup/camera-test.tsx",
  ]) {
    const source = readFileSync(join(root, file), "utf8");
    assert.match(source, /tickWatch/, file);
    assert.match(source, /observeReading/, file);
  }
  const mirror = readFileSync(join(root, "src/components/browsup/live-mirror.tsx"), "utf8");
  assert.match(mirror, /up: 0/);
});
