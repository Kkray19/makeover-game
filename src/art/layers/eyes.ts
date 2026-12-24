/**
 * Eyes: sclera, layered iris, catchlights, lash line and lid crease. Also home to the small
 * airbrush and tapered-stroke toolkit that the eye makeup, eye bags and brows share.
 *
 * @author Krish Kowli
 */
import { darken, hexToRgb, lighten, luminance, mix, rgbToHex } from '../color';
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
function softRibbon(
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

/** The lower lid from inner to outer corner (the second half of the opening outline). */
export const lowerLid = (e: Eye): Point[] => e.opening.poly.slice((e.opening.poly.length - 1) / 2).reverse();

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
  const line = sampleLine(e.lashLine.poly, 22, e.side);
  const lift = (st.lift * Math.PI) / 180;
  const ox = e.w * 0.5;
  const oy = -e.h * 0.02;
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

function iris(ctx: ArtContext, e: Eye, id: (name: string) => string): string {
  const { iris: base, irisDeep } = ctx.eye;
  const r = e.iris.r * 0.95;
  const { cx } = e.iris;
  const cy = e.iris.cy - e.h * 0.02;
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
    disc('pupil', 0.54)
  );
}

/** One large and one small catchlight, in the same place on both eyes (the light is on the left). */
function catchlights(e: Eye, id: (name: string) => string): string {
  const { cx, cy, r } = e.iris;
  const bx = cx - r * 0.33;
  const by = cy - r * 0.37;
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

/** How far lashes stand up at `t` along the lid: upright at the inner corner, swept at the outer. */
export const lashLean = (t: number): number => 104 - 66 * smoothstep(0.1, 1, t);

/** A few short natural lashes. They sit exactly under the made-up ones, so mascara hides them. */
function bareLashes(e: Eye): string {
  const line = sampleLine(e.lashLine.poly, 80, e.side);
  const s = e.side === 'right' ? 1 : -1;
  return [0.55, 0.6375, 0.725, 0.8125, 0.9]
    .map((t, i) => hairPath(shift(line[Math.round(t * 80)] as Sample, 1.6), outward(e, lashLean(t)), 7.5 + i, 1.8, 0.14 * s))
    .join('');
}

function eye(ctx: ArtContext, e: Eye): string {
  const id = (name: string): string => sid(ctx, L, `${name}-${e.side}`);
  const at = eyeFrame(e);
  const { skin } = ctx;
  const lash = lashTone(ctx);
  const creaseLine = sampleLine(e.crease.poly, 18, e.side);
  const lower = sampleLine(lowerLid(e), 18, e.side);
  // Airbrushed bands stack many copies, so they use a lighter sampling of the same lines.
  const softCrease = sampleLine(e.crease.poly, 9, e.side);
  const softLower = sampleLine(lowerLid(e), 9, e.side);

  // Lid: soft socket shade, the crease line (heavier towards the outer corner), a lid sheen.
  const weight = (t: number): number => arch(t) * smoothstep(0.02, 0.7, t) * (1.25 - 1 * smoothstep(0.7, 0.98, t));
  const sheen = at(0.02 * e.w, -0.6 * e.h);
  const lid =
    softRibbon(softCrease, (t) => 10 * arch(t), (t) => 7 * arch(t), skin.shade, 0.18 + 0.3 * e.lid, 8) +
    `<path d="${ribbon(creaseLine, (t) => (0.8 + 0.5 * e.lid) * weight(t), (t) => (0.8 + 0.5 * e.lid) * weight(t))}" fill="${mix(mix(skin.deep, skin.lipDeep, 0.35), lash, 0.16)}" fill-opacity="${n(0.42 + 0.3 * e.lid)}"/>` +
    `<ellipse cx="${n(sheen.x)}" cy="${n(sheen.y)}" rx="${n(e.w * 0.24)}" ry="${n(4 + 4 * e.lid)}" fill="${url(id('sheen'))}"/>`;

  // Lower lid: a soft fold under the lashes and a light rim below it.
  const lowerSoft = softRibbon(softLower, () => 0, (t) => 10 * arch(t), skin.shade, 0.5, 8);

  // Eyeball, clipped to the opening.
  const shadeTone = mix(mix(skin.eyebag, skin.deep, 0.4), '#3A3236', 0.55);
  const duct = at(-e.w * 0.475, e.h * 0.085);
  const ball =
    `<g clip-path="${url(id('clip'))}"><path d="${e.opening.d}" fill="${url(id('white'))}"/>` +
    `<ellipse cx="${n(duct.x)}" cy="${n(duct.y)}" rx="${n(e.w * 0.075)}" ry="${n(e.h * 0.085)}" fill="${url(id('duct'))}"/>` +
    iris(ctx, e, id) +
    `<ellipse cx="${n(e.cx)}" cy="${n(e.cy + e.h * 0.24)}" rx="${n(e.w * 0.62)}" ry="${n(e.h * 0.77)}" fill="${url(id('cast'))}"/>` +
    `<path d="${ribbon(lower, (t) => 1.9 * arch(t), () => 1)}" fill="${lighten(mix(skin.blush, skin.light, 0.5), 0.3)}" fill-opacity="0.6"/>` +
    catchlights(e, id) +
    '</g>';

  // Lash lines: the upper with a small flick, the lower only a whisper on the outer half.
  const roots = lidLine(e, { inner: 0.5, outer: 3.6, wing: 9.5, lift: 32, join: 0.86, dip: 3.6 });
  const lowerLash = ribbon(lower, () => 0.2, (t) => 0.1 + 1.5 * smoothstep(0.3, 0.82, t) * (1 - 0.75 * smoothstep(0.9, 1, t)));

  return (
    '<defs>' +
    `<clipPath id="${id('clip')}"><path d="${e.opening.d}"/></clipPath>` +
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
      { o: 0, c: skin.highlight, a: 0.36 },
      { o: 0.5, c: skin.highlight, a: 0.14 },
      { o: 1, c: skin.highlight, a: 0 },
    ]) +
    radial(id('cast'), [
      { o: 0.68, c: shadeTone, a: 0 },
      { o: 0.82, c: shadeTone, a: 0.28 },
      { o: 1, c: darken(shadeTone, 0.45), a: 0.8 },
    ]) +
    '</defs>' +
    lid +
    lowerSoft +
    ball +
    `<path d="${lowerLash}" fill="${mix(skin.deep, lash, 0.5)}" fill-opacity="0.75"/>` +
    `<g fill="${lash}"><path d="${roots}"/><path d="${bareLashes(e)}"/></g>`
  );
}

export const eyeLayers: LayerDef[] = [
  {
    id: 'eyes',
    z: 55,
    bounds: () => EYES_AREA,
    build: (ctx) => eye(ctx, ctx.geo.eyes.left) + eye(ctx, ctx.geo.eyes.right),
  },
];
