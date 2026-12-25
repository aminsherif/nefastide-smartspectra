// @ts-check
import assert from "node:assert/strict";
import test from "node:test";
import { PHONE_HELP, cameraInUse, cameraList, cameraNote, listChange } from "./camera-list.mjs";

const devices = [
  { kind: "audioinput", deviceId: "m", label: "Microphone" },
  { kind: "videoinput", deviceId: "a", label: "Integrated Camera" },
  { kind: "videoinput", deviceId: "b", label: "" },
];

test("only cameras are listed, and one without a name still has something to call it", () => {
  assert.deepEqual(cameraList(devices), [{ id: "a", name: "Integrated Camera" }, { id: "b", name: "Camera 2" }]);
});

test("a camera that comes or goes is said once, and the first list is not news", () => {
  const all = cameraList(devices);
  assert.equal(listChange(null, all), "");
  assert.equal(listChange(all, all), "");
  assert.equal(listChange([all[0]], all), "New in the list: Camera 2.");
  assert.equal(listChange(all, [all[0]]), "No longer connected: Camera 2.");
});

test("a chosen camera that is gone is named as the reason, before and after Start", () => {
  const cameras = cameraList(devices);
  assert.equal(cameraNote({ cameras, chosen: "a" }), "");
  assert.equal(cameraNote({ cameras, chosen: "" }), "");
  assert.match(cameraNote({ cameras, chosen: "phone" }), /not connected.*default one.*unlock/);
  assert.match(cameraNote({ cameras: [], chosen: "" }), /No camera was found/);
  assert.match(cameraNote({ cameras: null, chosen: "", failed: true }), /could not be listed/);
  assert.equal(cameraInUse({ name: "Integrated Camera", usedDefault: false }), "Camera: Integrated Camera");
  assert.match(cameraInUse({ name: "Integrated Camera", usedDefault: true }), /you chose is not connected.*Integrated Camera/);
  assert.match(PHONE_HELP, /Use as a connected camera/);
});
