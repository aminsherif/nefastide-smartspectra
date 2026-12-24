// @ts-check
/**
 * The lines Three Cups draws on the camera picture, from the points SmartSpectra
 * sent. They are the same points the brow and head rules read, so a line that
 * sits beside the brow shows that the reading is wrong too.
 */

/** Brow points used by the rules: the middle and the inner end of each brow. */
const BROWS = [
  [105, 55],
  [285, 334],
];
/** Forehead, nose, chin. A shake or a nod is the nose moving between the other two. */
const HEAD = [[10, 1, 152]];

/** A reading older than this no longer fits the picture. */
export const SEEN_MS = 300;

/**
 * @param {unknown} points in camera pixels
 * @param {"brows" | "head"} reads
 * @param {{ width: number, height: number }} frame the camera size the points belong to
 * @param {{ width: number, height: number }} canvas a mirrored picture of the whole frame
 * @returns {{ x: number, y: number }[][]} one list of points for each line, or nothing when a point is missing
 */
export function seenLines(points, reads, frame, canvas) {
  if (!Array.isArray(points) || !(frame.width > 0) || !(frame.height > 0)) return [];
  const lines = (reads === "head" ? [...BROWS, ...HEAD] : BROWS).map((line) =>
    line.map((index) => {
      const point = points[index];
      return {
        x: canvas.width - (Number(point?.x ?? NaN) * canvas.width) / frame.width,
        y: (Number(point?.y ?? NaN) * canvas.height) / frame.height,
      };
    }),
  );
  return lines.flat().every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)) ? lines : [];
}
