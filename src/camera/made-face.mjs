// @ts-check
/** A made-up face for the tests and the stand-in run. The app never loads this. */
import { EXPECTED_POINTS } from "./point-check.mjs";

/** MediaPipe's own average face, for the points Kindib reads. x goes right in the picture, y goes up, z toward the camera. */
const MESH = /** @type {Record<number, [number, number, number]>} */ ({
  1: [0, -1.13, 7.48],
  10: [0, 8.26, 4.48],
  33: [-4.45, 2.66, 3.17],
  55: [-1.22, 4.14, 5.11],
  105: [-3.99, 5.11, 4.47],
  133: [-1.86, 2.59, 3.76],
  152: [0, -9.4, 4.26],
  159: [-3.18, 2.96, 3.88],
  234: [-7.66, 0.67, -2.44],
  263: [4.45, 2.66, 3.17],
  285: [1.22, 4.14, 5.11],
  334: [3.99, 5.11, 4.47],
  362: [1.86, 2.59, 3.76],
  386: [3.18, 2.96, 3.88],
  454: [7.66, 0.67, -2.44],
});

/**
 * That face in the picture. The points Kindib does not read sit in the middle.
 * @param {{ yaw?: number, pitch?: number, roll?: number, lift?: number, frown?: number, squint?: number, scale?: number, jaw?: number, near?: number }} [pose] angles in degrees. `jaw` opens the mouth. `near` is the camera distance in centimeters, for a real lens
 */
export function face({ yaw = 0, pitch = 0, roll = 0, lift = 0, frown = 0, squint = 0, scale = 13, jaw = 0, near = 0 } = {}) {
  const rad = Math.PI / 180;
  const points = Array.from({ length: EXPECTED_POINTS }, () => ({ x: 320, y: 240 }));
  for (const [key, [x0, y0, z0]] of Object.entries(MESH)) {
    const index = Number(key);
    const brow = [55, 105, 285, 334].includes(index);
    const x1 = x0 - (brow ? Math.sign(x0) * frown * 0.4 : 0);
    const y1 = y0 + (brow ? lift - frown : index === 159 || index === 386 ? -squint : index === 152 ? -jaw : 0);
    const x2 = x1 * Math.cos(yaw * rad) + z0 * Math.sin(yaw * rad);
    const z2 = z0 * Math.cos(yaw * rad) - x1 * Math.sin(yaw * rad);
    const y3 = y1 * Math.cos(pitch * rad) - z2 * Math.sin(pitch * rad);
    const x4 = x2 * Math.cos(roll * rad) - y3 * Math.sin(roll * rad);
    const y4 = y3 * Math.cos(roll * rad) + x2 * Math.sin(roll * rad);
    const size = near > 0 ? scale * (near / (near - (y1 * Math.sin(pitch * rad) + z2 * Math.cos(pitch * rad)))) : scale;
    points[index] = { x: 320 + x4 * size, y: 240 - y4 * size };
  }
  return points;
}
