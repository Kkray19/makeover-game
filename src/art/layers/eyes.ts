/**
 * Eyes: sclera, layered iris, catchlights, lash line and lid crease. Also home to the small
 * airbrush and tapered-stroke toolkit that the eye makeup, eye bags and brows share.
 *
 * @author Krish Kowli
 */
import { darken, hexToRgb, lighten, luminance, mix, rgbToHex } from '../color';
import { PathBuilder } from '../shapes';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, Eye, LayerDef, Point, Rect } from '../types';

export const EYES_AREA = { x: 250, y: 430, w: 400, h: 170 };

// ---------------------------------------------------------------------------------------------
// Shared drawing toolkit
// ---------------------------------------------------------------------------------------------

/** A spot on a line: position, unit tangent and the unit normal that points up the face. */
export interface Sample {
  t: number;
  p: Point;
  dir: Point;
  up: Point;
}

/** Seeded random numbers, so the art is identical on every build. */
export function seeded(seed: number): (lo?: number, hi?: number) => number {
  let s = seed >>> 0;
  return (lo = 0, hi = 1) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return lo + (((z ^ (z >>> 14)) >>> 0) / 4294967296) * (hi - lo);
  };
}

/** Pushes a colour away from grey, so dark brown irises glow amber instead of mud. */
export function vivid(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  const push = (v: number): number => grey + (v - grey) * (1 + amount);
  return rgbToHex([push(r), push(g), push(b)]);
}

/** How colourful a hex colour is, 0 (grey) to 1. */
function chroma(hex: string): number {
  const rgb = hexToRgb(hex);
  const top = Math.max(...rgb);
  return top ? (top - Math.min(...rgb)) / top : 0;
}

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export function smoothstep(a: number, b: number, v: number): number {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
}

/** Even arc-length samples along a polyline that runs from the inner to the outer side of the face. */
export function sampleLine(poly: readonly Point[], count: number, side: Eye['side']): Sample[] {
  const dist: number[] = [0];
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1] as Point;
    const b = poly[i] as Point;
    dist.push((dist[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = dist[dist.length - 1] ?? 0;
  const at = (t: number): Point => {
    const d = clamp01(t) * total;
    let i = 1;
    while (i < poly.length - 1 && (dist[i] ?? 0) < d) i++;
    const a = poly[i - 1] as Point;
    const b = poly[i] as Point;
    const span = (dist[i] ?? 0) - (dist[i - 1] ?? 0) || 1;
    const k = (d - (dist[i - 1] ?? 0)) / span;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  };
  const s = side === 'right' ? 1 : -1;
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const a = at(t - 0.05);
    const b = at(t + 0.05);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    return { t, p: at(t), dir, up: { x: dir.y * s, y: -dir.x * s } };
  });
}

export const shift = (s: Sample, up: number, along = 0): Point => ({
  x: s.p.x + s.up.x * up + s.dir.x * along,
  y: s.p.y + s.up.y * up + s.dir.y * along,
});

const pt = (p: Point): string => `${n(p.x)} ${n(p.y)}`;

/** Smooth curve through points, continuing an open path (no leading move). */
function curveThrough(pts: readonly Point[]): string {
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i] as Point;
    const p2 = pts[i + 1] as Point;
    const p0 = pts[i - 1] ?? p1;
    const p3 = pts[i + 2] ?? p2;
    d += `C${n(p1.x + (p2.x - p0.x) / 6)} ${n(p1.y + (p2.y - p0.y) / 6)} ${n(p2.x - (p3.x - p1.x) / 6)} ${n(p2.y - (p3.y - p1.y) / 6)} ${pt(p2)}`;
  }
  return d;
}

type Profile = (t: number) => number;

/** A filled band around a sampled line: `above` px on the up side and `below` px on the other. */
export function ribbon(line: readonly Sample[], above: Profile, below: Profile): string {
  const top = line.map((s) => shift(s, above(s.t)));
  const bottom = line.map((s) => shift(s, -below(s.t))).reverse();
  return `M${pt(top[0] as Point)}${curveThrough(top)}L${pt(bottom[0] as Point)}${curveThrough(bottom)}Z`;
}

/** An airbrushed band: stacked translucent ribbons with a bell-shaped falloff. No blur filter needed. */
export function softRibbon(
  line: readonly Sample[],
  above: Profile,
  below: Profile,
  color: string,
  alpha: number,
  steps = 9,
): string {
  const a = 1 - (1 - alpha) ** (1 / steps);
  const paths = Array.from({ length: steps }, (_, i) => {
    const y = (i + 0.5) / steps;
    const k = 0.5 - Math.sin(Math.asin(1 - 2 * y) / 3);
    return `<path d="${ribbon(line, (t) => above(t) * k, (t) => below(t) * k)}"/>`;
  });
  return `<g fill="${color}" fill-opacity="${a.toFixed(4)}">${paths.join('')}</g>`;
}

/** One tapered hair as a sub-path: thick root, pointed tip, `bend` as a fraction of its length. */
export function hairPath(root: Point, angle: number, len: number, width: number, bend: number): string {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const tip = { x: root.x + c * len, y: root.y + s * len };
  const mid = { x: root.x + c * len * 0.55 - s * bend * len, y: root.y + s * len * 0.55 + c * bend * len };
  const h = width / 2;
  const off = (p: Point, k: number): Point => ({ x: p.x - s * h * k, y: p.y + c * h * k });
  return `M${pt(off(root, 1))}Q${pt(off(mid, 0.8))} ${pt(tip)}Q${pt(off(mid, -0.8))} ${pt(off(root, -1))}Z`;
}

/** A hair pointed at both ends (fullest a third of the way up), for combed, groomed texture. */
export function strandPath(root: Point, angle: number, len: number, width: number, bend: number): string {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const tip = { x: root.x + c * len, y: root.y + s * len };
  const mid = { x: root.x + c * len * 0.4 - s * bend * len, y: root.y + s * len * 0.4 + c * bend * len };
  const off = (k: number): Point => ({ x: mid.x - s * width * k, y: mid.y + c * width * k });
  return `M${pt(root)}Q${pt(off(1))} ${pt(tip)}Q${pt(off(-1))} ${pt(root)}Z`;
}

/** Maps eye-local pixels (outer corner at +x, y down, origin at the eye centre) to the stage. */
export function eyeFrame(e: Eye): (x: number, y: number) => Point {
  const a = (-e.tilt * Math.PI) / 180;
  const s = e.side === 'right' ? 1 : -1;
  return (x, y) => ({
    x: e.cx + s * (x * Math.cos(a) - y * Math.sin(a)),
    y: e.cy + x * Math.sin(a) + y * Math.cos(a),
  });
}

/** The lids as drawn: calmer than the geometry's wide-open eye, and shaped by the girl's own features. */
export interface Lids {
  /** Outline of the relaxed eye opening. */
  d: string;
  /** Upper lash line, lower lid and lid fold, each from the inner to the outer corner. */
  upper: Point[];
  lower: Point[];
  fold: Point[];
  /** Outer corner in eye-local px. */
  corner: Point;
  /** 0 = creased lid, 1 = smooth lid with no crease above it. */
  smooth: number;
}

/** Lid curve handles as fractions of the eye's width and height: inner, two upper, outer, two lower. */
type LidShape = readonly (readonly [number, number])[];
const ROUND: LidShape = [[-0.5, 0.09], [-0.33, -0.55], [0.21, -0.56], [0.5, 0], [0.28, 0.27], [-0.25, 0.345]];
const ALMOND: LidShape = [[-0.51, 0.1], [-0.33, -0.48], [0.13, -0.6], [0.52, -0.05], [0.26, 0.235], [-0.25, 0.36]];
const SMOOTH: LidShape = [[-0.51, 0.07], [-0.24, -0.42], [0.25, -0.6], [0.51, 0.03], [0.3, 0.285], [-0.23, 0.3]];

/**
 * Relaxes the eye: the upper lid rests over the top of the iris and the lower lid is pushed up a
 * little, as it is in a smile. Low `lid` gives a smooth lid, more `tilt` a longer almond.
 */
export function lidsOf(e: Eye): Lids {
  const smooth = 1 - smoothstep(0.38, 0.74, e.lid);
  const almond = smoothstep(1, 4, e.tilt) * (1 - smooth);
  const at = eyeFrame(e);
  const h = ROUND.map(([rx, ry], i) => {
    const [ax, ay] = ALMOND[i] ?? [rx, ry];
    const [sx, sy] = SMOOTH[i] ?? [rx, ry];
    const rest = 1 - almond - smooth;
    return { x: (rx * rest + ax * almond + sx * smooth) * e.w, y: (ry * rest + ay * almond + sy * smooth) * e.h };
  });
  const [inner, u1, u2, corner, l1, l2] = h as [Point, Point, Point, Point, Point, Point];
  const outline = new PathBuilder((p) => at(p.x, p.y))
    .moveTo(inner.x, inner.y)
    .cubicTo(u1.x, u1.y, u2.x, u2.y, corner.x, corner.y)
    .cubicTo(l1.x, l1.y, l2.x, l2.y, inner.x, inner.y)
    .close()
    .build();
  const half = (outline.poly.length - 1) / 2;
  const upper = outline.poly.slice(0, half + 1);

  // The fold drops with the lid. On a smooth lid it is only a slim line hugging the lashes.
  const lash = sampleLine(upper, 18, e.side);
  const crease = sampleLine(e.crease.poly, 18, e.side);
  const fold = lash.map((s, i) => {
    const c = (crease[i] as Sample).p;
    const k = 0.62 * (0.55 + 0.45 * Math.sin(Math.PI * s.t) ** 0.6);
    const near = shift(s, 1 + 7 * Math.sin(Math.PI * s.t ** 1.3) ** 0.8);
    const deep = { x: s.p.x + (c.x - s.p.x) * k, y: s.p.y + (c.y - s.p.y) * k };
    return { x: deep.x + (near.x - deep.x) * smooth, y: deep.y + (near.y - deep.y) * smooth };
  });
  return { d: outline.d, upper, lower: outline.poly.slice(half).reverse(), fold, corner, smooth };
}

/** The lower lid from inner to outer corner. */
export const lowerLid = (e: Eye): Point[] => lidsOf(e).lower;

export interface LidLineStyle {
  /** Thickness at the inner corner and at the thickest point near the outer corner. */
  inner: number;
  outer: number;
  /** Flick length in px and its lift in degrees above the eye axis. */
  wing: number;
  lift: number;
  /** Where along the lid (0 to 1) the flick starts to peel away. */
  join: number;
  /** How far the line dips over the eyeball at the middle of the lid. */
  dip: number;
}

/** Upper lid line ending in a pointed flick: used thin for bare lashes and bold for eyeliner. */
export function lidLine(e: Eye, st: LidLineStyle): string {
  const at = eyeFrame(e);
  const lids = lidsOf(e);
  const line = sampleLine(lids.upper, 22, e.side);
  const lift = (st.lift * Math.PI) / 180;
  const { x: ox, y: oy } = lids.corner;
  const tip = at(ox + Math.cos(lift) * st.wing, oy - Math.sin(lift) * st.wing);
  const lower = line.map((s) => shift(s, -0.4 - st.dip * Math.sin(Math.PI * s.t)));
  const upper = line
    .filter((s) => s.t <= st.join)
    .map((s) => shift(s, st.inner + (st.outer - st.inner) * smoothstep(0, st.join, s.t)));
  const last = line.filter((s) => s.t <= st.join).pop() as Sample;
  const from = upper[upper.length - 1] as Point;
  const reach = Math.hypot(tip.x - from.x, tip.y - from.y) * 0.52;
  const ctrl = { x: from.x + last.dir.x * reach, y: from.y + last.dir.y * reach };
  const belly = at(ox + st.wing * 0.42, oy - st.wing * 0.12);
  return (
    `M${pt(lower[0] as Point)}${curveThrough(lower)}Q${pt(belly)} ${pt(tip)}` +
    `Q${pt(ctrl)} ${pt(from)}${curveThrough([...upper].reverse())}Z`
  );
}

/** A closed area between two sampled lines, e.g. from the lash line up to the crease. */
export function between(a: readonly Point[], b: readonly Point[]): string {
  const back = [...b].reverse();
  return `M${pt(a[0] as Point)}${curveThrough(a)}L${pt(back[0] as Point)}${curveThrough(back)}Z`;
}

/** One shared soft-focus filter with an explicit region, for airbrushed paint. */
export const softFocus = (id: string, area: Rect, blur: number): string =>
  `<filter id="${id}" filterUnits="userSpaceOnUse" x="${n(area.x)}" y="${n(area.y)}" width="${n(area.w)}" height="${n(area.h)}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${n(blur)}"/></filter>`;

/** Lash colour: the hair's darkest line, deepened, and softened a touch on fair skin. */
export function lashTone(ctx: ArtContext): string {
  const dark = mix(darken(ctx.hair.line, 0.45), '#1A0E12', 0.45);
  return mix(dark, ctx.skin.deep, 0.16 * luminance(ctx.skin.base));
}

// ---------------------------------------------------------------------------------------------
// The eye
// ---------------------------------------------------------------------------------------------

const L = 'eyes';
const arch = (t: number): number => Math.sin(Math.PI * clamp01(t)) ** 0.7;

/** Iris fibres as two batched paths: fine rays from the pupil and shorter ones from the rim. */
function fibres(cx: number, cy: number, r: number): { lit: string; dark: string } {
  const rnd = seeded(23);
  const spoke = (a: number, from: number, dir: number, len: number, w: number): string =>
    hairPath({ x: cx + Math.cos(a) * r * from, y: cy + Math.sin(a) * r * from }, a + dir, r * len, r * w, rnd(-0.07, 0.07));
  let lit = '';
  let dark = '';
  for (let i = 0; i < 54; i++) {
    const a = ((i + rnd(-0.35, 0.35)) / 54) * Math.PI * 2;
    lit += spoke(a, rnd(0.44, 0.5), 0, rnd(0.2, 0.44), rnd(0.03, 0.055));
    if (i % 2 === 0) dark += spoke(a + 0.06, rnd(0.93, 0.98), Math.PI, rnd(0.18, 0.4), rnd(0.05, 0.09));
  }
  return { lit, dark };
}

/** The iris as drawn: a touch smaller than the geometry's and centred between the relaxed lids. */
const irisOf = (e: Eye): { cx: number; cy: number; r: number } => ({
  cx: e.iris.cx,
  cy: e.iris.cy + e.h * 0.014,
  r: e.iris.r * 0.97,
});

function iris(ctx: ArtContext, e: Eye, id: (name: string) => string): string {
  const { iris: base, irisDeep } = ctx.eye;
  const { cx, cy, r } = irisOf(e);
  // Dark, muted eyes get a stronger colour push, so every iris has the same amount of life.
  const push = 0.5 * (1 - smoothstep(0.02, 0.28, luminance(base))) * (1 - smoothstep(0.5, 0.8, chroma(ctx.eye.irisLight)));
  const light = vivid(ctx.eye.irisLight, push);
  const glow = lighten(light, 0.2);
  const ring = darken(irisDeep, 0.4);
  const pupil = mix(darken(irisDeep, 0.72), '#0E070C', 0.5);
  const f = fibres(cx, cy, r);
  const disc = (name: string, k: number, dy = 0): string =>
    `<circle cx="${n(cx)}" cy="${n(cy + dy * r)}" r="${n(r * k)}" fill="${url(id(name))}"/>`;
  return (
    '<defs>' +
    linear(id('iris'), [
      { o: 0.04, c: darken(irisDeep, 0.1) },
      { o: 0.36, c: mix(irisDeep, vivid(base, push * 0.6), 0.6) },
      { o: 0.62, c: mix(vivid(base, push * 0.6), light, 0.25) },
      { o: 0.96, c: light },
    ]) +
    radial(id('collar'), [
      { o: 0.55, c: light, a: 0.5 },
      { o: 0.8, c: light, a: 0.24 },
      { o: 1, c: light, a: 0 },
    ]) +
    radial(id('glow'), [
      { o: 0, c: glow, a: 0.95 },
      { o: 0.4, c: light, a: 0.7 },
      { o: 1, c: light, a: 0 },
    ]) +
    radial(id('ring'), [
      { o: 0.76, c: ring, a: 0 },
      { o: 0.88, c: ring, a: 0.34 },
      { o: 0.96, c: ring, a: 0.86 },
      { o: 1, c: ring, a: 0.95 },
    ]) +
    radial(id('pupil'), [
      { o: 0, c: pupil },
      { o: 0.78, c: pupil },
      { o: 0.87, c: ring, a: 0.6 },
      { o: 1, c: irisDeep, a: 0 },
    ]) +
    '</defs>' +
    disc('iris', 1) +
    disc('collar', 0.74) +
    disc('glow', 0.6, 0.52) +
    `<path d="${f.dark}" fill="${ring}" fill-opacity="0.3"/>` +
    `<path d="${f.lit}" fill="${glow}" fill-opacity="0.36"/>` +
    disc('ring', 1) +
    disc('pupil', 0.5)
  );
}

/** One large and one small catchlight, in the same place on both eyes (the light is on the left). */
function catchlights(e: Eye, id: (name: string) => string): string {
  const { cx, cy, r } = irisOf(e);
  const bx = cx - r * 0.3;
  const by = cy - r * 0.26;
  return (
    `<defs>${linear(id('spark'), [
      { o: 0, c: '#FFFFFF' },
      { o: 0.55, c: '#FFFFFF', a: 0.98 },
      { o: 1, c: '#FFFFFF', a: 0.78 },
    ])}</defs>` +
    `<ellipse cx="${n(bx)}" cy="${n(by)}" rx="${n(r * 0.215)}" ry="${n(r * 0.275)}" fill="${url(id('spark'))}" transform="rotate(32 ${n(bx)} ${n(by)})"/>` +
    `<circle cx="${n(cx + r * 0.36)}" cy="${n(cy + r * 0.3)}" r="${n(r * 0.1)}" fill="#FFFFFF" fill-opacity="0.85"/>`
  );
}

/** Stage angle for a direction given in degrees above the horizontal, leaning towards the outer corner. */
export function outward(e: Eye, deg: number): number {
  const a = (-deg * Math.PI) / 180;
  return Math.atan2(Math.sin(a), Math.cos(a) * (e.side === 'right' ? 1 : -1));
}

/**
 * How far lashes stand up at `t` along the lid: upright at the inner corner, swept at the outer.
 * Lashes on a smooth lid come out from under it, so they lean further out before they curl.
 */
export const lashLean = (t: number, smooth = 0): number => 104 - 12 * smooth - (66 - 4 * smooth) * smoothstep(0.1, 1, t);

/** Lash curl: smooth lids get a rounder, later curl. */
export const lashCurl = (e: Eye, smooth: number): number => (0.15 + 0.07 * smooth) * (e.side === 'right' ? 1 : -1);

/** A few short natural lashes. They sit exactly under the made-up ones, so mascara hides them. */
function bareLashes(e: Eye, lids: Lids): string {
  const line = sampleLine(lids.upper, 80, e.side);
  return [0.55, 0.6375, 0.725, 0.8125, 0.9]
    .map((t, i) => hairPath(shift(line[Math.round(t * 80)] as Sample, 1.6), outward(e, lashLean(t, lids.smooth)), 7.5 + i, 1.8, lashCurl(e, lids.smooth)))
    .join('');
}

/** Tiny lower lashes on the outer half, also hidden by the made-up ones. */
function bareLowerLashes(e: Eye, line: readonly Sample[]): string {
  const s = e.side === 'right' ? 1 : -1;
  const at = (t: number): Sample => line[Math.round(t * (line.length - 1))] as Sample;
  return [0.52, 0.596, 0.672, 0.748, 0.824].map((t, i) => hairPath(shift(at(t), 0.2), outward(e, -76 + i * 8), 3.6 + 0.35 * i, 1.1, -0.12 * s)).join('');
}

function eye(ctx: ArtContext, e: Eye): string {
  const id = (name: string): string => sid(ctx, L, `${name}-${e.side}`);
  const at = eyeFrame(e);
  const lids = lidsOf(e);
  const { smooth } = lids;
  const { skin } = ctx;
  const lash = lashTone(ctx);
  const foldLine = sampleLine(lids.fold, 18, e.side);
  const upper = sampleLine(lids.upper, 12, e.side);
  const lower = sampleLine(lids.lower, 25, e.side);
  // Airbrushed bands stack many copies, so they use a lighter sampling of the same lines.
  const softFold = sampleLine(lids.fold, 9, e.side);
  const softLower = sampleLine(lids.lower, 9, e.side);

  // Lid: soft socket shade, the fold line (heavier towards the outer corner), a lid sheen.
  const def = smoothstep(0.3, 1, e.lid);
  const weight = (t: number): number => arch(t) * smoothstep(0.02, 0.7, t) * (1.25 - 1 * smoothstep(0.7, 0.98, t));
  const half = (t: number): number => (0.75 + 0.55 * def) * weight(t);
  const mid = (line: readonly Sample[]): Point => (line[Math.round(line.length * 0.5)] as Sample).p;
  const rise = Math.hypot(mid(foldLine).x - mid(upper).x, mid(foldLine).y - mid(upper).y);
  const glow = shift(upper[6] as Sample, smooth ? rise + 9 * smooth : rise * 0.52);
  const lid =
    softRibbon(softFold, (t) => (10 + 9 * smooth) * arch(t), (t) => (7 - 3 * smooth) * arch(t), skin.shade, 0.24 + 0.24 * def, 8) +
    `<path d="${ribbon(foldLine, half, half)}" fill="${mix(mix(skin.deep, skin.lipDeep, 0.35), lash, 0.16)}" fill-opacity="${n(0.44 + 0.28 * def)}"/>` +
    `<ellipse cx="${n(glow.x)}" cy="${n(glow.y)}" rx="${n(e.w * 0.25)}" ry="${n(4.5 + 3 * def)}" fill="${url(id('sheen'))}"/>`;

  // Lower lid: the light little cushion that comes with a smile, and a soft fold under it.
  const cushion = softLower.map((s): Sample => ({ ...s, p: shift(s, -9 * arch(s.t)) }));
  const lowerSoft =
    softRibbon(cushion, (t) => 5 * arch(t), (t) => 6 * arch(t), skin.shade, 0.42, 5) +
    softRibbon(softLower, () => 0, (t) => 8 * arch(t), mix(skin.light, skin.highlight, 0.4), 0.42, 5);

  // Eyeball, clipped to the opening.
  const shadeTone = mix(mix(skin.eyebag, skin.deep, 0.4), '#3A3236', 0.55);
  const duct = at(-e.w * 0.478, e.h * (0.095 - 0.02 * smooth));
  const ball =
    `<g clip-path="${url(id('clip'))}"><path d="${lids.d}" fill="${url(id('white'))}"/>` +
    `<ellipse cx="${n(duct.x)}" cy="${n(duct.y)}" rx="${n(e.w * (0.075 - 0.025 * smooth))}" ry="${n(e.h * 0.08)}" fill="${url(id('duct'))}"/>` +
    iris(ctx, e, id) +
    `<ellipse cx="${n(e.cx)}" cy="${n(e.cy + e.h * 0.24)}" rx="${n(e.w * 0.62)}" ry="${n(e.h * 0.7)}" fill="${url(id('cast'))}"/>` +
    softRibbon(upper, () => 1, (t) => 15 * arch(t), darken(shadeTone, 0.55), 0.62, 6) +
    `<path d="${ribbon(lower, (t) => 1.7 * arch(t), () => 1)}" fill="${lighten(mix(skin.blush, skin.light, 0.5), 0.22)}" fill-opacity="0.86"/>` +
    catchlights(e, id) +
    '</g>';

  // Lash lines: the upper with a small flick, the lower only a whisper on the outer half.
  const roots = lidLine(e, { inner: 0.5, outer: 3.6, wing: 9.5, lift: 32 - 10 * smooth, join: 0.86, dip: 3.2 });
  const lowerLash = ribbon(lower, () => 0.3, (t) => 0.35 * arch(t) + 1.2 * smoothstep(0.3, 0.82, t) * (1 - 0.75 * smoothstep(0.9, 1, t)));

  return (
    '<defs>' +
    `<clipPath id="${id('clip')}"><path d="${lids.d}"/></clipPath>` +
    linear(id('white'), [
      { o: 0, c: '#E0D5D6' },
      { o: 0.42, c: '#F7F2EF' },
      { o: 0.75, c: '#FCF9F6' },
      { o: 1, c: '#F1E5E1' },
    ]) +
    radial(id('duct'), [
      { o: 0, c: lighten(skin.blush, 0.3), a: 0.95 },
      { o: 0.6, c: lighten(skin.blush, 0.42), a: 0.75 },
      { o: 1, c: lighten(skin.blush, 0.6), a: 0 },
    ]) +
    radial(id('sheen'), [
      { o: 0, c: skin.highlight, a: 0.4 },
      { o: 0.5, c: skin.highlight, a: 0.16 },
      { o: 1, c: skin.highlight, a: 0 },
    ]) +
    radial(id('cast'), [
      { o: 0.68, c: shadeTone, a: 0 },
      { o: 0.84, c: shadeTone, a: 0.24 },
      { o: 1, c: darken(shadeTone, 0.45), a: 0.72 },
    ]) +
    '</defs>' +
    lid +
    lowerSoft +
    ball +
    `<g fill="${mix(skin.deep, lash, 0.5)}"><path d="${lowerLash}" fill-opacity="0.72"/><path d="${bareLowerLashes(e, lower)}" fill-opacity="0.6"/></g>` +
    `<g fill="${lash}"><path d="${roots}"/><path d="${bareLashes(e, lids)}"/></g>`
  );
}

export const eyeLayers: LayerDef[] = [
  {
    id: 'eyes',
    z: 55,
    bounds: () => EYES_AREA,
    build: (ctx) => eye(ctx, ctx.geo.eyes.left) + eye(ctx, ctx.geo.eyes.right),
  },
  {
    id: 'eyesHappy',
    z: 56,
    bounds: () => EYES_AREA,
    build: (ctx) => eye(ctx, ctx.geo.eyes.left) + eye(ctx, ctx.geo.eyes.right),
  },
];
