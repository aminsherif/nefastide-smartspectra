import assert from "node:assert/strict";
import test from "node:test";
import {
  STATUS_QUEUE_CAP,
  emptySpeechState,
  hasMatchingVoice,
  pickVoice,
  planSpeech,
  showCaptionFallback,
  speechFinished,
  voicesForLang,
} from "./speech-queue.mjs";

test("a status line waits behind a breath cue instead of cancelling it", () => {
  const phase = planSpeech(emptySpeechState(), {
    text: "In",
    locale: "en",
    kind: "phase",
  });
  assert.equal(phase.cancel, false);
  assert.equal(phase.speak?.text, "In");
  assert.equal(phase.state.current?.kind, "phase");

  const status = planSpeech(phase.state, {
    text: "Camera signal paused, holding steady pace.",
    locale: "en",
    kind: "status",
  });
  assert.equal(status.cancel, false);
  assert.equal(status.speak, null);
  assert.equal(status.state.current?.text, "In");
  assert.deepEqual(
    status.state.queue.map((item) => item.text),
    ["Camera signal paused, holding steady pace."],
  );

  const done = speechFinished(status.state);
  assert.equal(done.speak?.kind, "status");
  assert.equal(done.speak?.text, "Camera signal paused, holding steady pace.");
  assert.equal(done.state.queue.length, 0);
});

test("a new breath cue may interrupt a status line, and queued lines still follow the cue", () => {
  const phase = planSpeech(emptySpeechState(), { text: "In", locale: "am", kind: "phase" });
  const paused = planSpeech(phase.state, { text: "Paused.", locale: "am", kind: "status" });
  const resumed = planSpeech(paused.state, { text: "Tide resumed.", locale: "am", kind: "status" });
  assert.equal(resumed.cancel, false);
  assert.equal(resumed.speak, null);
  const hold = planSpeech(resumed.state, { text: "ያዝ", locale: "am", kind: "phase" });
  assert.equal(hold.cancel, true);
  assert.equal(hold.speak?.text, "ያዝ");
  assert.equal(hold.state.current?.kind, "phase");
  assert.deepEqual(
    hold.state.queue.map((item) => item.text),
    ["Paused.", "Tide resumed."],
  );
});

test("a status line may replace another status line, and the waiting queue stays short", () => {
  const current = planSpeech(emptySpeechState(), { text: "Paused.", locale: "en", kind: "status" });
  const replaced = planSpeech(current.state, { text: "Tide resumed.", locale: "en", kind: "status" });
  assert.equal(replaced.cancel, true);
  assert.equal(replaced.speak?.text, "Tide resumed.");
  assert.equal(replaced.state.queue.length, 0);

  let state = planSpeech(emptySpeechState(), { text: "Out", locale: "en", kind: "phase" }).state;
  for (const text of ["one", "two", "three", "four"]) {
    state = planSpeech(state, { text, locale: "en", kind: "status" }).state;
  }
  assert.equal(STATUS_QUEUE_CAP, 3);
  assert.deepEqual(
    state.queue.map((item) => item.text),
    ["two", "three", "four"],
  );
});

test("an identical status line is not stacked", () => {
  const first = planSpeech(emptySpeechState(), { text: "Hold still", locale: "om", kind: "status" });
  const again = planSpeech(first.state, { text: "Hold still", locale: "om", kind: "status" });
  assert.equal(again.speak, null);
  assert.equal(again.state.queue.length, 0);
  assert.equal(again.state.current?.text, "Hold still");
  const blank = planSpeech(again.state, { text: "   ", locale: "en", kind: "status" });
  assert.equal(blank.state.current?.text, "Hold still");
});

test("a missing Amharic or Oromo voice shows the captions note", () => {
  const voices = [
    { lang: "en-US", name: "Samantha" },
    { lang: "en-GB", name: "Daniel" },
  ];
  assert.equal(hasMatchingVoice(voices, "en-US"), true);
  assert.equal(hasMatchingVoice(voices, "am-ET"), false);
  assert.equal(hasMatchingVoice(voices, "om-ET"), false);
  assert.equal(pickVoice(voices, "en-US")?.name, "Samantha");
  assert.equal(pickVoice(voices, "am-ET"), null);
  assert.equal(
    showCaptionFallback({ checked: false, speechOn: true, voices, lang: "am-ET" }),
    false,
  );
  assert.equal(
    showCaptionFallback({ checked: true, speechOn: false, voices, lang: "am-ET" }),
    false,
  );
  assert.equal(
    showCaptionFallback({ checked: true, speechOn: true, voices, lang: "am-ET" }),
    true,
  );
  assert.equal(
    showCaptionFallback({ checked: true, speechOn: true, voices, lang: "om-ET" }),
    true,
  );
  assert.equal(
    showCaptionFallback({ checked: true, speechOn: true, voices, lang: "en-US" }),
    false,
  );
  const withAmharic = [...voices, { lang: "am-ET", name: "Amharic" }];
  assert.equal(voicesForLang(withAmharic, "am-ET").length, 1);
  assert.equal(
    showCaptionFallback({ checked: true, speechOn: true, voices: withAmharic, lang: "am-ET" }),
    false,
  );
  assert.equal(pickVoice([{ lang: "om" }, { lang: "om-ET" }], "om-ET")?.lang, "om-ET");
});
