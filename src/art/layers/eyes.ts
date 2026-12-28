/**
 * Eyes in two moods, tired (messy look) and happy (after the patches): sclera, layered iris,
 * catchlights, lash line and lid crease. Happy eyes smile along with her mouth and
 * follow `ctx.pose`: she looks at the road or at him, and beams when she meets him. Also home to the small airbrush and tapered-stroke
 * toolkit that the eye makeup, eye bags and brows share.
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

/** A tenth of a stage px is finer than any screen, and keeps the markup light. */
export const r1 = (v: number): number => Math.round(v * 10) / 10;
const pt = (p: Point): string => `${r1(p.x)} ${r1(p.y)}`;

/** Smooth curve through points, continuing an open path (no leading move). */
export function curveThrough(pts: readonly Point[]): string {
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i] as Point;
    const p2 = pts[i + 1] as Point;
    const p0 = pts[i - 1] ?? p1;
    const p3 = pts[i + 2] ?? p2;
    d += `C${r1(p1.x + (p2.x - p0.x) / 6)} ${r1(p1.y + (p2.y - p0.y) / 6)} ${r1(p2.x - (p3.x - p1.x) / 6)} ${r1(p2.y - (p3.y - p1.y) / 6)} ${pt(p2)}`;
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

/** Bad-day eyes are heavy-lidded and uneven; finished eyes smile. */
export type Mood = 'tired' | 'happy';

/** The lids as drawn, shaped by the girl's own features and by her mood. */
export interface Lids {
  mood: Mood;
  /** Outline of the eye opening. */
  d: string;
  /** Upper lash line, lower lid and lid fold, each from the inner to the outer corner. */
  upper: Point[];
  lower: Point[];
  fold: Point[];
  /** Inner and outer corners in eye-local px. */
  inner: Point;
  corner: Point;
  /** Highest point of the opening in eye-local px. */
  top: number;
  /** 0 = creased lid, 1 = smooth lid with no crease above it. */
  smooth: number;
  /** The iris as drawn, in stage px. */
  iris: { cx: number; cy: number; r: number };
}

/** Open lid handles as fractions of the eye's width and height: inner, two upper, outer, two lower. */
type LidShape = readonly (readonly [number, number])[];
const ROUND: LidShape = [[-0.53, 0.05], [-0.38, -0.6], [0.34, -0.74], [0.52, 0.04], [0.31, 0.25], [-0.28, 0.25]];
const ALMOND: LidShape = [[-0.57, 0.05], [-0.36, -0.5], [0.18, -0.8], [0.56, 0], [0.32, 0.24], [-0.27, 0.22]];
const LONG: LidShape = [[-0.59, 0.05], [-0.38, -0.53], [0.32, -0.66], [0.59, 0.04], [0.33, 0.23], [-0.3, 0.21]];
const SMOOTH: LidShape = [[-0.6, 0.05], [-0.38, -0.52], [0.3, -0.71], [0.54, 0.03], [0.31, 0.22], [-0.3, 0.2]];

/** Her own opening: a blend of round, almond, long and smooth-lidded, picked by the feature data alone. */
function openingOf(e: Eye): { handles: Point[]; smooth: number } {
  const smooth = 1 - smoothstep(0.38, 0.74, e.lid);
  const long = (1 - smooth) * (1 - smoothstep(96, 104, e.w));
  const almond = (1 - smooth - long) * smoothstep(1, 5, e.tilt);
  const round = 1 - smooth - long - almond;
  const handles = ROUND.map((_, i) => {
    const sum = (axis: 0 | 1): number =>
      (ROUND[i]?.[axis] ?? 0) * round + (ALMOND[i]?.[axis] ?? 0) * almond + (LONG[i]?.[axis] ?? 0) * long + (SMOOTH[i]?.[axis] ?? 0) * smooth;
    return { x: sum(0) * e.w, y: sum(1) * e.h };
  });
  return { handles, smooth };
}

/** How much her eyes smile, 0 to 1: a real smile lifts the lower lids, and most of all when she sees him. */
export const joyOf = (ctx: ArtContext): number => (ctx.pose === 'meet' ? 1 : ctx.headLayers.includes('lipsSmile') ? 0.5 : 0);

/**
 * The lids for a mood. Happy: wide open, with a softly rounded lower lid that rises with her joy.
 * Tired: the upper lid sinks (one side more than the other), the outer corner sags and the lower lid
 * hangs. Away from `stand` she looks to our right. Without `ctx` she is at rest.
 */
export function lidsOf(e: Eye, mood: Mood = 'tired', ctx?: ArtContext): Lids {
  const { handles, smooth } = openingOf(e);
  let [inner, u1, u2, corner, l1, l2] = handles as [Point, Point, Point, Point, Point, Point];
  const rest = 0.125 * (inner.y + corner.y) + 0.375 * (l1.y + l2.y);
  if (mood === 'tired') {
    const heavy = e.side === 'right' ? 0.33 : 0.52;
    inner = { x: inner.x, y: inner.y + 0.04 * e.h };
    corner = { x: corner.x * 0.985, y: corner.y + 0.08 * e.h };
    u1 = { x: u1.x, y: u1.y * (heavy + 0.08) };
    u2 = { x: u2.x, y: u2.y * (heavy - 0.05) };
    l1 = { x: l1.x, y: 0.27 * e.h };
    l2 = { x: l2.x, y: 0.29 * e.h };
  } else if (ctx) {
    const joy = joyOf(ctx) * e.h;
    l1 = { x: l1.x, y: l1.y - 0.13 * joy };
    l2 = { x: l2.x, y: l2.y - 0.11 * joy };
  }
  const at = eyeFrame(e);
  const outline = new PathBuilder((p) => at(p.x, p.y))
    .moveTo(inner.x, inner.y)
    .cubicTo(u1.x, u1.y, u2.x, u2.y, corner.x, corner.y)
    .cubicTo(l1.x, l1.y, l2.x, l2.y, inner.x, inner.y)
    .close()
    .build();
  const half = (outline.poly.length - 1) / 2;
  const upper = outline.poly.slice(0, half + 1);
  const top = 0.125 * (inner.y + corner.y) + 0.375 * (u1.y + u2.y);

  // The fold keeps its place when the lid sinks, so a heavy lid shows more skin. On a smooth lid it
  // is only a slim line hugging the lashes.
  const lash = sampleLine(upper, 18, e.side);
  const crease = sampleLine(e.crease.poly, 18, e.side);
  const reach = mood === 'happy' ? 0.62 : 0.6;
  const hug = mood === 'happy' ? 10 : 12;
  const fold = lash.map((s, i) => {
    const c = (crease[i] as Sample).p;
    const k = reach * (0.55 + 0.45 * Math.sin(Math.PI * s.t) ** 0.6);
    const near = shift(s, 1 + hug * Math.sin(Math.PI * s.t ** 1.3) ** 0.8);
    const deep = { x: s.p.x + (c.x - s.p.x) * k, y: s.p.y + (c.y - s.p.y) * k };
    return { x: deep.x + (near.x - deep.x) * smooth, y: deep.y + (near.y - deep.y) * smooth };
  });

  // An open eye rests its iris on the lower lid. A tired one looks straight ahead from under its lid.
  const r = e.iris.r * (mood === 'happy' ? 0.94 : 0.97);
  const eyeball = at(-0.012 * e.w, mood === 'happy' ? rest + 0.05 * e.h - r : -0.035 * e.h);
  const gaze = !ctx || ctx.pose === 'stand' ? 0 : 0.17 * e.w;
  // He is a head taller, so at the meeting she looks up a little too.
  const raise = ctx?.pose === 'meet' ? 0.03 * e.h : 0;
  return {
    mood,
    d: outline.d,
    upper,
    lower: outline.poly.slice(half).reverse(),
    fold,
    inner,
    corner,
    top,
    smooth,
    iris: { cx: eyeball.x + gaze, cy: eyeball.y - raise, r },
  };
}

/** The lower lid from inner to outer corner. */
export const lowerLid = (e: Eye, mood: Mood = 'tired', ctx?: ArtContext): Point[] => lidsOf(e, mood, ctx).lower;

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
export function lidLine(e: Eye, st: LidLineStyle, mood: Mood = 'tired'): string {
  const at = eyeFrame(e);
  const lids = lidsOf(e, mood);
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
  const belly = at(ox + Math.cos(lift) * st.wing * 0.5, oy - Math.sin(lift) * st.wing * 0.34);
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

const arch = (t: number): number => Math.sin(Math.PI * clamp01(t)) ** 0.7;

/** Warms a green iris towards olive and gold; browns are already warm and pass through. */
function warmed(hex: string, k: number): string {
  const [r, g, b] = hexToRgb(hex);
  const green = Math.max(0, g - r);
  return rgbToHex([r + green * k, g, b - green * k * 0.35]);
}

/** Iris fibres as two batched paths: fine rays from the pupil and shorter ones from the rim. */
function fibres(cx: number, cy: number, r: number): { lit: string; dark: string } {
  const rnd = seeded(23);
  const spoke = (a: number, from: number, dir: number, len: number, w: number): string =>
    hairPath({ x: cx + Math.cos(a) * r * from, y: cy + Math.sin(a) * r * from }, a + dir, r * len, r * w, rnd(-0.07, 0.07));
  let lit = '';
  let dark = '';
  for (let i = 0; i < 42; i++) {
    const a = ((i + rnd(-0.35, 0.35)) / 42) * Math.PI * 2;
    lit += spoke(a, rnd(0.4, 0.46), 0, rnd(0.2, 0.44), rnd(0.036, 0.065));
    if (i % 2 === 0) dark += spoke(a + 0.06, rnd(0.93, 0.98), Math.PI, rnd(0.18, 0.4), rnd(0.05, 0.09));
  }
  return { lit, dark };
}

/** A crescent hugging the lower iris, `from` and `to` as fractions of the radius, tapering at both ends. */
function crescent(cx: number, cy: number, r: number, from: number, to: number, spread: number): string {
  const outer: Point[] = [];
  const inner: Point[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const a = Math.PI * (0.5 + spread * (0.5 - t));
    const mid = (from + to) / 2;
    const w = ((to - from) / 2) * Math.sin(Math.PI * t) ** 1.3;
    outer.push({ x: cx + Math.cos(a) * r * (mid + w), y: cy + Math.sin(a) * r * (mid + w) });
    inner.push({ x: cx + Math.cos(a) * r * (mid - w), y: cy + Math.sin(a) * r * (mid - w) });
  }
  return between(outer, inner);
}

/** Layered iris. A happy one is lit from below by a warm crescent; a tired one is duller and darker. */
function iris(ctx: ArtContext, lids: Lids, id: (name: string) => string): string {
  const { cx, cy, r } = lids.iris;
  const happy = lids.mood === 'happy';
  const base = warmed(ctx.eye.iris, 0.42);
  const deep = warmed(ctx.eye.irisDeep, 0.35);
  // Dark, muted eyes get a stronger colour push, so every iris has the same amount of life.
  const push = 0.5 * (1 - smoothstep(0.02, 0.28, luminance(base))) * (1 - smoothstep(0.5, 0.8, chroma(ctx.eye.irisLight)));
  // Pale irises borrow from their own mid tone, or they wash out next to the whites.
  const pale = vivid(warmed(ctx.eye.irisLight, 0.5), push + 0.12);
  const bright = mix(pale, base, 0.42 * smoothstep(0.3, 0.55, luminance(pale)));
  const light = happy ? bright : mix(bright, deep, 0.36);
  const body = vivid(base, push * 0.6 + (happy ? 0.12 : 0));
  const glow = lighten(light, happy ? 0.22 : 0.08);
  const sun = lighten(vivid(mix(bright, ctx.skin.highlight, 0.34), 0.35), 0.16);
  const ring = darken(deep, 0.5);
  const pupil = mix(darken(deep, 0.68), '#140A0C', 0.55 - 0.3 * smoothstep(0.03, 0.2, luminance(base)));
  const f = fibres(cx, cy, r);
  const disc = (name: string, k: number, dy = 0): string =>
    `<circle cx="${n(cx)}" cy="${n(cy + dy * r)}" r="${n(r * k)}" fill="${url(id(name))}"/>`;
  return (
    '<defs>' +
    linear(id('iris'), [
      { o: 0.08, c: darken(deep, 0.18) },
      { o: 0.4, c: mix(deep, body, 0.6) },
      { o: 0.62, c: mix(body, light, 0.3) },
      { o: 0.88, c: light },
    ]) +
    radial(id('collar'), [
      { o: 0.5, c: light, a: 0.55 },
      { o: 0.78, c: light, a: 0.24 },
      { o: 1, c: light, a: 0 },
    ]) +
    radial(id('glow'), [
      { o: 0, c: glow, a: happy ? 1 : 0.6 },
      { o: 0.45, c: light, a: happy ? 0.75 : 0.4 },
      { o: 1, c: light, a: 0 },
    ]) +
    radial(id('ring'), [
      { o: 0.6, c: ring, a: 0 },
      { o: 0.8, c: ring, a: 0.4 },
      { o: 0.9, c: ring, a: 0.86 },
      { o: 1, c: ring, a: 0.97 },
    ]) +
    radial(id('pupil'), [
      { o: 0, c: pupil },
      { o: 0.72, c: pupil },
      { o: 0.84, c: ring, a: 0.72 },
      { o: 1, c: deep, a: 0 },
    ]) +
    (happy
      ? radial(id('sun'), [
          { o: 0, c: sun, a: 0.95 },
          { o: 0.45, c: sun, a: 0.66 },
          { o: 1, c: sun, a: 0 },
        ]) +
        radial(id('crescent'), [
          { o: 0, c: lighten(sun, 0.25), a: 0.9 },
          { o: 0.5, c: sun, a: 0.7 },
          { o: 1, c: sun, a: 0 },
        ], cx, cy + r * 0.55, r * 0.7, undefined, undefined, true)
      : '') +
    '</defs>' +
    disc('iris', 1) +
    disc('collar', 0.72) +
    disc('glow', 0.66, happy ? 0.36 : 0.5) +
    `<path d="${f.dark}" fill="${ring}" fill-opacity="0.3"/>` +
    disc('ring', 1) +
    (happy ? disc('sun', 0.55, 0.4) + `<path d="${crescent(cx, cy, r, 0.47, 0.8, 0.94)}" fill="${url(id('crescent'))}"/>` : '') +
    `<path d="${f.lit}" fill="${glow}" fill-opacity="${happy ? 0.42 : 0.24}"/>` +
    disc('pupil', happy ? 0.45 : 0.5)
  );
}

/** Catchlights, in the same place on both eyes (the light is on the left). Tired eyes keep one small one. */
function catchlights(lids: Lids, id: (name: string) => string): string {
  const { cx, cy, r } = lids.iris;
  const spark = (kx: number, ky: number, rx: number, ry: number, turn: number, a: number): string =>
    `<ellipse cx="${n(cx + r * kx)}" cy="${n(cy + r * ky)}" rx="${n(r * rx)}" ry="${n(r * ry)}" fill="${url(id('spark'))}" fill-opacity="${a}" transform="rotate(${turn} ${n(cx + r * kx)} ${n(cy + r * ky)})"/>`;
  const defs = `<defs>${linear(id('spark'), [
    { o: 0, c: '#FFFFFF' },
    { o: 0.6, c: '#FFFFFF' },
    { o: 1, c: '#FFFFFF', a: 0.84 },
  ])}</defs>`;
  return defs + (lids.mood === 'happy' ? spark(-0.32, -0.15, 0.215, 0.265, 32, 1) + spark(0.36, 0.24, 0.115, 0.115, 0, 0.95) : spark(-0.3, 0.06, 0.13, 0.17, 32, 0.8));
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

/** A few short natural lashes. Happy ones sit exactly under the made-up ones; tired ones droop. */
function bareLashes(e: Eye, lids: Lids): string {
  const line = sampleLine(lids.upper, 80, e.side);
  const happy = lids.mood === 'happy';
  return [0.55, 0.6375, 0.725, 0.8125, 0.9]
    .map((t, i) => {
      const root = shift(line[Math.round(t * 80)] as Sample, happy ? 1.6 : 0.4);
      const lean = happy ? lashLean(t, lids.smooth) : 14 - 34 * (t - 0.55);
      return hairPath(root, outward(e, lean), 8 + i, happy ? 1.5 : 1.8, (happy ? 1 : -0.7) * lashCurl(e, lids.smooth));
    })
    .join('');
}

/** Tiny lower lashes on the outer half, also hidden by the made-up ones. */
function bareLowerLashes(e: Eye, line: readonly Sample[]): string {
  const s = e.side === 'right' ? 1 : -1;
  const at = (t: number): Sample => line[Math.round(t * (line.length - 1))] as Sample;
  return [0.52, 0.596, 0.672, 0.748, 0.824].map((t, i) => hairPath(shift(at(t), 0.2), outward(e, -76 + i * 8), 3.6 + 0.35 * i, 1.1, -0.12 * s)).join('');
}

/** The skin around the eye: lid platform, fold and the light under the lower lashes. */
function lidSkin(ctx: ArtContext, e: Eye, lids: Lids, id: (name: string) => string): string {
  const { skin } = ctx;
  const { smooth } = lids;
  const happy = lids.mood === 'happy';
  const lash = lashTone(ctx);
  const def = smoothstep(0.3, 1, e.lid);
  const foldLine = sampleLine(lids.fold, 18, e.side);
  const upper = sampleLine(lids.upper, 12, e.side);
  const softFold = sampleLine(lids.fold, 9, e.side);
  const softLower = sampleLine(lids.lower, 9, e.side);
  const lineTone = mix(mix(skin.deep, skin.lipDeep, 0.35), lash, 0.16);

  const weight = (t: number): number => arch(t) * smoothstep(happy ? 0.12 : 0.02, 0.7, t) * (1.25 - 1 * smoothstep(0.7, 0.98, t));
  const half = (t: number): number => (0.75 + 0.55 * def + (happy ? 0 : 0.5)) * weight(t);
  const mid = (line: readonly Sample[]): Point => (line[Math.round(line.length * 0.5)] as Sample).p;
  const rise = Math.hypot(mid(foldLine).x - mid(upper).x, mid(foldLine).y - mid(upper).y);
  const glow = shift(upper[6] as Sample, smooth ? rise * 0.5 + 9 * smooth : rise * 0.52);
  // An awake lid keeps its shading close to the fold, so it never muddies the eyeshadow under it.
  const [deepen, tint, strength] = happy ? [0.45, skin.deep, 0.2 + 0.1 * def] : [1, skin.shade, 0.24 + 0.24 * def];
  let art = softRibbon(softFold, (t) => (10 + 9 * smooth) * deepen * arch(t), (t) => (7 - 3 * smooth) * deepen * arch(t), tint, strength, 8);
  if (!happy) {
    // The heavy lid itself: shaded down to the lashes, with a sleepy second crease above the fold.
    const drape = foldLine.filter((s) => s.t > 0.16 && s.t < 0.86).map((s): Sample => ({ ...s, t: (s.t - 0.16) / 0.7, p: shift(s, 6.5 + 1.5 * s.t) }));
    art +=
      `<path d="${between(upper.map((s) => shift(s, -1)), foldLine.map((s) => s.p))}" fill="${url(id('drape'))}"/>` +
      `<path d="${ribbon(drape, (t) => 0.8 * arch(t), (t) => 0.8 * arch(t))}" fill="${lineTone}" fill-opacity="0.42"/>`;
  }
  art +=
    `<path d="${ribbon(foldLine, half, half)}" fill="${lineTone}" fill-opacity="${n(0.44 + 0.28 * def)}"/>` +
    `<ellipse cx="${n(glow.x)}" cy="${n(glow.y)}" rx="${n(e.w * 0.25)}" ry="${n(4.5 + 3 * def)}" fill="${url(id('sheen'))}"/>`;

  // Under the lashes there is only light: a line there reads as an eye bag.
  return art + softRibbon(softLower, () => 0, (t) => (happy ? 10 : 7) * arch(t), mix(skin.light, skin.highlight, happy ? 0.35 : 0.55), happy ? 0.42 : 0.3, 5);
}

function eye(ctx: ArtContext, e: Eye, mood: Mood): string {
  const id = (name: string): string => sid(ctx, mood === 'happy' ? 'eyesHappy' : 'eyes', `${name}-${e.side}`);
  const at = eyeFrame(e);
  const lids = lidsOf(e, mood, ctx);
  const { smooth } = lids;
  const happy = mood === 'happy';
  const { skin } = ctx;
  // Bare lashes stay soft and brown, so liner and mascara have something to add.
  const lash = happy ? mix(lashTone(ctx), skin.deep, 0.2) : lashTone(ctx);
  const upper = sampleLine(lids.upper, 12, e.side);
  const lower = sampleLine(lids.lower, 25, e.side);

  // Eyeball, clipped to the opening.
  const shadeTone = mix(mix(skin.eyebag, skin.deep, 0.4), '#3A3236', 0.55);
  const duct = at(lids.inner.x + e.w * 0.022, lids.inner.y - e.h * 0.005);
  const ball =
    `<g clip-path="${url(id('clip'))}"><path d="${lids.d}" fill="${url(id('white'))}"/>` +
    `<ellipse cx="${n(duct.x)}" cy="${n(duct.y)}" rx="${n(e.w * (0.075 - 0.02 * smooth))}" ry="${n(e.h * 0.08)}" fill="${url(id('duct'))}"/>` +
    iris(ctx, lids, id) +
    `<ellipse cx="${n(e.cx)}" cy="${n(e.cy + e.h * (happy ? 0.16 : 0.24))}" rx="${n(e.w * 0.66)}" ry="${n(e.h * 0.7)}" fill="${url(id('cast'))}"/>` +
    softRibbon(upper, () => 1, (t) => (happy ? 11 : 15) * arch(t), darken(shadeTone, 0.55), happy ? 0.52 : 0.66, 6) +
    `<path d="${ribbon(lower, (t) => (happy ? 1.9 : 2.3) * arch(t), () => 1)}" fill="${lighten(mix(skin.blush, skin.light, happy ? 0.5 : 0.25), 0.22)}" fill-opacity="0.86"/>` +
    catchlights(lids, id) +
    '</g>';

  // Lash lines: the upper with a small flick, the lower only a whisper on the outer half.
  const roots = lidLine(
    e,
    happy
      ? { inner: 0.4, outer: 2.5, wing: 6.5, lift: 30 - 10 * smooth, join: 0.86, dip: 2.8 }
      : { inner: 0.6, outer: 3.2, wing: 7, lift: 2, join: 0.9, dip: 3 },
    mood,
  );
  const lowerLash = ribbon(lower, () => 0.3, (t) => 0.35 * arch(t) + 1.2 * smoothstep(0.3, 0.82, t) * (1 - 0.75 * smoothstep(0.9, 1, t)));
  const pink = happy ? 0 : 0.1;
  const [shine, gleam] = happy ? ['#FFFFFF', 0.24] : [skin.highlight, 0.4];

  return (
    '<defs>' +
    `<clipPath id="${id('clip')}"><path d="${lids.d}"/></clipPath>` +
    linear(id('white'), [
      { o: 0, c: mix('#E0D5D6', skin.blush, pink) },
      { o: 0.42, c: mix('#F7F2EF', skin.blush, pink) },
      { o: 0.75, c: mix('#FCF9F6', skin.blush, pink) },
      { o: 1, c: mix('#F1E5E1', skin.blush, pink * 1.6) },
    ]) +
    radial(id('duct'), [
      { o: 0, c: lighten(skin.blush, 0.3), a: 0.95 },
      { o: 0.6, c: lighten(skin.blush, 0.42), a: 0.75 },
      { o: 1, c: lighten(skin.blush, 0.6), a: 0 },
    ]) +
    radial(id('sheen'), [
      { o: 0, c: shine, a: gleam },
      { o: 0.5, c: shine, a: gleam * 0.4 },
      { o: 1, c: shine, a: 0 },
    ]) +
    radial(id('cast'), [
      { o: 0.7, c: shadeTone, a: 0 },
      { o: 0.86, c: shadeTone, a: 0.22 },
      { o: 1, c: darken(shadeTone, 0.45), a: 0.7 },
    ]) +
    (happy
      ? ''
      : linear(id('drape'), [
          { o: 0, c: mix(skin.shade, skin.eyebag, 0.3), a: 0.3 },
          { o: 0.45, c: mix(skin.light, skin.shade, 0.4), a: 0.75 },
          { o: 1, c: mix(skin.deep, skin.eyebag, 0.3), a: 0.8 },
        ])) +
    '</defs>' +
    lidSkin(ctx, e, lids, id) +
    ball +
    `<g fill="${mix(skin.deep, lash, 0.5)}"><path d="${lowerLash}" fill-opacity="0.72"/><path d="${bareLowerLashes(e, lower)}" fill-opacity="0.6"/></g>` +
    `<g fill="${lash}"><path d="${roots}"/><path d="${bareLashes(e, lids)}"/></g>`
  );
}

export const eyeLayers: LayerDef[] = [
  {
    id: 'eyes',
    detail: 2.1,
    z: 55,
    bounds: () => EYES_AREA,
    build: (ctx) => eye(ctx, ctx.geo.eyes.left, 'tired') + eye(ctx, ctx.geo.eyes.right, 'tired'),
    uses: ({ hair }) => hair.line,
  },
  {
    id: 'eyesHappy',
    detail: 2.1,
    z: 56,
    bounds: () => EYES_AREA,
    build: (ctx) => eye(ctx, ctx.geo.eyes.left, 'happy') + eye(ctx, ctx.geo.eyes.right, 'happy'),
    uses: (ctx) => [ctx.hair.line, ctx.pose, joyOf(ctx)],
  },
];
