/**
 * The arms scene, and the kit the legs scene shares with it: limbs as smooth outlines, soft skin
 * shading, comic fuzz, thick shaving foam and pieces of the spa room. Each limb is one `Limb`: its
 * skin, the area to shave, the fuzz and the foam all come from the same two edge curves, so the
 * target always fits the art.
 *
 * Limbs are designed once, for the viewer's left, and mirrored. The light is not mirrored: it
 * always falls from the upper left, so every edge is looked up by the side of the stage it is on.
 *
 * @author Krish Kowli
 */
import type { TargetShape } from '../../core/coverage';
import { darken, hexToRgb, lighten, luminance, mix } from '../color';
import { softLine } from '../layers/body';
import { FULL_STAGE } from '../layers/common';
import { falloff, feather, puff } from '../layers/skin';
import { PathBuilder, mirrorPoint, padRect, polyBounds, rotateAbout } from '../shapes';
import { linear, n, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, LayerDef, Point, Rect, Shape, SkinPalette } from '../types';
import { MUSTARD } from './hands';

type Tf = (p: Point) => Point;
export type Pt = readonly [x: number, y: number];

/* Curves ------------------------------------------------------------------------------------ */

const P = (x: number, y: number): Point => ({ x, y });
const f1 = (v: number): string => String(Math.round(v * 10) / 10);

/** A smooth curve through every point, as cubics. */
export function curve(pts: readonly Point[], closed = false, tf?: Tf): Shape {
  const b = new PathBuilder(tf, 8);
  const count = pts.length;
  const at = (i: number): Point => pts[closed ? (i + count) % count : Math.max(0, Math.min(count - 1, i))] ?? P(0, 0);
  b.moveTo(at(0).x, at(0).y);
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // Handles never outgrow their own segment, so uneven spacing cannot kink the curve.
    const seg = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const reach = (a: Point, c: Point): number => Math.min(1 / 6, seg / 2.6 / (Math.hypot(c.x - a.x, c.y - a.y) || 1));
    const k1 = reach(p0, p2);
    const k2 = reach(p1, p3);
    b.cubicTo(p1.x + (p2.x - p0.x) * k1, p1.y + (p2.y - p0.y) * k1, p2.x - (p3.x - p1.x) * k2, p2.y - (p3.y - p1.y) * k2, p2.x, p2.y);
  }
  if (closed) b.close();
  const { d, poly } = b.build();
  // One decimal is plenty on a 900 px stage, and keeps the markup small.
  return { d: d.replace(/(\.\d)\d/g, '$1'), poly };
}

/** The same idea in far less markup: quadratics through the midpoints. `to` is the number of decimals. */
function flow(pts: readonly Point[], to: 0 | 1 = 1, start = 'M'): string {
  const v = to ? f1 : (q: number): string => String(Math.round(q));
  return pts
    .map((p, i) => {
      const q = pts[i + 1];
      if (i === 0) return `${start}${v(p.x)} ${v(p.y)}`;
      return q ? `Q${v(p.x)} ${v(p.y)} ${v((p.x + q.x) / 2)} ${v((p.y + q.y) / 2)}` : `L${v(p.x)} ${v(p.y)}`;
    })
    .join('');
}

/** Height-ordered polyline read at `y`. */
function readAt(poly: readonly Point[], y: number): number {
  let prev = poly[0] ?? P(0, 0);
  if (y <= prev.y) return prev.x;
  for (const p of poly) {
    if (p.y >= y && p.y > prev.y) return prev.x + ((y - prev.y) / (p.y - prev.y)) * (p.x - prev.x);
    prev = p;
  }
  return prev.x;
}

export type Rng = () => number;

export function seeded(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Limbs ------------------------------------------------------------------------------------- */

export interface LimbPlan {
  /** Both edges from the wrist or ankle down, for the viewer's left limb. */
  outer: readonly Pt[];
  inner: readonly Pt[];
  /** Closes the far end, from the outer to the inner edge (knuckles, or under the foot). */
  cap: readonly Pt[];
  /** Heights the shaved area runs between. */
  from: number;
  to: number;
  /** Which `u` the light catches. */
  shine: number;
  /** Puts the drawing on the stage. */
  tf: Tf;
  mirrored: boolean;
}

export interface Limb {
  /** The limb with the back of the hand or foot, without fingers or toes. */
  skin: Shape;
  /** The area to shave, just inside the skin outline. */
  area: Shape;
  from: number;
  to: number;
  /** Where the light catches smooth skin. */
  shine: { u: number; y0: number; y1: number };
  /** Stage position: `u` runs across from the lit edge (-1) to the shaded edge (1), `y` is the design height. */
  at: (u: number, y: number) => Point;
  /** Half width at a design height. */
  half: (y: number) => number;
  /** Curve along the limb at a fixed `u`. */
  along: (u: number, y0: number, y1: number, steps?: number) => Shape;
}

/** How far a line around the limb bows towards the hand, as a share of the half width. */
const BOW = 0.17;

export function makeLimb(plan: LimbPlan): Limb {
  const edge = (pts: readonly Pt[]): Point[] => curve(pts.map(([x, y]) => P(x, y))).poly;
  const outer = edge(plan.outer);
  const inner = edge(plan.inner);
  const half = (y: number): number => (readAt(inner, y) - readAt(outer, y)) / 2;
  const at = (u: number, y: number): Point => {
    const h = half(y);
    const cx = (readAt(inner, y) + readAt(outer, y)) / 2;
    return plan.tf(P(cx + (plan.mirrored ? -u : u) * h, y - h * BOW * (1 - u * u)));
  };
  const along = (u: number, y0: number, y1: number, steps = 9): Shape => curve(Array.from({ length: steps + 1 }, (_, i) => at(u, y0 + ((y1 - y0) * i) / steps)));
  const { from, to } = plan;
  const E = 0.965;
  const rows = 9;
  const side = (u: number): Point[] => Array.from({ length: rows + 1 }, (_, i) => at(u, from + 16 + ((to - from - 32) * i) / rows));
  const cap = (y: number): Point[] => [-0.84, -0.5, 0, 0.5, 0.84].map((u) => at(u, y));
  return {
    skin: curve([...plan.outer, ...[...plan.inner].reverse(), ...[...plan.cap].reverse()].map(([x, y]) => P(x, y)), true, plan.tf),
    area: curve([...side(E), ...cap(to).reverse(), ...side(-E).reverse(), ...cap(from)], true),
    from,
    to,
    shine: { u: plan.shine, y0: from + 6, y1: to - 26 },
    at,
    half,
    along,
  };
}

/** One region per limb. */
export const limbTargets = (limbs: readonly Limb[]): TargetShape[] => limbs.map((l) => ({ type: 'poly', poly: l.area.poly }));

/* Fingers and toes -------------------------------------------------------------------------- */

export interface DigitPlan {
  base: Pt;
  tip: Pt;
  /** Sideways bow of the middle, in px (positive bends towards larger x). */
  bow: number;
  /** Half widths from base to the start of the round tip. */
  w: readonly number[];
  /** How long the round tip is, compared to its half width. */
  round: number;
  /** Nail: centre along the digit past the tip point, half width, half length, sideways shift. */
  nail: { d: number; w: number; h: number; shift?: number };
  /** Joint positions (0..1 along) that get skin folds. */
  folds: readonly number[];
}

export interface Digit {
  shape: Shape;
  /** Along `t` (0 base, 1 tip point) and across `u` (-1 lit side, 1 shaded side). */
  at: (t: number, u: number) => Point;
  half: (t: number) => number;
  nail: Shape;
  nailAt: (u: number, v: number) => Point;
  folds: readonly number[];
  mirrored: boolean;
}

export function makeDigit(plan: DigitPlan, tf: Tf, mirrored: boolean): Digit {
  const [bx, by] = plan.base;
  const [tx, ty] = plan.tip;
  const len = Math.hypot(tx - bx, ty - by);
  const nx0 = -(ty - by) / len;
  const ny0 = (tx - bx) / len;
  const c = P((bx + tx) / 2 + nx0 * plan.bow * 2, (by + ty) / 2 + ny0 * plan.bow * 2);
  const spot = (t0: number): { p: Point; dx: number; dy: number } => {
    const t = Math.max(0, Math.min(1, t0));
    const s = 1 - t;
    const dx = 2 * s * (c.x - bx) + 2 * t * (tx - c.x);
    const dy = 2 * s * (c.y - by) + 2 * t * (ty - c.y);
    const l = Math.hypot(dx, dy) || 1;
    const over = (t0 - t) * len;
    return { p: P(s * s * bx + 2 * s * t * c.x + t * t * tx + (dx / l) * over, s * s * by + 2 * s * t * c.y + t * t * ty + (dy / l) * over), dx: dx / l, dy: dy / l };
  };
  const half = (t: number): number => {
    const x = Math.max(0, Math.min(1, t)) * (plan.w.length - 1);
    const i = Math.min(plan.w.length - 2, Math.floor(x));
    return (plan.w[i] ?? 0) + ((plan.w[i + 1] ?? 0) - (plan.w[i] ?? 0)) * (x - i);
  };
  /** Point at `t` along and `side` px towards larger design x. */
  const local = (t: number, side: number): Point => {
    const { p, dx, dy } = spot(t);
    return P(p.x - dy * side, p.y + dx * side);
  };
  const steps = plan.w.length - 1;
  const left = Array.from({ length: steps + 1 }, (_, i) => local(i / steps, -half(i / steps)));
  const right = Array.from({ length: steps + 1 }, (_, i) => local(i / steps, half(i / steps)));
  const r = half(1);
  const cap = [-62, -30, 0, 30, 62].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return local(1 + (Math.cos(a) * r * plan.round) / len, Math.sin(a) * r);
  });
  const m = mirrored ? -1 : 1;
  const at = (t: number, u: number): Point => tf(local(t, u * m * half(t)));
  const { d, w, h, shift = 0 } = plan.nail;
  const nailLocal = (x: number, y: number): Point => local(1 + (d - y * h) / len, x * w + shift);
  const nailOutline: readonly Pt[] = [[-0.96, -0.3], [-0.76, -0.92], [0, -1.08], [0.76, -0.92], [0.96, -0.3], [0.76, 0.66], [0, 1.03], [-0.76, 0.66]];
  return {
    shape: curve([...left, ...cap, ...right.reverse()], true, tf),
    at,
    half,
    nail: curve(nailOutline.map(([x, y]) => nailLocal(x, y)), true, tf),
    nailAt: (u, v) => tf(nailLocal(u * m, v)),
    folds: plan.folds,
    mirrored,
  };
}

/* Skin -------------------------------------------------------------------------------------- */

type Id = (name: string) => string;

export interface SkinTones {
  core: string;
  turn: string;
  gloss: string;
  fold: string;
}

export const skinTones = (s: SkinPalette): SkinTones => ({
  core: mix(s.shade, s.deep, 0.38),
  turn: mix(s.base, s.shade, 0.75),
  gloss: lighten(s.highlight, luminance(s.base) > 0.5 ? 1 : 0.5),
  fold: mix(s.shade, s.deep, 0.55),
});

export const clip = (id: string, d: string): string => `<clipPath id="${id}"><path d="${d}"/></clipPath>`;

/** A tapered sliver along the middle of `pts`, `w` wide at its fullest. */
export function sliver(pts: readonly Point[], w: number): string {
  const last = pts.length - 1;
  const side = (s: 1 | -1): Point[] =>
    pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)] ?? p;
      const b = pts[Math.min(last, i + 1)] ?? p;
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const k = (s * w * Math.sin((Math.PI * i) / last) ** 0.7) / 2;
      return P(p.x - ((b.y - a.y) / l) * k, p.y + ((b.x - a.x) / l) * k);
    });
  return `${flow([...side(1), ...side(-1).reverse().slice(1)])}Z`;
}

/** A thin curved sliver from `a` to `b` through `m`, pointed at both ends. */
export function crease(a: Point, m: Point, b: Point, w: number): string {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = (-(b.y - a.y) / l) * w;
  const ny = ((b.x - a.x) / l) * w;
  return `M${f1(a.x)} ${f1(a.y)}Q${f1(m.x - nx)} ${f1(m.y - ny)} ${f1(b.x)} ${f1(b.y)}Q${f1(m.x + nx)} ${f1(m.y + ny)} ${f1(a.x)} ${f1(a.y)}Z`;
}

/** A soft line that melts away at both ends: strokes that shrink in length as well as in width, all one solid colour. */
export function meltLine(id: string, pts: readonly Point[], color: string, w: number, alpha: number, blur: number, melt = 0.2, steps = 9): string {
  const { d, poly } = curve(pts);
  const len = poly.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - (poly[i - 1]?.x ?? 0), p.y - (poly[i - 1]?.y ?? 0)) : 0), 0);
  const outer = w + 3.4 * blur;
  const inner = Math.max(1, w - 3.4 * blur);
  return (
    `<defs><path id="${id}" d="${d}"/></defs><g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">` +
    falloff(alpha * Math.min(1, 0.35 + w / (5.2 * blur)), steps)
      .map((a, i) => {
        const t = i / (steps - 1);
        const cut = len * melt * t;
        return `<use href="#${id}" stroke-width="${f1(outer - (outer - inner) * t)}" stroke-opacity="${a.toFixed(3)}" stroke-dasharray="${f1(len - 2 * cut)} ${f1(len * 2)}" stroke-dashoffset="${f1(-cut)}"/>`;
      })
      .join('') +
    `</g>`
  );
}

/** Skin tones across a limb by `u`, from the lit edge (-1) to the shaded edge (1), with a little light bounced back at the end. */
function limbTone(skin: SkinPalette, shine: number): (u: number) => string {
  const { core } = skinTones(skin);
  const keys: readonly (readonly [number, string])[] = [
    [-1, mix(skin.base, skin.shade, 0.9)],
    [-0.9, mix(skin.base, skin.shade, 0.3)],
    [-0.76, mix(skin.base, skin.light, 0.35)],
    [shine - 0.12, mix(skin.light, skin.highlight, 0.18)],
    [shine + 0.12, mix(skin.light, skin.highlight, 0.1)],
    [0.02, mix(skin.base, skin.light, 0.5)],
    [0.3, skin.base],
    [0.62, mix(skin.base, skin.shade, 0.55)],
    [0.84, mix(skin.shade, core, 0.3)],
    [0.95, core],
    [1, mix(core, skin.base, 0.3)],
  ];
  return (u) => {
    const i = Math.max(1, keys.findIndex(([k]) => k >= u));
    const [[u0, c0], [u1, c1]] = [keys[i - 1] ?? [-1, skin.base], keys[i] ?? [1, core]];
    return mix(c0, c1, Math.max(0, Math.min(1, (u - u0) / (u1 - u0))));
  };
}

/** How far apart two colours are, in 8-bit steps. */
const apart = (a: string, b: string): number => Math.max(...hexToRgb(a).map((v, i) => Math.abs(v - (hexToRgb(b)[i] ?? 0))));

/** Rounds a limb with light from the left: solid bands that follow its form, each a barely visible step from the last. Stacked gradients would weave a grid into the skin. `rows` are the heights its form is read at. */
export function roundLimb(ctx: ArtContext, l: Limb, rows: readonly number[]): string {
  const tone = limbTone(ctx.skin, l.shine.u);
  let out = `<path d="M0 0H900V1200H0Z" fill="${tone(-1)}"/>`;
  let last = tone(-1);
  let from = -1;
  for (let u = -1; u < 1; u += 0.004) {
    const c = tone(u);
    if (u - from < 0.024 || apart(c, last) < 2) continue;
    out += `<path d="${flow(rows.map((y) => l.at(u, y)))}H900V0Z" fill="${c}"/>`;
    last = c;
    from = u;
  }
  return out;
}

/** A soft streak that tapers to nothing at both ends. */
const streak = (pts: readonly Point[], w: number, color: string, a: number, steps = 6): string =>
  `<g fill="${color}">${falloff(a, steps).map((alpha, i) => `<path d="${sliver(pts, w * (1 - i / (steps + 0.6)))}" fill-opacity="${alpha.toFixed(3)}"/>`).join('')}</g>`;

/** A four-pointed glint with hollow sides. */
const glint = (p: Point, r: number): string => {
  const q = r * 0.1;
  return `M${f1(p.x)} ${f1(p.y - r)}Q${f1(p.x + q)} ${f1(p.y - q)} ${f1(p.x + r)} ${f1(p.y)}Q${f1(p.x + q)} ${f1(p.y + q)} ${f1(p.x)} ${f1(p.y + r)}Q${f1(p.x - q)} ${f1(p.y + q)} ${f1(p.x - r)} ${f1(p.y)}Q${f1(p.x - q)} ${f1(p.y - q)} ${f1(p.x)} ${f1(p.y - r)}Z`;
};

/** The clean gleam that says "smooth": a long soft streak with a bright core, and two glints. `fuzz` dulls it again. */
export function gleam(ctx: ArtContext, l: Limb, w = 11): string {
  const t = skinTones(ctx.skin);
  const { u, y0, y1 } = l.shine;
  const pts = (a: number, b: number): Point[] => Array.from({ length: 6 }, (_, i) => l.at(u, a + ((b - a) * i) / 5));
  const long = y0 + (y1 - y0) * 0.7;
  return (
    streak(pts(y0, y1), w * 4, ctx.skin.highlight, 0.62, 7) +
    streak(pts(y0 + 40, long), w * 1.2, t.gloss, 0.86, 3) +
    streak(pts(long + 20, long + 70), w, t.gloss, 0.8, 2) +
    `<path d="${glint(l.at(u, y0 + 96), w * 2.2)}${glint(l.at(u + 0.62, y1 - 118), w * 1.4)}" fill="#FFFFFF" fill-opacity="0.92"/>`
  );
}

/** Nails she stopped looking after: grown past the fingertip, torn, and still wearing last season's polish. `[u, v]`, cuticle at 1 and fingertip at -1. */
const TORN: readonly (readonly Pt[])[] = [
  [[0.98, -1.5], [0.66, -1.86], [0.4, -1.42], [0.08, -1.74], [-0.28, -2.06], [-0.6, -1.7], [-0.97, -1.86]],
  [[0.98, -1.98], [0.6, -2.08], [0.3, -1.66], [0.02, -1.8], [-0.36, -1.34], [-0.68, -1.6], [-0.97, -1.4]],
  [[0.98, -1.62], [0.7, -1.48], [0.44, -1.88], [0.04, -2.1], [-0.24, -1.62], [-0.62, -1.84], [-0.97, -1.56]],
];
const POLISH: readonly (readonly Pt[])[] = [
  [[1.1, 0.42], [1.1, -0.36], [0.5, -0.5], [0.62, -1.02], [1.1, -1.1], [0.62, -1.5], [0.2, -1.16], [-0.24, -1.6], [-0.6, -1.3], [-1.1, -1.44], [-1.1, 0.4], [0, 0.6]],
  [[1.1, 0.34], [1.1, -1.42], [0.5, -1.62], [0.2, -1.2], [-0.2, -1.36], [-0.5, -0.96], [-1.1, -1.06], [-1.1, -0.5], [-0.44, -0.34], [-0.52, 0.1], [-1.1, 0.2], [-0.7, 0.44], [0, 0.56]],
  [[1.1, 0.4], [1.1, -0.94], [0.56, -0.86], [0.42, -1.3], [0.02, -1.62], [-0.3, -1.14], [-1.1, -1.24], [-1.1, 0.36], [-0.2, 0.58], [-0.12, 0.04], [0.26, 0.1], [0.3, 0.56]],
];

function oldNail(ctx: ArtContext, id: Id, k: string, d: Digit, i: number): string {
  const { skin } = ctx;
  const edge = mix(skin.deep, '#6A4A2A', 0.45);
  const line = (pts: readonly Pt[]): string => pts.map(([u, v]) => d.nailAt(u, v)).map((p) => `${f1(p.x)} ${f1(p.y)}`).join('L');
  const pt = (u: number, v: number): string => { const p = d.nailAt(u, v); return `${f1(p.x)} ${f1(p.y)}`; };
  const nail = `M${pt(-0.97, -0.4)}Q${pt(-0.94, 0.66)} ${pt(-0.5, 0.94)}Q${pt(0, 1.12)} ${pt(0.5, 0.94)}Q${pt(0.94, 0.66)} ${pt(0.97, -0.4)}L${line(TORN[i % 3] ?? [])}Z`;
  return (
    `<defs>${clip(id(`${k}-nail`), nail)}</defs>` +
    `<path d="${nail}" fill="${mix('#EFE4C2', skin.light, 0.15)}" stroke="${edge}" stroke-width="2.6" stroke-opacity="0.6" stroke-linejoin="round"/>` +
    `<g clip-path="${url(id(`${k}-nail`))}"><path d="M${pt(-1.2, -0.62)}Q${pt(0, -0.9)} ${pt(1.2, -0.62)}L${pt(1.2, 1.3)}L${pt(-1.2, 1.3)}Z" fill="${mix('#D9A79A', skin.base, 0.3)}"/>` +
    `<path d="M${line(POLISH[i % 3] ?? [])}Z" fill="${MUSTARD.base}" stroke="${MUSTARD.dark}" stroke-width="1.6" stroke-opacity="0.7" stroke-linejoin="round"/>` +
    `<path d="${crease(d.nailAt(-0.5, -0.9), d.nailAt(-0.66, -0.3), d.nailAt(-0.5, 0.2), 2.6)}" fill="${lighten(MUSTARD.light, 0.35)}"/></g>`
  );
}

/** One finger or toe: rounded by light from the left, soft folds at the joints, a nail. `i` picks how the nail is torn. */
export function paintDigit(ctx: ArtContext, id: Id, k: string, d: Digit, i: number): string {
  const { skin } = ctx;
  const t = skinTones(skin);
  const fold = (at: number, j: number): string => {
    const arc = (dt: number, w: number, u: number): string => crease(d.at(at + dt, -u), d.at(at + dt + 0.034, 0), d.at(at + dt, u), w);
    return `${arc(0, 2.6, 0.6 - j * 0.1)}${arc(0.045, 1.8, 0.42)}`;
  };
  const a = d.at(0.55, -1);
  const b = d.at(0.55, 1);
  const stops = [{ o: 0, c: mix(skin.base, skin.shade, 0.5) }, { o: 0.13, c: mix(skin.base, skin.light, 0.5) }, { o: 0.32, c: mix(skin.light, skin.highlight, 0.3) }, { o: 0.56, c: mix(skin.base, skin.light, 0.15) }, { o: 0.82, c: mix(skin.shade, skin.base, 0.2) }, { o: 0.95, c: t.core }, { o: 1, c: mix(t.core, skin.base, 0.3) }];
  const tip = d.at(0.92, 0);
  return (
    `<defs>${linear(id(`${k}-g`), stops, a.x, a.y, b.x, b.y, true)}</defs>` +
    `<use href="#${id(`${k}-o`)}" fill="${url(id(`${k}-g`))}"/>` +
    d.folds.map((f, j) => { const p = d.at(f - 0.05, -0.2); return puff(id('glow'), p.x, p.y, d.half(f) * 0.55, d.half(f) * (j ? 0.6 : 0.85), 0.4); }).join('') +
    `<path d="${d.folds.map(fold).join('')}" fill="${t.fold}" fill-opacity="0.42"/>` +
    // A warm fingertip.
    puff(id('blush'), tip.x, tip.y, d.half(1) * 1.15, d.half(1) * 1.6, 0.26) +
    oldNail(ctx, id, k, d, i)
  );
}

/* Cloth ------------------------------------------------------------------------------------- */

/** The room's lilac, bounced into every shadow. */
export const LILAC_SHADE = '#A99CC8';
const TILE = 150;

const walk = (pts: readonly Point[], step: () => number): { p: Point; nx: number; ny: number }[] => {
  const out: { p: Point; nx: number; ny: number }[] = [];
  let next = 0;
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] ?? P(0, 0);
    const b = pts[i] ?? a;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    while (len > 0 && next <= run + len) {
      const t = (next - run) / len;
      out.push({ p: P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t), nx: (b.y - a.y) / len, ny: -(b.x - a.x) / len });
      next += step();
    }
    run += len;
  }
  return out;
};

/** A soft towelling edge along the line, as path commands after a move. Positive `amp` loops to the left of travel. */
export function fluffy(pts: readonly Point[], step: number, amp: number, rng: Rng): string {
  const wave = walk(pts, () => step * (0.8 + rng() * 0.5)).slice(1).map(({ p, nx, ny }, i) => {
    const h = i % 2 === 0 ? amp * (0.8 + rng() * 0.6) : -amp * 0.35;
    return P(p.x + nx * h, p.y + ny * h);
  });
  let d = '';
  for (let i = 0; i < wave.length - 1; i++) {
    const a = wave[i] ?? P(0, 0);
    const b = wave[i + 1] ?? a;
    d += `Q${f1(a.x)} ${f1(a.y)} ${f1((a.x + b.x) / 2)} ${f1((a.y + b.y) / 2)}`;
  }
  const last = pts[pts.length - 1];
  return last ? `${d}L${f1(last.x)} ${f1(last.y)}` : d;
}

/** One square of towelling pile, reused by `pile`. */
export function pileTile(id: Id): string {
  const rng = seeded(7);
  let d = '';
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 11; col++) {
      if (rng() < 0.1) continue;
      const lean = (rng() - 0.5) * 2.6;
      const len = 1.6 + rng() * 2.6;
      d += `M${Math.round(((col + (row % 2) / 2 + (rng() - 0.5) * 0.7) * TILE) / 11)} ${Math.round(((row + (rng() - 0.5) * 0.6) * TILE) / 13)}l${f1(Math.cos(lean) * len)} ${f1(Math.sin(lean) * len)}`;
    }
  }
  return `<path id="${id('pile')}" d="${d}"/>`;
}

/** Towelling texture over `r` (clip it): each tuft is a shaded stroke with a lit one on its shoulder. */
export function pile(id: Id, r: Rect, dark: string, lit: string, strength = 1): string {
  let tiles = '';
  for (let row = 0, y = r.y; y < r.y + r.h; row++, y += TILE) for (let x = r.x - (row % 2) * 63; x < r.x + r.w; x += TILE) tiles += `<use href="#${id('pile')}" x="${f1(x)}" y="${f1(y)}"/>`;
  const coat = (c: string, w: number, a: number, dx: number, dy: number): string =>
    `<g fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${n(a * strength)}" stroke-linecap="round" transform="translate(${dx} ${dy})">${tiles}</g>`;
  return coat(dark, 3.6, 0.2, 0.9, 1.8) + coat(lit, 3.2, 0.5, 0, 0);
}

export interface Cloth {
  lit: string;
  base: string;
  half: string;
  deep: string;
}

export const robeCloth = ({ robe }: ArtContext): Cloth => ({
  lit: lighten(robe.base, 0.85),
  base: mix(robe.base, lighten(LILAC_SHADE, 0.8), 0.25),
  half: mix(robe.base, mix(robe.shade, LILAC_SHADE, 0.55), 0.45),
  deep: mix(robe.shade, LILAC_SHADE, 0.78),
});

/* Fuzz -------------------------------------------------------------------------------------- */

/** One hair: a tapered blade that starts at `a0` degrees and curls by `curl` degrees along its length. */
function blade(x: number, y: number, len: number, a0: number, curl: number, w: number, steps = 5): string {
  let a = (a0 * Math.PI) / 180;
  const da = (curl * Math.PI) / 180 / steps;
  const spine: Point[] = [P(x, y)];
  for (let i = 1; i <= steps; i++) {
    const p = spine[i - 1] ?? P(x, y);
    // The curl tightens towards the tip.
    a += da * (0.5 + i / steps);
    spine.push(P(p.x + Math.sin(a) * (len / steps), p.y - Math.cos(a) * (len / steps)));
  }
  const edge = (s: 1 | -1): Point[] =>
    spine.map((p, i) => {
      const q = spine[i + 1] ?? p;
      const o = spine[i - 1] ?? p;
      const l = Math.hypot(q.x - o.x, q.y - o.y) || 1;
      const k = (s * w * (i === 0 ? 0.4 : (1 - i / steps) ** 0.8)) / 2;
      return P(p.x - ((q.y - o.y) / l) * k, p.y + ((q.x - o.x) / l) * k);
    });
  return `${flow(edge(1))}${flow(edge(-1).reverse(), 1, 'L')}Z`;
}

/** Locks of five hairs combed the same way, centred on the origin and growing up. Placed with `<use>`. */
const LOCKS = 6;
export function lockDefs(id: Id): string {
  const rng = seeded(23);
  return Array.from({ length: LOCKS }, (_, i) => {
    const dir = i % 2 ? 1 : -1;
    let d = '';
    for (let j = 0; j < 5; j++) {
      const x = (j / 4) * 30 - 15 + (rng() - 0.5) * 5;
      d += blade(x, 14 + (rng() - 0.5) * 16, 36 + rng() * 15, x * 0.7 - dir * 10 + (rng() - 0.5) * 12, dir * (26 + rng() * 46), 4.6 + rng() * 1.5, 4);
    }
    return `<path id="${id(`t${i}`)}" d="${d}"/>`;
  }).join('');
}

/** The fuzz follows her hair colour. */
export const fuzzUses = ({ hair }: ArtContext): unknown => [hair.base, hair.shade, hair.light, hair.shine, hair.line];

/** Colours that keep the fuzz readable on her skin: deep strands, a softer body, and a lit few. */
const fuzzTones = ({ hair, skin }: ArtContext): { deep: string; body: string; soft: string; lit: string; wash: string } => ({
  deep: mix(hair.line, hair.shade, 0.5),
  body: mix(hair.shade, hair.base, 0.6),
  soft: mix(hair.light, hair.shine, 0.12),
  lit: hair.shine,
  wash: mix(hair.shade, skin.deep, 0.55),
});

/** A springy curl: three loops that tighten towards the tip. */
function corkscrew(at: Point, deg: number, len: number, dir: 1 | -1): string {
  const a = (deg * Math.PI) / 180;
  const pts = Array.from({ length: 19 }, (_, i) => {
    const q = i / 18;
    const th = q * Math.PI * 6;
    const r = 13 * (1 - q * 0.62);
    const x = dir * r * (1 - Math.cos(th)) * 0.9 - dir * r;
    const y = -(q * len) + r * 0.95 * Math.sin(th);
    return P(at.x + x * Math.cos(a) - y * Math.sin(a), at.y + x * Math.sin(a) + y * Math.cos(a));
  });
  return flow(pts);
}

/** A little wisp of hair growing out of one spot, for places the pelt has no business being. */
export function wisp(ctx: ArtContext, at: Point, deg: number, sc: number): string {
  const t = fuzzTones(ctx);
  const hairs = (list: readonly (readonly [number, number, number])[]): string => list.map(([a, len, curl], i) => blade(a * 0.32, (i % 3) * 4 - 4, len, a, curl, 5, 4)).join('');
  return (
    `<g transform="translate(${f1(at.x)} ${f1(at.y)}) rotate(${deg}) scale(${sc})"><path d="${hairs([[-32, 26, -46], [-23, 33, -34], [-13, 39, -40], [-4, 43, 26], [6, 38, -24], [13, 42, 40], [23, 34, 30], [32, 27, 48]])}" fill="${t.deep}"/>` +
    `<path d="${hairs([[-19, 28, -36], [1, 34, 24], [18, 29, 38]])}" fill="${t.lit}"/></g>`
  );
}

/** A comic pelt on one limb: a soft dark coat, springy tufts that lean outwards, a few lit curls. It thins out raggedly towards the hand, and slips under the robe along `hem`. */
export function fuzz(ctx: ArtContext, id: Id, k: string, l: Limb, seed: number, hem: readonly Point[], clear: readonly { p: Point; r: number }[] = []): string {
  const t = fuzzTones(ctx);
  const rng = seeded(seed);
  const { from, to } = l;
  const wave = (u: number, s: number): number => Math.sin(u * 4.6 + s) * 0.6 + Math.sin(u * 10.5 + s * 2.3) * 0.4;
  /** 0 outside the pelt, 1 where it is thick. Every column starts at its own height, so the end is ragged. */
  const thick = (u: number, y: number): number => Math.max(0, Math.min(1, (y - from - 8 - 34 * wave(u, seed)) / 92, (to + 62 - y) / 40));
  // Fine down between the tufts, and lone hairs that thin out towards the hand.
  let down = '';
  for (let i = 0; i < 110; i++) {
    const stray = i > 69;
    const u = (rng() * 2 - 1) * 0.84;
    const p = l.at(u, stray ? from + 62 - 96 * rng() ** 1.7 : from + 60 + rng() * (to - from - 40));
    const a = u * (stray ? 1 : 0.7) + (rng() - 0.5) * 0.9;
    const len = 12 + rng() * 12;
    const bend = (stray ? Math.sign(u) * -5 : 0) + (rng() - 0.5) * 11;
    const dx = Math.sin(a) * len;
    const dy = -Math.cos(a) * len;
    down += `M${Math.round(p.x)} ${Math.round(p.y)}q${f1(dx / 2 - (dy / len) * bend)} ${f1(dy / 2 + (dx / len) * bend)} ${f1(dx)} ${f1(dy)}`;
  }
  const spots: { u: number; y: number }[] = [];
  for (let y = from - 24; y < to + 50; y += 23) {
    const cols = Math.max(4, Math.round(l.half(y) / 14));
    for (let c = 0; c <= cols; c++) spots.push({ u: ((c + rng() * 0.8 - 0.4) / cols) * 1.9 - 0.95, y: y + (rng() - 0.5) * 24 });
  }
  spots.sort((a, b) => a.y - b.y);
  const tufts = spots
    .map(({ u: u0, y }) => {
      const u = Math.max(-0.88, Math.min(0.88, u0));
      const p = l.at(u, y);
      const full = thick(u, y);
      if (full <= 0 || rng() > 0.3 + full || clear.some((q) => Math.hypot(q.p.x - p.x, q.p.y - p.y) < q.r)) return '';
      const edge = Math.max(0, Math.abs(u) - 0.42) / 0.46;
      const sc = (0.96 + rng() * 0.32) * (1 - edge * 0.24) * (0.56 + 0.44 * full);
      // Near the edge, pick a lock that curls back in.
      const lock = Math.floor(rng() * 3) * 2 + (edge > 0.05 ? (u > 0 ? 0 : 1) : Math.floor(rng() * 2));
      const pick = rng();
      const tone = pick < 0.36 ? t.deep : pick < 0.7 ? t.body : pick < 0.93 ? t.soft : t.lit;
      // The nap wanders: it fans outwards and waves down the limb.
      const deg = Math.max(-34, Math.min(34, u * 34 + 22 * (1 - edge * 0.8) * Math.sin(y / 46 + seed + u * 1.6) + (rng() - 0.5) * (14 + 26 * (1 - full))));
      return `<use href="#${id(`t${lock}`)}" transform="translate(${Math.round(p.x)} ${Math.round(p.y)})rotate(${Math.round(deg)})scale(${f1(sc)})"${tone === t.deep ? '' : ` fill="${tone}"`}/>`;
    })
    .join('');
  // A few springy corkscrew curls on top.
  let curls = '';
  for (let i = 0; i < 4; i++) {
    const u = (i % 2 ? 1 : -1) * (0.12 + rng() * 0.22);
    const p = l.at(u * Math.min(1, l.half(from + 120) / 80), from + 142 + ((to - from - 146) * (i + rng() * 0.4)) / 3.6);
    if (!clear.some((q) => Math.hypot(q.p.x - p.x, q.p.y - p.y) < q.r + 30)) curls += corkscrew(p, u * 60 + (rng() - 0.5) * 30, 66 + rng() * 16, i % 2 ? 1 : -1);
  }
  const matte = Array.from({ length: 6 }, (_, i) => l.at(l.shine.u, l.shine.y0 - 14 + ((l.shine.y1 - l.shine.y0 + 28) * i) / 5));
  const spark = l.at(l.shine.u + 0.62, l.shine.y1 - 118);
  const first = hem[0] ?? P(0, 0);
  return (
    `<defs>${clip(id(`${k}-c`), l.skin.d)}${clip(id(`${k}-h`), `${curve(hem).d}V0H${f1(first.x)}Z`)}</defs><g clip-path="${url(id(`${k}-h`))}">` +
    // Fuzzy skin does not shine: a matte coat over the gleam first, then the shadow of the fur.
    `<g clip-path="${url(id(`${k}-c`))}">${streak(matte, 74, mix(ctx.skin.base, ctx.skin.light, 0.4), 1, 5)}<circle cx="${f1(spark.x)}" cy="${f1(spark.y)}" r="20" fill="${mix(ctx.skin.base, ctx.skin.shade, 0.2)}"/>` +
    `${meltLine(id(`${k}-w`), Array.from({ length: 6 }, (_, i) => l.at(0, from + 92 + ((to - from - 30) * i) / 5)), t.wash, l.half((from + to) / 2) * 1.5, 0.56, 24, 0.06, 9)}</g>` +
    `<path d="${down}" fill="none" stroke="${t.deep}" stroke-width="2" stroke-opacity="0.85" stroke-linecap="round"/>` +
    `<g fill="${t.deep}">${tufts}</g>` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><defs><path id="${id(`${k}-q`)}" d="${curls}"/></defs>${[[t.wash, 11, 0.6, 0], [t.deep, 6.6, 1, 0], [t.lit, 2.8, 1, -1.3]].map(([c, w, a, o]) => `<use href="#${id(`${k}-q`)}" x="${o}" y="${o}" stroke="${c}" stroke-width="${w}" stroke-opacity="${a}"/>`).join('')}</g></g>`
  );
}

/** A little ponytail of fuzz, tied with a bow. Root at the origin, growing up. */
export function bowTail(ctx: ArtContext, at: Point, deg: number, sc: number, ribbon: string): string {
  const t = fuzzTones(ctx);
  const strand = (a: number, w: number, len: number): string => blade(a * 0.1, -20, len - Math.abs(a) * 0.36, a * 1.05, -a * 1.1 + (a > 0 ? 9 : -9), w, 4);
  const tail = [-46, 46, -33, 33, -20, 20, -7, 7].map((a, i) => strand(a, 15, 84 + (i % 3) * 7)).join('');
  const root = [-30, -18, -6, 6, 18, 30].map((a) => `M${f1(a * 0.8)} 4Q${f1(a * 0.45)} -10 0 -22`).join('');
  const dark = darken(mix(ribbon, '#A0305E', 0.4), 0.05);
  const loop = (s: 1 | -1): string => `M0 -21C${s * 9} -40 ${s * 30} -42 ${s * 31} -26C${s * 32} -11 ${s * 11} -10 0 -21Z`;
  return (
    `<g transform="translate(${f1(at.x)} ${f1(at.y)}) rotate(${deg}) scale(${sc})">` +
    `<path d="${root}" fill="none" stroke="${t.deep}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M0 -18C-22 -30 -36 -48 -31 -72Q-22 -66 -18 -88Q-9 -78 -4 -99Q6 -80 14 -92Q18 -70 30 -74C36 -48 22 -30 0 -18Z" fill="${t.deep}"/>` +
    `<path d="${tail}" fill="${t.body}" stroke="${t.deep}" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<path d="${[-46, -33, -24, -12, 0, 9, 20, 31, 45].map((a, i) => strand(a, i % 3 === 1 ? 5.4 : 3.4, 66 + (i % 2) * 9)).join('')}" fill="${t.lit}"/>` +
    `<path d="M-3 -19C-9 -8 -13 -3 -18 1L-9 3L-6 9C-3 0 0 -8 2 -18ZM3 -19C9 -8 13 -3 18 1L9 3L6 9C3 0 0 -8 -2 -18Z" fill="${mix(ribbon, dark, 0.45)}"/>` +
    `<path d="${loop(1)}${loop(-1)}" fill="${ribbon}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="M-6 -24C-12 -33 -20 -36 -25 -33M6 -24C12 -33 20 -36 25 -33" fill="none" stroke="${lighten(ribbon, 0.6)}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M-5 -20C-10 -17 -17 -16 -22 -18M5 -20C10 -17 17 -16 22 -18" fill="none" stroke="${dark}" stroke-width="2" stroke-opacity="0.6" stroke-linecap="round"/>` +
    `<rect x="-6.5" y="-28" width="13" height="14" rx="5" fill="${mix(ribbon, dark, 0.22)}" stroke="${dark}" stroke-width="1.4"/>` +
    `<path d="M-2.6 -25V-20" stroke="${lighten(ribbon, 0.65)}" stroke-width="2.4" stroke-linecap="round"/>` +
    `</g>`
  );
}

/** A cowlick swirl: strands combed round into a neat whorl. */
export function whorl(ctx: ArtContext, id: Id, at: Point, r: number, deg: number): string {
  const t = fuzzTones(ctx);
  const count = 15;
  const arm = (i: number): string => {
    const a0 = (i / count) * Math.PI * 2 + deg / 57;
    const r1 = r * (0.84 + ((i * 5) % 4) * 0.09);
    const spot = (q: number): string => {
      const rad = r1 * (1 - q) ** 0.8 + 2;
      return `${f1(at.x + Math.cos(a0 + q * 3.7) * rad)} ${f1(at.y + Math.sin(a0 + q * 3.7) * rad)}`;
    };
    return `M${spot(0)}Q${spot(0.13)} ${spot(0.25)}T${spot(0.5)}T${spot(0.75)}T${spot(1)}`;
  };
  const strands = (f: (i: number) => boolean, c: string, w: number, off = 0): string =>
    `<path d="${Array.from({ length: count }, (_, i) => (f(i) ? arm(i) : '')).join('')}" stroke="${c}" stroke-width="${w}"${off ? ` transform="translate(${off} ${off})"` : ''}/>`;
  return (
    `<defs>${feather(id('eye'), t.wash)}</defs>${puff(id('eye'), at.x, at.y, r * 1.2, r * 1.2, 0.8)}` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${strands((i) => i % 2 === 0, t.body, 4.6)}${strands((i) => i % 2 === 1, t.deep, 4.4)}${strands((i) => i % 3 !== 1, t.lit, 1.7, -1.5)}</g>`
  );
}

/* Foam -------------------------------------------------------------------------------------- */

export const FOAM = { white: '#FFFFFF', soft: '#F2EDFA', shade: '#D6CCEA', deep: '#BEB1DB' } as const;

/** Three puff gradients: in the light, in the middle, in the shade. Bright at the upper left, a soft lilac underside. */
export const foamDefs = (id: Id): string => {
  const puffy = (name: string, a: string, b: string, c: string): string =>
    radial(id(name), [{ o: 0, c: FOAM.white }, { o: 0.4, c: FOAM.white }, { o: 0.62, c: a }, { o: 0.82, c: b }, { o: 1, c }], 0.34, 0.27, 0.86);
  return (
    puffy('p0', '#FDFBFF', '#F1ECF9', '#D9CFEC') +
    puffy('p1', '#F9F6FD', '#E8E1F4', '#CBBFE3') +
    puffy('p2', '#F1ECF9', '#DBD1EC', '#B9ABD8') +
    radial(id('bub'), [{ o: 0, c: '#FFFFFF', a: 0.25 }, { o: 0.62, c: '#E9DDF8', a: 0.45 }, { o: 0.9, c: '#B9A6DC', a: 0.75 }, { o: 1, c: '#FFFFFF', a: 0.95 }])
  );
};

export interface Dollop {
  x: number;
  y: number;
  r: number;
  tone: 0 | 1 | 2;
  /** Height compared to width. */
  k?: number;
  deg?: number;
}

export const dollops = (id: Id, list: readonly Dollop[]): string =>
  list
    .map(({ x, y, r, tone, k = 1, deg = 0 }) =>
      k === 1
        ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${url(id(`p${tone}`))}"/>`
        : `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r)}" ry="${f1(r * k)}" fill="${url(id(`p${tone}`))}"${deg ? ` transform="rotate(${Math.round(deg)} ${f1(x)} ${f1(y)})"` : ''}/>`,
    )
    .join('');

/** A bank of bath suds: overlapping heaps along a line of centres `[x, y, reach]`, breaking into small puffs at the edge. */
export function suds(centres: readonly (readonly [number, number, number])[], rng: Rng): Dollop[] {
  const list: Dollop[] = [];
  for (const [x, y, reach] of centres) {
    const count = Math.round(5 + reach / 9);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng() * 0.8;
      const far = reach * (0.72 + rng() * 0.3);
      const r = reach * (0.26 + rng() * 0.2);
      list.push({ x: x + Math.cos(a) * far, y: y + Math.sin(a) * far * 0.72, r, tone: Math.cos(a) > 0.5 ? 1 : 0 });
    }
    list.push({ x, y: y + reach * 0.06, r: reach * 0.92, k: 0.78, tone: 0 });
    for (let i = 0; i < 3; i++) list.push({ x: x + (rng() - 0.5) * reach, y: y + (rng() - 0.3) * reach * 0.6, r: reach * (0.36 + rng() * 0.16), k: 0.86, tone: rng() < 0.6 ? 0 : 1 });
  }
  return list.sort((a, b) => a.y + a.r * 0.4 - b.y - b.r * 0.4);
}

/** Thick shaving foam over one limb: one creamy mass with a lumpy rim and ragged ends, and a fat zigzag of fresh foam squirted down the middle. */
export function lather(id: Id, k: string, l: Limb, seed: number): string {
  const rng = seeded(seed);
  const { from, to } = l;
  // The mass, as overlapping lumps. Drawn three times, each smaller and nearer the light, it shades like a single soft body.
  // Lumps of one size share a path of dots, so the mass can be laid down again and again.
  const sizes = [22, 27, 33, 40];
  const dots = sizes.map(() => '');
  const lump = (u: number, y: number, r: number): void => {
    const p = l.at(u, y);
    const size = sizes.reduce((best, v, i) => (Math.abs(v - r) < Math.abs((sizes[best] ?? 0) - r) ? i : best), 0);
    dots[size] += `M${f1(p.x)} ${f1(p.y)}h.1`;
  };
  const reach = (u: number, s: number): number => Math.sin(u * 5 + seed + s) * 0.6 + Math.sin(u * 11 + seed * 2 + s) * 0.4;
  for (let y = from + 44; y < to - 14; y += 30) {
    const r = l.half(y);
    lump(-0.94 + 22 / r + (rng() - 0.5) * 0.08, y + (rng() - 0.5) * 12, 27 + rng() * 10);
    lump(0.94 - 22 / r + (rng() - 0.5) * 0.08, y + (rng() - 0.5) * 12, 27 + rng() * 10);
    lump(-0.3, y, 40);
    lump(0.3, y, 40);
  }
  for (const u of [-0.72, -0.36, 0, 0.36, 0.72]) {
    lump(u, from + 32 + 30 * reach(u, 0), 21 + rng() * 9);
    lump(u, to - 4 + 24 * reach(u, 2), 22 + rng() * 9);
  }
  const mass = (color: string, dr: number, dx: number, dy: number): string =>
    `<g fill="none" stroke="${color}" stroke-linecap="round" transform="translate(${dx} ${dy})">${sizes.map((r, i) => `<use href="#${id(`${k}-m${i}`)}" stroke-width="${2 * (r - dr)}"/>`).join('')}</g>`;
  // The rope: each run is laid over the end of the last, so it folds on itself like cream.
  const rows = Math.round((to - from - 104) / 52);
  const turn = (i: number): Point => l.at((i % 2 ? 1 : -1) * (0.5 + 0.06 * Math.sin(i * 2.1 + seed)), from + 58 + ((to - from - 116) * i) / rows);
  const rope = Array.from({ length: rows }, (_, i) => {
    const [a, b] = [turn(i), turn(i + 1)];
    const run = `M${f1(a.x)} ${f1(a.y)}C${f1(a.x + (b.x - a.x) * 0.3)} ${f1(a.y - 10)} ${f1(a.x + (b.x - a.x) * 0.72)} ${f1(b.y - 34)} ${f1(b.x)} ${f1(b.y)}`;
    const pass = (color: string, w: number, dx: number, dy: number, o = 1): string => `<use href="#${id(`${k}-r${i}`)}" x="${dx}" y="${dy}" stroke="${color}" stroke-width="${w}"${o === 1 ? '' : ` stroke-opacity="${o}"`}/>`;
    return (
      `<defs><path id="${id(`${k}-r${i}`)}" d="${run}"/></defs>` +
      pass(FOAM.deep, 50, 3, 9, 0.4) + pass('#CFC3E6', 47, 1, 3) + pass('#E9E2F5', 43, 0, 1) + pass('#F8F5FD', 35, -1, -2) + pass(FOAM.white, 23, -2, -5) +
      // Ridges from the nozzle.
      pass('#DCD2EE', 2.6, 2, 9, 0.8) + pass('#E9E2F5', 2.4, 1, 1, 0.9)
    );
  }).join('');
  const tail = turn(rows);
  const peak =
    `<g transform="translate(${f1(tail.x)} ${f1(tail.y - 6)})">` +
    `<ellipse cx="3" cy="9" rx="34" ry="21" fill="${url(id('p1'))}"/><ellipse cx="0" cy="-5" rx="24" ry="16" fill="${url(id('p1'))}"/>` +
    `<path d="M-17 -10C-16 -25 -4 -34 9 -32C19 -30 22 -21 17 -17C14 -22 8 -22 8 -16C9 -8 -3 -2 -11 -4C-16 -5 -18 -7 -17 -10Z" fill="${url(id('p0'))}"/></g>`;
  // Flecks that missed.
  const flecks = [[-0.5, from - 6, 8], [0.42, from - 12, 5.5], [0.62, from + 2, 9], [-0.16, from - 20, 5], [-0.7, to + 34, 7], [0.3, to + 30, 9]].map(([u = 0, y = 0, r = 0]) => ({ ...l.at(u, y), r: r + rng() * 2, tone: u > 0 ? 1 : 0 }) as Dollop);
  const bubbles = Array.from({ length: 6 }, () => {
    const p = l.at((rng() * 2 - 1) * 0.86, from + 40 + rng() * (to - from - 80));
    const r = 4 + rng() * 4;
    return `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(r)}" fill="${url(id('bub'))}"/><circle cx="${f1(p.x - r * 0.35)}" cy="${f1(p.y - r * 0.4)}" r="${f1(r * 0.26)}" fill="#FFFFFF"/>`;
  }).join('');
  return (
    `<defs>${dots.map((d, i) => `<path id="${id(`${k}-m${i}`)}" d="${d}"/>`).join('')}</defs><g opacity="0.16">${mass('#4B3A78', -4, 6, 10)}</g>` +
    mass('#C3B6DF', 0, 0, 0) + mass('#DED5F0', 2.5, -1.5, -2) + mass('#F1ECF9', 6, -3, -4.5) + mass('#FDFCFF', 11, -4.5, -7) +
    `<g fill="none" stroke-linecap="round">${rope}</g>${peak}${dollops(id, flecks)}${bubbles}`
  );
}

/* The room ---------------------------------------------------------------------------------- */

/** The same spa bathroom as behind her face: lilac tiles, porcelain, candles. */
export const ROOM = {
  glow: '#EFE6F3',
  wall: '#DDD2EA',
  dusk: '#C7BADD',
  shadow: '#8E7DB0',
  porcelain: '#FBF7FB',
  blush: '#F3CBD3',
  wax: '#FBF0E6',
  waxShade: '#E6CDC9',
  ember: '#F79A5B',
  flame: '#FFCB7D',
  leafLight: '#C4DCC3',
  leaf: '#9CC3A6',
  leafDark: '#76A38C',
  mintLit: '#DDF4EE',
  mint: '#B4E1D7',
  mintShade: '#84C3B9',
  mintDeep: '#5E9FA0',
} as const;

const melt = (c: string, a: number): Stop[] => [0, 0.2, 0.4, 0.6, 0.8, 1].map((o) => ({ o, c, a: a * (1 - o * o) ** 2 }));

export const roomDefs = (id: Id): string =>
  linear(id('wall'), [{ o: 0, c: ROOM.glow }, { o: 0.5, c: ROOM.wall }, { o: 1, c: ROOM.dusk }], 60, 0, 640, 1200, true) +
  radial(id('halo'), melt('#FFE4C4', 0.9)) +
  radial(id('foot'), melt(ROOM.shadow, 0.75)) +
  radial(id('beam'), melt('#FFFFFF', 0.7)) +
  linear(id('flame'), [{ o: 0, c: mix(ROOM.flame, ROOM.ember, 0.75) }, { o: 0.5, c: ROOM.flame }, { o: 1, c: '#FFF7DC' }]) +
  linear(id('wax'), [{ o: 0, c: ROOM.wax }, { o: 0.35, c: '#FFFBF7' }, { o: 0.7, c: mix(ROOM.wax, ROOM.waxShade, 0.6) }, { o: 1, c: darken(ROOM.waxShade, 0.05) }], 0, 0, 1, 0) +
  linear(id('warm'), [{ o: 0, c: ROOM.flame, a: 0.45 }, { o: 1, c: ROOM.flame, a: 0 }]) +
  radial(id('bubble'), [{ o: 0, c: '#FFFFFF', a: 0.1 }, { o: 0.6, c: '#FFFFFF', a: 0.16 }, { o: 0.84, c: ROOM.blush, a: 0.45 }, { o: 0.95, c: '#FFFFFF', a: 0.78 }, { o: 1, c: '#FFFFFF', a: 0 }]);

export const halo = (id: Id, name: string, cx: number, cy: number, rx: number, ry: number, a = 1): string =>
  `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${url(id(name))}" fill-opacity="${a}"/>`;

/** Glazed square tiles over the whole stage, down to `bottom`. */
export function tiles(id: Id, bottom: number, size = 100): string {
  const s = size - 5;
  const r = 9;
  const paths: string[] = ['', '', '', ''];
  for (let row = 0; row * size < bottom; row++) {
    for (let col = 0; col < 900 / size; col++) {
      const x = col * size + 2.5;
      const y = bottom - (row + 1) * size + 2.5;
      const k = (row * 5 + col * 3 + ((row * col) % 4)) % 3;
      paths[k] += `M${x + r} ${y}h${s - 2 * r}q${r} 0 ${r} ${r}v${s - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - s}q${-r} 0 ${-r} ${-r}v${2 * r - s}q0 ${-r} ${r} ${-r}Z`;
      paths[3] += `M${x + 3.5} ${y + 66}v-52q0 -10 10 -10h52`;
    }
  }
  return (
    `<rect width="900" height="1200" fill="${url(id('wall'))}"/>` +
    `<path d="${paths[0]}" fill="${ROOM.dusk}" fill-opacity="0.34"/><path d="${paths[1]}" fill="${ROOM.dusk}" fill-opacity="0.5"/>` +
    `<path d="${paths[2]}" fill="${mix(ROOM.dusk, ROOM.blush, 0.45)}" fill-opacity="0.42"/>` +
    `<path d="${paths[3]}" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-opacity="0.36" stroke-linecap="round"/>`
  );
}

export const beam = (id: Id, x: number, w: number, a: number): string => `<g transform="rotate(24 ${x} 200)">${halo(id, 'beam', x, 260, w, 760, a)}</g>`;

export const bubble = (id: Id, x: number, y: number, r: number): string =>
  halo(id, 'bubble', x, y, r, r) +
  `<path d="M${f1(x - r * 0.68)} ${f1(y - r * 0.1)}A${f1(r * 0.7)} ${f1(r * 0.7)} 0 0 1 ${f1(x - r * 0.1)} ${f1(y - r * 0.68)}" fill="none" stroke="#FFFFFF" stroke-width="${f1(r * 0.14)}" stroke-linecap="round" stroke-opacity="0.9"/>` +
  `<circle cx="${f1(x + r * 0.42)}" cy="${f1(y + r * 0.46)}" r="${f1(r * 0.09)}" fill="#FFFFFF" fill-opacity="0.85"/>`;

/** A pillar candle standing at `y`, with its glow and its little pool of shadow. */
export function candle(id: Id, x: number, y: number, w: number, h: number): string {
  const top = y - h;
  const ry = w * 0.17;
  const mid = x + w / 2;
  const f = w * 0.56;
  const fy = top - 9;
  return (
    halo(id, 'foot', mid + w * 0.18, y + 1, w * 0.85, ry * 1.6, 0.9) +
    `<path d="M${x} ${top}V${f1(y - ry)}A${w / 2} ${f1(ry)} 0 0 0 ${x + w} ${f1(y - ry)}V${top}Z" fill="${url(id('wax'))}"/>` +
    `<rect x="${x}" y="${top}" width="${w}" height="${f1(Math.min(h * 0.7, w))}" fill="${url(id('warm'))}"/>` +
    `<ellipse cx="${mid}" cy="${top}" rx="${w / 2}" ry="${f1(ry)}" fill="#FFF3DF"/>` +
    `<ellipse cx="${mid}" cy="${top + 1}" rx="${f1(w * 0.36)}" ry="${f1(ry * 0.66)}" fill="${mix(ROOM.flame, '#FFF7DC', 0.45)}"/>` +
    `<path d="M${mid} ${top}V${f1(fy)}" stroke="${mix(ROOM.shadow, ROOM.waxShade, 0.2)}" stroke-width="3" stroke-linecap="round"/>` +
    halo(id, 'halo', mid, fy - f * 0.4, w * 1.9, w * 1.9) +
    `<path d="M${mid} ${f1(fy - f)}C${f1(mid + f * 0.1)} ${f1(fy - f * 0.62)} ${f1(mid + f * 0.34)} ${f1(fy - f * 0.4)} ${f1(mid + f * 0.3)} ${f1(fy - f * 0.1)}C${f1(mid + f * 0.24)} ${f1(fy + f * 0.12)} ${f1(mid - f * 0.24)} ${f1(fy + f * 0.12)} ${f1(mid - f * 0.3)} ${f1(fy - f * 0.1)}C${f1(mid - f * 0.34)} ${f1(fy - f * 0.4)} ${f1(mid - f * 0.1)} ${f1(fy - f * 0.62)} ${mid} ${f1(fy - f)}Z" fill="${url(id('flame'))}"/>`
  );
}

/** A plump two-tone eucalyptus leaf growing from its stem end. */
export function leaf(x: number, y: number, len: number, deg: number, tone: 0 | 1 = 0): string {
  const w = len * 0.4;
  const half = (s: 1 | -1): string => `M0 0C${f1(len * 0.14)} ${f1(s * w * 0.95)} ${f1(len * 0.62)} ${f1(s * w * 1.05)} ${f1(len)} 0Q${f1(len * 0.5)} ${f1(-w * 0.1)} 0 0Z`;
  return (
    `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${deg})"><path d="${half(1)}" fill="${tone ? ROOM.leaf : ROOM.leafLight}"/><path d="${half(-1)}" fill="${tone ? ROOM.leafDark : ROOM.leaf}"/>` +
    `<path d="M0 0Q${f1(len * 0.5)} ${f1(-w * 0.1)} ${f1(len * 0.9)} 0" fill="none" stroke="#E4F0E2" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.8"/></g>`
  );
}

/** Steam curling up from the bath. */
export const steam = (id: Id, name: string, x: number, y: number, s: number, a: number): string =>
  meltLine(id(name), ([[0, 0], [-11, -46], [15, -92], [4, -140], [-7, -182], [16, -214], [12, -250]] as const).map(([dx, dy]) => P(x + dx * s, y + dy * s)), '#FFFFFF', 13 * s, a, 8 * s, 0.46, 14);

/** A robe cuff or hem folded over a limb: a thick towelling band with mint piping, and the cloth behind it. */
export function cuff(ctx: ArtContext, id: Id, k: string, edge: readonly Point[], band: number, spread: number, seed: number): string {
  const c = robeCloth(ctx);
  const { robe } = ctx;
  const rng = seeded(seed);
  const rim = curve(edge);
  const top = rim.poly.filter((_, i) => i % 2 === 0);
  const a = top[0] ?? P(0, 0);
  const b = top[top.length - 1] ?? a;
  const y0 = Math.min(...top.map((p) => p.y));
  const mid = (a.x + b.x) / 2;
  const half = (b.x - a.x) / 2;
  const lower = [...top].reverse().map((p) => P(p.x + ((p.x - mid) / half) * 5, p.y + band));
  const lb = lower[0] ?? b;
  const folded = `M${f1(a.x)} ${f1(a.y)}${fluffy(top, 12, 3, rng)}L${f1(lb.x)} ${f1(lb.y)}${fluffy(lower, 12, 3, rng)}Z`;
  const sleeve = `M${f1(a.x)} ${f1(a.y + band - 12)}${top.map((p) => `L${f1(p.x)} ${f1(p.y + band - 12)}`).join('')}Q${f1(b.x + spread)} ${f1(b.y + band + 30)} ${f1(b.x + spread + 6)} 1204H${f1(a.x - spread - 6)}Q${f1(a.x - spread)} ${f1(a.y + band + 30)} ${f1(a.x)} ${f1(a.y + band - 12)}Z`;
  const lineAt = (dy: number, col: string, w: number, o: number): string => `<use href="#${id(`${k}-r`)}" y="${dy}" stroke="${col}" stroke-width="${w}" stroke-opacity="${o}"/>`;
  const box = (y: number, h: number): Rect => ({ x: a.x - spread - 10, y, w: b.x - a.x + spread * 2 + 20, h });
  const fold = (x0: number, x1: number, w: number, i: number): string =>
    meltLine(id(`${k}-fo${i}`), [P(mid + x0 * half, y0 + band), P(mid + ((x0 + x1) / 2) * half, 1160), P(mid + x1 * half, 1300)], c.deep, w, 0.8, w * 0.42, 0.3, 6);
  return (
    `<defs><clipPath id="${id(`${k}-sl`)}"><use href="#${id(`${k}-s`)}"/></clipPath><clipPath id="${id(`${k}-cu`)}"><use href="#${id(`${k}-f`)}"/></clipPath><path id="${id(`${k}-r`)}" d="${rim.d}"/><path id="${id(`${k}-s`)}" d="${sleeve}"/><path id="${id(`${k}-f`)}" d="${folded}"/>` +
    linear(id(`${k}-g`), [{ o: 0, c: c.half }, { o: 0.14, c: c.base }, { o: 0.36, c: c.lit }, { o: 0.66, c: c.base }, { o: 1, c: c.half }], a.x, 0, b.x, 0, true) +
    `</defs><use href="#${id(`${k}-s`)}" fill="${url(id(`${k}-g`))}"/>` +
    `<g clip-path="${url(id(`${k}-sl`))}">${pile(id, box(y0 + band - 14, 1204 - y0 - band), c.deep, c.lit, 0.9)}` +
    softLine(id(`${k}-us`), rim.d, c.deep, 18, 0.95, 7, 7).replace('<g fill', `<g transform="translate(0 ${band + 6})" fill`) +
    fold(-0.42, -0.62, 20, 0) +
    fold(0.3, 0.46, 24, 1) +
    `</g><use href="#${id(`${k}-f`)}" fill="${url(id(`${k}-g`))}"/>` +
    `<g clip-path="${url(id(`${k}-cu`))}">${pile(id, box(y0 - 6, band + 60), c.deep, c.lit)}` +
    softLine(id(`${k}-lo`), rim.d, c.deep, 14, 0.7, 6, 6).replace('<g fill', `<g transform="translate(0 ${band})" fill`) +
    softLine(id(`${k}-hi`), rim.d, c.lit, 14, 0.9, 6, 6).replace('<g fill', `<g transform="translate(0 ${f1(band * 0.5)})" fill`) +
    `<g fill="none" stroke-linecap="round">${lineAt(17, darken(mix(robe.trim, LILAC_SHADE, 0.4), 0.18), 9, 0.45)}${lineAt(15, robe.trim, 8, 1)}${lineAt(13.6, lighten(robe.trim, 0.6), 2.2, 0.8)}</g>` +
    `</g>`
  );
}

/* Her arms ---------------------------------------------------------------------------------- */

interface Hand {
  limb: Limb;
  digits: Digit[];
  tf: Tf;
}

const FINGERS: readonly DigitPlan[] = [
  { base: [236, 406], tip: [206, 238], bow: -4, w: [18, 18.4, 17.4, 17.2, 16.6, 15.6, 13.6], round: 1.14, nail: { d: -4, w: 10.6, h: 13.5 }, folds: [0.56, 0.8] },
  { base: [266, 392], tip: [257, 180], bow: -3, w: [19, 20, 18.8, 18.8, 18, 17, 15], round: 1.16, nail: { d: -4, w: 12, h: 15.5 }, folds: [0.58, 0.81] },
  { base: [303, 388], tip: [306, 154], bow: 1, w: [19, 20.5, 19.4, 19.4, 18.4, 17.4, 15.4], round: 1.16, nail: { d: -4, w: 12.4, h: 16 }, folds: [0.58, 0.81] },
  { base: [340, 394], tip: [354, 184], bow: 4, w: [19, 20.2, 19, 19, 18.2, 17, 15], round: 1.16, nail: { d: -4, w: 12, h: 15.5 }, folds: [0.58, 0.81] },
];
const THUMB: DigitPlan = { base: [326, 478], tip: [406, 326], bow: 14, w: [22, 26, 24.5, 21.8, 21, 19.6, 16], round: 1.2, nail: { d: -2, w: 12.4, h: 16, shift: 2 }, folds: [0.7] };

const CAP: readonly Pt[] = [[224, 332], [262, 327], [302, 322], [344, 326]];
const OUTER: readonly Pt[] = [[208, 342], [206, 376], [207, 410], [211, 446], [221, 484], [227, 510], [224, 540], [216, 582], [204, 650], [191, 730], [181, 810], [175, 890], [174, 970], [176, 1060], [180, 1230]];
/** The inner side runs out into the root of the thumb. */
const INNER: readonly Pt[] = [[364, 334], [368, 374], [380, 396], [393, 412], [390, 440], [374, 470], [358, 500], [351, 528], [353, 572], [359, 640], [365, 720], [369, 800], [369, 880], [365, 960], [361, 1060], [359, 1230]];

/** Both arms: the right one is mirrored, a touch lower and turned in, so they do not look stamped. */
function arms(): [Hand, Hand] {
  const make = (mirrored: boolean): Hand => {
    const turn = rotateAbout(P(640, 1100), -1.6, mirrorPoint(450));
    const tf: Tf = mirrored ? (p) => { const q = turn(p); return P(q.x + 4, q.y + 14); } : rotateAbout(P(260, 1100), 1);
    return {
      limb: makeLimb({ outer: OUTER, inner: INNER, cap: CAP, from: 556, to: 1056, shine: -0.36, tf, mirrored }),
      digits: [...FINGERS, THUMB].map((f) => makeDigit(f, tf, mirrored)),
      tf,
    };
  };
  return [make(false), make(true)];
}

/** Fingers and toes fade into the hand or foot at their roots, between `a` (gone) and `b` (solid). */
export const rooted = (id: string, a: Point, b: Point, inner: string): string =>
  `<defs>${linear(`${id}-m`, [{ o: 0, c: '#FFFFFF', a: 0 }, { o: 1, c: '#FFFFFF' }], a.x, a.y, b.x, b.y, true)}<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="900" height="1200"><rect width="900" height="1200" fill="${url(`${id}-m`)}"/></mask></defs><g mask="${url(id)}">${inner}</g>`;

function paintHand(ctx: ArtContext, id: Id, k: string, h: Hand): string {
  const { skin } = ctx;
  const t = skinTones(skin);
  const s = h.digits[0]?.mirrored ? -1 : 1;
  const at = (x: number, y: number): Point => h.tf(P(x, y));
  const dab = (tone: string, x: number, y: number, rx: number, ry: number, a: number, deg = 0): string => {
    const p = at(x, y);
    return puff(id(tone), p.x, p.y, rx, ry, a, deg * s);
  };
  // Tendons fan out from the wrist to each knuckle: a soft ridge with its shadow on the right.
  const tendons: readonly (readonly [number, number, number])[] = [[255, 432, -16], [275, 426, -6], [299, 424, 5], [323, 430, 18]];
  const knuckles: readonly Pt[] = [[234, 378], [266, 360], [303, 354], [339, 363]];
  const webs: readonly (readonly [Pt, Pt])[] = [[[246, 326], [249, 362]], [[285, 300], [285, 346]], [[322, 302], [322, 348]]];
  const digit = (i: number): string => { const d = h.digits[i]; return d ? paintDigit(ctx, id, `${k}f${i}`, d, i + (s < 0 ? 1 : 0)) : ''; };
  return (
    rooted(id(`${k}-th`), at(352, 446), at(372, 404), digit(4)) +
    rooted(id(`${k}-fi`), at(294, 378), at(294, 336), [0, 1, 2, 3].map(digit).join('')) +
    `<path d="${webs.map(([a, b]) => sliver([at(...a), at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), at(...b)], 5)).join('')}" fill="${t.fold}" fill-opacity="0.5"/>` +
    tendons.map(([x, y, deg]) => dab('dim', x + 8 * s, y, 7, 50, 0.16, deg) + dab('glow', x - s, y, 7, 46, 0.24, deg)).join('') +
    knuckles.map(([x, y]) => dab('blush', x, y - 2, 26, 26, 0.09) + dab('dim', x + 4 * s, y + 15, 24, 14, 0.2) + dab('glow', x - 3 * s, y - 2, 18, 20, 0.34)).join('') +
    // The fold between thumb and forefinger, and the bone at the wrist.
    dab('dim', 374, 404, 12, 26, 0.4, 30) +
    dab('dim', 248, 556, 28, 28, 0.22) +
    dab('glow', 240, 536, 24, 28, 0.32)
  );
}

/** Where the robe sleeve ends: an arc over the arm, wider than the arm itself. */
const sleeveEdge = (h: Hand, dy = 0): Point[] => ([[-1.44, 38], [-1.2, 8], [-0.7, -14], [0, -24], [0.7, -14], [1.2, 8], [1.44, 38]] as const).map(([u, y]) => {
  const c = h.limb.at(0, 1100);
  return P(c.x + u * h.limb.half(1080), c.y + 16 + y + dy);
});

/** Soft shadows on the towel and tiles, falling down and to the right. */
function handShadow(id: Id, k: string, h: Hand): string {
  const palm = h.tf(P(290, 410));
  const move = (d: Digit): string => {
    const a = d.at(0.1, 0);
    const m = d.at(0.6, 0);
    const b = d.at(1, 0);
    return `M${f1(a.x + 13)} ${f1(a.y + 12)}Q${f1(m.x + 13)} ${f1(m.y + 12)} ${f1(b.x + 13)} ${f1(b.y + 12)}`;
  };
  return (
    softLine(id(`${k}-hs`), h.digits.map(move).join(''), '#4B4380', 34, 0.3, 7, 7) +
    puff(id('cast'), palm.x + 18, palm.y + 20, 120, 130, 0.55) +
    `<g transform="translate(20 14)">${softLine(id(`${k}-as`), h.limb.along(0.76, 470, 1160).d, '#3C5C7C', 66, 0.42, 15, 14)}</g>`
  );
}

function armsSkin(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'armsSkin', name);
  const { skin } = ctx;
  const both = arms();
  const use = (name: string): string => `<use href="#${id(name)}"/>`;
  return (
    `<defs>` +
    feather(id('glow'), skin.highlight) +
    feather(id('dim'), skinTones(skin).core) +
    feather(id('blush'), skin.blush) +
    feather(id('cast'), '#4B4380') +
    pileTile(id) +
    `</defs>` +
    both.map((h, i) => handShadow(id, `${i}`, h)).join('') +
    both
      .map((h, i) => {
        const l = h.limb;
        const k = `${i}`;
        const names = [`${k}l`, ...h.digits.map((_, j) => `${k}f${j}-o`)];
        return (
          `<defs>${[l.skin, ...h.digits.map((d) => d.shape)].map((q, j) => `<path id="${id(names[j] ?? '')}" d="${q.d}"/>`).join('')}` +
          `<clipPath id="${id(`${k}-c`)}">${use(`${k}l`)}</clipPath><clipPath id="${id(`${k}-all`)}">${names.map(use).join('')}</clipPath></defs>` +
          `<g clip-path="${url(id(`${k}-c`))}">${roundLimb(ctx, l, [300, 400, 465, 530, 640, 800, 980, 1240])}</g>` +
          paintHand(ctx, id, k, h) +
          `<g clip-path="${url(id(`${k}-all`))}">` +
          gleam(ctx, l) +
          softLine(id(`${k}-cs`), curve(sleeveEdge(h, -4)).d, mix(skin.shade, skin.deep, 0.7), 24, 0.75, 9, 9) +
          `</g>` +
          cuff(ctx, id, `${k}s`, sleeveEdge(h), 66, 26, 61 + i)
        );
      })
      .join('')
  );
}

/** The skin to foam up and shave: one shape per limb. */
export const armsTargets = (_ctx: ArtContext): TargetShape[] => limbTargets(arms().map((h) => h.limb));

export const limbBounds = (limbs: readonly Limb[], pad: number): Rect => padRect(polyBounds(limbs.flatMap((l) => l.area.poly)), pad);

function armsHair(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'armsHair', name);
  const [a, b] = arms();
  const swirl = a.limb.at(-0.06, 830);
  const bow = b.limb.at(0.02, 830);
  return (
    `<defs>${lockDefs(id)}</defs>` +
    fuzz(ctx, id, 'a', a.limb, 11, sleeveEdge(a), [{ p: swirl, r: 40 }]) +
    whorl(ctx, id, swirl, 50, 20) +
    fuzz(ctx, id, 'b', b.limb, 12, sleeveEdge(b), [{ p: P(bow.x, bow.y - 40), r: 30 }]) +
    bowTail(ctx, bow, 6, 1.35, '#FF9FB9')
  );
}

function armsFoam(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'armsFoam', name);
  return `<defs>${foamDefs(id)}</defs>${arms().map((h, i) => lather(id, `${i}`, h.limb, 31 + i)).join('')}`;
}

/** Looking down at the tiled edge of the bath: a mint towel, rolled at the far end as a rest for her wrists. */
function armsBg(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'armsBg', name);
  const M = ROOM;
  const rng = seeded(5);
  const sheetL = [P(52, 520), P(46, 700), P(50, 900), P(44, 1204)];
  const sheetR = [P(850, 1204), P(858, 900), P(852, 700), P(856, 520)];
  const sheet = `M52 520${fluffy(curve(sheetL).poly, 11, 3, rng)}L850 1204${fluffy(curve(sheetR).poly, 11, 3, rng)}Z`;
  const rollTop = curve([P(30, 498), P(34, 452), P(64, 430), P(200, 426), P(450, 424), P(700, 426), P(838, 430), P(866, 456), P(872, 498)]).poly;
  const rollLow = curve([P(872, 498), P(866, 542), P(836, 566), P(700, 570), P(450, 572), P(200, 570), P(66, 566), P(36, 544), P(30, 498)]).poly;
  const roll = `M30 498${fluffy(rollTop, 11, 3, rng)}${fluffy(rollLow, 11, 3, rng)}Z`;
  const fold = (name: string, pts: readonly Pt[], w: number, a: number): string => meltLine(id(name), pts.map(([x, y]) => P(x, y)), M.mintShade, w, a, w * 0.4, 0.3, 8);
  const bank = suds([[24, 66, 38], [82, 62, 30], [132, 66, 16], [586, 62, 34], [640, 66, 24], [812, 62, 30], [868, 58, 42]], seeded(3));
  const petal = (x: number, y: number, deg: number, s: number): string =>
    `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${s})"><path d="M0 18C-20 8 -17 -17 0 -20C17 -17 20 8 0 18Z" fill="${mix(M.blush, '#FF9FB9', 0.4)}"/><path d="M0 14C-9 5 -9 -10 -2 -15" fill="none" stroke="#FFF1F3" stroke-width="3" stroke-linecap="round" stroke-opacity="0.9"/></g>`;
  return (
    `<defs>${roomDefs(id)}${foamDefs(id)}${pileTile(id)}${clip(id('sheet'), sheet)}${clip(id('roll'), roll)}` +
    linear(id('water'), [{ o: 0, c: '#9FD6DF' }, { o: 1, c: '#C6E9EC' }]) +
    linear(id('rim'), [{ o: 0, c: '#FFFFFF' }, { o: 0.5, c: M.porcelain }, { o: 1, c: mix(M.wall, M.dusk, 0.5) }]) +
    linear(id('towel'), [{ o: 0, c: mix(M.mint, M.mintLit, 0.8) }, { o: 0.5, c: M.mint }, { o: 1, c: mix(M.mint, M.mintShade, 0.7) }], 40, 500, 860, 1150, true) +
    linear(id('rolled'), [{ o: 0, c: mix(M.mint, M.mintLit, 0.5) }, { o: 0.22, c: M.mintLit }, { o: 0.52, c: M.mint }, { o: 0.86, c: M.mintShade }, { o: 1, c: mix(M.mint, M.mintShade, 0.7) }]) +
    linear(id('dish'), [{ o: 0, c: '#FFFFFF' }, { o: 1, c: mix(M.wall, M.dusk, 0.6) }], 0, 0, 1, 1) +
    linear(id('soap'), [{ o: 0, c: '#FFE3E8' }, { o: 0.5, c: '#FBC3CF' }, { o: 1, c: '#E79DB3' }], 0, 0, 0.7, 1) +
    `</defs>` +
    tiles(id, 1200) +
    beam(id, 210, 110, 0.8) +
    beam(id, 380, 46, 0.7) +
    // The bath beyond: water, suds, a porcelain rim.
    `<rect width="900" height="70" fill="${url(id('water'))}"/>` +
    `<path d="M200 22q40 -9 80 0t80 0M380 44q34 -8 68 0t68 0M700 26q30 -8 60 0t60 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-opacity="0.75" stroke-linecap="round"/>` +
    dollops(id, bank) +
    `<rect y="100" width="900" height="16" fill="${M.shadow}" fill-opacity="0.3"/>` +
    `<path d="M-4 66Q450 58 904 66V104Q450 96 -4 104Z" fill="${url(id('rim'))}"/>` +
    `<path d="M-4 73Q450 65 904 73" fill="none" stroke="#FFFFFF" stroke-width="5"/>` +
    steam(id, 'st1', 470, 330, 0.95, 0.8) +
    steam(id, 'st2', 442, 260, 0.62, 0.7) +
    // Candles on the left, soap and a sprig on the right.
    candle(id, 18, 316, 66, 128) +
    candle(id, 92, 340, 54, 66) +
    `<path d="M912 322Q850 330 786 372" fill="none" stroke="${M.leafDark}" stroke-width="4" stroke-linecap="round"/>` +
    leaf(880, 327, 50, 232, 1) + leaf(876, 328, 48, 78, 0) + leaf(850, 336, 50, 226, 0) + leaf(842, 340, 46, 86, 1) + leaf(818, 352, 44, 214, 1) + leaf(812, 356, 40, 100, 0) + leaf(790, 369, 40, 158, 0) +
    halo(id, 'foot', 812, 254, 98, 26, 0.9) +
    `<ellipse cx="806" cy="230" rx="84" ry="32" fill="${url(id('dish'))}"/><ellipse cx="806" cy="224" rx="70" ry="23" fill="${mix(M.wall, M.dusk, 0.35)}"/>` +
    `<path d="M752 212Q754 188 784 186L832 188Q860 190 860 212L858 224Q854 240 830 240L780 238Q754 236 752 212Z" fill="${url(id('soap'))}"/>` +
    `<path d="M764 206Q768 194 788 194L826 195Q842 196 846 204" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-opacity="0.85" stroke-linecap="round"/>` +
    `<path d="M806 230C788 219 790 206 799 206C803 206 805 209 806 212C807 209 809 206 813 206C822 206 824 219 806 230Z" fill="#E79DB3" fill-opacity="0.75"/>` +
    dollops(id, [{ x: 746, y: 236, r: 15, tone: 0 }, { x: 768, y: 246, r: 12, tone: 1 }, { x: 864, y: 238, r: 13, tone: 1 }]) +
    petal(700, 404, 40, 0.9) + petal(120, 398, -60, 0.8) + petal(460, 392, 100, 0.75) +
    // The towel.
    halo(id, 'foot', 460, 586, 480, 46, 0.6) +
    `<path d="${sheet}" fill="${M.shadow}" fill-opacity="0.32" transform="translate(9 8)"/>` +
    `<path d="${sheet}" fill="${url(id('towel'))}"/><g clip-path="${url(id('sheet'))}">` +
    pile(id, { x: 36, y: 500, w: 830, h: 704 }, M.mintDeep, M.mintLit, 0.9) +
    fold('f1', [[118, 580], [102, 820], [110, 1240]], 34, 0.7) +
    fold('f2', [[452, 580], [462, 800], [450, 1240]], 44, 0.75) +
    fold('f3', [[800, 580], [814, 860], [796, 1240]], 38, 0.85) +
    [628, 676].map((y) => `<path d="M30 ${y}H870" stroke="${mix(M.mintLit, '#FFFFFF', 0.6)}" stroke-width="9" stroke-opacity="0.85"/><path d="M30 ${y + 6}H870" stroke="${M.mintShade}" stroke-width="2.5" stroke-opacity="0.7"/>`).join('') +
    softLine(id('under'), 'M20 580H880', M.mintDeep, 30, 0.85, 11, 10) +
    `</g><path d="${roll}" fill="${url(id('rolled'))}"/><g clip-path="${url(id('roll'))}">` +
    pile(id, { x: 20, y: 416, w: 860, h: 160 }, M.mintDeep, M.mintLit) +
    softLine(id('rlo'), 'M20 566H880', M.mintDeep, 18, 0.6, 9, 8) +
    `<path d="M60 536Q450 550 846 534" fill="none" stroke="${M.mintDeep}" stroke-width="3" stroke-opacity="0.45" stroke-linecap="round"/>` +
    `<path d="M60 540Q450 554 846 538" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-opacity="0.6" stroke-linecap="round"/>` +
    // The rolled end.
    `<ellipse cx="850" cy="498" rx="24" ry="64" fill="${mix(M.mint, M.mintShade, 0.55)}"/>` +
    `<path d="M851 446C868 452 870 540 850 546C832 544 832 466 850 462C862 466 862 528 850 530C840 528 842 482 850 480C856 482 856 512 850 514" fill="none" stroke="${M.mintDeep}" stroke-width="3" stroke-opacity="0.75" stroke-linecap="round"/>` +
    `</g>` +
    bubble(id, 676, 156, 17) + bubble(id, 156, 176, 13) + bubble(id, 26, 398, 20) + bubble(id, 868, 420, 15) + bubble(id, 494, 168, 10) + bubble(id, 24, 640, 12) + bubble(id, 880, 700, 14)
  );
}

export const armsLayers: LayerDef[] = [
  { id: 'armsBg', z: 0, bounds: () => FULL_STAGE, build: armsBg },
  { id: 'armsSkin', z: 10, bounds: () => FULL_STAGE, build: armsSkin },
  { id: 'armsHair', z: 20, bounds: () => limbBounds(arms().map((h) => h.limb), 64), build: armsHair, uses: fuzzUses },
  { id: 'armsFoam', z: 30, bounds: () => limbBounds(arms().map((h) => h.limb), 48), build: armsFoam },
];
