/** Match the canvas to the camera picture, so another camera mode is not stretched. */
export function fitCanvas(canvas: HTMLCanvasElement, video: HTMLVideoElement) {
  if (!(video.videoWidth > 0) || !(video.videoHeight > 0)) return;
  if (canvas.width === video.videoWidth && canvas.height === video.videoHeight) return;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
}
