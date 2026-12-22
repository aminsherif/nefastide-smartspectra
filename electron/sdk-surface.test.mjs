import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  MetricType,
  ProcessingStatus,
  SmartSpectraErrorCode,
  SmartSpectraSDK,
  ValidationCode,
  breathingMetrics,
  cardioMetrics,
  decodeMetrics,
} from "@smartspectra/node-sdk";
import { TALKING_METRIC, classifySdkError } from "../src/stability-gate.mjs";
import { cueFromValidation } from "../src/i18n.mjs";
import { bindSessionInput, checkReadiness, describeSdk, listCameras } from "./smartspectra-session.mjs";
import { processingReaction } from "./session-policy.mjs";

test("the installed SDK contract is the one this app requests", async () => {
  const pkg = JSON.parse(
    readFileSync(new URL("../node_modules/@smartspectra/node-sdk/package.json", import.meta.url), "utf8"),
  );
  assert.equal(SmartSpectraSDK.version, pkg.version);
  assert.equal(pkg.version, "3.5.0");
  assert.equal(typeof decodeMetrics, "function");
  assert.equal(typeof SmartSpectraSDK.prototype.useFile, "function");
  assert.equal(typeof SmartSpectraSDK.prototype.useCamera, "function");
  assert.equal(typeof SmartSpectraSDK.prototype.checkDeviceReadiness, "function");
  assert.deepEqual(breathingMetrics, [0, 1, 2]);
  assert.ok(cardioMetrics.includes(15));
  assert.ok(cardioMetrics.includes(16));
  assert.ok(cardioMetrics.includes(17));
  assert.equal(MetricType.PULSE_RATE, 15);
  assert.equal(MetricType.ARTERIAL_PRESSURE_TRACE, 16);
  assert.equal(MetricType.HRV, 17);
  assert.equal(MetricType.TALKING, TALKING_METRIC);
  assert.equal(SmartSpectraErrorCode.kSustainedLowFrameRate, 14);
  assert.equal(SmartSpectraErrorCode.kNetworkError, 5);
  assert.equal(ValidationCode.kFaceTooFar, 14);
  assert.equal(cueFromValidation(ValidationCode.kFaceTooFar, ""), "moveCloser");
  assert.equal(cueFromValidation(ValidationCode.kNoFaceFound, ""), "faceCamera");
  assert.equal(cueFromValidation(ValidationCode.kTooDark, ""), "brighterLight");
  assert.equal(classifySdkError(SmartSpectraErrorCode.kSustainedLowFrameRate, ""), "session-ended");
  assert.equal(ProcessingStatus.kError, 5);
  assert.equal(ProcessingStatus.kRunning, 3);
  assert.equal(ProcessingStatus.kError, SmartSpectraErrorCode.kNetworkError);
  assert.equal(processingReaction(ProcessingStatus.kError), "session-error");
  assert.equal(classifySdkError(SmartSpectraErrorCode.kNetworkError, ""), "reconnecting");
  assert.notEqual(
    cueFromValidation(ValidationCode.kFaceTooFar, ""),
    classifySdkError(SmartSpectraErrorCode.kSustainedLowFrameRate, ""),
  );

  const info = await describeSdk();
  assert.equal(info.ok, true);
  assert.equal(info.version, "3.5.0");
  assert.equal(info.decodeMetrics, true);
  assert.equal(info.useFile, true);
  assert.equal(info.useCamera, true);
  assert.equal(info.telemetryOff, true);
  assert.equal(info.dropped, 16);
  assert.deepEqual(info.requested, [0, 1, 2, 15, 17, 13]);
  assert.deepEqual(info.breathingOnly, [0, 1, 2]);
  assert.equal(info.requested.includes(16), false);
  assert.equal(info.fileInterframeMs, 33);
  assert.equal(info.fileMaxMs, 120_000);
  assert.deepEqual(info.cameras, []);
  assert.equal(info.cameraMessage, "not-enumerated");
  const describeSource = readFileSync(new URL("./smartspectra-session.mjs", import.meta.url), "utf8");
  const describeBody = describeSource.slice(
    describeSource.indexOf("export async function describeSdk"),
    describeSource.indexOf("export function checkReadiness"),
  );
  assert.equal(describeBody.includes("availableCameras"), false);
  const blockedReady = await checkReadiness({ apiKey: "not-a-session" });
  assert.equal(blockedReady.ok, false);
  assert.equal(blockedReady.message, "consent-required");
  assert.equal(blockedReady.verdict, "Inconclusive");
  const ageOnly = await checkReadiness({ apiKey: "not-a-session", adultConfirmed: true });
  assert.equal(ageOnly.message, "consent-required");
  const blockedCameras = await listCameras({});
  assert.deepEqual(blockedCameras, { ok: false, cameras: [], message: "consent-required" });
  assert.equal("pulse" in info, false);
  assert.equal("breathingRate" in info, false);
  assert.equal("hrv" in info, false);
  const blob = JSON.stringify(info);
  assert.equal(blob.includes("pulseRate"), false);
  assert.equal(blob.includes("confidence"), false);
  assert.equal(blob.includes("stable"), false);
});

test("file input calls useFile only, and camera input never calls useFile", () => {
  const calls = [];
  const fileSdk = {
    useFile(path, options) {
      calls.push(["file", path, options]);
    },
    useCamera() {
      calls.push(["camera"]);
    },
  };
  assert.equal(bindSessionInput(fileSdk, { CameraSelection: {} }, { kind: "file", path: "/tmp/face.mp4" }), "file");
  assert.deepEqual(calls, [["file", "/tmp/face.mp4", { interframeDelayMs: 33, maxDurationMs: 120_000 }]]);

  const cameraCalls = [];
  const cameraSdk = {
    useFile() {
      cameraCalls.push("file");
    },
    useCamera(selection) {
      cameraCalls.push(selection.kind);
    },
  };
  const mode = bindSessionInput(
    cameraSdk,
    { CameraSelection: { default: { kind: "default" }, byId: (id) => ({ kind: "byId", id }) }, cameras: [] },
    { kind: "camera", cameraId: "" },
  );
  assert.equal(mode, "camera");
  assert.deepEqual(cameraCalls, ["default"]);
  assert.equal(cameraCalls.includes("file"), false);
  assert.throws(() => bindSessionInput({}, {}, { kind: "file", path: "/tmp/face.mp4" }), /useFile-missing/);
});
