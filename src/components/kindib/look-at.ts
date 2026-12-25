import { pictureLight, pictureSharpness, type PictureLight } from "@/camera/picture.mjs";

const TINY = { width: 32, height: 24 };
/** The middle of the picture at its own size, for the sharpness. */
const PART = { width: 160, height: 120 };

let tiny: CanvasRenderingContext2D | null = null;
let part: CanvasRenderingContext2D | null = null;

function drawing(size: { width: number; height: number }) {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  return canvas.getContext("2d", { willReadFrequently: true });
}

/** The light in the picture now, and with `edges` also how sharp it is. Null while there is no picture. Nothing is kept. */
export function lookAt(video: HTMLVideoElement | null, edges = true): PictureLight | null {
  if (!video || video.readyState < 2) return null;
  tiny ??= drawing(TINY);
  if (!tiny) return null;
  tiny.drawImage(video, 0, 0, TINY.width, TINY.height);
  const light = pictureLight(tiny.getImageData(0, 0, TINY.width, TINY.height).data, TINY.width);
  if (!light || !edges) return light;
  part ??= drawing(PART);
  if (!part || video.videoWidth < PART.width || video.videoHeight < PART.height) return light;
  part.drawImage(video, (video.videoWidth - PART.width) / 2, (video.videoHeight - PART.height) / 2, PART.width, PART.height, 0, 0, PART.width, PART.height);
  return { ...light, sharp: pictureSharpness(part.getImageData(0, 0, PART.width, PART.height).data, PART.width) };
}
