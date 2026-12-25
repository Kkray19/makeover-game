/**
 * Where each face step has to be painted, worked out from her own face geometry. Each shape is one
 * region; a step ends when about 85% of all of them is covered.
 *
 * @author Krish Kowli
 */
import type { TargetShape } from '../core/coverage';
import type { ArtContext, Eye, Geometry, Point } from '../art/types';

const circle = (x: number, y: number, r: number): TargetShape => ({ type: 'circle', x, y, r });
const box = (x: number, y: number, w: number, h: number): TargetShape => ({
  type: 'poly',
  poly: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }],
});
const eyes = (g: Geometry): Eye[] => [g.eyes.left, g.eyes.right];
/** Shrink the face outline towards its middle, so nobody has to paint right up to the ears. */
const innerFace = (g: Geometry, k: number): Point[] => g.face.poly.map((p) => ({ x: g.cx + (p.x - g.cx) * k, y: 540 + (p.y - 540) * k }));

export const targets = {
  face: ({ geo }: ArtContext): TargetShape[] => [{ type: 'poly', poly: innerFace(geo, 0.84) }],
  /** Big soft zones over the crown and down both sides. */
  hair: (): TargetShape[] =>
    ([[450, 175, 78], [320, 200, 74], [580, 200, 74], [225, 300, 70], [675, 300, 70], [190, 430, 64], [710, 430, 64], [185, 570, 62], [715, 570, 62]] as const).map(([x, y, r]) => circle(x, y, r)),
  /** Along the ends, where scissors go. */
  hairEnds: (): TargetShape[] =>
    ([[165, 790, 54], [235, 860, 54], [735, 790, 54], [665, 860, 54], [720, 950, 54]] as const).map(([x, y, r]) => circle(x, y, r)),
  pimples: ({ geo }: ArtContext): TargetShape[] => geo.pimples.map((p) => circle(p.x, p.y, p.r + 5)),
  /** Clumps of unibrow: the bridge, then the fuzz under each brow. */
  unibrow: ({ geo }: ArtContext): TargetShape[] => {
    const u = geo.unibrow;
    const cy = u.y + u.h / 2;
    const stray = (e: Eye, b: { peak: Point; tail: Point }): TargetShape[] => [circle((b.peak.x + e.cx) / 2, b.peak.y + 26, 17), circle((b.peak.x + b.tail.x) / 2, (b.peak.y + b.tail.y) / 2 + 12, 17)];
    return [circle(geo.cx - 24, cy, 17), circle(geo.cx + 4, cy - 2, 17), circle(geo.cx + 30, cy, 17), ...stray(geo.eyes.left, geo.brows.left), ...stray(geo.eyes.right, geo.brows.right)];
  },
  mustache: ({ geo }: ArtContext): TargetShape[] => {
    const m = geo.mustache;
    return [-0.42, -0.21, 0, 0.21, 0.42].map((k) => circle(geo.cx + k * m.w * 1.05, m.y + m.h * (0.42 + Math.abs(k) * 0.25), 15));
  },
  underEyes: ({ geo }: ArtContext): TargetShape[] => [geo.eyebags.left, geo.eyebags.right].map((r) => circle(r.x + r.w / 2, r.y + r.h * 0.5, 40)),
  /** Red spots a corrector goes on: cheeks, chin, nose. */
  redSpots: ({ geo }: ArtContext): TargetShape[] => [
    circle(geo.cheeks.left.x, geo.cheeks.left.y, 34),
    circle(geo.cheeks.right.x, geo.cheeks.right.y, 34),
    circle(geo.cx, 748, 24),
    circle(geo.cx, geo.nose.tipY - 8, 22),
    circle(geo.cx, 400, 30),
  ],
  cheeks: ({ geo }: ArtContext): TargetShape[] => [circle(geo.cheeks.left.x, geo.cheeks.left.y, 44), circle(geo.cheeks.right.x, geo.cheeks.right.y, 44)],
  contour: ({ geo }: ArtContext): TargetShape[] =>
    [-1, 1].flatMap((m) => [circle(geo.cx + m * geo.faceHalfWidthAt(640) * 0.78, 640, 32), circle(geo.cx + m * geo.faceHalfWidthAt(700) * 0.74, 700, 28), circle(geo.cx + m * geo.faceHalfWidthAt(400) * 0.84, 390, 30)]),
  bronzer: ({ geo }: ArtContext): TargetShape[] =>
    [-1, 1].flatMap((m) => [circle(geo.cx + m * geo.faceHalfWidthAt(590) * 0.76, 590, 34), circle(geo.cx + m * geo.faceHalfWidthAt(370) * 0.6, 365, 34)]),
  highlight: ({ geo }: ArtContext): TargetShape[] => [
    circle(geo.cx - geo.faceHalfWidthAt(575) * 0.66, 575, 26),
    circle(geo.cx + geo.faceHalfWidthAt(575) * 0.66, 575, 26),
    circle(geo.cx, 545, 14),
    circle(geo.cx, geo.nose.tipY - 14, 13),
  ],
  tZone: ({ geo }: ArtContext): TargetShape[] => [box(geo.cx - 110, 350, 220, 70), box(geo.cx - 30, 470, 60, 130), circle(geo.cx, 750, 30)],
  brows: ({ geo }: ArtContext): TargetShape[] =>
    [geo.brows.left, geo.brows.right].flatMap((b) => [0.12, 0.38, 0.64, 0.88].map((t) => { const p = b.line.poly[Math.round(t * (b.line.poly.length - 1))] ?? b.peak; return circle(p.x, p.y, 13); })),
  lids: ({ geo }: ArtContext): TargetShape[] => eyes(geo).map((e) => box(e.cx - e.w * 0.46, e.cy - e.h * 0.82, e.w * 0.92, e.h * 0.46)),
  creases: ({ geo }: ArtContext): TargetShape[] => eyes(geo).flatMap((e) => [-0.3, 0, 0.3].map((k) => circle(e.cx + k * e.w, e.cy - e.h * (0.74 - Math.abs(k) * 0.4), 14))),
  lidCentres: ({ geo }: ArtContext): TargetShape[] => eyes(geo).map((e) => circle(e.cx, e.cy - e.h * 0.56, 20)),
  lashLines: ({ geo }: ArtContext): TargetShape[] => eyes(geo).flatMap((e) => [0.1, 0.36, 0.62, 0.9].map((t) => { const p = e.lashLine.poly[Math.round(t * (e.lashLine.poly.length - 1))] ?? e.inner; return circle(p.x, p.y, 11); })),
  /** One big region per eye. */
  lashes: ({ geo }: ArtContext): TargetShape[] => eyes(geo).map((e) => circle(e.cx, e.cy - e.h * 0.42, 38)),
  lips: ({ geo }: ArtContext): TargetShape[] => [{ type: 'poly', poly: geo.mouth.whole.poly }],
  /** Dots around the lip outline. */
  lipEdge: ({ geo }: ArtContext): TargetShape[] => {
    const poly = geo.mouth.whole.poly;
    return Array.from({ length: 12 }, (_, i) => poly[Math.floor((i / 12) * poly.length)] ?? { x: geo.mouth.cx, y: geo.mouth.cy }).map((p) => circle(p.x, p.y, 8));
  },
} satisfies Record<string, (ctx: ArtContext) => TargetShape[]>;
