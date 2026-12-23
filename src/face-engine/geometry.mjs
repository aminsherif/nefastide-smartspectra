// @ts-check
/**
 * Face measurements shared by the camera test and the face engine.
 * One copy of the brow ratios. Landmark indexes follow the mesh order used
 * by the camera test. They still need a check on a real face.
 *
 * Brows up: distance from brow (105, 334) to upper eyelid (159, 386),
 * divided by eye width (33–133 and 362–263), then averaged.
 * Inner brows: distance 55–285 divided by outer eye distance 33–263.
 */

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
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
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
 * Eyelid opening and the outer-eye distance used by SquintLens.
 * Landmark numbers follow the same mesh order as the camera test.
 * They are not yet checked on a real face.
 *
 * Opening: distance between the upper and lower eyelid points, divided by
 * eye width, then averaged.
 * Left lids 159–145 over width 33–133. Right lids 386–374 over width 362–263.
 * Outer eye distance is 33–263.
 * @param {unknown} points
 * @returns {{ openingRatio: number, outerEye: number, leftRatio: number, rightRatio: number } | null}
 */
export function measureEyeOpen(points) {
  const leftOuter = pointAt(points, 33);
  const leftInner = pointAt(points, 133);
  const leftUpper = pointAt(points, 159);
  const leftLower = pointAt(points, 145);
  const rightOuter = pointAt(points, 362);
  const rightInner = pointAt(points, 263);
  const rightUpper = pointAt(points, 386);
  const rightLower = pointAt(points, 374);
  if (
    !leftOuter ||
    !leftInner ||
    !leftUpper ||
    !leftLower ||
    !rightOuter ||
    !rightInner ||
    !rightUpper ||
    !rightLower
  ) {
    return null;
  }
  const leftWidth = distance(leftOuter, leftInner);
  const rightWidth = distance(rightOuter, rightInner);
  const outerEye = distance(leftOuter, rightInner);
  if (!(leftWidth > 0) || !(rightWidth > 0) || !(outerEye > 0)) return null;
  const leftRatio = distance(leftUpper, leftLower) / leftWidth;
  const rightRatio = distance(rightUpper, rightLower) / rightWidth;
  if (!Number.isFinite(leftRatio) || !Number.isFinite(rightRatio)) return null;
  return {
    openingRatio: (leftRatio + rightRatio) / 2,
    outerEye,
    leftRatio,
    rightRatio,
  };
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
 * Full pose used by the face engine. Null when a needed point is missing
 * or a face axis has no length. Scale, position, and roll cancel out.
 * @param {unknown} points
 * @returns {{
 *   raiseRatio: number,
 *   lowerRatio: number,
 *   openingRatio: number,
 *   shakePos: number,
 *   nodPos: number,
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
  };
}
