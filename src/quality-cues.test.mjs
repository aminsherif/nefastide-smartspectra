import assert from "node:assert/strict";
import test from "node:test";
import { cueFromValidation, cueLabel } from "./quality-cues.mjs";

test("validation cues use plain words and code 14 is not Error 14", () => {
  assert.equal(cueFromValidation(14, ""), "moveCloser");
  assert.equal(cueLabel("moveCloser"), "Move closer.");
  assert.equal(cueLabel("brighterLight"), "Use brighter light.");
  assert.equal(cueLabel("onePerson"), "Only one person in view.");
  assert.equal(cueLabel("faceCamera"), "Face the camera.");
  assert.equal(cueLabel("ready"), "Ready.");
  assert.equal(cueLabel(cueFromValidation(0, "")), "Ready.");
  assert.equal(cueFromValidation(null, ""), null);
  assert.equal(cueLabel(null), "");
  assert.equal(/error 14/i.test(cueLabel("moveCloser")), false);
  assert.equal(/error 14/i.test(cueLabel(cueFromValidation(14, "face far"))), false);
});
