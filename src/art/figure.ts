/**
 * The full figure: anchors and outlines for the dressing room, the garage and the ending. The body
 * and every garment are drawn from these numbers, so any dress fits and any head lines up.
 *
 * She stands facing us on the 900 x 1200 stage, about six heads tall, elbows a little away from her
 * body, her weight on one leg and the other foot set out to the side. Her head is the face rig shrunk
 * by `HEAD.scale`. "left" and "right" are the viewer's.
 *
 * @author Krish Kowli
 */
import { PathBuilder } from './shapes';
import type { ArtContext, Point, Pose, Shape } from './types';

const CX = 450;

/** Face-rig pixels to figure pixels: `x' = x * scale + dx`, `y' = y * scale + dy`. Her chin lands near y = 272. */
export const HEAD = { scale: 0.32, dx: CX - CX * 0.32, dy: 272 - 784 * 0.32 } as const;

export const headToFigure = (p: Point): Point => ({ x: p.x * HEAD.scale + HEAD.dx, y: p.y * HEAD.scale + HEAD.dy });

export interface FigureSide {
  shoulder: Point;
  elbow: Point;
  wrist: Point;
  /** Where a bag handle runs through her curled fingers. */
  grip: Point;
  hip: Point;
  knee: Point;
  /** Shoulder to wrist, the hand not included. */
  arm: Shape;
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

const Y = { chin: 272, neckBase: 322, shoulder: 340, bust: 428, waist: 516, hip: 624, crotch: 668, knee: 880, ankle: 1084, floor: 1142 } as const;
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
  b.cubicTo(CX + 25, 320, CX + 58, 325, CX + HALF.shoulder, Y.shoulder);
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
  b.cubicTo(CX - 58, 325, CX - 25, 320, CX - HALF.neck, 286);
  return b.close().build();
}

/** How far the forearms swing out from straight down, in degrees. The hands follow them. */
export const FOREARM = 5.6;

function side(m: 1 | -1): FigureSide {
  const p = (dx: number, y: number): Point => ({ x: CX + m * dx, y });
  // A rounded shoulder, a slim upper arm, a soft bend at the elbow, a full forearm and a narrow wrist.
  const arm = new PathBuilder((q) => ({ x: CX + m * q.x, y: q.y }))
    .moveTo(66, 334)
    .cubicTo(90, 331, 105, 344, 109, 372)
    .cubicTo(113, 402, 122, 440, 130, 468)
    .cubicTo(133, 478, 135, 488, 136.5, 498)
    .cubicTo(140, 526, 141, 566, 141.6, 610)
    .lineTo(127, 611)
    .cubicTo(124.6, 584, 116, 546, 111.6, 506)
    .cubicTo(110, 488, 96, 440, 73, 394)
    .close()
    .build();
  return { shoulder: p(88, 352), elbow: p(122, 486), wrist: p(134.3, 610), grip: p(139.8, 654.6), hip: p(HALF.hip, Y.hip), knee: p(29, Y.knee), arm };
}

export const FIGURE: Figure = { cx: CX, y: Y, half: HALF, torso: torso(), left: side(-1), right: side(1) };

/* How she stands ---------------------------------------------------------------------------- */

interface Stance {
  /** How far this foot is moved from the plain spot: outward, down, and turned (toes out is positive). */
  out: number;
  down: number;
  turn: number;
}

/** Weight on our left leg, the other foot set out. When she sees him her far knee turns in towards the other. */
const stance = (pose: Pose, m: 1 | -1): Stance => {
  if (m > 0) return { out: 11, down: 4, turn: 7 };
  return pose === 'meet' ? { out: -7, down: -3, turn: -12 } : { out: 0, down: 0, turn: 2 };
};

/** Where her ankle is before the stance moves it. */
const ANKLE = { dx: 23, y: 1080 } as const;

/** Hip to ankle in half widths: outer edge and inner edge from her centre line. The calf is fullest outside first, then inside. */
const LEG: readonly (readonly [y: number, outer: number, inner: number])[] = [
  [640, 80, 2],
  [720, 76, 3],
  [800, 63, 6],
  [850, 53, 8.6],
  [880, 48.6, 9.6],
  [908, 46.4, 10],
  [942, 49, 8.4],
  [976, 47, 8.2],
  [1012, 41, 10.4],
  [1044, 34.6, 13.4],
  [1066, 32.2, 14.2],
  [1080, 33.4, 12.6],
  [1092, 34.4, 11.6],
];

/** One leg, hip to ankle, running into the foot wherever the stance puts it. */
export function legShape(pose: Pose, m: 1 | -1): Shape {
  const { out, down } = stance(pose, m);
  const pt = (dx: number, y: number): Point => {
    const t = Math.max(0, (y - 700) / (ANKLE.y - 700));
    return { x: CX + m * (dx + out * t ** 1.4), y: y + down * t };
  };
  const edge = [...LEG.map(([y, outer]) => pt(outer, y)), ...[...LEG].reverse().map(([y, , inner]) => pt(inner, y))];
  const at = (i: number): Point => edge[(i + edge.length) % edge.length] ?? { x: CX, y: ANKLE.y };
  const b = new PathBuilder(undefined, 8).moveTo(at(0).x, at(0).y);
  for (let i = 0; i < edge.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // Square corners at the hip and under the ankle, smooth everywhere else.
    const corner = (k: number): boolean => [0, LEG.length - 1, LEG.length, edge.length - 1].includes((k + edge.length) % edge.length);
    const h1 = corner(i) ? p1 : { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const h2 = corner(i + 1) ? p2 : { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    b.cubicTo(h1.x, h1.y, h2.x, h2.y, p2.x, p2.y);
  }
  return b.close().build();
}

/** Puts a foot, and whatever is on it, where she stands. Draw it as if both feet pointed straight at us, then wrap it in this. */
export function onFoot(pose: Pose, m: 1 | -1, inner: string): string {
  const { out, down, turn } = stance(pose, m);
  return `<g transform="translate(${m * out} ${down}) rotate(${-m * turn} ${CX + m * ANKLE.dx} ${ANKLE.y})">${inner}</g>`;
}

/** The base of her neck: her head tips about this point, so the neck stays on her shoulders. */
export const NECK_PIVOT: Point = { x: CX, y: 314 };

/** When she sees him, her head tips towards him. For the head and for what hangs from her ears. */
export const tilted = ({ pose }: ArtContext, inner: string): string => (pose === 'meet' ? `<g transform="rotate(5.5 ${NECK_PIVOT.x} ${NECK_PIVOT.y})">${inner}</g>` : inner);

/** Where an open shoe stops and her toes begin: inner side, middle, outer side, as offsets from her centre line before the stance. */
export const OPEN_TOE = [[4, 1117], [30.2, 1119], [56.4, 1110.4]] as const;
