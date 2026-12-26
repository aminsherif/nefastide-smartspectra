// @ts-check
/**
 * Face measurements shared by the camera test and the face engine.
 * One copy of the brow ratios. Landmark indexes follow the mesh order used
 * by the camera test. They fit photos and clips of real people run through the
 * face model outside the SDK (FACE_MODEL_CHECK.md). They still need a check on a
 * real face through SmartSpectra.
 *
 * Brows up: distance from brow (105, 334) to upper eyelid (159, 386),
 * divided by eye width (33–133 and 362–263), then averaged.
 * Inner brows: distance 55–285 divided by outer eye distance 33–263.
 */

/**
 * Every point number Kindib reads. They follow the usual face-mesh order and
 * must be checked on a real face (`src/camera/point-check.mjs` looks at that).
 */
export const USED_LANDMARKS = Object.freeze([
  1, 10, 33, 55, 105, 133, 152, 159, 234, 263, 285, 334, 362, 386, 454,
]);

/**
 * @param {unknown} points
 * @param {number} index
 * @returns {{ x: number, y: number } | null}
 */
function pointAt(points, index) {
  if (!Array.isArray(points) || index < 0 || index >= points.length) return null;
  const point = points[index];
  if (!point || typeof point !== "object") return null;
  const x = /** @type {{ x?: unknown }} */ (point).x;
  const y = /** @type {{ y?: unknown }} */ (point).y;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return { x, y };
}

/**
 * @param {{ x: number, y: number }} a
 * @param {{ x: number, y: number }} b
 */
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Signed distance of `point` from the eye-corner line, positive toward the brow.
 * @param {{ x: number, y: number }} outer
 * @param {{ x: number, y: number }} inner
 * @param {{ x: number, y: number }} point
 * @param {{ x: number, y: number }} brow
 * @param {number} eyeWidth
 * @returns {number | null}
 */
function openingRatio(outer, inner, point, brow, eyeWidth) {
  const dx = inner.x - outer.x;
  const dy = inner.y - outer.y;
  const browCross = dx * (brow.y - outer.y) - dy * (brow.x - outer.x);
  if (!(eyeWidth > 0) || browCross === 0) return null;
  const pointCross = dx * (point.y - outer.y) - dy * (point.x - outer.x);
  const signed = (pointCross / eyeWidth) * Math.sign(browCross);
  return signed / eyeWidth;
}

/**
 * @param {{ x: number, y: number }} origin
 * @param {{ x: number, y: number }} end
 * @param {{ x: number, y: number }} point
 * @returns {number | null}
 */
function axisPosition(origin, end, point) {
  const dx = end.x - origin.x;
  const dy = end.y - origin.y;
  const len2 = dx * dx + dy * dy;
  if (!(len2 > 0)) return null;
  return ((point.x - origin.x) * dx + (point.y - origin.y) * dy) / len2;
}

/**
 * @typedef {{ raiseRatio: number, lowerRatio: number, openingRatio: number }} BrowRatios
 */

/**
 * @param {{ x: number, y: number }} leftOuter
 * @param {{ x: number, y: number }} leftInner
 * @param {{ x: number, y: number }} leftBrow
 * @param {{ x: number, y: number }} leftLid
 * @param {{ x: number, y: number }} rightOuter
 * @param {{ x: number, y: number }} rightInner
 * @param {{ x: number, y: number }} rightBrow
 * @param {{ x: number, y: number }} rightLid
 * @param {{ x: number, y: number }} innerLeft
 * @param {{ x: number, y: number }} innerRight
 * @returns {BrowRatios | null}
 */
function browRatios(
  leftOuter,
  leftInner,
  leftBrow,
  leftLid,
  rightOuter,
  rightInner,
  rightBrow,
  rightLid,
  innerLeft,
  innerRight,
) {
  const leftEye = distance(leftOuter, leftInner);
  const rightEye = distance(rightOuter, rightInner);
  const outerEye = distance(leftOuter, rightInner);
  if (!(leftEye > 0) || !(rightEye > 0) || !(outerEye > 0)) return null;
  const leftOpen = openingRatio(leftOuter, leftInner, leftLid, leftBrow, leftEye);
  const rightOpen = openingRatio(rightOuter, rightInner, rightLid, rightBrow, rightEye);
  if (leftOpen == null || rightOpen == null) return null;
  const leftRaise = distance(leftBrow, leftLid) / leftEye;
  const rightRaise = distance(rightBrow, rightLid) / rightEye;
  return {
    raiseRatio: (leftRaise + rightRaise) / 2,
    lowerRatio: distance(innerLeft, innerRight) / outerEye,
    openingRatio: (leftOpen + rightOpen) / 2,
  };
}

/**
 * @param {unknown} points
 */
function readBrows(points) {
  const leftOuter = pointAt(points, 33);
  const leftInner = pointAt(points, 133);
  const leftBrow = pointAt(points, 105);
  const leftLid = pointAt(points, 159);
  const rightOuter = pointAt(points, 362);
  const rightInner = pointAt(points, 263);
  const rightBrow = pointAt(points, 334);
  const rightLid = pointAt(points, 386);
  const innerLeft = pointAt(points, 55);
  const innerRight = pointAt(points, 285);
  if (
    !leftOuter ||
    !leftInner ||
    !leftBrow ||
    !leftLid ||
    !rightOuter ||
    !rightInner ||
    !rightBrow ||
    !rightLid ||
    !innerLeft ||
    !innerRight
  ) {
    return null;
  }
  return browRatios(
    leftOuter,
    leftInner,
    leftBrow,
    leftLid,
    rightOuter,
    rightInner,
    rightBrow,
    rightLid,
    innerLeft,
    innerRight,
  );
}

/**
 * Brow raise is the brow-to-upper-eyelid distance divided by eye width.
 * Brow lowering uses the inner-brow distance divided by the outer-eye distance.
 * Returns null when any of those points is missing.
 * @param {unknown} points
 * @returns {{ raiseRatio: number, lowerRatio: number } | null}
 */
export function measureBrows(points) {
  const ratios = readBrows(points);
  if (!ratios) return null;
  return { raiseRatio: ratios.raiseRatio, lowerRatio: ratios.lowerRatio };
}

/**
 * The brow height is measured from the upper eyelid. A lid that sinks, because
 * the eyes close or look down, moves away from the brow and looks like a raise.
 * The part that the lid sank below the neutral opening is taken off again.
 * Eyes that open wider change nothing.
 * @param {number} raiseRatio
 * @param {number} openingRatio
 * @param {number} neutralOpening
 */
export function raiseWithoutLid(raiseRatio, openingRatio, neutralOpening) {
  return raiseRatio - Math.max(0, neutralOpening - openingRatio);
}

/** The nose is this much of its way from the forehead under the eyes, on MediaPipe's average face. */
const JAW_PART = 0.4;

/**
 * How far the nose is under the outer eye corners, along the line from forehead
 * to chin, with the part taken off that comes from the length of that line. It
 * grows in a nod by as much as `nodPos`, and an opening mouth leaves it alone.
 * @param {unknown} points
 * @param {{ x: number, y: number }} forehead
 * @param {{ x: number, y: number }} chin
 * @param {number} nodPos
 */
function noseUnderEyes(points, forehead, chin, nodPos) {
  const left = pointAt(points, 33);
  const right = pointAt(points, 263);
  if (!left || !right) return null;
  const eyes = axisPosition(forehead, chin, { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 });
  return eyes == null ? null : nodPos - eyes - nodPos * JAW_PART;
}

/**
 * Full pose used by the face engine. Null when a needed point is missing
 * or a face axis has no length. Scale, position, and roll cancel out.
 * @param {unknown} points
 * @returns {{
 *   raiseRatio: number,
 *   lowerRatio: number,
 *   openingRatio: number,
 *   shakePos: number,
 *   nodPos: number,
 *   eyeDrop: number | null,
 * } | null}
 */
export function measurePose(points) {
  const ratios = readBrows(points);
  const nose = pointAt(points, 1);
  const forehead = pointAt(points, 10);
  const chin = pointAt(points, 152);
  const cheekLeft = pointAt(points, 234);
  const cheekRight = pointAt(points, 454);
  if (!ratios || !nose || !forehead || !chin || !cheekLeft || !cheekRight) return null;
  const shakePos = axisPosition(cheekLeft, cheekRight, nose);
  const nodPos = axisPosition(forehead, chin, nose);
  if (shakePos == null || nodPos == null) return null;
  if (!Number.isFinite(ratios.openingRatio)) return null;
  return {
    raiseRatio: ratios.raiseRatio,
    lowerRatio: ratios.lowerRatio,
    openingRatio: ratios.openingRatio,
    shakePos,
    nodPos,
    eyeDrop: noseUnderEyes(points, forehead, chin, nodPos),
  };
}
