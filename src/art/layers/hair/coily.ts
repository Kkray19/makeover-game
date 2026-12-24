/**
 * Coily hair: a full, rounded afro of springy coil clusters (styled) and the same hair after a very
 * bad day (wild). Both looks and both layers come from one generator: a silhouette, puffs scattered
 * inside it, and small coils growing out of every puff.
 *
 * Coils are shared templates: springs seen from the side, ending in a curled tip, and swirls seen
 * end-on. Each is drawn once with tapered ribbons, fine strand lines and a soft highlight, then
 * painted in the seven hair values through inherited colours, so a shaded coil costs a few bytes.
 *
 * @author Krish Kowli
 */
import type { ArtContext, HairModule, HairPalette, HairState, Point, Rect } from '../../types';
import { darken, lighten, luminance, mix } from '../../color';
import { STAGE } from '../../geometry';
import { padRect, pointInPoly, polyBounds } from '../../shapes';
import { linear, n, radial, sid, url } from '../../svg';

type Rand = () => number;

/** Small seeded generator (mulberry32): the hair is identical on every build. */
function seeded(seed: number): Rand {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const gauss = (d: number, w: number): number => Math.exp(-(d * d) / (2 * w * w));
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const r1 = (v: number): number => Math.round(v * 10) / 10;
/** Where the light comes from (unit vector, up and to the left). */
const LIGHT = { x: -0.5, y: -0.87 };
const LIGHT_ANGLE = Math.atan2(LIGHT.y, LIGHT.x);

/* ---------------------------------------------------------------- outlines */

/** Smooth curve through points (Catmull-Rom), sampled to a polyline. */
function spline(pts: readonly Point[], steps = 8): Point[] {
  const at = (i: number): Point => pts[clamp(i, 0, pts.length - 1)] ?? { x: 0, y: 0 };
  const out: Point[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const f = (p: number, q: number, r: number, s: number): number =>
        0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
      out.push({ x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) });
    }
  }
  out.push(at(pts.length - 1));
  return out;
}

const openPath = (pts: readonly Point[]): string => `M${pts.map((p) => `${Math.round(p.x)} ${Math.round(p.y)}`).join('L')}`;
const polyPath = (pts: readonly Point[]): string => `${openPath(pts)}Z`;

/** The hair mass is described by its radius around this height, by direction. */
const HEAD_Y = 420;

/** Bumps (and dents) on the outline: direction in degrees clockwise from up, height, width. */
type Bump = readonly [deg: number, px: number, width: number];

const OUTLINE: Record<HairState, { base: number; bumps: readonly Bump[] }> = {
  // A soft, even round crown with full lower corners that tuck in under the jaw.
  styled: { base: 345, bumps: [[0, 17, 40], [-120, 12, 28], [120, 12, 28], [180, -30, 24]] },
  // Slept flat on one side, exploded on the other.
  wild: {
    base: 332,
    bumps: [
      [-62, -44, 24], [-18, -24, 10], [14, 30, 11], [54, 92, 17], [92, -30, 9], [120, 56, 14],
      [150, -26, 10], [-112, 34, 14], [-150, -26, 12],
    ],
  },
};

function silhouette(ctx: ArtContext, state: HairState): Point[] {
  const { base, bumps } = OUTLINE[state];
  return Array.from({ length: 120 }, (_, i) => {
    const deg = i * 3;
    const r = bumps.reduce((sum, [at, px, width]) => {
      const off = ((deg - at + 540) % 360) - 180;
      return sum + px * gauss(off, width);
    }, base);
    return { x: ctx.geo.cx + Math.sin(deg * RAD) * r, y: HEAD_Y - Math.cos(deg * RAD) * r };
  });
}

/** Move an outline in towards the head centre by `px`. */
const inset = (ctx: ArtContext, poly: readonly Point[], px: number): Point[] =>
  poly.map((p) => {
    const [dx, dy] = [p.x - ctx.geo.cx, p.y - HEAD_Y];
    const k = 1 - px / (Math.hypot(dx, dy) || 1);
    return { x: ctx.geo.cx + dx * k, y: HEAD_Y + dy * k };
  });

/** The opening the face looks out of, left to right: past the ear, temple, hairline and back down. */
function faceWindow(ctx: ArtContext, state: HairState): Point[] {
  const { cx, hairlineY, faceHalfWidthAt, brows } = ctx.geo;
  const wild = state === 'wild';
  // The wild hairline sits a touch higher, clear of the topmost forehead spots.
  const top = hairlineY - (wild ? 8 : 6);
  const hw = faceHalfWidthAt(452);
  // Keep the brow tails clear on narrow faces.
  const temple = Math.max(hw * 0.96, brows.right.tail.x - cx + 9);
  // One even arch from temple to temple.
  const side = (s: number): Point[] => [
    { x: cx + s * hw * 0.3, y: top + (wild ? 2 : 5) },
    { x: cx + s * hw * 0.57, y: top + (wild ? 17 : 21) },
    { x: cx + s * hw * 0.8, y: top + (wild ? 50 : 53) },
    { x: cx + s * temple * 0.97, y: top + 100 },
    { x: cx + s * temple, y: top + 160 },
    { x: cx + s * (faceHalfWidthAt(560) - 4), y: 560 },
    { x: cx + s * (faceHalfWidthAt(620) + 2), y: 620 },
    { x: cx + s * (faceHalfWidthAt(670) + 10), y: 672 },
  ];
  return spline([...side(-1).reverse(), { x: cx, y: top }, ...side(1)], 6);
}

/** Points spaced evenly along a polyline, each with the direction pointing away from the head. */
function along(line: readonly Point[], gap: number): { p: Point; dir: number }[] {
  const out: { p: Point; dir: number }[] = [];
  let left = 0;
  line.forEach((a, i) => {
    const b = line[i + 1];
    if (!b) return;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (; left < len; left += gap) {
      const t = left / len;
      out.push({ p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, dir: Math.atan2(a.x - b.x, b.y - a.y) });
    }
    left -= len;
  });
  return out;
}

/** Evenly scattered points (dart throwing) that pass `ok`. */
function scatter(rand: Rand, box: Rect, gap: number, tries: number, ok: (p: Point) => boolean): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < tries; i++) {
    const p = { x: box.x + rand() * box.w, y: box.y + rand() * box.h };
    if (ok(p) && out.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= gap)) out.push(p);
  }
  return out;
}

const polar = (ctx: ArtContext, deg: number, r: number): Point => ({
  x: ctx.geo.cx + Math.sin(deg * RAD) * r,
  y: HEAD_Y - Math.cos(deg * RAD) * r,
});

/* ---------------------------------------------------------- coil templates */

/** Compact relative path writer, one decimal. */
class Pen {
  d = '';
  private x = 0;
  private y = 0;
  private write(cmd: string, pts: readonly Point[]): void {
    const [x, y] = [this.x, this.y];
    const v = pts.flatMap((p) => [Math.round(p.x * 10) - x, Math.round(p.y * 10) - y]);
    this.d += cmd + v.map((q, i) => (i > 0 && q >= 0 ? ' ' : '') + String(q / 10).replace(/^(-?)0\./, '$1.')).join('');
    this.x += v[v.length - 2] ?? 0;
    this.y += v[v.length - 1] ?? 0;
  }
  /** Follow `f` (an angle in radians to a point) from `a` to `b` with a few cubic pieces. */
  trace(f: (angle: number) => Point, a: number, b: number, join = false): this {
    // One piece per half turn is close enough at this size.
    const pieces = Math.max(1, Math.round(Math.abs(b - a) / 2.2));
    const step = (b - a) / pieces;
    const h = (4 / 3) * Math.tan(step / 4);
    const slope = (t: number): Point => {
      const [p, q] = [f(t - 0.01), f(t + 0.01)];
      return { x: (q.x - p.x) * 50, y: (q.y - p.y) * 50 };
    };
    this.write(join ? 'l' : this.d ? 'm' : 'M', [f(a)]);
    for (let i = 0; i < pieces; i++) {
      const [t0, t1] = [a + step * i, a + step * (i + 1)];
      const [p0, p1, d0, d1] = [f(t0), f(t1), slope(t0), slope(t1)];
      this.write('c', [{ x: p0.x + d0.x * h, y: p0.y + d0.y * h }, { x: p1.x - d1.x * h, y: p1.y - d1.y * h }, p1]);
    }
    return this;
  }
  /** Closed ribbon between two edges. Written as one loop that ends where it started. */
  ribbon(edge: (angle: number, off: number) => Point, a: number, b: number, lo: number, hi: number): this {
    this.trace((t) => edge(t, lo), a, b).trace((t) => edge(t, hi), b, a, true);
    const p = edge(a, lo);
    this.write('l', [p]);
    return this;
  }
}

/** The parts of a coil, back to front. `fill` = body, `stroke` = highlight, `color` = shadowed edge. */
interface Strokes {
  under: Pen;
  body: Pen;
  hairs: Pen;
  lit: Pen;
  glint: Pen;
}

const newStrokes = (): Strokes => ({ under: new Pen(), body: new Pen(), hairs: new Pen(), lit: new Pen(), glint: new Pen() });

const strokesXml = (s: Strokes, w: number): string =>
  `<path d="${s.under.d}" fill="currentColor" stroke="none"/><path d="${s.body.d}" stroke="none"/>` +
  `<path d="${s.hairs.d}" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="${n(w * 0.18)}"/>` +
  `<path d="${s.lit.d}" fill="none" stroke-opacity=".42" stroke-width="${n(w)}"/>` +
  (s.glint.d && `<path d="${s.glint.d}" fill="none" stroke-opacity=".85" stroke-width="${n(w * 0.38)}"/>`);

/** A place on a coil's axis and the direction the coil is heading. */
interface Stop {
  p: Point;
  a: number;
}

/**
 * A coil seen from the side: a hair ribbon wound round `stops`, one per turn. Ribbons taper where
 * they turn away, so the coil reads as hair rather than a screw.
 * We look at the coil from its tip, so its turns sag towards the root by `tilt` radii.
 */
function winding(stops: readonly Stop[], radius: (t: number) => number, pitch: number, hand: number, tilt: number): string {
  const s = newStrokes();
  const half = pitch * 0.5;
  stops.forEach(({ p, a }, k) => {
    const r = radius(k / Math.max(1, stops.length - 1));
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const facing = Math.asin(clamp((-uy * LIGHT.x + ux * LIGHT.y) * 0.85, -0.85, 0.85));
    const lean = 0.34 * (ux * LIGHT.x + uy * LIGHT.y);
    const at = (f: number, off: number, grow = 0): Point => {
      const c = Math.cos(f);
      const side = Math.sin(f) * (r + grow);
      const up = (hand * pitch * f) / TAU - tilt * r * c + off * half * (0.16 + 0.84 * Math.abs(c));
      return { x: p.x - uy * side + ux * up, y: p.y + ux * side + uy * up };
    };
    s.under.ribbon((f, off) => at(f, off, 0.9), -1.5, 1.5, -1.6, 1.6);
    s.body.ribbon(at, -1.44, 1.44, -0.86, 0.86);
    s.hairs.trace((f) => at(f, 0.34), -1.3, 1.25);
    // Only the curled tips glint: stripes down the side would make the coil look like a screw.
    s.lit.trace((f) => at(f, lean), Math.max(-1.25, facing - 0.62), Math.min(1.25, facing + 0.62));
  });
  return strokesXml(s, half * 0.92);
}

/** A coil seen end-on or at an angle: a loose tail sweeping into a tapered ribbon that curls to its centre. */
function swirl(radius: number, squash: number, lean: number, hand: number, turns: number): string {
  const s = newStrokes();
  const total = turns * TAU;
  const tail = -0.75;
  const start = LIGHT_ANGLE - hand * 1.5;
  const spin = (f: number, r: number): Point => {
    const a = start + hand * f - lean;
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r * squash];
    return { x: x * Math.cos(lean) - y * Math.sin(lean), y: x * Math.sin(lean) + y * Math.cos(lean) };
  };
  const at = (f: number, off: number): Point => {
    const t = clamp(f / total, 0, 1);
    const w = radius * 0.21 * clamp((f - tail) / 1.6, 0.06, 1) * (1 - 0.4 * t);
    return spin(f, radius * (0.88 - 0.72 * t ** 0.85 + 0.1 * Math.min(0, f) ** 2) + off * w);
  };
  s.under.trace((f) => spin(f, radius * (1.13 - 0.016 * f)), -0.5, TAU - 0.5);
  s.body.ribbon(at, tail, total, -1, 1);
  s.hairs.trace((f) => at(f, 0.38), -0.4, total * 0.9).trace((f) => at(f, -0.3), 0, total * 0.5);
  for (let f = 1.5; f < total - 0.4; f += TAU) {
    s.lit.trace((q) => at(q, 0.1), Math.max(0.3, f - 0.9), Math.min(total, f + 0.9));
    s.glint.trace((q) => at(q, 0.25), Math.max(0.4, f - 0.45), Math.min(total, f + 0.45));
  }
  return strokesXml(s, radius * 0.24);
}

/** Axis stops for a short coil rooted at the origin, heading `dir` and bending by `bend` overall. */
function arc(dir: number, turns: number, pitch: number, bend: number): Stop[] {
  let [x, y] = [0, 0];
  return Array.from({ length: turns }, (_, k) => {
    const a = dir + bend * (k / Math.max(1, turns - 1) - 0.4);
    const stop = { p: { x, y }, a };
    x += Math.cos(a) * pitch;
    y += Math.sin(a) * pitch;
    return stop;
  });
}

/** Coil radius when the tip is a curled cap: slim at the root, full at the tip. */
const flared = (r: number) => (t: number): number => r * (0.68 + 0.32 * t);

/** How many directions the long and short side-on coils come in. */
const DIRS = { o: 12, m: 6 } as const;
const ROUND_SWIRLS = 4;

const pick = (vals: readonly number[], i: number): number => vals[i % vals.length] ?? 0;

/**
 * Coil templates by name: `o0..11` long coils and `m0..5` short ones by direction, both ending in a
 * flattened swirl `c0..5`; `s0..3` are round swirls for coils that point at us.
 */
const templateCache = new Map<string, string>();
function template(name: string, ref: (name: string) => string): string {
  const [kind, i] = [name[0], Number(name.slice(1))];
  if (kind === 's' || kind === 'c') {
    let art = templateCache.get(name);
    if (!art) {
      art = kind === 'c' ? swirl(10, 0.64, (i / 6) * Math.PI, i % 2 ? 1 : -1, pick([1.3, 1.45], i)) : swirl(pick([13, 10.5, 15, 9], i), pick([0.86, 0.95, 0.8, 0.9], i), i * 1.1, i % 2 ? 1 : -1, pick([1.4, 1.2, 1.7], i));
      templateCache.set(name, art);
    }
    return art;
  }
  const dir = (i / (kind === 'o' ? DIRS.o : DIRS.m)) * TAU;
  const r = kind === 'o' ? pick([10.8, 8.8, 12, 9.6, 11.2], i) : pick([12, 9.6, 13, 10.6], i);
  const pitch = r * pick([0.72, 0.8, 0.68], i);
  const stops = arc(dir, kind === 'o' ? pick([3, 4, 3, 3, 4], i) : 2, pitch, pick([0.8, -0.6, 0.4, -0.9], i));
  const cap = stops[stops.length - 1] ?? { p: { x: 0, y: 0 }, a: dir };
  // The cap is squashed along the coil's axis; six of them cover every direction.
  const facing = ((Math.round(((cap.a + Math.PI / 2) / Math.PI) * 6) % 6) + 6) % 6;
  const key = `${name}-side`;
  let side = templateCache.get(key);
  if (!side) {
    side = winding(stops.slice(0, -1), flared(r), pitch, (i >> 1) % 2 ? 1 : -1, 0.6);
    templateCache.set(key, side);
  }
  return `${side}<use href="#${ref(`c${facing}`)}" transform="translate(${n(cap.p.x)} ${n(cap.p.y)})scale(${n(r / 10.4)})"/>`;
}

/* ----------------------------------------------------------------- values */

/** `edge` is the soft shadow line round a coil, `mid` its body, `glint` its highlight. */
interface Tone {
  edge: string;
  mid: string;
  glint: string;
}

/** The gap colour deep inside the hair. */
const deepOf = (h: HairPalette): string => darken(h.line, 0.1);

/** Six values from the deepest underlayer to the shine band (the same recipe as the curly hair), plus full sheen. */
function toneRamp(h: HairPalette): Tone[] {
  const deep = deepOf(h);
  return [
    { edge: deep, mid: mix(deep, h.shade, 0.7), glint: mix(h.shade, h.base, 0.6) },
    { edge: mix(deep, h.shade, 0.5), mid: mix(h.shade, h.base, 0.35), glint: mix(h.base, h.light, 0.4) },
    { edge: mix(deep, h.shade, 0.85), mid: mix(h.shade, h.base, 0.8), glint: h.light },
    { edge: mix(h.shade, h.base, 0.15), mid: mix(h.base, h.light, 0.2), glint: mix(h.light, h.shine, 0.45) },
    { edge: mix(h.shade, h.base, 0.55), mid: mix(h.base, h.light, 0.6), glint: mix(h.light, h.shine, 0.8) },
    { edge: mix(h.shade, h.base, 0.9), mid: mix(h.light, h.shine, 0.1), glint: h.shine },
    { edge: mix(h.base, h.light, 0.25), mid: mix(h.light, h.shine, 0.5), glint: lighten(h.shine, 0.35) },
  ];
}

const warmed = (c: string, glow: string, t: number): string => (luminance(glow) > luminance(c) ? mix(c, glow, t) : lighten(c, t * 0.4));

/** Overall light on the rounded mass, 0 (shadow) to 1 (sheen). Shared by both layers; groomed hair shines more. */
function lightAt(ctx: ArtContext, x: number, y: number, chaos: number): number {
  const nx = (x - ctx.geo.cx) / 345;
  const ny = (y - HEAD_Y) / 350;
  const r = Math.hypot(nx, ny);
  // The shine runs over the crown and down both sides, where the hair is narrower.
  const band = gauss(r - 0.7 - 0.14 * Math.min(1, Math.abs(nx)) ** 1.5, chaos ? 0.12 : 0.105);
  const sheen = band * clamp(1 - ny * 0.6 - nx * (chaos ? 0.2 : 0.24), 0, 1.35) * (chaos ? 0.2 : 0.46);
  return (chaos ? 0.49 : 0.46) - 0.13 * ny - 0.07 * nx + sheen - clamp((r - 0.92) / 0.14, 0, 1) * 0.08;
}

/** Hands out coils and remembers which templates and values the layer needs. */
class Kit {
  private readonly shapes = new Set<string>();
  private readonly toned = new Map<string, string>();
  private readonly ramp: Tone[];
  constructor(
    private readonly ctx: ArtContext,
    private readonly layer: string,
  ) {
    this.ramp = toneRamp(ctx.hair);
  }
  private id(name: string): string {
    return sid(this.ctx, this.layer, name);
  }
  private paint(tone: number): string {
    const t = this.ramp[clamp(tone, 0, 6)];
    return `fill="${t?.mid}" stroke="${t?.glint}" color="${t?.edge}"`;
  }
  /** Value 0..1 to one of the six tones; anything brighter is full sheen. */
  static tone = (v: number): number => clamp(Math.floor(v * 6), 0, 6);

  coil(shape: string, tone: number, p: Point, k = 1): string {
    const name = shape + 'abcdefg'.charAt(clamp(tone, 0, 6));
    if (!this.toned.has(name)) {
      this.shapes.add(shape);
      this.toned.set(name, `<g id="${this.id(name)}" ${this.paint(tone)}><use href="#${this.id(shape)}"/></g>`);
    }
    const [x, y] = [Math.round(p.x), Math.round(p.y)];
    return k === 1 ? `<use href="#${this.id(name)}" x="${x}" y="${y}"/>` : `<use href="#${this.id(name)}" transform="translate(${x} ${y})scale(${n(k)})"/>`;
  }
  /** A long coil that has lost its bounce, stretched out along a line so its far side shows through. */
  spring(line: readonly Point[], r: number, pitch: number, hand: number, tone: number): string {
    const [far, near, lit] = [new Pen(), new Pen(), new Pen()];
    const stops = along(line, pitch);
    stops.forEach(({ p, dir }, k) => {
      const t = k / (stops.length - 1);
      const radius = r * (0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.3)) - 0.35 * t ** 6);
      const a = dir + Math.PI / 2;
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      const facing = Math.asin(clamp((-uy * LIGHT.x + ux * LIGHT.y) * 0.85, -0.85, 0.85));
      const at = (f: number): Point => {
        const [side, up] = [Math.sin(f) * radius, (hand * pitch * f) / TAU - 0.4 * radius * Math.cos(f)];
        return { x: p.x - uy * side + ux * up, y: p.y + ux * side + uy * up };
      };
      near.trace(at, -1.75, 1.75);
      // The far side joins this turn to the next one, or to the last one in a left-handed coil.
      if (hand > 0 ? k < stops.length - 1 : k > 0) far.trace(at, 1.4, 4.88);
      lit.trace(at, facing - 0.55, facing + 0.55);
    });
    const c = this.ramp[clamp(tone, 0, 5)];
    const pass = (pen: Pen, color: string | undefined, w: number, more = ''): string => `<path d="${pen.d}" stroke="${color}" stroke-width="${w}"${more}/>`;
    return (
      `<g fill="none" stroke-linecap="round">${pass(far, c?.edge, r * 0.42)}${pass(near, c?.edge, r * 0.64)}${pass(near, c?.mid, r * 0.46)}` +
      `${pass(near, c?.edge, r * 0.07, ' stroke-opacity=".6" transform="translate(.8 1)"')}${pass(lit, c?.glint, r * 0.24, ' stroke-opacity=".5"')}${pass(lit, c?.glint, r * 0.1, ' transform="translate(-.6 -.8)"')}</g>`
    );
  }
  defs(): string {
    let shapes = '';
    const caps = new Set<string>();
    const write = (s: string): void => {
      shapes += `<g id="${this.id(s)}" stroke-linecap="round">${template(s, (cap) => (caps.add(cap), this.id(cap)))}</g>`;
    };
    this.shapes.forEach(write);
    caps.forEach((c) => this.shapes.has(c) || write(c));
    return shapes + [...this.toned.values()].join('');
  }
}

/** The side-on coil template nearest to `dir` (radians), nudged so neighbours differ. */
const coilFor = (kind: 'o' | 'm', dir: number, rand: Rand, chaos = 0): string => {
  // Wild coils point every way at once, so half the long templates will do.
  const step = chaos && kind === 'o' ? 2 : 1;
  const count = DIRS[kind] / step;
  return `${kind}${(((Math.round((dir / TAU) * count + (rand() - 0.5) * 0.9) % count) + count) % count) * step}`;
};
/** A coil that points at us: mostly round swirls, some seen at an angle. */
const swirlFor = (rand: Rand): string => (rand() < 0.65 ? `s${Math.floor(rand() * ROUND_SWIRLS)}` : `c${Math.floor(rand() * 6)}`);

/** How far a swirl reaches from its centre, so its rim can sit exactly on an edge. */
const swirlReach = (name: string): number => (name[0] === 's' ? pick([13, 10.5, 14, 9.5], Number(name.slice(1))) : 9);

/* ------------------------------------------------------------------ puffs */

interface PuffOptions {
  layer: string;
  seed: number;
  box: Rect;
  /** Puff centres go in here. */
  inside: (p: Point) => boolean;
  /** Coils stay in here, root to tip. */
  within: (p: Point) => boolean;
  /** Soft shading stays in here, so it never lands on skin or background. */
  region: (p: Point) => boolean;
  /** Loose filler coils go in here, a coil's width clear of every edge. */
  fill: (p: Point) => boolean;
  gap: number;
  dim: number;
  /** 0 = groomed, 1 = every coil for itself. */
  chaos: number;
}

/** Radius of a puff before scaling. */
const PUFF = 50;

/** Shared soft shading: the dark pool a puff sits in, and the shadow and light on its round form. */
function puffShading(ctx: ArtContext, layer: string, chaos: number): string {
  const { hair } = ctx;
  const deep = deepOf(hair);
  const blob = (name: string, color: string, stops: readonly (readonly [number, number])[]): string =>
    radial(sid(ctx, layer, name), stops.map(([o, a]) => ({ o, c: color, a })));
  const circle = (name: string, x: number, y: number, r: number): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${url(sid(ctx, layer, name))}"/>`;
  return (
    blob('dark', mix(deep, hair.shade, 0.35), chaos ? [[0, 0.48], [0.62, 0.34], [1, 0]] : [[0, 0.4], [0.62, 0.27], [1, 0]]) +
    blob('core', mix(hair.shade, hair.base, 0.2), [[0, 0.46], [0.45, 0.28], [1, 0]]) +
    blob('sun', mix(hair.light, hair.shine, 0.6), [[0, 0.15], [0.5, 0.07], [1, 0]]) +
    `<g id="${sid(ctx, layer, 'pool')}">${circle('dark', 3, 8, 62)}</g>` +
    `<g id="${sid(ctx, layer, 'form')}">${circle('core', 14, 24, 42)}${circle('sun', -14, -20, 36)}</g>`
  );
}

/** Fill a region with overlapping puffs of coils, far ones first. */
function puffField(ctx: ArtContext, kit: Kit, o: PuffOptions): string {
  const rand = seeded(o.seed);
  const front = { x: ctx.geo.cx, y: ctx.geo.hairlineY - 20 };
  const puffs = scatter(rand, o.box, o.gap, 2600, o.inside)
    .map((p) => ({ ...p, k: 0.98 + rand() * (0.3 + o.chaos * 0.25), lift: (rand() - 0.5) * 0.1, far: Math.hypot(p.x - front.x, p.y - front.y) + rand() * 70 }))
    .sort((a, b) => b.far - a.far);
  const use = (name: string, k: number): string => (k > 0.25 ? `<use href="#${sid(ctx, o.layer, name)}"${k < 1 ? ` transform="scale(${n(k)})"` : ''}/>` : '');
  /** The largest share of a puff's soft shading that stays on hair. */
  const fit = (p: Point, size: number): number => {
    let k = 1;
    while (k > 0.25 && ![0, 1, 2, 3, 4, 5, 6, 7].every((i) => o.region({ x: p.x + (3 + Math.cos(i * 0.785) * 58) * k * size, y: p.y + (8 + Math.sin(i * 0.785) * 58) * k * size }))) k -= 0.125;
    return k;
  };
  const place = (kind: string, tone: number, p: Point): string => kit.coil(kind, tone, p);

  const drawnAt: Point[] = [];
  const drawn = puffs.map((puff, index) => {
    const nearer = puffs.slice(index + 1);
    const spin = rand() * TAU;
    let coils = '';
    const add = (kind: 'o' | 'm' | 's', ring: number, a: number): void => {
      const dir = a + (rand() - 0.5) * (0.8 + o.chaos * 1.5);
      const root = { x: Math.cos(a) * ring, y: Math.sin(a) * ring * 0.94 };
      const reach = kind === 'o' ? 24 : kind === 'm' ? 8 : 0;
      const world = (d: number): Point => ({ x: puff.x + (root.x + Math.cos(dir) * d) * puff.k, y: puff.y + (root.y + Math.sin(dir) * d) * puff.k });
      const [start, mid, tip] = [world(-9), world(reach / 2), world(reach + 9)];
      if (![start, mid, tip].every(o.within)) return;
      if (nearer.some((q) => Math.hypot(q.x - mid.x, q.y - mid.y) < PUFF * (o.chaos ? 0.72 : 0.63) * q.k)) return;
      const [lx, ly] = [(root.x + Math.cos(dir) * reach) / PUFF, (root.y + Math.sin(dir) * reach) / PUFF];
      const v = lightAt(ctx, mid.x, mid.y, o.chaos) - o.dim + puff.lift + (lx * LIGHT.x + ly * LIGHT.y) * 0.26 + (1 - ring / 32) * 0.07 - (kind === 's' ? 0 : 0.04) + (rand() - 0.5) * 0.12;
      // A coil that sinks into the shadow of a nearer puff does not count as cover.
      drawnAt.push(...[mid, world(reach)].filter((p) => nearer.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > PUFF * 0.95 * q.k)));
      coils += place(kind === 's' ? swirlFor(rand) : coilFor(kind, dir, rand, o.chaos), Kit.tone(v), root);
    };
    // Coils point away from the middle of the puff: side-on at its edge, end-on where it faces us.
    const ringOf = (count: number, ring: number, kind: 'o' | 'm' | 's'): void => {
      for (let i = 0; i < count; i++) add(rand() < 0.16 ? 's' : kind, ring * (0.85 + rand() * 0.3), spin + ((i + rand() * 0.5) / count) * TAU);
    };
    ringOf(9, 27, 'o');
    ringOf(6, 20, 'm');
    ringOf(3, 9, 's');
    const k = fit(puff, puff.k);
    return `<g transform="translate(${Math.round(puff.x)} ${Math.round(puff.y)})scale(${n(puff.k)})">${use('pool', k)}${coils}${use('form', k)}</g>`;
  });
  // Where puffs leave a real gap, deeper coils go on top of the shading, sparser when wild.
  const [gap, room, below] = o.chaos ? [23, 300, 0.16] : [17, 200, 0.08];
  const filler = scatter(rand, o.box, gap, 5000, (p) => o.fill(p) && o.within(p) && drawnAt.every((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 > room))
    .map((p) => place(rand() < 0.5 ? swirlFor(rand) : coilFor('m', rand() * TAU, rand), Kit.tone(lightAt(ctx, p.x, p.y, o.chaos) - o.dim - below + (rand() - 0.5) * 0.12), p))
    .join('');
  return drawn.join('') + filler;
}

/** Two staggered rows of coils along the outer edge, level so the silhouette stays crisp (or not, when wild). */
function rim(ctx: ArtContext, kit: Kit, outline: readonly Point[], chaos: number, dim: number, ok: (p: Point) => boolean): string {
  const rand = seeded(3);
  const ring = [...outline, ...outline.slice(0, 1)];
  const row = (gap: number, depth: number, shade: number): string =>
    along(ring, gap)
      .filter(({ p }) => ok(p))
      .map(({ p, dir }) => {
        const spring = rand() < (chaos ? 0.3 : 0.16);
        const shape = spring ? coilFor('m', dir + (rand() - 0.5) * (0.7 + chaos), rand) : swirlFor(rand);
        const level = chaos ? 12 + rand() * 6 - (rand() < 0.35 ? 5 : 0) + (spring ? 8 : 0) : rand() * 2 + (spring ? 20 : swirlReach(shape));
        const d = depth + level;
        const root = { x: p.x - Math.cos(dir) * d, y: p.y - Math.sin(dir) * d };
        const v = lightAt(ctx, p.x, p.y, chaos) - dim - shade + (Math.cos(dir) * LIGHT.x + Math.sin(dir) * LIGHT.y) * 0.12 + (rand() - 0.5) * 0.14;
        return kit.coil(shape, Kit.tone(v), root);
      })
      .join('');
  return row(chaos ? 23 : 16, 0, 0.08) + row(chaos ? 27 : 22, 13, -0.03);
}

/* --------------------------------------------------------------- hairline */

/** Soft shadow the hair drops on the skin. It fades out down the cheeks, so it never ends in a line. */
function hairlineShadow(ctx: ArtContext, layer: string, win: readonly Point[]): string {
  const { skin } = ctx;
  const [fade, soft] = [sid(ctx, layer, 'fade'), sid(ctx, layer, 'soft')];
  const line = win.filter((p) => p.y < 600);
  const box = padRect(polyBounds(line), 45);
  return (
    `<defs>${linear(fade, [{ o: 0, c: skin.deep, a: 0.6 }, { o: 0.55, c: skin.deep, a: 0.46 }, { o: 0.72, c: skin.deep, a: 0.34 }, { o: 1, c: skin.deep, a: 0 }], 0, 330, 0, 580, true)}` +
    `<filter id="${soft}" filterUnits="userSpaceOnUse" x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="9"/></filter></defs>` +
    `<path d="${openPath(line)}" fill="none" stroke="${url(fade)}" stroke-width="30" stroke-linejoin="round" filter="${url(soft)}"/>`
  );
}

/** Fine baby hairs: a few short sweeps at the temples, some ending in a tiny coil. */
function babyHairs(ctx: ArtContext, win: readonly Point[], chaos: number): string {
  const { geo, hair } = ctx;
  const rand = seeded(23);
  const d = along(win, 9)
    .filter(({ p }) => p.y < geo.hairlineY + 88 && rand() < (Math.abs(p.x - geo.cx) > 95 ? 0.75 : 0.35))
    .map(({ p, dir }) => {
      const s = p.x < geo.cx ? -1 : 1;
      const [ux, uy] = [Math.cos(dir), Math.sin(dir)];
      const [tx, ty] = [-uy * s, ux * s];
      const at = (t: number, out: number): string => `${r1(p.x + tx * t - ux * out)} ${r1(p.y + ty * t - uy * out)}`;
      const k = 0.6 + rand() * (0.7 - chaos * 0.35);
      const [o, w] = [(6 + rand() * 6) * k, (19 + rand() * 12) * k];
      const curl = rand() < 0.4 ? `C${at(w * 1.12, o * 0.2)} ${at(w * 0.8, 0)} ${at(w * 0.7, o * 0.45)}` : '';
      return `M${at(-4, -7)}C${at(0, o * 0.7)} ${at(w * 0.6, o * 1.3)} ${at(w, o * 0.7)}${curl}`;
    })
    .join('');
  return `<path d="${d}" fill="none" stroke="${mix(hair.line, hair.shade, 0.5)}" stroke-opacity=".4" stroke-width="1.4" stroke-linecap="round"/>`;
}

/** Coils that spill over the hairline in uneven little groups, so the edge is soft, not a cap. */
function hairlineCoils(ctx: ArtContext, kit: Kit, win: readonly Point[], wild: boolean): string {
  const { geo } = ctx;
  const rand = seeded(29);
  return along(win, wild ? 15 : 13)
    .filter(({ p }) => p.y < SIDE_END - 34)
    .map(({ p, dir }) => {
      const top = clamp((geo.hairlineY + 120 - p.y) / 90, 0, 1);
      const wave = Math.sin(p.x * 0.061 + p.y * 0.034 + 0.8) + 0.6 * Math.sin(p.x * 0.137 + 2);
      const k = wild ? 0.75 + rand() * 0.45 : 0.62 + rand() * 0.38;
      const shape = rand() < (wild ? 0.45 : 0.6) ? swirlFor(rand) : null;
      // The groomed fringe keeps every coil's lower edge on the line.
      const depth = wild ? 17 - 3 * wave * (0.4 + 0.6 * top) + (rand() - 0.5) * 14 : (shape ? swirlReach(shape) : 15) * k + 2 - wave + rand() * 3;
      const at = { x: p.x + Math.cos(dir) * depth, y: p.y + Math.sin(dir) * depth };
      // Fall forward and out towards the temples.
      const side = clamp((p.x - geo.cx) / 70, -1, 1);
      const fall = top > 0 ? Math.PI / 2 - side * 0.8 : dir + Math.PI - 1.1 * side;
      const v = lightAt(ctx, at.x, at.y, wild ? 1 : 0) - 0.06 - (wave < 0 ? 0.1 : 0) + (rand() - 0.5) * 0.22;
      return kit.coil(shape ?? coilFor('m', fall + (rand() - 0.5) * (wild ? 1.8 : 0.9), rand), Kit.tone(v), at, k);
    })
    .join('');
}

/* ---------------------------------------------------------------- the mess */

/** Long coils that have lost their bounce, as centre lines from root to tip. */
const looseCoils = (ctx: ArtContext): Record<'antenna' | 'flop' | 'tieCoil' | 'kiss', Point[]> & { tie: Point } => {
  const { cx, hairlineY: top, pimples } = ctx.geo;
  const gapX = ((pimples[0]?.x ?? cx) + (pimples[2]?.x ?? cx)) / 2 - cx + 1;
  const at = (...pts: [number, number][]): Point[] => spline(pts.map(([x, y]) => ({ x: cx + x, y })));
  return {
    antenna: at([-46, 160], [-56, 108], [-46, 62], [-14, 36], [24, 44], [34, 72]),
    flop: at([-262, 596], [-296, 672], [-280, 750], [-302, 816], [-336, 852]),
    tieCoil: at([300, 632], [330, 694], [310, 760], [332, 838], [325, 884]),
    // One curl on the forehead, dropped into the gap between the two left-hand spots.
    kiss: at([gapX + 5, top - 16], [gapX - 3, top + 8], [gapX + 1, top + 28], [gapX - 4, top + 44]),
    tie: { x: cx + 324, y: 888 },
  };
};

/** Smooth path through points using quadratics between midpoints. */
function smoothPath(pts: readonly Point[]): string {
  const last = pts[pts.length - 1];
  let d = '';
  pts.forEach((p, i) => {
    const next = pts[i + 1];
    if (i === 0) d += `M${r1(p.x)} ${r1(p.y)}`;
    else if (next) d += `Q${r1(p.x)} ${r1(p.y)} ${r1((p.x + next.x) / 2)} ${r1((p.y + next.y) / 2)}`;
  });
  return last ? `${d}L${r1(last.x)} ${r1(last.y)}` : d;
}

/** Where the comb is stuck: the middle of its spine, and its tilt in degrees. */
const combAt = (ctx: ArtContext): { p: Point; tilt: number } => ({ p: polar(ctx, -37, 350), tilt: -52 });
const COMB = { half: 86, teeth: 9, gap: 18.5, length: 100 } as const;

/** A wide-tooth comb that went in and never came out. One tooth did not make it. */
function comb(ctx: ArtContext, layer: string): string {
  const { p, tilt } = combAt(ctx);
  const base = lighten(ctx.makeup.blush, 0.16);
  const [spine, tooth] = [sid(ctx, layer, 'comb'), sid(ctx, layer, 'tooth')];
  const { half, teeth, gap, length } = COMB;
  const bar = `M${-half} -2C${-half - 6} -24 ${-half + 10} -31 ${-half + 26} -33C-30 -40 30 -40 ${half - 26} -33C${half - 10} -31 ${half + 6} -24 ${half} -2C${half - 2} 9 ${half - 8} 12 ${half - 16} 12L${-half + 16} 12C${-half + 8} 12 ${-half + 2} 9 ${-half} -2Z`;
  let prongs = '';
  let gleam = '';
  for (let i = 0; i < teeth; i++) {
    const x = (i - (teeth - 1) / 2) * gap;
    const long = i === 6 ? 16 : length;
    prongs += i === 6 ? `M${x - 5.5} 6V${long + 6}L${x - 1} ${long + 1}L${x + 2} ${long + 8}L${x + 5.5} ${long}V6Z` : `M${x - 5.5} 6L${x - 3} ${long}Q${x} ${long + 8} ${x + 3} ${long}L${x + 5.5} 6Z`;
    gleam += `M${x - 2.6} 14L${x - 1.6} ${long - 6}`;
  }
  const line = `fill="none" stroke-linecap="round"`;
  return (
    `<defs>${linear(spine, [{ o: 0, c: lighten(base, 0.42) }, { o: 0.4, c: base }, { o: 1, c: darken(base, 0.22) }], 0, -38, 0, 14, true)}` +
    `${linear(tooth, [{ o: 0, c: darken(base, 0.26) }, { o: 0.25, c: base }, { o: 1, c: darken(base, 0.12) }], 0, 8, 0, 96, true)}</defs>` +
    `<g transform="translate(${n(p.x)} ${n(p.y)})rotate(${tilt})">` +
    `<path d="${prongs}" fill="${url(tooth)}"/><path d="${gleam}" ${line} stroke="${lighten(base, 0.6)}" stroke-opacity=".7" stroke-width="2"/>` +
    `<path d="${bar}" fill="${url(spine)}"/>` +
    `<path d="M${-half + 20} -23C-30 -31 10 -31 ${half - 48} -27" ${line} stroke="#fff" stroke-opacity=".62" stroke-width="5"/>` +
    `<path d="M${half - 34} -25L${half - 28} -24" ${line} stroke="#fff" stroke-opacity=".62" stroke-width="5"/>` +
    `<path d="M${-half + 14} 5H${half - 14}" ${line} stroke="${darken(base, 0.34)}" stroke-opacity=".4" stroke-width="2.4"/></g>`
  );
}

/** Hair wound round the teeth: coils piled over the tips and a few strands that climbed higher. */
function tangle(ctx: ArtContext, kit: Kit): string {
  const { p, tilt } = combAt(ctx);
  const rand = seeded(5);
  const [ca, sa] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD)];
  const place = (x: number, y: number): Point => ({ x: p.x + x * ca - y * sa, y: p.y + x * sa + y * ca });
  const nest = scatter(rand, { x: -86, y: 50, w: 172, h: 74 }, 19, 500, (q) => q.y > 72 || rand() < 0.3)
    .sort((a, b) => b.y - a.y)
    .map((q) => kit.coil(rand() < 0.5 ? swirlFor(rand) : coilFor('m', rand() * TAU, rand), 2 + Math.floor(rand() * 3), place(q.x, q.y)))
    .join('');
  const strays = [[-70, 60, 34], [-34, 48, -30], [6, 58, 38], [44, 50, -26]]
    .map(([x = 0, y = 0, w = 0]) => {
      const at = (dx: number, dy: number): string => {
        const q = place(x + dx, y + dy);
        return `${r1(q.x)} ${r1(q.y)}`;
      };
      return `M${at(-w * 0.3, 34)}C${at(-w * 0.9, 4)} ${at(-w * 0.1, -20)} ${at(w * 0.7, -10)}C${at(w * 1.5, 0)} ${at(w * 0.9, 20)} ${at(w * 0.3, 8)}`;
    })
    .join('');
  const tones = toneRamp(ctx.hair);
  return `<g fill="none" stroke-linecap="round"><path d="${strays}" stroke="${tones[2]?.edge}" stroke-width="4.4"/><path d="${strays}" stroke="${tones[4]?.mid}" stroke-width="2.2"/></g>${nest}`;
}

/** One sad scrunchie, barely hanging on to the end of a stretched-out coil. */
function hairTie(ctx: ArtContext, layer: string, c: Point): string {
  const { trim, base } = ctx.robe;
  const deep = darken(trim, 0.42);
  const K = 1.3;
  const ring = (r: number, wobble: number, count: number): string => {
    const pts = Array.from({ length: count * 4 + 1 }, (_, i) => {
      const a = (i / (count * 4)) * TAU;
      const k = (r + Math.cos(a * count) * wobble) * K;
      return { x: c.x + Math.cos(a) * k * 0.88 + Math.sin(a) * 2, y: c.y + Math.sin(a) * k };
    });
    return `${smoothPath(pts)}Z`;
  };
  const folds = Array.from({ length: 11 }, (_, i) => {
    const a = ((i + 0.5) / 11) * TAU;
    const at = (r: number, t: number): string => `${n(c.x + Math.cos(t) * r * K * 0.88 + Math.sin(t) * 2)} ${n(c.y + Math.sin(t) * r * K)}`;
    return `M${at(17, a)}Q${at(24, a + 0.12)} ${at(30, a - 0.02)}`;
  }).join('');
  const fill = sid(ctx, layer, 'tie');
  return (
    `<defs>${linear(fill, [{ o: 0, c: mix(trim, base, 0.35) }, { o: 0.45, c: trim }, { o: 1, c: darken(trim, 0.2) }])}</defs>` +
    `<path fill-rule="evenodd" d="${ring(34, 3.2, 11)}${ring(14, 1.6, 9)}" fill="${url(fill)}"/>` +
    `<path d="${folds}" fill="none" stroke="${deep}" stroke-opacity=".5" stroke-width="2.6" stroke-linecap="round"/>` +
    `<path d="M${n(c.x - 27)} ${n(c.y - 15)}Q${n(c.x - 21)} ${n(c.y - 29)} ${n(c.x - 9)} ${n(c.y - 33)}" fill="none" stroke="${mix(base, '#ffffff', 0.5)}" stroke-opacity=".85" stroke-width="4.4" stroke-linecap="round"/>`
  );
}

/** Single frizzy hairs escaping the outline. */
function frizz(ctx: ArtContext, outline: readonly Point[]): string {
  const rand = seeded(41);
  const d = along(outline, 42)
    .filter(({ p }) => rand() < 0.8 && p.y < 690 && Math.abs(p.x - ctx.geo.cx) > (p.y > 600 ? 190 : 0))
    .map(({ p, dir }) => {
      const a = dir + (rand() - 0.5) * 1.3;
      const len = 14 + rand() * 18;
      const [ux, uy] = [Math.cos(a) * len, Math.sin(a) * len];
      const s = (rand() < 0.5 ? -1 : 1) * 0.55;
      const root = { x: p.x - ux * 0.5, y: p.y - uy * 0.5 };
      return `M${r1(root.x)} ${r1(root.y)}q${r1(ux * 0.5 - uy * s)} ${r1(uy * 0.5 + ux * s)} ${r1(ux)} ${r1(uy)}t${r1(ux * 0.45 - uy * s * 0.6)} ${r1(uy * 0.45 + ux * s * 0.6)}`;
    })
    .join('');
  return `<path d="${d}" fill="none" stroke="${mix(ctx.hair.line, ctx.hair.base, 0.6)}" stroke-width="1.8" stroke-linecap="round" stroke-opacity=".8"/>`;
}

/* ------------------------------------------------------------------ layers */

/** Short layer names keep hundreds of references small: c1 and c2 are the back, c3 and c4 the front. */
const layerId = (part: 'back' | 'front', state: HairState): string => `c${(part === 'back' ? 1 : 3) + (state === 'wild' ? 0 : 1)}`;

/** The front stops just past the ears; the back starts well under it and carries on behind the jaw. */
const SIDE_END = 650;
const BACK_TOP = 380;

function back(ctx: ArtContext, state: HairState): string {
  const layer = layerId('back', state);
  const { hair, geo } = ctx;
  const wild = state === 'wild';
  const outline = silhouette(ctx, state);
  const core = inset(ctx, outline, wild ? 13 : 10);
  const limit = inset(ctx, outline, -2);
  const hold = inset(ctx, outline, wild ? 17 : 24);
  const fill = sid(ctx, layer, 'mass');
  const kit = new Kit(ctx, layer);
  const showing = (p: Point, pad = 0): boolean => Math.abs(p.x - geo.cx) > Math.max(72, geo.faceHalfWidthAt(Math.min(p.y, 770)) - 24) + pad;
  const edge = rim(ctx, kit, outline, wild ? 1 : 0, 0.12, (p) => p.y > 540 && showing(p));
  const field = puffField(ctx, kit, {
    layer,
    seed: 11,
    box: { ...polyBounds(core), y: 596, h: 250 },
    inside: (p) => pointInPoly(inset(ctx, outline, 44), p.x, p.y) && showing(p, 6),
    within: (p) => pointInPoly(limit, p.x, p.y) && showing(p, -20),
    region: (p) => p.y > BACK_TOP + 14 && pointInPoly(core, p.x, p.y),
    fill: (p) => pointInPoly(hold, p.x, p.y),
    gap: 56,
    dim: 0.12,
    chaos: wild ? 1 : 0,
  });
  return (
    `<defs>${linear(fill, [{ o: 0, c: hair.shade }, { o: 1, c: deepOf(hair) }])}${puffShading(ctx, layer, wild ? 1 : 0)}${kit.defs()}</defs>` +
    `<path d="${polyPath(core.filter((p) => p.y > BACK_TOP + 14))}" fill="${url(fill)}"/>${edge}${field}`
  );
}

function front(ctx: ArtContext, state: HairState): string {
  const layer = layerId('front', state);
  const { hair, geo } = ctx;
  const wild = state === 'wild';
  const chaos = wild ? 1 : 0;
  const outline = silhouette(ctx, state);
  const core = inset(ctx, outline, wild ? 13 : 10);
  const deep = inset(ctx, outline, 40);
  const limit = inset(ctx, outline, wild ? -8 : -1);
  const hold = inset(ctx, outline, wild ? 17 : 24);
  const win = faceWindow(ctx, state);
  const opening = [...win, { x: geo.cx, y: STAGE.h }];
  const kit = new Kit(ctx, layer);

  // The mass behind the coils: the outline's upper part closed along the face opening.
  const crown = [...core.slice(core.length / 2), ...core.slice(0, core.length / 2)].filter((p) => p.y < SIDE_END - 30);
  const inward = win.map((p) => ({ x: p.x + Math.sign(p.x - geo.cx) * (wild ? 5 : 9), y: p.y - (p.y < geo.hairlineY + 90 ? (wild ? 19 : 9) : 0) }));
  const mass = polyPath([...crown, ...inward.filter((p) => p.y < SIDE_END - 20).reverse()]);

  const edge = rim(ctx, kit, outline, chaos, 0.02, (p) => p.y < SIDE_END - 26);
  // Coils may cross the hairline a little; soft shading may not.
  const onFace = (p: Point, over: number): boolean =>
    p.y < geo.hairlineY + 100 ? pointInPoly(opening, p.x, p.y - over) : pointInPoly(opening, p.x + Math.sign(p.x - geo.cx) * over, p.y);
  const field = puffField(ctx, kit, {
    layer,
    seed: 7,
    box: polyBounds(deep),
    inside: (p) => p.y < SIDE_END - 30 && pointInPoly(deep, p.x, p.y) && !onFace(p, -16),
    within: (p) => p.y < SIDE_END + 14 && pointInPoly(limit, p.x, p.y) && !onFace(p, wild ? -3 : 1),
    region: (p) => p.y < SIDE_END - 34 && pointInPoly(core, p.x, p.y) && !pointInPoly(opening, p.x, p.y),
    fill: (p) => p.y < SIDE_END - 34 && pointInPoly(hold, p.x, p.y) && !onFace(p, -16),
    gap: wild ? 66 : 58,
    dim: 0,
    chaos,
  });
  const fringe = hairlineCoils(ctx, kit, win, wild);
  const after = wild ? mess(ctx, kit, layer) : '';

  const [fill, glow, dusk, shape] = ['mass', 'glow', 'dusk', 'shape'].map((k) => sid(ctx, layer, k)) as [string, string, string, string];
  const shadow = mix(deepOf(hair), hair.shade, 0.4);
  // A veil of light flatters dark hair but would turn light hair milky.
  const veil = (wild ? 0.11 : 0.18) * clamp(1 - 2 * luminance(hair.base), 0.3, 1);
  const sheen = warmed(hair.shine, ctx.skin.highlight, 0.3);
  const defs =
    linear(fill, [{ o: 0, c: mix(hair.shade, hair.base, 0.3) }, { o: 1, c: deepOf(hair) }]) +
    radial(glow, [{ o: 0, c: sheen, a: veil }, { o: 0.5, c: sheen, a: veil / 2 }, { o: 1, c: sheen, a: 0 }], geo.cx - 100, 190, 210, undefined, undefined, true) +
    radial(dusk, [{ o: 0.6, c: shadow, a: 0 }, { o: 1, c: shadow, a: 0.32 }], geo.cx - 50, 290, 460, undefined, undefined, true) +
    `<path id="${shape}" d="${mass}"/>${puffShading(ctx, layer, chaos)}${kit.defs()}`;
  return (
    `<defs>${defs}</defs>${hairlineShadow(ctx, layer, win)}${babyHairs(ctx, win, chaos)}${wild ? frizz(ctx, outline) : ''}` +
    `<use href="#${shape}" fill="${url(fill)}"/>${edge}${field}<use href="#${shape}" fill="${url(dusk)}"/><use href="#${shape}" fill="${url(glow)}"/>${fringe}${after}`
  );
}

/** The comic extras: the stuck comb, loose springs, and the hair tie that has given up. */
function mess(ctx: ArtContext, kit: Kit, layer: string): string {
  const { antenna, flop, tieCoil, kiss, tie } = looseCoils(ctx);
  return (
    comb(ctx, layer) +
    tangle(ctx, kit) +
    kit.spring(antenna, 14, 23, 1, 3) +
    kit.spring(kiss, 8, 12, 1, 3) +
    kit.spring(flop, 15, 25, 1, 3) +
    hairTie(ctx, layer, tie) +
    kit.spring(tieCoil, 15, 25, -1, 3)
  );
}

/** Tight box around points, padded and kept on the stage. */
function boxOf(pts: readonly Point[], pad: number): Rect {
  const b = padRect(polyBounds(pts), pad);
  const [x, y] = [Math.max(0, Math.floor(b.x)), Math.max(0, Math.floor(b.y))];
  return { x, y, w: Math.min(STAGE.w, Math.ceil(b.x + b.w)) - x, h: Math.min(STAGE.h, Math.ceil(b.y + b.h)) - y };
}

const backBounds = (ctx: ArtContext): Rect =>
  boxOf([...silhouette(ctx, 'styled'), ...silhouette(ctx, 'wild')].filter((p) => p.y > BACK_TOP), 16);

function frontBounds(ctx: ArtContext): Rect {
  const { antenna, flop, tieCoil, tie } = looseCoils(ctx);
  const edge = [...silhouette(ctx, 'styled'), ...silhouette(ctx, 'wild')].filter((p) => p.y < SIDE_END);
  const { p, tilt } = combAt(ctx);
  const spine = [-1, 1].map((s) => ({ x: p.x + Math.cos(tilt * RAD) * COMB.half * s, y: p.y + Math.sin(tilt * RAD) * COMB.half * s - 30 }));
  return boxOf([...edge, ...spine, ...antenna, ...flop, ...tieCoil, { x: tie.x, y: tie.y + 36 }], 18);
}

export const coilyHair: HairModule = {
  backBounds,
  frontBounds,
  back,
  front,
};
