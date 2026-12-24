import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createTableSound } from "./sound.mjs";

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
    start() {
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
  const sound = createTableSound();
  sound.pour();
  assert.equal(playing(), 3);
  sound.setOn(false);
  assert.equal(playing(), 0);
});

test("nothing plays while off, and nothing old comes back when it is on again", () => {
  const sound = createTableSound();
  sound.wrong();
  sound.setOn(false);
  sound.pour();
  assert.equal(sources.length, 2);
  sound.setOn(true);
  assert.equal(playing(), 0);
  sound.wrong();
  assert.equal(playing(), 2);
});

test("a table that starts muted opens no audio", () => {
  const sound = createTableSound(false);
  sound.pour();
  sound.wrong();
  assert.equal(contexts, 0);
});

test("a new sound replaces the last one, and closing stops everything", () => {
  const sound = createTableSound();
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
  const sound = createTableSound();
  assert.doesNotThrow(() => {
    sound.pour();
    sound.wrong();
    sound.setOn(false);
    sound.close();
  });
});
