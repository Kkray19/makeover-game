/**
 * Face geometry: turns a girl's `Features` into every anchor the layers draw from (face outline,
 * eyes, brows, nose, lips, mess positions). One function, five faces: nobody gets bespoke code.
 *
 * Coordinates are stage pixels on a 900 x 1200 portrait stage. "left" and "right" are from the
 * viewer's side (left = smaller x).
 *
 * @author Krish Kowli
 */
import { PathBuilder, mirrorPoint, rotateAbout, xRangeAt } from './shapes';
import type { Brow, Eye, Features, Geometry, Pimple, Point, Shape, Smile } from './types';

export const STAGE = { w: 900, h: 1200 } as const;
export const CX = STAGE.w / 2;

const TOP = 215;
const CHIN = 784;
const EYE_Y = 520;
const EYE_SEP = 108;
/** How far the mouth corners sit above the centre of the parting line, in stage px. */
const SMILE_LIFT = 5;
const EAR_SCALE = 0.8;

/**
 * Face outline: crown, cheekbone, jaw, chin, mirrored. The jaw and chin are hers alone (`jawWidth`,
 * `chinDrop`, `chinWidth`), and the curve from cheekbone to chin is convex for every combination:
 * the tangent at the jaw always lies between the slopes on either side of it.
 */
function buildFace(hw: number, f: Features): Shape {
  const s = f.jawSoftness;
  const chinY = CHIN + f.chinDrop;
  const cheekY = 462;
  const jaw = { x: hw * 0.72 * f.jawWidth, y: chinY - 92 - (1 - s) * 4 };
  const chinHW = 34 + f.chinWidth * 40;
  // Unit tangent at the jaw: halfway between the cheek slope and the chin slope, pointing down and in.
  const unit = (x: number, y: number): Point => ({ x: x / Math.hypot(x, y), y: y / Math.hypot(x, y) });
  const inA = unit(jaw.x - hw, jaw.y - cheekY);
  const outA = unit(chinHW * 0.5 - jaw.x, chinY - jaw.y);
  const t = unit(inA.x + outA.x, inA.y + outA.y);
  // Longer handles make a rounder jaw.
  const reachIn = 62 + s * 34;
  const reachOut = 26 + s * 46;
  const side = (m: 1 | -1): { up: Point; into: Point; at: Point; out: Point; chin: Point } => ({
    up: { x: CX + m * hw, y: cheekY + 92 + s * 16 },
    into: { x: CX + m * (jaw.x - t.x * reachIn), y: jaw.y - t.y * reachIn },
    at: { x: CX + m * jaw.x, y: jaw.y },
    out: { x: CX + m * (jaw.x + t.x * reachOut), y: jaw.y + t.y * reachOut },
    chin: { x: CX + m * chinHW, y: chinY },
  });
  const r = side(1);
  const l = side(-1);
  return new PathBuilder()
    .moveTo(CX, TOP)
    .cubicTo(CX + hw * 0.62, TOP, CX + hw, TOP + 92, CX + hw, cheekY)
    .cubicTo(r.up.x, r.up.y, r.into.x, r.into.y, r.at.x, r.at.y)
    .cubicTo(r.out.x, r.out.y, r.chin.x, r.chin.y, CX, chinY)
    .cubicTo(l.chin.x, l.chin.y, l.out.x, l.out.y, l.at.x, l.at.y)
    .cubicTo(l.into.x, l.into.y, l.up.x, l.up.y, CX - hw, cheekY)
    .cubicTo(CX - hw, TOP + 92, CX - hw * 0.62, TOP, CX, TOP)
    .close()
    .build();
}

/** A tapered neck: narrowest at mid-height, flaring into the shoulders. */
function buildNeck(): Shape {
  const b = new PathBuilder();
  b.moveTo(CX - 80, 680);
  b.cubicTo(CX - 72, 780, CX - 73, 868, CX - 112, 960);
  b.lineTo(CX + 112, 960);
  b.cubicTo(CX + 73, 868, CX + 72, 780, CX + 80, 680);
  return b.close().build();
}

function buildEar(x: number, y: number, mirror: boolean): Shape {
  const tf = (p: Point): Point => {
    const q = { x: x + p.x * EAR_SCALE, y: y + p.y * EAR_SCALE };
    return mirror ? mirrorPoint(CX)(q) : q;
  };
  const b = new PathBuilder(tf);
  b.moveTo(-6, -46);
  b.cubicTo(26, -62, 50, -20, 42, 14);
  b.cubicTo(36, 46, 8, 64, -26, 40);
  return b.close().build();
}

function buildEye(side: 'left' | 'right', f: Features): Eye {
  const w = 100 * f.eyeSize;
  const h = 84 * f.eyeSize;
  const sep = EYE_SEP * f.eyeSpacing;
  const ecx = CX + (side === 'right' ? sep : -sep);
  const mirror = side === 'left';
  const rot = rotateAbout({ x: 0, y: 0 }, -f.eyeTilt);
  // Local eye space has the outer corner at +x; the left eye is the mirror image.
  const tf = (p: Point): Point => {
    const q = rot(p);
    return { x: ecx + (mirror ? -q.x : q.x), y: EYE_Y + q.y };
  };
  const k = 0.7 + 0.3 * f.lidFold;

  const opening = new PathBuilder(tf)
    .moveTo(-0.5 * w, 0.08 * h)
    .cubicTo(-0.34 * w, -0.62 * h, 0.1 * w, -0.78 * h, 0.5 * w, -0.02 * h)
    .cubicTo(0.26 * w, 0.34 * h, -0.26 * w, 0.42 * h, -0.5 * w, 0.08 * h)
    .close()
    .build();
  const lashLine = new PathBuilder(tf)
    .moveTo(-0.5 * w, 0.08 * h)
    .cubicTo(-0.34 * w, -0.62 * h, 0.1 * w, -0.78 * h, 0.5 * w, -0.02 * h)
    .build();
  const crease = new PathBuilder(tf)
    .moveTo(-0.44 * w, -0.3 * h)
    .cubicTo(-0.2 * w, -0.98 * h * k, 0.22 * w, -1.04 * h * k, 0.54 * w, -0.3 * h)
    .build();
  const iris = tf({ x: 0.02 * w, y: -0.1 * h });
  return {
    side,
    cx: ecx,
    cy: EYE_Y,
    w,
    h,
    tilt: f.eyeTilt,
    lid: f.lidFold,
    opening,
    lashLine,
    crease,
    iris: { cx: iris.x, cy: iris.y, r: 0.42 * h },
    inner: tf({ x: -0.5 * w, y: 0.08 * h }),
    outer: tf({ x: 0.5 * w, y: -0.02 * h }),
  };
}

function buildBrow(side: 'left' | 'right', f: Features): Brow {
  const m = mirrorPoint(CX);
  const tf = (p: Point): Point => (side === 'left' ? m(p) : p);
  // Brow x offsets follow the eye spacing; the arch raises or flattens the peak.
  const sx = f.eyeSpacing;
  const lift = (f.browArch - 1) * 22;
  const ix = CX + 34 * sx;
  const px = CX + 120 * sx;
  const tx = CX + 196 * sx;
  const py = 420 - lift;
  const ty = 456 + lift * 0.4;
  const inner = tf({ x: ix, y: 452 });
  const peak = tf({ x: px, y: py });
  const tail = tf({ x: tx, y: ty });
  const line = new PathBuilder(tf)
    .moveTo(ix, 452)
    .quadTo(CX + 74 * sx, py + 4, px, py)
    .quadTo(CX + 166 * sx, py - 2, tx, ty)
    .build();
  return { side, inner, peak, tail, line, thickness: 18 * f.browThickness };
}

/** Comic pimple spots as face-relative positions: x is a fraction of the face half-width at y. */
const PIMPLE_SPOTS: ReadonlyArray<readonly [fx: number, y: number, r: number]> = [
  [-0.46, 372, 15],
  [0.34, 364, 19],
  [-0.03, 407, 13],
  [-0.8, 604, 20],
  [-0.62, 660, 14],
  [0.8, 616, 15],
  [0.64, 664, 16],
  [0.16, 598, 13],
  [-0.24, 746, 14],
  [0.27, 750, 17],
  [-0.68, 706, 13],
  [0.72, 706, 14],
];

export function makeGeometry(f: Features, smile: Smile): Geometry {
  const hw = 228 * f.faceWidth;
  const face = buildFace(hw, f);
  const faceHalfWidthAt = (y: number): number => {
    const range = xRangeAt(face.poly, y);
    return range ? (range[1] - range[0]) / 2 : 0;
  };

  const eyes = { left: buildEye('left', f), right: buildEye('right', f) };
  const brows = { left: buildBrow('left', f), right: buildBrow('right', f) };

  // Lips: upper lip with a cupid's bow, lower lip, and the whole mouth area as one outline.
  const my = 694;
  const mw = 126 + (f.lipFullness - 1) * 40;
  const uh = 22 * f.lipFullness;
  const lh = 30 * f.lipFullness;
  const L = CX - mw / 2;
  const R = CX + mw / 2;
  // A soft closed smile, baked into the outline so bare and lipstick lips stay identical.
  const lift = SMILE_LIFT;
  const cy = my - lift;
  const lineSag = my + uh * 0.18 + lift * 0.45;
  const upper = new PathBuilder()
    .moveTo(L, cy)
    .cubicTo(L + mw * 0.12, cy - uh * 0.15, CX - mw * 0.3, my - uh * 0.95, CX - mw * 0.1, my - uh)
    .quadTo(CX - mw * 0.04, my - uh * 1.02, CX, my - uh * 0.72)
    .quadTo(CX + mw * 0.04, my - uh * 1.02, CX + mw * 0.1, my - uh)
    .cubicTo(CX + mw * 0.3, my - uh * 0.95, R - mw * 0.12, cy - uh * 0.15, R, cy)
    .cubicTo(CX + mw * 0.28, lineSag, CX - mw * 0.28, lineSag, L, cy)
    .close()
    .build();
  const lower = new PathBuilder()
    .moveTo(L, cy)
    .cubicTo(CX - mw * 0.28, lineSag, CX + mw * 0.28, lineSag, R, cy)
    .cubicTo(R - mw * 0.15, my + lh * 0.5, CX + mw * 0.26, my + lh * 1.04, CX, my + lh * 1.04)
    .cubicTo(CX - mw * 0.26, my + lh * 1.04, L + mw * 0.15, my + lh * 0.5, L, cy)
    .close()
    .build();
  const whole = new PathBuilder()
    .moveTo(L, cy)
    .cubicTo(L + mw * 0.12, cy - uh * 0.15, CX - mw * 0.3, my - uh * 0.95, CX - mw * 0.1, my - uh)
    .quadTo(CX - mw * 0.04, my - uh * 1.02, CX, my - uh * 0.72)
    .quadTo(CX + mw * 0.04, my - uh * 1.02, CX + mw * 0.1, my - uh)
    .cubicTo(CX + mw * 0.3, my - uh * 0.95, R - mw * 0.12, cy - uh * 0.15, R, cy)
    .cubicTo(R - mw * 0.15, my + lh * 0.5, CX + mw * 0.26, my + lh * 1.04, CX, my + lh * 1.04)
    .cubicTo(CX - mw * 0.26, my + lh * 1.04, L + mw * 0.15, my + lh * 0.5, L, cy)
    .close()
    .build();
  const line = new PathBuilder().moveTo(L, cy).cubicTo(CX - mw * 0.28, lineSag, CX + mw * 0.28, lineSag, R, cy).build();

  const pimples: Pimple[] = PIMPLE_SPOTS.map(([fx, y, r]) => ({
    x: CX + fx * faceHalfWidthAt(y) * 0.86,
    y,
    r,
  }));

  const nostrilGap = 20 * f.noseWidth;
  const mustacheTop = 638;
  const cheekX = 0.62 * faceHalfWidthAt(612);
  const e = eyes.right;

  return {
    stage: { w: STAGE.w, h: STAGE.h },
    cx: CX,
    face,
    neck: buildNeck(),
    ears: {
      left: buildEar(CX + faceHalfWidthAt(548) + 2, 548, true),
      right: buildEar(CX + faceHalfWidthAt(548) + 2, 548, false),
    },
    faceHalfWidthAt,
    eyes,
    brows,
    unibrow: { x: CX - 42, y: 434, w: 84, h: 36 },
    nose: {
      cx: CX,
      bridgeTop: 480,
      bridgeBottom: 575,
      tipY: 612 + f.noseLength,
      wingHalf: 34 * f.noseWidth,
      nostrilY: 616 + f.noseLength,
      nostrilGap,
    },
    mouth: { cx: CX, cy: my, w: mw, upperH: uh, lowerH: lh, whole, upper, lower, line },
    smile: { ...smile, cx: CX, cy: my + 2, w: mw * smile.width, upperH: uh, lowerH: lh, top: my - uh - 2 },
    mustache: { x: CX - 66, y: mustacheTop, w: 132, h: my - uh - mustacheTop - 4 },
    eyebags: {
      left: { x: eyes.left.cx - e.w * 0.62, y: EYE_Y + e.h * 0.28, w: e.w * 1.24, h: 46 },
      right: { x: eyes.right.cx - e.w * 0.62, y: EYE_Y + e.h * 0.28, w: e.w * 1.24, h: 46 },
    },
    pimples,
    cheeks: { left: { x: CX - cheekX, y: 612 }, right: { x: CX + cheekX, y: 612 }, rx: 62, ry: 44 },
    hairlineY: 330,
  };
}
