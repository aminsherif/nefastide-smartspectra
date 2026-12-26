/**
 * Cameras that come late, stall, leave, or show nobody, as a phone over Wi-Fi can.
 *
 *   npx electron scripts/camera-smoke.mjs
 *
 * The two cameras are drawn in the page, and SmartSpectra is the stand-in, so this shows
 * what Kindib does and says. It says nothing about a real phone or about Windows.
 */
import assert from "node:assert/strict";
import { followScreen, madeFace, openKindib, play, prepare, until, wait } from "./smoke-tools.mjs";

/** @type {import("./stand-in-sdk.mjs").Plan} */
const plan = { workMs: 25, points: madeFace };
prepare(plan, "device-count=1,fps=30");

/** Runs in the page. `cameras.phone` can be changed from outside while the app runs. */
const CAMERAS = `(() => {
  const media = navigator.mediaDevices;
  const cameras = (window.cameras = {
    builtIn: { label: "Integrated Camera", there: true, lateMs: 0, look: "room" },
    phone: { label: "Test phone (Windows Virtual Camera)", there: false, lateMs: 6000, look: "room" },
  });
  const change = () => media.dispatchEvent(new Event("devicechange"));
  window.connect = (id, there) => { cameras[id].there = there; if (!there) cameras[id].track?.dispatchEvent(new Event("ended")); change(); };
  media.enumerateDevices = async () => Object.entries(cameras).filter(([, camera]) => camera.there).map(([deviceId, { label }]) => ({ kind: "videoinput", deviceId, label, groupId: "" }));
  media.getUserMedia = async ({ video }) => {
    const id = video.deviceId?.exact ?? "builtIn";
    const camera = cameras[id];
    if (!camera?.there) throw new DOMException("gone", "OverconstrainedError");
    const canvas = document.createElement("canvas");
    canvas.width = 640; canvas.height = 480;
    const pen = canvas.getContext("2d");
    const stream = canvas.captureStream(0);
    const track = (camera.track = stream.getVideoTracks()[0]);
    Object.defineProperty(track, "label", { value: camera.label });
    const opened = performance.now();
    const timer = setInterval(() => {
      if (track.readyState === "ended") return clearInterval(timer);
      if (camera.stalled || performance.now() - opened < camera.lateMs) return;
      const window = camera.look === "window";
      pen.fillStyle = window ? "#f4f4f4" : "#8a7f74"; pen.fillRect(0, 0, 640, 480);
      pen.fillStyle = window ? "#2a2522" : "#b98c6b"; pen.beginPath(); pen.ellipse(320, 250, 150, 200, 0, 0, 7); pen.fill();
      pen.fillStyle = "#1c1512"; pen.fillRect(240, 200, 50, 12); pen.fillRect(350, 200, 50, 12); pen.fillRect((performance.now() / 20) % 640, 470, 8, 8);
      track.requestFrame();
    }, 33);
    return stream;
  };
  change();
})()`;

async function run() {
  const { js, text, press, click, reads, shoot } = await openKindib();
  const options = () => js(`[...document.querySelectorAll("select option")].map((item) => item.textContent)`);
  const choose = (/** @type {string} */ id) =>
    js(`(() => { const list = document.querySelector("select"); list.focus(); list.value = ${JSON.stringify(id)}; list.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await js(CAMERAS);
  followScreen(text);

  await press("3");
  await until("the first camera in the list", async () => (await options()).includes("Integrated Camera"));
  assert.equal((await options()).length, 2);
  await js(`connect("phone", true)`);
  await until("the phone in the list", async () => (await options()).length === 3);
  assert.match(await js(`[...document.querySelectorAll('[role="status"]')].map((item) => item.textContent).join(" ")`), /New in the list: Test phone/);
  await choose("phone");
  assert.deepEqual(JSON.parse(await js(`localStorage.getItem("kindib.prefs")`)).cameraId, "phone");
  assert.doesNotMatch(await js(`localStorage.getItem("kindib.prefs")`), /adult|consent/i);
  console.log("ok - a phone that is connected later shows up by itself, and the choice is kept without the agreement");

  // The first picture comes after 6 seconds, and SmartSpectra needs 12 more.
  plan.startMs = 12_000;
  await click("Start");
  await reads(/Camera: Test phone/, 25_000);
  await reads(/SmartSpectra is still getting ready\.[^]*Kindib goes on by itself/, 15_000);
  assert.equal(await js(`[...document.querySelectorAll("button")].some((item) => item.textContent === "Restart Camera")`), false);
  await shoot("camera-waiting");
  await reads(/Sign the line/, 30_000);
  console.log("ok - a late picture and a slow answer are waited for, and the ceremony starts by itself");

  await js(`cameras.phone.stalled = true`);
  await reads(/The camera picture stopped\.[^]*phone is unlocked/, 12_000);
  await js(`cameras.phone.stalled = false`);
  await reads(/Sign the line/, 12_000);
  console.log("ok - a picture that stalls is named, and the line comes back with it");

  // Nobody is found in front of a bright window.
  plan.points = () => null;
  await js(`cameras.phone.look = "window"`);
  await reads(/can't see your face\.[^]*bright window or lamp behind you/, 12_000);
  await shoot("camera-window");
  plan.points = madeFace;
  await js(`cameras.phone.look = "room"`);
  await reads(/Sign the line/, 12_000);
  console.log("ok - a bright window behind the person is given as the reason");

  await js(`connect("phone", false)`);
  await reads(/unplugged or busy/);
  assert.ok((await options()).includes("The camera you chose, not connected"));
  await reads(/camera you chose is not connected\. Kindib uses the default one/);
  plan.startMs = 300;
  await click("Restart Camera");
  await reads(/The camera you chose is not connected\. In use: Integrated Camera/, 25_000);
  await reads(/Sign the line/, 20_000);
  await shoot("camera-fallback");
  console.log("ok - a phone that left is named, and the laptop's camera takes over in words");

  await js(`connect("phone", true)`);
  await click("Change camera");
  await until("the focus on the list", () => js(`document.activeElement?.tagName === "SELECT"`));
  console.log("ok - Change camera turns the camera off and lands on the list");

  // SmartSpectra never answers, and its own watch ends the start after 30 seconds. A later try works in the same window.
  plan.silent = true;
  await choose("");
  await click("Start");
  await reads(/SmartSpectra did not answer\.[^]*Check the internet connection/, 60_000);
  plan.silent = false;
  await click("Restart Camera");
  await reads(/Sign the line/, 30_000);
  console.log("ok - SmartSpectra that never answers is named when it gives up, and trying again works");

  // Camera test has the same list.
  await click("Home");
  await reads(/Judge mode/);
  await press("c");
  await until("the list on Camera test", async () => (await options()).length === 3);
  await js(`cameras.builtIn.lateMs = 1e9`);
  await click("Start camera test");
  await reads(/Camera: Integrated Camera/, 40_000);
  await reads(/sends no picture, so unplug it/, 45_000);
  await wait(300);
  await shoot("camera-no-picture");
  console.log("ok - Camera test names a camera that sends no picture");
}

play("the camera smoke test", run, 290_000);
