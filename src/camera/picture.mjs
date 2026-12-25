// @ts-check
/**
 * What a tiny copy of the camera picture says about the light and the lens.
 * It is used only to choose the words for a face that was not found. The copy
 * is thrown away, and no reading or pass mark depends on it.
 */

/** A shutter or lens cap gives a nearly black, nearly flat picture. */
const BLACK_MEAN = 16;
const FLAT_SPREAD = 5;

/** Below this average brightness the room is probably too dim. */
export const DIM_MEAN = 50;

/** A window behind a person: bright around the edge, and much darker in the middle. */
const BRIGHT_EDGE = 140;
const DARK_MIDDLE = 95;
const EDGE_OVER_MIDDLE = 70;

/** How far apart the wider of the two steps is, in pixels of the camera picture. */
const WIDE_STEP = 8;
/** Below this, edges are spread over about 6 pixels or more. A picture in focus has two or three times as much. */
const BLURRY = 0.03;
/** An empty wall has no edges to look at. */
const FEW_EDGES = 12;

/** @typedef {{ mean: number, spread: number, middle?: number, edge?: number, sharp?: number | null }} PictureLight */
/** @typedef {"" | "covered" | "backlit" | "dim" | "blurry"} PictureFault */

/** @param {ArrayLike<number>} rgba @param {number} index */
function luma(rgba, index) {
  const at = index * 4;
  return 0.2126 * rgba[at] + 0.7152 * rgba[at + 1] + 0.0722 * rgba[at + 2];
}

/**
 * Average brightness and spread of RGBA pixels, both from 0 to 255. With the
 * size of the copy, also the brightness of the middle and of the edge.
 * @param {ArrayLike<number> | null | undefined} rgba
 * @param {number} [width]
 * @returns {PictureLight | null}
 */
export function pictureLight(rgba, width) {
  const count = rgba ? Math.floor(rgba.length / 4) : 0;
  if (!rgba || count === 0) return null;
  const height = width ? Math.floor(count / width) : 0;
  let sum = 0;
  let squares = 0;
  const inside = { sum: 0, count: 0 };
  const outside = { sum: 0, count: 0 };
  for (let index = 0; index < count; index += 1) {
    const value = luma(rgba, index);
    sum += value;
    squares += value * value;
    if (!width || height < 4) continue;
    const x = (index % width) / width;
    const y = Math.floor(index / width) / height;
    // The shoulders are at the bottom, so the edge is the top and the two sides.
    const place = x < 0.2 || x >= 0.8 || y < 0.15 ? outside : x >= 0.35 && x < 0.65 && y >= 0.25 && y < 0.8 ? inside : null;
    if (!place) continue;
    place.sum += value;
    place.count += 1;
  }
  const mean = sum / count;
  const light = { mean, spread: Math.sqrt(Math.max(0, squares / count - mean * mean)) };
  if (inside.count === 0 || outside.count === 0) return light;
  return { ...light, middle: inside.sum / inside.count, edge: outside.sum / outside.count };
}

/**
 * How sudden the edges are, from pixels at the size the camera gave. About 0.125 when they are
 * one pixel wide, and falling with every pixel they are smeared over. Null when there are too few.
 * @param {ArrayLike<number>} rgba @param {number} width
 */
export function pictureSharpness(rgba, width) {
  const height = Math.floor(rgba.length / 4 / width);
  let near = 0;
  let far = 0;
  let count = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x + WIDE_STEP < width; x += 1) {
      const here = luma(rgba, y * width + x);
      near += (luma(rgba, y * width + x + 1) - here) ** 2;
      far += (luma(rgba, y * width + x + WIDE_STEP) - here) ** 2;
      count += 1;
    }
  }
  return count === 0 || far / count < FEW_EDGES ? null : near / far;
}

/**
 * A closed shutter or lens cap: nearly black, or one flat colour.
 * @param {{ mean: number, spread: number }} light
 */
export function lensCovered(light) {
  return light.mean < BLACK_MEAN ? light.spread < 12 : light.spread < FLAT_SPREAD;
}

/**
 * The likely reason why no face is found, most certain first.
 * @param {PictureLight | null | undefined} light
 * @returns {PictureFault}
 */
export function pictureFault(light) {
  if (!light) return "";
  if (lensCovered(light)) return "covered";
  const { middle, edge, sharp } = light;
  if (middle != null && edge != null && edge > BRIGHT_EDGE && middle < DARK_MIDDLE && edge - middle > EDGE_OVER_MIDDLE) return "backlit";
  if (light.mean < DIM_MEAN) return "dim";
  return sharp != null && sharp < BLURRY ? "blurry" : "";
}

/** The likely cause and one next step. @type {Record<Exclude<PictureFault, "">, string>} */
export const PICTURE_WORDS = Object.freeze({
  covered: "The picture is black, so slide the camera's privacy shutter open.",
  backlit: "There is a bright window or lamp behind you, so your face is dark. Turn around, so that the light is in front of you.",
  dim: "The picture is dark. Turn on a lamp in front of your face.",
  blurry: "The picture is blurry. Wipe the camera lens with a soft cloth.",
});

/** A phone has no privacy shutter. @param {PictureLight | null | undefined} light @param {boolean} [phone] */
export function pictureWords(light, phone = false) {
  const fault = pictureFault(light);
  if (!fault) return "";
  return phone && fault === "covered" ? "The picture is black. Unlock the phone, and check that its camera is still on." : PICTURE_WORDS[fault];
}
