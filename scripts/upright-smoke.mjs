/**
 * Opens the app with a drawn phone picture that has black bars at both sides, as an upright phone gives.
 * The light in it is good, so nothing may blame the light. Nothing here is a real face or a real phone.
 *
 *   npx electron scripts/upright-smoke.mjs
 */
import assert from "node:assert/strict";
import { face } from "../src/camera/made-face.mjs";
import { openKindib, play, prepare } from "./smoke-tools.mjs";

const TURN = /Turn your phone sideways, so the picture fills the box/;
const madeFace = () => face({ scale: 13 });
const plan = { workMs: 15, points: /** @type {any} */ (() => null) };
prepare(plan, "device-count=1,fps=30");

const CAMERA = `(() => {
  window.upright = true;
  navigator.mediaDevices.getUserMedia = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 640; canvas.height = 480;
    const pen = canvas.getContext("2d");
    const stream = canvas.captureStream(0);
    const track = stream.getVideoTracks()[0];
    Object.defineProperty(track, "label", { value: "Test phone (Windows Virtual Camera)" });
    const timer = setInterval(() => {
      if (track.readyState === "ended") return clearInterval(timer);
      const wide = window.upright ? 270 : 640;
      pen.fillStyle = "#000"; pen.fillRect(0, 0, 640, 480);
      pen.fillStyle = "#544d46"; pen.fillRect(320 - wide / 2, 0, wide, 480);
      pen.fillStyle = "#94704f"; pen.beginPath(); pen.ellipse(320, 230, 75, 100, 0, 0, 7); pen.fill();
      pen.fillStyle = "#1c1512"; pen.fillRect(280, 200, 25, 8); pen.fillRect(335, 200, 25, 8); pen.fillRect(300 + (performance.now() / 20) % 40, 470, 8, 8);
      track.requestFrame();
    }, 33);
    return stream;
  };
})()`;

async function run() {
  const { js, text, press, click, reads, shoot } = await openKindib();
  await js(CAMERA);
  await press("c");
  await click("Start camera test");
  await reads(/Face size and place\s+Turn your phone sideways/, 20_000);
  assert.match(await text(), /Light\s+Bright enough now/);
  await reads(/No face was found\. Turn your phone sideways.*eye level/, 25_000);
  assert.doesNotMatch(await text(), /lamp|Dim now/);
  await shoot("upright-check");
  plan.points = madeFace;
  await js(`window.upright = false`);
  await reads(/Hold\. Kindib is measuring|Settle, then hold/, 15_000);
  console.log("ok - black bars ask for the phone to be turned, the light is not blamed, and the test then starts by itself");
  await click("Stop");
  await click("Home");
  await reads(/Judge mode/);

  await js(`window.upright = true`);
  await press("3");
  await click("Start");
  await reads(TURN, 20_000);
  assert.doesNotMatch(await text(), /seconds left/);
  await shoot("upright-cups");
  plan.points = () => null;
  await reads(/can't see your face\.[^]*Turn your phone sideways/, 12_000);
  await js(`window.upright = false`);
  await reads(/can't see your face\.[^]*whole face in view[^]*eye level/, 12_000);
  assert.doesNotMatch(await text(), /add light|lamp/);
  plan.points = madeFace;
  await reads(/seconds left/, 12_000);
  console.log("ok - Three Cups asks for the same, and in good light a missing face is not blamed on the light");
}

play("the upright phone smoke test", run, 120_000);
