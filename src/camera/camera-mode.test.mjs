import assert from "node:assert/strict";
import test from "node:test";
import {
  CAMERA_MODES,
  FRAME_SAFE_EXPOSURE,
  measureStreamRate,
  openCamera,
  readTrackMode,
  releaseStuckExposure,
  shortExposureConstraints,
} from "./camera-mode.mjs";

/**
 * A webcam whose frame rate depends on its mode and shutter time.
 * @param {{ width: number, height: number, slow?: boolean, manual?: boolean, exposureMode?: string }} setup
 */
function webcam(setup) {
  /** @type {any} */
  const settings = {
    width: setup.width,
    height: setup.height,
    frameRate: 30,
    exposureMode: setup.exposureMode ?? "continuous",
    exposureTime: setup.slow ? 666 : 312,
    deviceId: "secret-device",
  };
  const track = {
    stopped: false,
    applied: /** @type {any[]} */ ([]),
    getSettings: () => settings,
    getCapabilities: () =>
      setup.manual
        ? { exposureMode: ["continuous", "manual"], exposureTime: { min: 2, max: 2500, step: 1 } }
        : {},
    /** @param {any} constraints */
    applyConstraints(constraints) {
      this.applied.push(constraints);
      Object.assign(settings, constraints.advanced[0]);
      return Promise.resolve();
    },
    stop() {
      this.stopped = true;
    },
  };
  return { track, getVideoTracks: () => [track], getTracks: () => [track] };
}

/** @param {any} stream */
const stopStream = (stream) => stream.track.stop();

/** @param {string} name */
const named = (name) => Object.assign(new Error(name), { name });

test("a fast camera opens once and the report holds what it really gave", async () => {
  const camera = webcam({ width: 640, height: 480 });
  let opens = 0;
  const { stream, report } = await openCamera({
    getUserMedia: async () => {
      opens += 1;
      return camera;
    },
    stopStream,
    measure: async () => 30,
  });
  assert.equal(opens, 1);
  assert.equal(stream, camera);
  assert.equal(camera.track.stopped, false);
  assert.deepEqual(report.given, {
    width: 640,
    height: 480,
    frameRate: 30,
    exposureMode: "continuous",
    exposureTime: 312,
  });
  assert.equal(report.measuredFps, 30);
  assert.equal(JSON.stringify(report).includes("secret-device"), false);
});

test("a camera that slows in dim light gets a shutter shorter than one frame", async () => {
  const camera = webcam({ width: 640, height: 480, slow: true, manual: true });
  const { report } = await openCamera({
    getUserMedia: async () => camera,
    stopStream,
    measure: async (/** @type {any} */ stream) =>
      stream.track.getSettings().exposureTime > 333 ? 15 : 30,
  });
  assert.equal(report.shortExposure, true);
  assert.equal(report.measuredFps, 30);
  assert.equal(report.given.exposureTime, FRAME_SAFE_EXPOSURE);
  assert.deepEqual(
    report.attempts.map((attempt) => attempt.fps),
    [15, 30],
  );
});

test("a slow mode is swapped for the fastest one and every other stream is closed", async () => {
  /** @type {ReturnType<typeof webcam>[]} */
  const opened = [];
  /** @type {Record<string, number>} */
  const rates = { "640x480": 12, "640x360": 24, "1280x720": 18 };
  const { stream, report } = await openCamera({
    getUserMedia: async (/** @type {any} */ constraints) => {
      const camera = webcam({
        width: constraints.video.width.ideal,
        height: constraints.video.height.ideal,
      });
      opened.push(camera);
      return camera;
    },
    stopStream,
    measure: async (/** @type {any} */ live) => {
      const { width, height } = live.track.getSettings();
      return rates[`${width}x${height}`];
    },
  });
  assert.equal(report.mode, "640x360");
  assert.equal(report.measuredFps, 24);
  assert.equal(report.attempts.length, CAMERA_MODES.length);
  assert.equal(opened.length, 4);
  assert.equal(opened.filter((camera) => !camera.track.stopped).length, 1);
  assert.equal(stream, opened.at(-1));
});

test("a busy camera is tried again, and a camera that stays busy still fails", async () => {
  let calls = 0;
  /** @type {number[]} */
  const waits = [];
  const camera = webcam({ width: 640, height: 480 });
  const wait = async (/** @type {number} */ ms) => void waits.push(ms);
  const { report } = await openCamera({
    getUserMedia: async () => {
      calls += 1;
      if (calls < 3) throw named("NotReadableError");
      return camera;
    },
    stopStream,
    measure: async () => 30,
    wait,
  });
  assert.equal(report.busyRetries, 2);
  assert.equal(waits.length, 2);
  await assert.rejects(
    openCamera({
      getUserMedia: async () => {
        throw named("NotReadableError");
      },
      stopStream,
      wait,
    }),
    { name: "NotReadableError" },
  );
  let denied = 0;
  await assert.rejects(
    openCamera({
      getUserMedia: async () => {
        denied += 1;
        throw named("NotAllowedError");
      },
      stopStream,
      wait,
    }),
    { name: "NotAllowedError" },
  );
  assert.equal(denied, 1);
});

test("leaving while a busy camera is waited for does not ask for it again", async () => {
  let calls = 0;
  let left = false;
  await assert.rejects(
    openCamera({
      getUserMedia: async () => {
        calls += 1;
        throw named("NotReadableError");
      },
      stopStream,
      wait: async () => void (left = true),
      cancelled: () => left,
    }),
    { name: "NotReadableError" },
  );
  assert.equal(calls, 1);
});

test("a saved camera that is gone falls back to the one the computer has", async () => {
  const camera = webcam({ width: 640, height: 480 });
  const { report } = await openCamera({
    getUserMedia: async (/** @type {any} */ constraints) => {
      if (constraints.video.deviceId) throw named("OverconstrainedError");
      return camera;
    },
    stopStream,
    deviceId: "old-camera",
    measure: async () => 30,
  });
  assert.equal(report.usedDefaultCamera, true);
});

test("a mode that worked is reused without measuring again", async () => {
  let measured = 0;
  const camera = webcam({ width: 640, height: 480, manual: true });
  const { report } = await openCamera({
    getUserMedia: async () => camera,
    stopStream,
    measure: async () => {
      measured += 1;
      return 30;
    },
    remembered: { mode: "640x480", shortExposure: true },
  });
  assert.equal(measured, 0);
  assert.equal(report.shortExposure, true);
  assert.equal(camera.track.applied.length, 1);
});

test("exposure is only touched when the camera offers it", async () => {
  assert.equal(shortExposureConstraints(webcam({ width: 1, height: 1 })), null);
  const stuck = webcam({ width: 640, height: 480, manual: true, exposureMode: "manual" });
  assert.equal(await releaseStuckExposure(stuck), true);
  assert.equal(readTrackMode(stuck).exposureMode, "continuous");
  const fine = webcam({ width: 640, height: 480, manual: true });
  assert.equal(await releaseStuckExposure(fine), false);
});

test("a phone keeps its first mode, and a slow winner that will not open again falls back", async () => {
  /** @type {unknown[]} */
  const asked = [];
  const phone = { getVideoTracks: () => [{ label: "Phone (Windows Virtual Camera)", getSettings: () => ({ width: 640, height: 480 }) }] };
  const slow = await openCamera({ getUserMedia: async (constraints) => (asked.push(constraints), phone), stopStream() {}, measure: async () => 14 });
  assert.equal(asked.length, 1);
  assert.equal(slow.report.phone, true);
  assert.equal(slow.report.measuredFps, 14);

  let opened = 0;
  const speeds = [12, 20, 10];
  const plain = await openCamera({
    getUserMedia: async () => {
      opened += 1;
      if (opened === 4) throw Object.assign(new Error("refused"), { name: "OverconstrainedError" });
      return { getVideoTracks: () => [{ label: "Webcam" }] };
    },
    stopStream() {},
    measure: async () => speeds.shift() ?? null,
  });
  assert.equal(opened, 5);
  assert.equal(plain.report.mode, "640x480");
  assert.equal(plain.report.measuredFps, 12);
});

test("a late first picture is waited for, and does not count as a slow camera", async () => {
  const stream = { getVideoTracks: () => [{ clone: () => ({ stop() {} }) }] };
  let lateMs = 400;
  /** @type {any} */ (globalThis).MediaStreamTrackProcessor = class {
    constructor() {
      let first = true;
      /** @type {(value: unknown) => void} */
      let end = () => undefined;
      const over = new Promise((resolve) => (end = resolve));
      this.readable = {
        getReader: () => ({
          read: () => {
            const ms = first ? lateMs : 20;
            first = false;
            return Promise.race([over, new Promise((resolve) => setTimeout(() => resolve({ done: false, value: { close() {} } }), ms))]);
          },
          cancel: async () => end({ done: true }),
        }),
      };
    }
  };
  try {
    const rate = await measureStreamRate(stream, { settleMs: 60, spanMs: 200, firstMs: 2000 });
    assert.ok(rate != null && rate > 15, `rate was ${rate}`);
    lateMs = 1_000;
    assert.equal(await measureStreamRate(stream, { settleMs: 60, spanMs: 200, firstMs: 150 }), 0);
  } finally {
    delete (/** @type {any} */ (globalThis).MediaStreamTrackProcessor);
  }
});

test("the measured rate counts delivered frames and is null when it cannot count", async () => {
  const track = { clone: () => ({ stop() {} }) };
  const stream = { getVideoTracks: () => [track] };
  assert.equal(await measureStreamRate(stream), null);
  /** @type {any} */ (globalThis).MediaStreamTrackProcessor = class {
    constructor() {
      let ended = false;
      this.readable = {
        getReader: () => ({
          read: () =>
            new Promise((resolve) =>
              setTimeout(() => resolve({ done: ended, value: { close() {} } }), 20),
            ),
          cancel: async () => {
            ended = true;
          },
        }),
      };
    }
  };
  try {
    const rate = await measureStreamRate(stream, { settleMs: 60, spanMs: 300 });
    assert.ok(rate != null && rate > 15 && rate <= 51, `rate was ${rate}`);
  } finally {
    delete (/** @type {any} */ (globalThis).MediaStreamTrackProcessor);
  }
});

test("the larger picture is tried first when asked for, and a slow or refusing camera goes back to the usual one", async () => {
  /** @param {{ fps: Record<number, number>, refuses?: boolean, label?: string }} camera */
  const run = async ({ fps, refuses, label = "Webcam" }) => {
    /** @type {number[]} */
    const asked = [];
    const { report } = await openCamera({
      large: true,
      stopStream() {},
      getUserMedia: async (/** @type {any} */ constraints) => {
        const width = constraints.video.width.ideal;
        asked.push(width);
        if (refuses && width === 1280) throw named("OverconstrainedError");
        return { getVideoTracks: () => [{ label, getSettings: () => ({ width }) }] };
      },
      measure: async (/** @type {any} */ stream) => fps[stream.getVideoTracks()[0].getSettings().width],
    });
    return { asked, report };
  };
  const fast = await run({ fps: { 1280: 30, 640: 30 } });
  assert.deepEqual(fast.asked, [1280]);
  assert.equal(fast.report.mode, "1280x720");
  assert.equal(fast.report.requested.width, 1280);
  const slow = await run({ fps: { 1280: 12, 640: 30 } });
  assert.equal(slow.report.mode, "640x480");
  const refused = await run({ fps: { 640: 30 }, refuses: true });
  assert.equal(refused.report.mode, "640x480");
  const phone = await run({ fps: { 1280: 12, 640: 29 }, label: "Phone (Windows Virtual Camera)" });
  assert.equal(phone.report.mode, "640x480");
});
