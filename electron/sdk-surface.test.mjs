import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  MetricType,
  ProcessingStatus,
  SmartSpectraErrorCode,
  SmartSpectraSDK,
  ValidationCode,
  decodeMetrics,
  faceMetrics,
} from "@smartspectra/node-sdk";
import { FACE_LANDMARKS_METRIC, TALKING_METRIC, classifySdkError } from "../src/stability-gate.mjs";
import { cueFromValidation } from "../src/quality-cues.mjs";
import {
  bindSessionInput,
  checkReadiness,
  describeSdk,
  listCameras,
  plainFace,
} from "./smartspectra-session.mjs";
import { processingReaction } from "./session-policy.mjs";

test("the installed SDK contract is the one this app requests", async () => {
  const pkg = JSON.parse(
    readFileSync(
      new URL("../node_modules/@smartspectra/node-sdk/package.json", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(SmartSpectraSDK.version, pkg.version);
  assert.equal(pkg.version, "3.5.0");
  assert.equal(typeof decodeMetrics, "function");
  assert.equal(typeof SmartSpectraSDK.prototype.useFile, "function");
  assert.equal(typeof SmartSpectraSDK.prototype.useCamera, "function");
  assert.equal(typeof SmartSpectraSDK.prototype.checkDeviceReadiness, "function");
  assert.ok(faceMetrics.includes(FACE_LANDMARKS_METRIC));
  assert.ok(faceMetrics.includes(TALKING_METRIC));
  assert.equal(MetricType.FACE_LANDMARKS, FACE_LANDMARKS_METRIC);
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
  assert.deepEqual(info.requested, [FACE_LANDMARKS_METRIC, TALKING_METRIC]);
  assert.equal(info.requested.includes(12), false);
  assert.equal(info.requested.includes(14), false);
  assert.deepEqual(info.cameras, []);
  assert.equal(info.cameraMessage, "not-enumerated");
  const describeSource = readFileSync(
    new URL("./smartspectra-session.mjs", import.meta.url),
    "utf8",
  );
  assert.equal(describeSource.includes("enableTelemetry: false"), true);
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
  const blob = JSON.stringify(info);
  assert.equal(blob.includes("confidence"), false);
  assert.equal(blob.includes("stable"), false);
});

test("a decoded frame keeps talking and does not copy other fields", () => {
  const frame = plainFace({
    face: { talking: [{ detected: false }, { detected: true }], landmarks: [{ x: 1, y: 2 }] },
    extra: { name: "ignored", value: 9 },
  });
  assert.deepEqual(frame, { talking: true });
  const quiet = plainFace({ face: { talking: [{ detected: false }] } });
  assert.deepEqual(quiet, { talking: false });
  assert.equal(plainFace(null), null);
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
  assert.equal(
    bindSessionInput(fileSdk, { CameraSelection: {} }, { kind: "file", path: "/tmp/face.mp4" }),
    "file",
  );
  assert.deepEqual(calls, [
    ["file", "/tmp/face.mp4", { interframeDelayMs: 33, maxDurationMs: 120_000 }],
  ]);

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
    {
      CameraSelection: { default: { kind: "default" }, byId: (id) => ({ kind: "byId", id }) },
      cameras: [],
    },
    { kind: "camera", cameraId: "" },
  );
  assert.equal(mode, "camera");
  assert.deepEqual(cameraCalls, ["default"]);
  assert.equal(cameraCalls.includes("file"), false);
  assert.throws(
    () => bindSessionInput({}, {}, { kind: "file", path: "/tmp/face.mp4" }),
    /useFile-missing/,
  );
});
