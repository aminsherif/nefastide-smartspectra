/** Match the canvas to the camera picture, so another camera mode is not stretched. */
export function fitCanvas(canvas: HTMLCanvasElement, video: HTMLVideoElement) {
  if (!(video.videoWidth > 0) || !(video.videoHeight > 0)) return;
  if (canvas.width === video.videoWidth && canvas.height === video.videoHeight) return;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
}

/**
 * The time between two drawings of the camera picture, about 20 a second. The picture is only for the person.
 * SmartSpectra gets its own from the camera, and needs the processor more.
 */
export const PREVIEW_GAP_MS = 45;
