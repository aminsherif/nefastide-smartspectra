import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { measureBrows } from "../face-engine/geometry.mjs";
import { faceMetricIds } from "../stability-gate.mjs";
import { stopActiveSession } from "./active-session.mjs";
import {
  bindPageRelease,
  captureConstraints,
  createFaceSession,
  decodeFaceFrame,
  decodeFaceFrames,
  landmarkEntryTimes,
  scaleLandmarkPoints,
} from "./face-session.mjs";

const require = createRequire(import.meta.url);
const { MetricType, SmartSpectraErrorCode } = require(
  fileURLToPath(
    new URL("../../node_modules/@smartspectra/node-sdk/js/constants.js", import.meta.url),
  ),
);

const consent = { apiKey: "test-key", adultConfirmed: true, cameraConsent: true };

function fakeTrack(settings = { width: 640, height: 480 }) {
  return {
    kind: "video",
    stopped: false,
    stop() {
      this.stopped = true;
    },
    getSettings() {
      return settings;
    },
  };
}

function fakeStream(track = fakeTrack()) {
  return {
    track,
    getTracks() {
      return [track];
    },
    getVideoTracks() {
      return [track];
    },
  };
}

class FakeSdk {
  constructor() {
    /** @type {string[]} */
    this.calls = [];
    /** @type {Record<string, (...args: any[]) => void>} */
    this.handlers = {};
    /** @type {ReturnType<typeof fakeStream> | null} */
    this.media = null;
  }

  /** @param {ReturnType<typeof fakeStream>} media */
  useMediaStream(media) {
    this.calls.push("useMediaStream");
    this.media = media;
    return this;
  }

  start() {
    this.calls.push("start");
    if (!this.media) throw new Error("stream missing");
    return Promise.resolve();
  }

  stop() {
    this.calls.push("stop");
    return Promise.resolve();
  }

  destroy() {
    this.calls.push("destroy");
  }

  /**
   * @param {string} name
   * @param {(...args: any[]) => void} callback
   */
  on(name, callback) {
    this.handlers[name] = callback;
    return this;
  }
}

function fakeSdk() {
  return new FakeSdk();
}

/**
 * @typedef {{
 *   stream?: ReturnType<typeof fakeStream>,
 *   sdk?: ReturnType<typeof fakeSdk>,
 *   streamFactory?: () => ReturnType<typeof fakeStream>,
 *   createSdk?: (options: { apiKey: string, requestedMetrics: number[], enableTelemetry: false }) => unknown,
 *   decodeMetrics?: (buf: Uint8Array) => unknown,
 *   now?: () => number,
 *   onFrame?: (frame: { points?: ({ x: number, y: number } | null)[], tMs?: number, talking?: boolean, stable?: boolean, reset?: boolean, width?: number, height?: number }) => void,
 *   onQuality?: (code: unknown) => void,
 *   onError?: (info: { code: unknown, message: string, reconnect: false }) => void,
 *   onFps?: (fps: number) => void,
 *   onStatus?: (status: string) => void,
 *   onStream?: (stream: unknown) => void,
 * }} HarnessOptions
 */

/** @param {HarnessOptions} [extra] */
function harness(extra = {}) {
  const stream = extra.stream ?? fakeStream();
  const sdk = extra.sdk ?? fakeSdk();
  /** @type {unknown[]} */
  const constraints = [];
  /** @type {{ apiKey?: string, requestedMetrics?: number[], enableTelemetry?: boolean }[]} */
  const created = [];
  let gumCalls = 0;
  const session = createFaceSession({
    getUserMedia(next) {
      gumCalls += 1;
      constraints.push(next);
      return Promise.resolve(extra.streamFactory ? extra.streamFactory() : stream);
    },
    createSdk(options) {
      created.push(options);
      return extra.createSdk ? extra.createSdk(options) : sdk;
    },
    decodeMetrics: extra.decodeMetrics,
    now: extra.now,
    onFrame: extra.onFrame,
    onQuality: extra.onQuality,
    onError: extra.onError,
    onFps: extra.onFps,
    onStatus: extra.onStatus,
    onStream: extra.onStream,
  });
  return {
    session,
    stream,
    sdk,
    constraints,
    created,
    gumCalls: () => gumCalls,
  };
}

test("landmark scale follows the SDK float type and does not assume a count", () => {
  assert.equal(MetricType.FACE_LANDMARKS, 11);
  assert.equal(MetricType.TALKING, 13);
  assert.equal(SmartSpectraErrorCode.kSustainedLowFrameRate, 14);
  assert.deepEqual(faceMetricIds(true), [MetricType.FACE_LANDMARKS, MetricType.TALKING]);
  assert.deepEqual(scaleLandmarkPoints([{ x: 0.5, y: 0.25 }], 640, 480), [{ x: 320, y: 120 }]);
  assert.deepEqual(scaleLandmarkPoints([{ x: 100, y: 200 }], 640, 480), [{ x: 100, y: 200 }]);
  assert.deepEqual(scaleLandmarkPoints([], 640, 480), []);
  assert.deepEqual(
    scaleLandmarkPoints(
      [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
        { x: 5, y: 6 },
      ],
      640,
      480,
    ).length,
    3,
  );
  const mixed = scaleLandmarkPoints(
    [
      { x: 0.2, y: 0.2 },
      { x: 100, y: 0 },
    ],
    640,
    480,
  );
  assert.equal(mixed[1]?.x, 100);
  const kept = scaleLandmarkPoints(
    [{ x: 0.5, y: 0.25 }, { nope: true }, null, { x: 0.25, y: 0.5 }],
    640,
    480,
  );
  assert.equal(kept.length, 4);
  assert.deepEqual(kept[0], { x: 320, y: 120 });
  assert.equal(kept[1], null);
  assert.equal(kept[2], null);
  assert.deepEqual(kept[3], { x: 160, y: 240 });
  /** @type {({ x: number, y: number } | null)[]} */
  const hole = Array.from({ length: 40 }, () => ({ x: 0.2, y: 0.2 }));
  hole[33] = null;
  assert.equal(measureBrows(hole), null);
});

test("each landmark entry becomes one frame, with repeated times spaced out", () => {
  const entries = [10, 20, 30, 40, 50].map((ms) => ({
    value: [{ x: 0.5, y: 0.25 }],
    stable: true,
    reset: false,
    timestamp: ms * 1000,
  }));
  const distinct = decodeFaceFrames(
    { face: { landmarks: entries, talking: [{ detected: true }] } },
    50_000,
    640,
    480,
    { lastPacketMs: 0, lastEmittedMs: 0 },
  );
  assert.deepEqual(
    distinct.frames.map((frame) => frame.tMs),
    [10, 20, 30, 40, 50],
  );
  assert.equal(new Set(distinct.frames.map((frame) => frame.tMs)).size, 5);
  const repeated = [100, 100, 100, 100, 100].map((ms) => ({
    value: [{ x: 1, y: 1 }],
    stable: true,
    reset: false,
    timestamp: ms * 1000,
  }));
  const spaced = decodeFaceFrames(
    { face: { landmarks: repeated, talking: [] } },
    100_000,
    640,
    480,
    { lastPacketMs: 0, lastEmittedMs: 0 },
  );
  assert.deepEqual(
    spaced.frames.map((frame) => frame.tMs),
    [20, 40, 60, 80, 100],
  );
  const missing = decodeFaceFrames(
    {
      face: {
        landmarks: [
          { value: [{ x: 2, y: 2 }], stable: true, reset: false },
          { value: [{ x: 3, y: 3 }], stable: false, reset: false },
        ],
        talking: [],
      },
    },
    80_000,
    32,
    16,
    { lastPacketMs: 40, lastEmittedMs: 40 },
  );
  assert.deepEqual(
    missing.frames.map((frame) => frame.tMs),
    landmarkEntryTimes([null, null], 80, 40, 40),
  );
  assert.deepEqual(missing.frames.map((frame) => frame.tMs), [60, 80]);
  const empty = decodeFaceFrames({ face: { landmarks: [], talking: [] } }, 90_000, 640, 480, {
    lastPacketMs: 80,
    lastEmittedMs: 80,
  });
  assert.equal(empty.frames.length, 1);
  assert.deepEqual(empty.frames[0].points, []);
  assert.equal(empty.frames[0].stable, false);
  assert.equal(empty.frames[0].tMs > 80, true);
});

test("decode keeps the latest talking flag and landmark timestamp", () => {
  const frame = decodeFaceFrame(
    {
      face: {
        landmarks: [
          {
            value: [{ x: 0.5, y: 0.25 }],
            stable: true,
            reset: false,
            timestamp: 5_000_000,
          },
        ],
        talking: [
          { detected: false, stable: true },
          { detected: true, stable: false },
        ],
      },
    },
    9_000_000,
    640,
    480,
  );
  assert.deepEqual(frame, {
    tMs: 5000,
    points: [{ x: 320, y: 120 }],
    stable: true,
    reset: false,
    talking: true,
    width: 640,
    height: 480,
    units: "shares",
  });
  const quiet = decodeFaceFrame(
    { face: { landmarks: [{ value: [], stable: false, reset: true }], talking: [] } },
    1000,
    640,
    480,
  );
  assert.equal(quiet.talking, false);
  assert.equal(quiet.reset, true);
  assert.equal(quiet.tMs, 1);
  assert.equal(quiet.points.length, 0);
});

test("capture asks for 640x480 at 30 fps and passes the stream before start", async () => {
  const { session, sdk, constraints, created } = harness();
  const result = await session.start({ ...consent, deviceId: "cam-7" });
  assert.equal(result.ok, true);
  assert.deepEqual(constraints[0], {
    audio: false,
    video: {
      width: { ideal: 640 },
      height: { ideal: 480 },
      frameRate: { ideal: 30 },
      deviceId: { exact: "cam-7" },
    },
  });
  assert.deepEqual(captureConstraints(""), {
    audio: false,
    video: {
      width: { ideal: 640 },
      height: { ideal: 480 },
      frameRate: { ideal: 30 },
    },
  });
  assert.equal(created.length, 1);
  assert.deepEqual(created[0].requestedMetrics, [11]);
  assert.equal(created[0].requestedMetrics.includes(12), false);
  assert.equal(created[0].requestedMetrics.includes(14), false);
  assert.equal(created[0].enableTelemetry, false);
  assert.equal(created[0].apiKey, "test-key");
  assert.deepEqual(sdk.calls, ["useMediaStream", "start"]);
  const tracks = sdk.media ? sdk.media.getTracks() : [];
  assert.equal(tracks[0]?.kind, "video");
});

test("a second start is rejected and does not open another stream", async () => {
  let release = () => {};
  let opened = 0;
  /** @type {(value?: unknown) => void} */
  let markOpened = () => {};
  const sawOpen = new Promise((resolve) => {
    markOpened = resolve;
  });
  const track = fakeTrack();
  const session = createFaceSession({
    getUserMedia() {
      opened += 1;
      return new Promise((resolve) => {
        release = () => resolve(fakeStream(track));
        markOpened();
      });
    },
    createSdk() {
      return fakeSdk();
    },
  });
  const first = session.start(consent);
  await assert.rejects(session.start(consent), (error) => {
    return /** @type {{ code?: string }} */ (error).code === "already-running";
  });
  await sawOpen;
  release();
  await first;
  await assert.rejects(session.start(consent), (error) => {
    return /** @type {{ code?: string }} */ (error).code === "already-running";
  });
  assert.equal(opened, 1);
  assert.equal(track.stopped, false);
  await session.stop();
  assert.equal(track.stopped, true);
});

test("Escape, error 14, and page close stop every track and do not reconnect", async () => {
  const track = fakeTrack();
  const sdk = fakeSdk();
  /** @type {{ code: unknown, message: string, reconnect: false }[]} */
  const errors = [];
  let sdkBuilds = 0;
  const { session } = harness({
    stream: fakeStream(track),
    sdk,
    createSdk() {
      sdkBuilds += 1;
      return sdk;
    },
    onError(info) {
      errors.push(info);
    },
  });
  const target = fakeTarget();
  const unbind = bindPageRelease(session, target);
  await session.start(consent);
  target.emit("keydown", { key: "Escape" });
  assert.equal(track.stopped, true);
  await session.stop();
  assert.equal(sdk.calls.includes("stop"), true);
  assert.equal(sdk.calls.includes("destroy"), true);
  assert.equal(sdkBuilds, 1);

  const again = fakeTrack();
  const reopened = harness({
    stream: fakeStream(again),
    onError(info) {
      errors.push(info);
    },
  });
  await reopened.session.start({ ...consent, apiKey: "super-secret-key" });
  reopened.sdk.handlers.error(14, "failed super-secret-key", true);
  assert.equal(again.stopped, true);
  assert.equal(errors.at(-1)?.code, 14);
  assert.equal(errors.at(-1)?.reconnect, false);
  assert.equal(String(errors.at(-1)?.message).includes("super-secret-key"), false);
  await reopened.session.stop();
  assert.equal(reopened.created.length, 1);

  const closing = fakeTrack();
  const closed = harness({ stream: fakeStream(closing) });
  const page = fakeTarget();
  bindPageRelease(closed.session, page);
  await closed.session.start(consent);
  page.emit("pagehide", {});
  assert.equal(closing.stopped, true);
  await closed.session.stop();
  unbind();
});

test("error 14 releases all tracks and starts again only when start is called", async () => {
  const tracks = [fakeTrack(), fakeTrack()];
  const sdks = [fakeSdk(), fakeSdk()];
  let builds = 0;
  let streamIndex = 0;
  /** @type {{ code: unknown, message: string, reconnect: false }[]} */
  const errors = [];
  const { session } = harness({
    streamFactory() {
      return fakeStream(tracks[Math.min(streamIndex, tracks.length - 1)] ?? fakeTrack());
    },
    createSdk() {
      const next = sdks[Math.min(builds, sdks.length - 1)] ?? fakeSdk();
      builds += 1;
      return next;
    },
    onError(info) {
      errors.push(info);
    },
  });
  await session.start(consent);
  assert.equal(builds, 1);
  sdks[0]?.handlers.error(14, "slow super-secret-key", true);
  assert.equal(tracks[0]?.stopped, true);
  await session.stop();
  assert.equal(session.status(), "idle");
  assert.equal(builds, 1);
  assert.equal(errors.at(-1)?.reconnect, false);
  assert.equal(errors.at(-1)?.message, "SmartSpectra stopped, because it got too few pictures.");
  assert.equal(String(errors.at(-1)?.message).includes("super-secret-key"), false);
  streamIndex = 1;
  await session.start(consent);
  assert.equal(builds, 2);
  assert.equal(tracks[1]?.stopped, false);
  await session.stop();
});

test("metrics decode into a plain frame and a measured frame rate", async () => {
  /** @type {{ points?: ({ x: number, y: number } | null)[], tMs?: number, talking?: boolean, width?: number, height?: number, code?: unknown }[]} */
  const frames = [];
  /** @type {number[]} */
  const rates = [];
  let clock = 0;
  const { session, sdk } = harness({
    decodeMetrics() {
      return {
        face: {
          landmarks: [
            {
              value: [
                { x: 0.5, y: 0.25 },
                { x: 0.1, y: 0.1 },
              ],
              stable: true,
              reset: false,
              timestamp: { toNumber: () => 8_000_000 },
            },
          ],
          talking: [{ detected: true, stable: true }],
        },
      };
    },
    now() {
      return clock;
    },
    onFrame(frame) {
      frames.push(frame);
    },
    onFps(fps) {
      rates.push(fps);
    },
    onQuality(code) {
      frames.push({ code });
    },
  });
  await session.start(consent);
  sdk.handlers.validationStatus(1, 0, "");
  sdk.handlers.metrics(new Uint8Array([1]), 1);
  clock = 1000;
  sdk.handlers.metrics(new Uint8Array([2]), 2);
  assert.equal(frames[0]?.code, 1);
  assert.deepEqual(frames[1]?.points, [
    { x: 320, y: 120 },
    { x: 64, y: 48 },
  ]);
  assert.equal(frames[1]?.tMs, 8000);
  assert.equal(frames[1]?.talking, true);
  assert.equal(frames[1]?.width, 640);
  assert.equal(frames[1]?.height, 480);
  assert.equal(rates.at(-1), 1);
  await session.stop();
  await stopActiveSession();
});

test("the session emits one frame per landmark entry", async () => {
  /** @type {number[]} */
  const times = [];
  /** @type {number[]} */
  const counts = [];
  let call = 0;
  const { session, sdk } = harness({
    decodeMetrics() {
      call += 1;
      if (call === 3) return { face: { landmarks: [], talking: [] } };
      const ms = call * 200;
      return {
        face: {
          landmarks: [0, 1, 2, 3, 4].map(() => ({
            value: [{ x: 0.2, y: 0.2 }],
            stable: true,
            reset: false,
            timestamp: ms * 1000,
          })),
          talking: [],
        },
      };
    },
    onFrame(frame) {
      times.push(frame.tMs ?? -1);
      counts.push(Array.isArray(frame.points) ? frame.points.length : -1);
    },
  });
  await session.start(consent);
  sdk.handlers.metrics(new Uint8Array([1]), 200_000);
  sdk.handlers.metrics(new Uint8Array([2]), 400_000);
  sdk.handlers.metrics(new Uint8Array([3]), 500_000);
  assert.equal(times.length, 11);
  assert.equal(new Set(times).size, times.length);
  assert.deepEqual(times.slice(0, 5), [196, 197, 198, 199, 200]);
  assert.deepEqual(times.slice(5, 10), [240, 280, 320, 360, 400]);
  assert.equal(times[10] > 400, true);
  assert.equal(counts[10], 0);
  await session.stop();
});

test("consent and a missing key never open the camera", async () => {
  const { session, gumCalls, created } = harness();
  await assert.rejects(session.start({ apiKey: "test-key", adultConfirmed: true }), (error) => {
    return /** @type {{ code?: string }} */ (error).code === "consent-required";
  });
  await assert.rejects(session.start({ ...consent, apiKey: "  " }), (error) => {
    return /** @type {{ code?: string }} */ (error).code === "key-missing";
  });
  assert.equal(gumCalls(), 0);
  assert.equal(created.length, 0);
});

/**
 * @returns {{
 *   addEventListener: (type: string, fn: (event: { key?: string }) => void) => void,
 *   removeEventListener: (type: string, fn: (event: { key?: string }) => void) => void,
 *   emit: (type: string, event: { key?: string }) => void,
 * }}
 */
function fakeTarget() {
  /** @type {Map<string, (event: { key?: string }) => void>} */
  const map = new Map();
  return {
    /**
     * @param {string} type
     * @param {(event: { key?: string }) => void} fn
     */
    addEventListener(type, fn) {
      map.set(type, fn);
    },
    /**
     * @param {string} type
     * @param {(event: { key?: string }) => void} fn
     */
    removeEventListener(type, fn) {
      if (map.get(type) === fn) map.delete(type);
    },
    /**
     * @param {string} type
     * @param {{ key?: string }} event
     */
    emit(type, event) {
      map.get(type)?.(event);
    },
  };
}

test("unplugging the camera ends the session, and it starts again in the same app", async () => {
  /** @type {(() => void)[]} */
  const ended = [];
  const watched = () =>
    Object.assign(fakeTrack(), {
      /** @param {string} type @param {() => void} fn */
      addEventListener(type, fn) {
        if (type === "ended") ended.push(fn);
      },
    });
  /** @type {unknown[]} */
  const codes = [];
  const { session } = harness({
    streamFactory: () => fakeStream(watched()),
    onError: (info) => codes.push(info.code),
  });
  await session.start(consent);
  ended[0]();
  await session.stop();
  assert.deepEqual(codes, ["camera-busy"]);
  assert.equal(session.status(), "idle");
  assert.equal((await session.start(consent)).ok, true);
  ended[0]();
  assert.equal(session.status(), "running");
  await session.stop();
});

test("a camera another app still holds is opened once it is free", async () => {
  let calls = 0;
  const session = createFaceSession({
    getUserMedia() {
      calls += 1;
      return calls === 1
        ? Promise.reject(Object.assign(new Error("in use"), { name: "NotReadableError" }))
        : Promise.resolve(fakeStream());
    },
    createSdk: () => fakeSdk(),
    wait: () => Promise.resolve(),
  });
  assert.equal((await session.start(consent)).ok, true);
  assert.equal(calls, 2);
  await session.stop();
});

test("a chosen camera that is gone is named as unplugged", async () => {
  /** @type {unknown[]} */
  const codes = [];
  const session = createFaceSession({
    getUserMedia: () => Promise.reject(Object.assign(new Error("deviceId"), { name: "OverconstrainedError" })),
    createSdk: () => fakeSdk(),
    wait: () => Promise.resolve(),
    onError: (info) => codes.push(info.code),
  });
  await assert.rejects(session.start({ ...consent, deviceId: "gone" }));
  assert.deepEqual(codes, ["camera-busy"]);
});

test("an SDK that never stops cannot block Restart Camera", async () => {
  const stuck = fakeSdk();
  stuck.stop = () => new Promise(() => undefined);
  const session = createFaceSession({
    getUserMedia: () => Promise.resolve(fakeStream()),
    createSdk: () => stuck,
    releaseMs: 20,
  });
  await session.start(consent);
  stuck.handlers.error(14, "", true);
  await session.stop();
  assert.equal(stuck.calls.includes("destroy"), true);
  assert.equal((await session.start(consent)).ok, true);
  await session.stop();
});

test("a short shutter is set again after the SDK locks the exposure, and Error 14 forgets it", async () => {
  /** @type {any[]} */
  const applied = [];
  let exposureTime = 666;
  let measured = 0;
  const track = Object.assign(fakeTrack(), {
    getCapabilities: () => ({
      exposureMode: ["continuous", "manual"],
      exposureTime: { min: 2, max: 2500, step: 1 },
    }),
    /** @param {any} constraints */
    applyConstraints(constraints) {
      applied.push(constraints);
      exposureTime = constraints.advanced[0].exposureTime;
      return Promise.resolve();
    },
  });
  const sdk = fakeSdk();
  /** @type {number[]} */
  const statuses = [];
  const session = createFaceSession({
    getUserMedia: () => Promise.resolve(fakeStream(track)),
    createSdk: () => sdk,
    measureRate: () => {
      measured += 1;
      return Promise.resolve(exposureTime > 333 ? 15 : 30);
    },
    onProcessing: (status) => statuses.push(status),
  });
  await session.start(consent);
  assert.equal(measured, 2);
  assert.equal(applied.length, 1);
  sdk.handlers.processingStatus(3);
  assert.equal(applied.length, 2);
  assert.equal(applied[1].advanced[0].exposureTime, 312);
  assert.deepEqual(statuses, [3]);
  await session.stop();
  await session.start(consent);
  assert.equal(measured, 2, "a mode that worked is reused");
  sdk.handlers.error(14, "", true);
  await session.stop();
  await session.start(consent);
  assert.equal(measured, 3, "after Error 14 the camera is measured again");
  await session.stop();
});

/** A webcam track that the test can unplug. The browser fires "ended" only to those already listening. */
function pluggedTrack() {
  /** @type {(() => void)[]} */
  const ended = [];
  const track = Object.assign(fakeTrack(), {
    readyState: "live",
    /** @param {string} type @param {() => void} fn */
    addEventListener(type, fn) {
      if (type === "ended") ended.push(fn);
    },
    unplug() {
      track.readyState = "ended";
      ended.forEach((fn) => fn());
    },
  });
  return track;
}

for (const [when, rate] of /** @type {const} */ ([["as it opens", null], ["after a good frame rate", 30]])) {
  test(`a camera unplugged ${when} is reported, and Restart Camera works`, async () => {
    const tracks = [pluggedTrack(), pluggedTrack()];
    const sdk = fakeSdk();
    let opens = 0;
    let measured = 0;
    /** @type {unknown[]} */
    const codes = [];
    /** @type {unknown[]} */
    const streams = [];
    const session = createFaceSession({
      getUserMedia: () => Promise.resolve(fakeStream(tracks[opens++])),
      createSdk: () => sdk,
      measureRate() {
        measured += 1;
        if (opens === 1) tracks[0].unplug();
        return Promise.resolve(rate);
      },
      onError: (info) => codes.push(info.code),
      onStream: (stream) => streams.push(stream),
    });
    await assert.rejects(session.start({ ...consent, freshCamera: true }), { code: "camera-busy", message: "The camera is unplugged or busy." });
    assert.deepEqual(codes, ["camera-busy"]);
    assert.equal(tracks[0].stopped, true);
    assert.equal(streams.at(-1), null);
    assert.equal(session.status(), "idle");
    assert.deepEqual(sdk.calls, [], "the key is not used for a camera that is gone");
    assert.equal((await session.start(consent)).ok, true);
    assert.equal(measured, 2, "a mode of a camera that went away is not remembered");
    await session.stop();
  });
}

test("a camera unplugged while the SDK is made or started gives one message and leaves nothing on", async () => {
  for (const moment of ["made", "started"]) {
    const track = pluggedTrack();
    const sdk = fakeSdk();
    /** @type {unknown[]} */
    const codes = [];
    if (moment === "started") {
      sdk.start = () => {
        track.unplug();
        return Promise.reject(new TypeError("Input track cannot be ended"));
      };
    }
    const session = createFaceSession({
      getUserMedia: () => Promise.resolve(fakeStream(track)),
      createSdk() {
        if (moment === "made") track.unplug();
        return sdk;
      },
      onError: (info) => codes.push(info.code),
    });
    assert.deepEqual(await session.start(consent), { ok: false, message: "stopped" });
    await session.stop();
    assert.deepEqual(codes, ["camera-busy"], moment);
    assert.equal(track.stopped, true);
    assert.equal(sdk.calls.includes("destroy"), true);
    assert.equal(session.status(), "idle");
  }
});

test("an SDK that throws because the track has just ended is an unplugged camera, not an unknown stop", async () => {
  const track = pluggedTrack();
  const sdk = fakeSdk();
  sdk.useMediaStream = () => {
    // The track is already over, and the browser has not told the page yet.
    track.readyState = "ended";
    throw new TypeError("Input track cannot be ended");
  };
  /** @type {unknown[]} */
  const codes = [];
  const session = createFaceSession({
    getUserMedia: () => Promise.resolve(fakeStream(track)),
    createSdk: () => sdk,
    onError: (info) => codes.push(info.code),
  });
  await assert.rejects(session.start(consent), { code: "camera-busy" });
  assert.deepEqual(codes, ["camera-busy"]);
  assert.equal(track.stopped, true);
  assert.equal(session.status(), "idle");
});

test("a camera the app closed itself is not called unplugged when the next mode is refused", async () => {
  let opens = 0;
  const track = pluggedTrack();
  track.stop = () => {
    track.readyState = "ended";
    track.stopped = true;
  };
  const session = createFaceSession({
    getUserMedia: () =>
      (opens += 1) === 1
        ? Promise.resolve(fakeStream(track))
        : Promise.reject(Object.assign(new Error("denied"), { name: "NotAllowedError" })),
    createSdk: () => fakeSdk(),
    measureRate: () => Promise.resolve(10),
  });
  await assert.rejects(session.start({ ...consent, freshCamera: true }), { code: "permission-denied" });
  assert.equal(track.stopped, true);
});

test("a camera that Windows never opens ends with a message, and is turned off if it opens later", async () => {
  /** @type {(stream: unknown) => void} */
  let answer = () => undefined;
  const track = pluggedTrack();
  /** @type {unknown[]} */
  const codes = [];
  const session = createFaceSession({
    getUserMedia: () => new Promise((resolve) => (answer = resolve)),
    createSdk: () => fakeSdk(),
    openLimitMs: 20,
    onError: (info) => codes.push(info.code),
  });
  await assert.rejects(session.start(consent), { code: "camera-silent" });
  assert.deepEqual(codes, ["camera-silent"]);
  answer(fakeStream(track));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(track.stopped, true);
});

test("leaving while the camera opens does not wait for Windows", async () => {
  /** @type {unknown[]} */
  const codes = [];
  const session = createFaceSession({
    getUserMedia: () => new Promise(() => undefined),
    createSdk: () => fakeSdk(),
    openLimitMs: 60_000,
    onError: (info) => codes.push(info.code),
  });
  const started = session.start(consent);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await session.stop();
  assert.deepEqual(await started, { ok: false, message: "stopped" });
  assert.deepEqual(codes, []);
  assert.equal(session.status(), "idle");
});

test("a missing camera, a busy one and one that Windows blocks have three different names", async () => {
  /** @param {string} name @param {string} status */
  async function read(name, status) {
    const page = /** @type {any} */ (globalThis);
    page.kindib = { cameraAccess: async () => ({ ok: true, status }) };
    try {
      const session = createFaceSession({
        getUserMedia: () => Promise.reject(Object.assign(new Error("no"), { name })),
        createSdk: () => fakeSdk(),
        wait: async () => undefined,
      });
      return await session.start(consent).then(
        () => "",
        (error) => error.code,
      );
    } finally {
      delete page.kindib;
    }
  }
  assert.equal(await read("NotFoundError", "granted"), "camera-missing");
  assert.equal(await read("NotReadableError", "granted"), "camera-busy");
  assert.equal(await read("NotReadableError", "denied"), "permission-denied");
  assert.equal(await read("NotFoundError", "denied"), "permission-denied");
});
