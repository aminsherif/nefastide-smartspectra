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
import { cueFromValidation } from "../src/quality-cues.mjs";
import { FACE_LANDMARKS_METRIC, TALKING_METRIC, classifySdkError } from "../src/stability-gate.mjs";
import { processingReaction } from "./session-policy.mjs";

test("the installed SDK contract matches the two face metrics", () => {
  const pkg = JSON.parse(
    readFileSync(
      new URL("../node_modules/@smartspectra/node-sdk/package.json", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(SmartSpectraSDK.version, pkg.version);
  assert.equal(pkg.version, "3.5.0");
  assert.equal(typeof decodeMetrics, "function");
  assert.equal(typeof SmartSpectraSDK.prototype.useCamera, "function");
  assert.ok(faceMetrics.includes(FACE_LANDMARKS_METRIC));
  assert.ok(faceMetrics.includes(TALKING_METRIC));
  assert.equal(MetricType.FACE_LANDMARKS, FACE_LANDMARKS_METRIC);
  assert.equal(MetricType.TALKING, TALKING_METRIC);
  assert.equal(SmartSpectraErrorCode.kSustainedLowFrameRate, 14);
  assert.equal(ValidationCode.kFaceTooFar, 14);
  assert.equal(cueFromValidation(ValidationCode.kFaceTooFar, ""), "moveCloser");
  assert.equal(classifySdkError(SmartSpectraErrorCode.kSustainedLowFrameRate, ""), "session-ended");
  assert.notEqual(
    cueFromValidation(ValidationCode.kFaceTooFar, ""),
    classifySdkError(SmartSpectraErrorCode.kSustainedLowFrameRate, ""),
  );
  assert.equal(ProcessingStatus.kRunning, 3);
  assert.equal(processingReaction(ProcessingStatus.kError), "session-error");
});
