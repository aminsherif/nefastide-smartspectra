import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { SOUND_CAPTIONS, createTableSound } from "./sound.mjs";

/** @type {any[]} */
let sources = [];
let contexts = 0;

function param() {
  return { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
}

function node() {
  return { gain: param(), Q: param(), frequency: param(), type: "", connect: (/** @type {any} */ next) => next, disconnect() {} };
}

function source() {
  const made = {
    ...node(),
    buffer: null,
    onended: null,
    playing: false,
    /** @type {number | null} */
    startAt: null,
    start(/** @type {number} */ at) {
      made.startAt = at;
      made.playing = true;
    },
    stop(/** @type {number | undefined} */ at) {
      // A stop with a time is only the planned end of the note.
      if (at === undefined) made.playing = false;
    },
  };
  sources.push(made);
  return made;
}

class FakeAudioContext {
  state = "running";
  currentTime = 0;
  sampleRate = 100;
  destination = {};
  constructor() {
    contexts += 1;
  }
  createOscillator() {
    return source();
  }
  createBufferSource() {
    return source();
  }
  createGain() {
    return node();
  }
  createBiquadFilter() {
    return node();
  }
  createBuffer(/** @type {number} */ _channels, /** @type {number} */ length) {
    return { getChannelData: () => new Float32Array(length) };
  }
  async close() {}
}

const playing = () => sources.filter((item) => item.playing).length;
const real = globalThis.AudioContext;

beforeEach(() => {
  sources = [];
  contexts = 0;
  globalThis.AudioContext = /** @type {any} */ (FakeAudioContext);
});

afterEach(() => {
  globalThis.AudioContext = real;
});

test("turning sound off stops the pour and the queued clink at once", () => {
  const sound = createTableSound(true);
  sound.pour();
  assert.equal(playing(), 3);
  sound.setOn(false);
  assert.equal(playing(), 0);
});

test("nothing plays while off, and nothing old comes back when it is on again", () => {
  const sound = createTableSound(true);
  sound.wrong();
  sound.setOn(false);
  sound.pour();
  assert.equal(sources.length, 2);
  sound.setOn(true);
  assert.equal(playing(), 0);
  sound.wrong();
  assert.equal(playing(), 2);
});

test("a table starts muted and opens no audio until it is asked to", () => {
  const sound = createTableSound();
  sound.pour();
  sound.wrong();
  assert.equal(contexts, 0);
  sound.setOn(true);
  sound.pour();
  assert.equal(contexts, 1);
  assert.equal(playing(), 3);
});

test("a new sound replaces the last one, and closing stops everything", () => {
  const sound = createTableSound(true);
  sound.pour();
  sound.wrong();
  assert.equal(playing(), 2);
  sound.close();
  assert.equal(playing(), 0);
});

test("a computer with no sound device does not stop the story", () => {
  globalThis.AudioContext = /** @type {any} */ (
    class {
      constructor() {
        throw new Error("no device");
      }
    }
  );
  const sound = createTableSound(true);
  assert.doesNotThrow(() => {
    sound.pour();
    sound.wrong();
    sound.setOn(false);
    sound.close();
  });
});

test("every sound has a caption at the moment it is heard, and the caption clears", () => {
  const sound = createTableSound(true);
  for (const name of /** @type {("pour" | "wrong")[]} */ (["pour", "wrong"])) {
    sources = [];
    sound[name]();
    const steps = SOUND_CAPTIONS[name];
    const said = steps.filter((step) => step.text !== "").map((step) => step.atMs / 1000);
    const heard = sources.map((item) => item.startAt).sort((a, b) => a - b);
    assert.equal(heard[0], said[0], name);
    for (const at of said) assert.ok(heard.includes(at), `${name} ${at}`);
    assert.equal(steps.at(-1)?.text, "");
    assert.deepEqual(steps.map((step) => step.atMs), steps.map((step) => step.atMs).sort((a, b) => a - b));
  }
});
