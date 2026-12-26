// @ts-check
import assert from "node:assert/strict";
import test from "node:test";
import { DIM_MEAN, PICTURE_WORDS, pictureFault, pictureLight, pictureSharpness, pictureWords } from "./picture.mjs";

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

/** The same picture with black bars around it, as an upright phone gives. @param {(x: number, y: number) => number} shade */
const upright = (shade, share = 0.52) => (/** @type {number} */ x, /** @type {number} */ y) => {
  const at = (x - (1 - share) / 2) / share;
  return at < 0 || at >= 1 ? 1 : shade(at, y);
};
const see = (/** @type {(x: number, y: number) => number} */ shade) => pictureLight(picture(32, 24, shade), 32);

test("black bars beside the picture do not make the room dim, and ask for the phone to be turned", () => {
  const room = person(125, 70);
  const plain = see(room);
  const barred = see(upright(room));
  assert.ok(plain && barred);
  assert.equal(plain.bars, undefined);
  assert.equal(barred.bars, "sides");
  // With the bars counted, this good light would be under the mark.
  const all = pictureLight(picture(32, 24, upright(room)));
  assert.ok(all && all.mean < DIM_MEAN && barred.mean > 75, `${all?.mean} ${barred.mean}`);
  assert.equal(pictureFault(barred), "");
  assert.equal(pictureWords(barred), "Turn your phone sideways, so the picture fills the box.");
  assert.equal(DIM_MEAN, 50);
});

test("bars above and below are left out too, and a phone that lies sideways is not turned", () => {
  const room = person(125, 70);
  const wide = see((x, y) => (y < 0.125 || y >= 0.875 ? 0 : room(x, (y - 0.125) / 0.75)));
  assert.equal(wide?.bars, "ends");
  assert.ok(wide && wide.mean > 75);
  assert.equal(pictureWords(wide), "");
});

test("bars hide neither a covered lens, nor a dark room, nor a window", () => {
  assert.equal(pictureFault(see(upright(() => 4))), "covered");
  assert.equal(pictureFault(see(upright((x) => 9 + 4 * Math.sin(x * 30)))), "covered");
  assert.equal(pictureFault(see(upright(() => 60))), "covered", "one flat colour between the bars");
  assert.equal(pictureFault(see(upright(person(38, 30)))), "dim");
  assert.match(pictureWords(see(upright(person(38, 30)))), /sideways.*Turn on a lamp/);
  assert.equal(pictureFault(see(upright(person(40, 230)))), "backlit");
});

test("a lit face in a dark room has no bars", () => {
  const light = see((x, y) => (Math.hypot((x - 0.5) * 1.3, y - 0.5) < 0.25 ? 130 : 3));
  assert.equal(light?.bars, undefined);
  assert.equal(pictureFault(light), "dim");
});
