// @ts-check
import assert from "node:assert/strict";
import test from "node:test";
import { PICTURE_WORDS, pictureFault, pictureLight, pictureSharpness, pictureWords } from "./picture.mjs";

/** @param {number} width @param {number} height @param {(x: number, y: number) => number} shade from 0 to 255 */
function picture(width, height, shade) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) rgba.fill(shade(x / width, y / height), (y * width + x) * 4, (y * width + x) * 4 + 3);
  }
  return rgba;
}

const person = (/** @type {number} */ face, /** @type {number} */ room) => (/** @type {number} */ x, /** @type {number} */ y) =>
  Math.hypot((x - 0.5) * 1.3, y - 0.5) < 0.3 || (y > 0.75 && x > 0.2 && x < 0.8) ? face + 20 * Math.sin(x * 40) : room + 10 * Math.sin(y * 9);

test("a bright window behind a person is told apart from a dark room and a closed shutter", () => {
  const fault = (/** @type {number} */ face, /** @type {number} */ room) => pictureFault(pictureLight(picture(32, 24, person(face, room)), 32));
  assert.equal(fault(40, 230), "backlit");
  assert.equal(fault(30, 30), "dim");
  assert.equal(fault(120, 100), "");
  // A white wall behind dark skin in good light is not a window.
  assert.equal(fault(100, 200), "");
  assert.equal(fault(170, 60), "");
  assert.equal(pictureFault(pictureLight(picture(32, 24, () => 4), 32)), "covered");
  assert.equal(pictureFault(null), "");
});

test("a smeared picture is called blurry, and noise, a sharp one and an empty wall are not", () => {
  const width = 160;
  // Bars whose edges are `wide` pixels wide.
  const bars = (/** @type {number} */ wide, /** @type {number} */ noise = 0) => {
    let seed = 1;
    const roll = () => (((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1) * noise;
    return picture(width, 60, (x) => {
      const at = Math.round(x * width) % 40;
      return 80 + 90 * Math.min(1, Math.max(0, Math.min(at, 20 + wide - at) / wide)) + roll();
    });
  };
  const light = (/** @type {Uint8ClampedArray} */ rgba) => ({ mean: 120, spread: 40, sharp: pictureSharpness(rgba, width) });
  assert.equal(pictureFault(light(bars(1))), "");
  assert.equal(pictureFault(light(bars(3, 3))), "");
  assert.equal(pictureFault(light(bars(9, 3))), "blurry");
  assert.equal(pictureSharpness(picture(width, 60, () => 120), width), null);
});

test("each cause has one next step, and a phone is not told to open a shutter", () => {
  for (const words of Object.values(PICTURE_WORDS)) assert.match(words, /slide|Turn|Wipe/);
  assert.match(pictureWords({ mean: 3, spread: 1 }), /shutter/);
  assert.doesNotMatch(pictureWords({ mean: 3, spread: 1 }, true), /shutter/);
});
