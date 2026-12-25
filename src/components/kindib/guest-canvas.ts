import { USED_LANDMARKS } from "@/camera/brow-test.mjs";
import { CHEEK, CHIN, COLLAR, CURLS, EARS, FACE_SHADE, FACE_SHAPE, HAIR, HAIR_SHAPE, NECK, NOSE, REST_MOUTH } from "./guest-shape";

type Point = { x: number; y: number };
type Spot = [number, number];

/** Top, right side, chin, left side. */
const OUTLINE = [10, 454, 152, 234];
/** Outer corner, upper lid, inner corner. */
const EYES = [[33, 159, 133], [263, 386, 362]];
/** Outer end, inner end. */
const BROWS = [[105, 55], [334, 285]];
/** The guest's face in the units of the scene: 112 wide, 160 high, chin at 500,240. */
const FACE = { width: 112, height: 160, x: 500, chin: 240 };
/** The part of the scene the picture shows, from the top of the hair to the collar. */
const TOP = 12;
const BOTTOM = 276;

/**
 * The guest of the coffee scene, for the replay. The head and the hair are still.
 * The eyes, the brows and the nose stand where the points of the sample are.
 */
export function drawGuestFace(canvas: HTMLCanvasElement, points: (Point | null)[], showNumbers = false) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const style = getComputedStyle(canvas);
  const color = (name: string) => style.getPropertyValue(`--s-${name}`).trim();
  const { width, height } = canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = color("wall");
  ctx.fillRect(0, 0, width, height);
  const at = (index: number) => points[index] ?? null;
  const [top, right, chin, left] = OUTLINE.map(at);
  if (!top || !right || !chin || !left) {
    ctx.fillStyle = color("say");
    ctx.font = "600 48px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("No face", width / 2, height / 2);
    return;
  }
  const spanX = Math.abs(right.x - left.x) || 1;
  const spanY = Math.abs(chin.y - top.y) || 1;
  const middle = (left.x + right.x) / 2;
  const low = Math.max(chin.y, top.y);
  // One unit of the scene, in pixels of the canvas.
  const unit = height / (BOTTOM - TOP);
  const scale = (FACE.height * unit) / spanY;
  const wide = (spanX * scale) / (FACE.width * unit);
  const chinY = (FACE.chin - TOP) * unit;
  const map = (point: Point): Spot => [width / 2 + (point.x - middle) * scale, chinY + (point.y - low) * scale];

  /** Draw in the units of the scene. The face is as wide as the points say. */
  const inScene = (draw: () => void, dx = 0, dy = 0, stretch = wide) => {
    ctx.save();
    ctx.translate(width / 2 + dx, chinY + dy);
    ctx.scale(unit * stretch, unit);
    ctx.translate(-FACE.x, -FACE.chin);
    draw();
    ctx.restore();
  };
  const fill = (path: string | Path2D, name: string) => {
    ctx.fillStyle = color(name);
    ctx.fill(typeof path === "string" ? new Path2D(path) : path);
  };
  const line = (path: string | Path2D, name: string, weight = 2.5) => {
    ctx.strokeStyle = color(name);
    ctx.lineWidth = weight;
    ctx.stroke(typeof path === "string" ? new Path2D(path) : path);
  };
  const ring = (radius: number) => {
    const path = new Path2D();
    path.arc(FACE.x, 150, radius, 0, Math.PI * 2);
    return path;
  };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // The numbers need a quiet wall behind them.
  if (!showNumbers) {
    inScene(() => {
      line(ring(136), "contour", 6);
      fill(ring(136), "basket");
      for (const radius of [128, 98]) line(ring(radius), "basket-line");
      line(ring(113), "berry", 24);
      ctx.setLineDash([8, 8.14]);
      ctx.lineCap = "butt";
      line(ring(113), "basket", 8);
    }, 0, 0, 1);
  }
  inScene(() => {
    const hair = new Path2D(HAIR_SHAPE);
    for (const [x, y] of HAIR) {
      hair.moveTo(x + 12, y);
      hair.arc(x, y, 12, 0, Math.PI * 2);
    }
    fill(NECK, "skin-shade");
    fill(COLLAR, "cloth");
    line(hair, "contour", 6);
    fill(hair, "hair");
    line(CURLS, "hair-light");
    fill(EARS, "skin-shade");
    fill(FACE_SHAPE, "skin");
    fill(FACE_SHADE, "skin-shade");
    line(CHEEK, "skin-light", 5);
  });

  for (const eye of EYES) {
    const [outer, lid, inner] = eye.map(at);
    if (!outer || !lid || !inner) continue;
    const [x0, y0] = map(outer);
    const [x1, y1] = map(lid);
    const [x2, y2] = map(inner);
    const midX = (x0 + x2) / 2;
    const midY = (y0 + y2) / 2;
    const eyeW = Math.hypot(x2 - x0, y2 - y0) || 1;
    const lift = Math.max(eyeW * 0.42, Math.hypot(x1 - midX, y1 - midY));
    const upper = new Path2D();
    upper.moveTo(x0, y0);
    upper.quadraticCurveTo(midX, midY - lift, x2, y2);
    const whole = new Path2D(upper);
    whole.quadraticCurveTo(midX, midY + lift * 0.6, x0, y0);
    fill(whole, "cloth");
    const pupil = new Path2D();
    pupil.arc(midX, midY - lift * 0.1, eyeW * 0.19, 0, Math.PI * 2);
    fill(pupil, "hair");
    line(whole, "skin-line", 2 * unit);
    line(upper, "skin-line", 4.5 * unit);
  }

  for (const brow of BROWS) {
    const [outer, inner] = brow.map(at);
    if (!outer || !inner) continue;
    const [ox, oy] = map(outer);
    const [ix, iy] = map(inner);
    const dx = ix - ox;
    const dy = iy - oy;
    // Longer than the two points, thin at the temple and heavy at the nose. The points are on its lower edge.
    const thin: Spot = [ox - dx * 0.4, oy - dy * 0.4 + 3 * unit];
    // Lowered brows come close, but the two never join.
    const gap = width / 2 - Math.sign(dx) * 9 * unit;
    const end = dx > 0 ? Math.min(ix + dx * 0.3, gap) : Math.max(ix + dx * 0.3, gap);
    const thick: Spot = [end, iy + dy * 0.3];
    const mid: Spot = [(thin[0] + thick[0]) / 2, (thin[1] + thick[1]) / 2];
    const shape = new Path2D();
    shape.moveTo(...thin);
    shape.quadraticCurveTo(mid[0], mid[1] - 15 * unit, thick[0], thick[1] - 9 * unit);
    shape.quadraticCurveTo(thick[0] + Math.sign(dx) * 3 * unit, thick[1] - 3 * unit, thick[0], thick[1] + unit);
    shape.quadraticCurveTo(mid[0], mid[1] - 5 * unit, ...thin);
    fill(shape, "hair");
  }

  const nose = at(1);
  const [noseX, noseY] = nose ? map(nose) : [width / 2, chinY - 64 * unit];
  const turn = noseX - width / 2;
  const tip = noseY - (chinY - 64 * unit);
  // The nose starts between the eyes and only its tip goes up and down, so a nod does not push it into the brows.
  const length = Math.max(0.5, 1 + tip / (28 * unit));
  const drawnNose = new Path2D();
  drawnNose.addPath(new Path2D(NOSE), new DOMMatrix([1, 0, 0, length, 0, 152 * (1 - length)]));
  inScene(() => line(drawnNose, "skin-line"), turn);
  // The mouth is not measured. It goes a little way with the nose, so a turned head looks turned.
  inScene(() => {
    fill(REST_MOUTH, "skin-line");
    line(REST_MOUTH, "skin-line");
    line(CHIN, "skin-shade");
  }, turn * 0.6, tip * 0.6);

  if (!showNumbers) return;
  for (const point of points) {
    if (!point) continue;
    const dot = new Path2D();
    dot.arc(...map(point), 4, 0, Math.PI * 2);
    fill(dot, "straw");
    line(dot, "skin-line", 1.5);
  }
  // The points around the eyes are too close for readable numbers, so the numbers stand at the sides, each with a line to its point.
  const size = (14 * width) / (canvas.clientWidth || width);
  const row = size * 1.25;
  ctx.font = `${size}px sans-serif`;
  ctx.textBaseline = "middle";
  const marks = USED_LANDMARKS.flatMap((index) => {
    const point = at(index);
    if (!point) return [];
    const [x, y] = map(point);
    return [{ index, x, y }];
  });
  for (const side of ["left", "right"] as const) {
    const column = marks.filter((mark) => mark.x < width / 2 === (side === "left")).sort((a, b) => a.y - b.y);
    const edge = side === "left" ? size * 2.2 : width - size * 2.2;
    ctx.textAlign = side === "left" ? "right" : "left";
    let next = row / 2;
    column.forEach((mark, place) => {
      const last = height - row * (column.length - place - 0.5);
      const y = Math.min(last, Math.max(next, mark.y - (row * (column.length - 1)) / 4));
      next = y + row;
      ctx.fillStyle = color("say");
      ctx.fillText(String(mark.index), edge, y);
      const lead = new Path2D();
      lead.moveTo(edge + (side === "left" ? 6 : -6), y);
      lead.lineTo(mark.x, mark.y);
      // Two lines in one, so it shows on the wall, the hair and the skin.
      line(lead, "skin-line", 4);
      line(lead, "straw", 1.5);
    });
  }
}
