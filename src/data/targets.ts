/**
 * Where each face step has to be painted, worked out from her own face geometry. Each shape is one
 * region; a step ends when about 85% of all of them is covered.
 *
 * @author Krish Kowli
 */
import { curlySnips, type Snip } from '../art/layers/hair/curly';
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

/**
 * Where the scissors close and what each snip takes off: one per lock, then her bangs if the cut has
 * them. Curls know this themselves; straight and coily hair are cut in four plain sections.
 */
const snips = (ctx: ArtContext): Snip[] => {
  const { type, style } = ctx.hair;
  if (type === 'curly') return curlySnips(ctx);
  const y = 520 + 300 * style.length;
  const section = (x: number, drop: number, inner: number, outer: number): Snip => ({
    at: { x, y: y + drop },
    area: [{ x: inner, y: y + drop + 24 }, { x: (inner + outer) / 2, y: y + drop - 10 }, { x: outer, y: y + drop }, { x: outer, y: 1200 }, { x: inner, y: 1200 }],
    falls: true,
  });
  const bangs: Snip = { at: { x: 450, y: 330 }, area: [{ x: 250, y: 150 }, { x: 650, y: 150 }, { x: 680, y: 420 }, { x: 220, y: 420 }], falls: false };
  return [section(115, 0, 190, 40), section(260, 20, 330, 190), section(640, 20, 570, 710), section(785, 0, 710, 860), ...(style.fringe ? [bangs] : [])];
};

/** An area one spot clears. `falls` = what was there drops out of the picture. */
export interface Cleared {
  area: Point[];
  falls: boolean;
}

/** What each of the `hairEnds` snips takes off, in the same order. */
export const hairLocks = (ctx: ArtContext): Cleared[] => snips(ctx).map(({ area, falls }) => ({ area, falls }));

export const targets = {
  face: ({ geo }: ArtContext): TargetShape[] => [{ type: 'poly', poly: innerFace(geo, 0.84) }],
  /** Big soft zones over the crown and down both sides, from the very top (shampoo leaves a swirl there) to her jaw. */
  hair: (): TargetShape[] =>
    ([[450, 92, 56], [450, 200, 66], [318, 174, 74], [582, 174, 74], [212, 300, 70], [688, 300, 70], [172, 430, 66], [728, 430, 66], [166, 570, 64], [734, 570, 64], [172, 700, 58], [728, 700, 58]] as const).map(([x, y, r]) => circle(x, y, r)),
  /** Where the scissors go: one ring per snip, at the height the new ends begin. */
  hairEnds: (ctx: ArtContext): TargetShape[] => snips(ctx).map(({ at }) => circle(at.x, at.y, 41)),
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
    // Evenly spaced along the line itself: its points bunch up at the bow and the corners.
    const sides = poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] ?? a })).map(({ a, b }) => ({ a, b, len: Math.hypot(b.x - a.x, b.y - a.y) }));
    const all = sides.reduce((sum, s) => sum + s.len, 0);
    return Array.from({ length: 14 }, (_, i) => {
      let left = (i / 14) * all;
      const side = sides.find((s) => (left -= s.len) < 0) ?? sides[0];
      if (!side) return circle(geo.mouth.cx, geo.mouth.cy, 8);
      const t = 1 + left / (side.len || 1);
      return circle(side.a.x + (side.b.x - side.a.x) * t, side.a.y + (side.b.y - side.a.y) * t, 8);
    });
  },
} satisfies Record<string, (ctx: ArtContext) => TargetShape[]>;
