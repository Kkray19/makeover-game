/**
 * The full figure: anchors and outlines for the dressing room, the garage and the ending. The body
 * and every garment are drawn from these numbers, so any dress fits and any head lines up.
 *
 * She stands facing us on the 900 x 1200 stage, about six heads tall, arms relaxed a little away
 * from her body. Her head is the face rig shrunk by `HEAD.scale`. "left" and "right" are the viewer's.
 *
 * @author Krish Kowli
 */
import { PathBuilder } from './shapes';
import type { Point, Rect, Shape } from './types';

const CX = 450;

/** Face-rig pixels to figure pixels: `x' = x * scale + dx`, `y' = y * scale + dy`. Her chin lands near y = 262. */
export const HEAD = { scale: 0.32, dx: CX - CX * 0.32, dy: 262 - 784 * 0.32 } as const;

export const headToFigure = (p: Point): Point => ({ x: p.x * HEAD.scale + HEAD.dx, y: p.y * HEAD.scale + HEAD.dy });

export interface FigureSide {
  shoulder: Point;
  elbow: Point;
  wrist: Point;
  /** Where a bag strap or a bouquet sits in her hand. */
  grip: Point;
  hip: Point;
  knee: Point;
  ankle: Point;
  /** The foot, toes included. Shoes cover this. */
  foot: Rect;
  arm: Shape;
  leg: Shape;
}

export interface Figure {
  cx: number;
  /** Heights of the landmarks. */
  y: { chin: number; neckBase: number; shoulder: number; bust: number; waist: number; hip: number; crotch: number; knee: number; ankle: number; floor: number };
  /** Half widths of the torso at those heights. */
  half: { neck: number; shoulder: number; bust: number; waist: number; hip: number };
  /** Neck to hips without the arms. */
  torso: Shape;
  left: FigureSide;
  right: FigureSide;
}

const Y = { chin: 262, neckBase: 318, shoulder: 340, bust: 428, waist: 516, hip: 624, crotch: 668, knee: 878, ankle: 1084, floor: 1142 } as const;
const HALF = { neck: 24, shoulder: 88, bust: 68, waist: 49, hip: 80 } as const;

function torso(): Shape {
  const b = new PathBuilder();
  b.moveTo(CX - HALF.neck, 286);
  const down = (m: 1 | -1): [number, number][] => [
    [CX + m * 68, 392],
    [CX + m * HALF.bust, Y.bust],
    [CX + m * HALF.waist, Y.waist],
    [CX + m * HALF.hip, Y.hip],
  ];
  const r = down(1);
  const l = down(-1);
  const at = (pts: [number, number][], i: number): [number, number] => pts[i] ?? [CX, Y.waist];
  b.lineTo(CX + HALF.neck, 286);
  b.cubicTo(CX + 26, 318, CX + 60, 322, CX + HALF.shoulder, Y.shoulder);
  b.cubicTo(CX + 92, 360, CX + 74, 376, ...at(r, 0));
  b.quadTo(CX + 72, 410, ...at(r, 1));
  b.cubicTo(CX + 64, 462, CX + HALF.waist, 484, ...at(r, 2));
  b.cubicTo(CX + HALF.waist, 552, CX + 78, 580, ...at(r, 3));
  b.cubicTo(CX + 82, 650, CX + 80, 664, CX + 78, 676);
  b.lineTo(CX - 78, 676);
  b.cubicTo(CX - 80, 664, CX - 82, 650, ...at(l, 3));
  b.cubicTo(CX - 78, 580, CX - HALF.waist, 552, ...at(l, 2));
  b.cubicTo(CX - HALF.waist, 484, CX - 64, 462, ...at(l, 1));
  b.quadTo(CX - 72, 410, ...at(l, 0));
  b.cubicTo(CX - 74, 376, CX - 92, 360, CX - HALF.shoulder, Y.shoulder);
  b.cubicTo(CX - 60, 322, CX - 26, 318, CX - HALF.neck, 286);
  return b.close().build();
}

function side(m: 1 | -1): FigureSide {
  const p = (dx: number, y: number): Point => ({ x: CX + m * dx, y });
  const tf = (q: Point): Point => ({ x: CX + m * q.x, y: q.y });
  // Arm: shoulder cap, a soft bend at the elbow, a slim wrist. The hand is drawn by the body layer.
  const arm = new PathBuilder(tf)
    .moveTo(70, 336)
    .cubicTo(94, 334, 106, 352, 109, 380)
    .cubicTo(112, 424, 122, 466, 128, 508)
    .cubicTo(136, 552, 142, 596, 145, 640)
    .lineTo(124, 643)
    .cubicTo(118, 604, 106, 560, 98, 516)
    .cubicTo(90, 474, 76, 434, 70, 396)
    .close()
    .build();
  // Leg: hip to ankle, with a knee and a calf.
  const leg = new PathBuilder(tf)
    .moveTo(78, 640)
    .cubicTo(80, 720, 64, 800, 53, 870)
    .cubicTo(56, 920, 52, 980, 33, 1084)
    .lineTo(11, 1084)
    .cubicTo(8, 1000, 6, 940, 10, 876)
    .cubicTo(8, 800, 4, 730, 2, 668)
    .lineTo(2, 640)
    .close()
    .build();
  return {
    shoulder: p(88, 352),
    elbow: p(113, 512),
    wrist: p(135, 642),
    grip: p(142, 690),
    hip: p(HALF.hip, Y.hip),
    knee: p(31, Y.knee),
    ankle: p(22, Y.ankle),
    foot: m === 1 ? { x: CX + 6, y: 1072, w: 50, h: 70 } : { x: CX - 56, y: 1072, w: 50, h: 70 },
    arm,
    leg,
  };
}

export const FIGURE: Figure = { cx: CX, y: Y, half: HALF, torso: torso(), left: side(-1), right: side(1) };
