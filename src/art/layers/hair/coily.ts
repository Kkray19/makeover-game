/**
 * Coily hair: a full, side-parted afro with laid edges and gold pins (styled) and the same hair
 * after a very bad day (wild): slept flat on one side, exploded on the other.
 *
 * Both looks and both layers come from one generator. A layout lists a dozen or so big soft clumps.
 * Each clump is a fan of tight coils drawn as wavy locks in three passes, so it gets a lit side, a
 * shadow side and a coily edge. Drawn spirals appear only along the silhouette and as accents.
 *
 * @author Krish Kowli
 */
import type { ArtContext, HairModule, HairState, Point, Rect } from '../../types';
import { darken, hexToRgb, lighten, luminance, mix } from '../../color';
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
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const between = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
/** Unit vector for a direction in degrees clockwise from straight up. */
const heading = (deg: number): Point => ({ x: Math.sin(deg * RAD), y: -Math.cos(deg * RAD) });

/* ------------------------------------------------------------------- lines */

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

/** Points spaced evenly along a polyline, each with the unit normal on its left-hand side. */
function along(line: readonly Point[], gap: number): { p: Point; out: Point; t: number }[] {
  const res: { p: Point; out: Point; t: number }[] = [];
  let left = 0;
  line.forEach((a, i) => {
    const b = line[i + 1];
    if (!b) return;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (; left < len; left += gap) res.push({ p: between(a, b, left / len), out: { x: (b.y - a.y) / len, y: (a.x - b.x) / len }, t: (i + left / len) / (line.length - 1) });
    left -= len;
  });
  return res;
}

/** Compact relative path writer in whole pixels: hundreds of coils have to stay small. */
class Pen {
  d = '';
  private x = 0;
  private y = 0;
  private put(cmd: string, pts: readonly Point[]): this {
    const [ox, oy] = [cmd === 'M' ? 0 : this.x, cmd === 'M' ? 0 : this.y];
    const v = pts.flatMap((p) => [Math.round(p.x) - ox, Math.round(p.y) - oy]);
    this.d += cmd + v.map((q, i) => (i > 0 && q >= 0 ? ' ' : '') + String(q)).join('');
    this.x = ox + (v[v.length - 2] ?? 0);
    this.y = oy + (v[v.length - 1] ?? 0);
    return this;
  }

  /**
   * One coil seen from the side: a tight wave along a bent axis, ending in a small hook.
   */
  coil(from: Point, to: Point, bend: number, amp: number, half: number, hand: number, hook = true): this {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const len = Math.hypot(dx, dy) || 1;
    const via = { x: (from.x + to.x) / 2 - dy * bend, y: (from.y + to.y) / 2 + dx * bend };
    return this.wave([from, via, to], len, amp, half, hand, hook);
  }

  /** The same wave along any smooth line. */
  wave(line: readonly Point[], len: number, amp: number, half: number, hand: number, hook: boolean): this {
    const [a, b, c] = [line[0], line[1], line[2]];
    const at =
      line.length === 3 && a && b && c
        ? (t: number): Point => between(between(a, b, t), between(b, c, t), t)
        : (t: number): Point => {
            const f = clamp(t, 0, 1) * (line.length - 1);
            const i = Math.min(line.length - 2, Math.floor(f));
            return between(line[i] ?? { x: 0, y: 0 }, line[i + 1] ?? { x: 0, y: 0 }, f - i);
          };
    const count = Math.max(2, Math.round(len / half));
    const stop = (i: number): Point => at(i / count);
    let prev = stop(0);
    this.put('M', [prev]);
    for (let i = 1; i <= count; i++) {
      const p = stop(i);
      if (i === 1) {
        const l = Math.hypot(p.x - prev.x, p.y - prev.y) || 1;
        const [nx, ny] = [(prev.y - p.y) / l, (p.x - prev.x) / l];
        this.put('q', [{ x: (prev.x + p.x) / 2 + nx * amp * 2 * hand, y: (prev.y + p.y) / 2 + ny * amp * 2 * hand }, p]);
      } else this.put('t', [p]);
      if (i < count) prev = p;
    }
    if (hook) {
      const tip = stop(count);
      const l = Math.hypot(tip.x - prev.x, tip.y - prev.y) || 1;
      const [ux, uy] = [(tip.x - prev.x) / l, (tip.y - prev.y) / l];
      const s = (count % 2 ? -1 : 1) * hand;
      const h = amp * 1.7;
      this.put('q', [{ x: tip.x + ux * h - uy * h * 0.7 * s, y: tip.y + uy * h + ux * h * 0.7 * s }, { x: tip.x + ux * h * 0.2 - uy * h * 1.5 * s, y: tip.y + uy * h * 0.2 + ux * h * 1.5 * s }]);
    }
    return this;
  }

  /** A coil seen end-on: half circles that shrink towards the middle. */
  spiral(c: Point, r: number, angle: number, hand: number, turns = 3): this {
    const at = (d: number): Point => ({ x: Math.round(c.x + Math.cos(angle) * d), y: Math.round(c.y + Math.sin(angle) * d) });
    let d = -r;
    this.put('M', [at(d)]);
    for (let i = 0; i < turns; i++) {
      const [next, rad] = [-d * 0.66, Math.max(1, Math.round(Math.abs(d) * 0.83))];
      const p = at(next);
      this.d += `a${rad} ${rad} 0 0 ${hand > 0 ? 1 : 0} ${p.x - this.x} ${p.y - this.y}`;
      [this.x, this.y, d] = [p.x, p.y, next];
    }
    return this;
  }
}

/* ------------------------------------------------------------------ colour */

/** `hue` brought to the lightness of `like`, so a skin tone can warm the hair without lifting it. */
function matchLight(hue: string, like: string): string {
  const goal = luminance(like);
  const end = luminance(hue) < goal ? '#ffffff' : '#000000';
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 12; i++) {
    const t = (lo + hi) / 2;
    if (luminance(mix(hue, end, t)) < goal === (end === '#ffffff')) lo = t;
    else hi = t;
  }
  return mix(hue, end, lo);
}

/** Hair colour by lightness, 0 (deep between the coils) to 1 (glint). The sheen always runs warm. */
function toneScale(ctx: ArtContext): (v: number) => string {
  const { hair, skin } = ctx;
  // Darkening a skin tone keeps it rich; lightening one would turn it chalky.
  const hueFor = (c: string): string => [skin.deep, skin.shade, skin.base].find((s) => luminance(s) >= luminance(c)) ?? skin.base;
  const warm = (c: string, t: number): string => mix(c, matchLight(hueFor(c), c), t);
  const need = clamp(1.15 - 2.6 * luminance(hair.base), 0.15, 1);
  const sheen = warm(hair.shine, 0.8 * need);
  const stops: [number, string][] = [
    [0, darken(hair.line, 0.12)],
    [0.2, hair.shade],
    [0.45, hair.base],
    [0.7, warm(hair.light, 0.7 * need)],
    [0.92, mix(warm(hair.light, 0.7 * need), sheen, 0.5 + 0.3 * need)],
    [1.1, lighten(sheen, 0.12)],
  ];
  return (v) => {
    const i = Math.max(1, stops.findIndex(([at]) => at >= v));
    const [a, b] = v >= 1.1 ? [stops[4], stops[5]] : [stops[i - 1], stops[i]];
    return a && b ? mix(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]), 0, 1)) : hair.base;
  };
}

/* ------------------------------------------------------------------ layout */

/** One big soft clump. `dir` is where its coils grow, in degrees clockwise from up; `long` stretches it that way. */
interface Clump extends Point {
  r: number;
  dir: number;
  long: number;
  /** Lighter or darker than its place in the light suggests. */
  lift: number;
}

type Row = readonly [x: number, y: number, r: number, dir: number, long?: number, lift?: number];

/** Clumps from the centre line, far ones first. Written for a part on the viewer's right; mirrored for the left. */
const LAYOUT: Record<HairState, { back: readonly Row[]; front: readonly Row[] }> = {
  styled: {
    back: [
      [-70, 806, 56, 190], [72, 800, 54, 170], [-152, 792, 68, 205], [140, 778, 58, 152],
      [-292, 640, 74, 245], [252, 622, 66, 115], [-244, 730, 76, 222], [214, 706, 64, 138],
    ],
    front: [
      [28, 126, 80, 12], [136, 176, 62, 42], [-78, 120, 100, -12], [-204, 156, 88, -46],
      [212, 254, 70, 60], [-292, 256, 94, -62], [262, 354, 66, 86], [-330, 380, 78, -94],
      [268, 456, 72, 96], [-312, 500, 88, -104], [250, 562, 62, 118], [-286, 616, 72, -128],
      [166, 248, 54, 48], [-212, 282, 66, -58], [14, 240, 62, -30], [-98, 232, 84, -40],
    ],
  },
  wild: {
    back: [
      [-120, 748, 46, 200], [112, 772, 56, 165], [-205, 690, 54, 215], [286, 712, 56, 132, 1.45],
      [206, 746, 62, 150], [-226, 610, 54, 235], [262, 624, 72, 112],
    ],
    front: [
      [-226, 190, 38, -66, 1.95], [120, 112, 84, 24, 1.12], [342, 446, 52, 76, 1.75], [318, 612, 50, 118, 1.7],
      [-30, 196, 74, -8], [70, 158, 84, 14], [-124, 206, 70, -40], [190, 190, 80, 40],
      [-204, 276, 60, -62], [246, 306, 78, 66], [-234, 366, 48, -88], [262, 412, 76, 88],
      [-246, 466, 52, -100], [260, 520, 72, 104], [-244, 556, 54, -118], [246, 602, 58, 126],
      [166, 270, 60, 48], [-96, 268, 58, -30], [44, 256, 70, 14],
    ],
  },
};

const MIDDLE_Y = 430;

/** Her clumps: mirrored to her part, and scaled a little by her length. */
function clumps(ctx: ArtContext, state: HairState, part: 'back' | 'front'): Clump[] {
  const { cx } = ctx.geo;
  const { style } = ctx.hair;
  const flip = state === 'styled' && style.part === 'left' ? -1 : 1;
  const k = 1 + (style.length - 1) * (state === 'styled' ? 0.5 : 0.2);
  // Longer hair also hangs a little lower.
  const drop = 1 + (style.length - 1) * (state === 'styled' ? 0.85 : 0.2);
  // The crown is already near the top of the stage, so it hardly grows.
  const rise = k > 1 ? 1 + (k - 1) * 0.15 : k;
  return LAYOUT[state][part].map(([x, y, r, dir, long = 1, lift = 0]) => ({
    x: cx + x * k * flip,
    y: MIDDLE_Y + (y - MIDDLE_Y) * (y > MIDDLE_Y ? drop : rise),
    r: r * (0.5 + k * 0.5),
    dir: dir * flip,
    long,
    lift,
  }));
}

/** How deep a point sits in a clump: 0 in the middle, 1 on its edge. */
function depthIn(c: Clump, p: Point): number {
  const u = heading(c.dir);
  const [dx, dy] = [p.x - c.x, p.y - c.y];
  return Math.hypot((dx * u.x + dy * u.y) / (c.r * c.long), (dy * u.x - dx * u.y) / c.r);
}

/** The silhouette of a group of clumps, found by looking outwards from the middle of the head. */
function silhouette(ctx: ArtContext, group: readonly Clump[], size = 1): Point[] {
  const mid = { x: ctx.geo.cx, y: MIDDLE_Y };
  return Array.from({ length: 144 }, (_, i) => {
    const u = heading(i * 2.5);
    let r = 460;
    while (r > 40 && !group.some((c) => depthIn(c, { x: mid.x + u.x * r, y: mid.y + u.y * r }) < size)) r -= 4;
    return { x: mid.x + u.x * r, y: mid.y + u.y * r };
  });
}

/** The opening the face looks out of, left to right: past the ear, temple, hairline and back down. */
function faceWindow(ctx: ArtContext, state: HairState): Point[] {
  const { cx, hairlineY, faceHalfWidthAt, brows } = ctx.geo;
  const wild = state === 'wild';
  // The wild hairline sits a touch higher, clear of the topmost forehead spots.
  const top = hairlineY - (wild ? 10 : 4);
  const hw = faceHalfWidthAt(452);
  // Keep the brow tails clear on narrow faces.
  const temple = Math.max(hw * 0.95, brows.right.tail.x - cx + 9);
  const side = (s: number): Point[] => [
    { x: cx + s * hw * 0.3, y: top + 3 },
    { x: cx + s * hw * 0.57, y: top + 18 },
    { x: cx + s * hw * 0.8, y: top + 52 },
    { x: cx + s * temple * 0.97, y: top + 104 },
    { x: cx + s * temple, y: top + 160 },
    { x: cx + s * (faceHalfWidthAt(560) - 6), y: 560 },
    { x: cx + s * (faceHalfWidthAt(620) - 2), y: 620 },
    { x: cx + s * (faceHalfWidthAt(670) + 6), y: 672 },
    { x: cx + s * (faceHalfWidthAt(720) + 14), y: 720 },
  ];
  return spline([...side(-1).reverse(), { x: cx, y: top }, ...side(1)], 6);
}

/* ---------------------------------------------------------------- painting */

/** Light on the whole head of hair, 0 to 1: from the upper left, strongest over the crown. */
function lightAt(ctx: ArtContext, p: Point): number {
  const [nx, ny] = [(p.x - ctx.geo.cx) / 380, (p.y - MIDDLE_Y) / 380];
  // Her fuller side catches a little extra.
  const lean = ctx.hair.style.part === 'left' ? 0.02 : 0.075;
  return 0.48 - 0.15 * ny - lean * nx;
}

/** Draws groups of coils. Keeps track of the shared gradients the layer needs. */
class Painter {
  readonly tone: (v: number) => string;
  private readonly used = new Map<string, string>();
  private count = 0;
  /** Light hair needs softer coil edges than dark hair. */
  private readonly soft: number;
  constructor(
    private readonly ctx: ArtContext,
    private readonly layer: string,
  ) {
    this.tone = toneScale(ctx);
    this.soft = clamp(1.1 - luminance(ctx.hair.base) * 1.2, 0.65, 1);
  }

  private gradient(kind: 'b' | 'g', v: number): string {
    const level = clamp(Math.round(v * 16), 0, 16);
    const id = sid(this.ctx, this.layer, `${kind}${level}`);
    if (!this.used.has(id)) {
      const at = level / 16;
      this.used.set(
        id,
        kind === 'b'
          ? radial(id, [{ o: 0, c: this.tone(at + 0.27) }, { o: 0.32, c: this.tone(at + 0.14) }, { o: 0.62, c: this.tone(at - 0.03) }, { o: 1, c: this.tone(at - 0.24) }], 0.3, 0.2, 0.95)
          : radial(id, [{ o: 0, c: this.tone(at + 0.52), a: 0.8 }, { o: 0.4, c: this.tone(at + 0.4), a: 0.5 }, { o: 0.8, c: this.tone(at + 0.25), a: 0 }], 0.28, 0.16, 0.9),
      );
    }
    return url(id);
  }

  /** One pass of coils: a soft dark edge, the lit body, and a fine glint along the side that faces the light. */
  coils(d: string, v: number, width: number, glint = 1): string {
    if (!d) return '';
    const id = sid(this.ctx, this.layer, `p${this.count++}`);
    return (
      `<g stroke="${this.tone(v - 0.34 * this.soft)}" stroke-width="${n(width * (1.2 + 0.22 * this.soft))}"><path id="${id}" d="${d}"/></g>` +
      `<use href="#${id}" stroke="${this.gradient('b', v)}" stroke-width="${n(width)}"/>` +
      (glint > 0 ? `<use href="#${id}" y="-1" stroke="${this.gradient('g', v)}" stroke-width="${n(width * 0.34)}" stroke-opacity="${n(glint * this.soft)}"/>` : '')
    );
  }

  defs(): string {
    return [...this.used.values()].join('');
  }
}

interface FieldOptions {
  seed: number;
  /** Coils and shading may be drawn here. */
  ok: (p: Point) => boolean;
  /** Soft shading stays in here, inside the coily edge. */
  shade: (p: Point) => boolean;
  dim: number;
  /** 0 = groomed, 1 = every coil for itself. */
  chaos: number;
}

/** A round shape about `c`, pulled in wherever it would leave the allowed region. */
function pulled(c: Point, r: number, ok: (p: Point) => boolean): Point[] {
  if (!ok(c)) return [];
  return Array.from({ length: 28 }, (_, i) => {
    const [ux, uy] = [Math.cos((i / 28) * TAU), Math.sin((i / 28) * TAU)];
    let k = r;
    while (k > 8 && !ok({ x: c.x + ux * k, y: c.y + uy * k })) k -= 5;
    return { x: c.x + ux * k, y: c.y + uy * k };
  });
}

/** Every clump in the group, far ones first: the shadow it drops, then three passes of coils. */
function clumpField(ctx: ArtContext, paint: Painter, layer: string, group: readonly Clump[], o: FieldOptions): string {
  const rand = seeded(o.seed);
  const pool = url(sid(ctx, layer, 'pool'));
  return group
    .map((c, index) => {
      const nearer = group.slice(index + 1);
      const u = heading(c.dir);
      const v = lightAt(ctx, c) + c.lift - o.dim + (rand() - 0.5) * 0.05;
      const size = 0.86 + rand() * 0.28 + o.chaos * (rand() - 0.4) * 0.3;
      const root = { x: c.x - u.x * c.r * c.long * 0.5, y: c.y - u.y * c.r * c.long * 0.5 };
      const edgeAt = (a: number, k: number): Point => {
        const [f, s] = [Math.cos(a) * c.r * c.long * k, Math.sin(a) * c.r * k];
        return { x: c.x + u.x * f - u.y * s, y: c.y + u.y * f + u.x * s };
      };
      const pass = (count: number, far: number, spread: number, start: number, dv: number, glint: number): string => {
        const pen = new Pen();
        const spin = rand();
        for (let i = 0; i < count; i++) {
          const a = (((i + spin + (rand() - 0.5) * (0.5 + o.chaos * 0.7)) / count) * 2 - 1) * Math.PI;
          const tip = edgeAt(a, far + (rand() - 0.5) * spread * (1 + o.chaos * 0.8));
          const from = between(root, tip, start * (0.7 + rand() * 0.6));
          if (![0.35, 0.7, 1.08].every((t) => o.ok(between(from, tip, t)))) continue;
          if ([0.5, 1].every((t) => nearer.some((q) => depthIn(q, between(from, tip, t)) < 0.9))) continue;
          // Coils fall away on both sides of the clump, like a fountain.
          const bend = Math.sin(a) * 0.2 + (rand() - 0.5) * (0.2 + o.chaos * 0.4);
          pen.coil(from, tip, bend, 4.8 * size, 7.3 * size * (1 + o.chaos * rand() * 0.35), rand() < 0.5 ? 1 : -1, rand() < 0.75);
        }
        return paint.coils(pen.d, v + dv, 6 * size, glint);
      };
      const shade = pulled({ x: c.x + 4, y: c.y + 10 }, c.r * 1.28, o.shade);
      const body = pulled(c, c.r * 0.86, o.shade);
      return (
        (shade.length ? `<path d="${polyPath(shade)}" fill="${pool}" stroke="none"/>` : '') +
        (body.length ? `<path d="${polyPath(body)}" fill="${paint.tone(v - 0.24)}" stroke="none"/>` : '') +
        pass(o.chaos ? 17 : 19, 0.95, 0.16, 0.44, -0.08, 0) +
        pass(o.chaos ? 12 : 14, 0.72, 0.24, 0.2, 0, 0.8) +
        pass(7, 0.42, 0.24, 0.05, 0.05, 1)
      );
    })
    .join('');
}

/** Loose coils that cross from one clump to the next, so the clumps melt into one head of hair. */
function bridges(ctx: ArtContext, paint: Painter, group: readonly Clump[], count: number, o: FieldOptions): string {
  const rand = seeded(o.seed + 100);
  const box = polyBounds(group);
  const pens = [new Pen(), new Pen(), new Pen()];
  for (let made = 0, tries = 0; made < count && tries < 1500; tries++) {
    const p = { x: box.x - 40 + rand() * (box.w + 80), y: box.y - 40 + rand() * (box.h + 80) };
    const near = group.reduce((best, c) => (depthIn(c, p) < depthIn(best, p) ? c : best));
    if (depthIn(near, p) < 0.55) continue;
    const u = heading(near.dir + (rand() - 0.5) * 90);
    const len = 34 + rand() * 30;
    const to = { x: p.x + u.x * len, y: p.y + u.y * len };
    if (![p, between(p, to, 0.5), to].every((q) => o.shade(q))) continue;
    const v = lightAt(ctx, p) - o.dim + (rand() - 0.5) * 0.2;
    pens[v > 0.52 ? 2 : v > 0.42 ? 1 : 0]?.coil(p, to, (rand() - 0.5) * 0.5, 4.6, 6.8, rand() < 0.5 ? 1 : -1);
    made++;
  }
  return pens.map((pen, i) => paint.coils(pen.d, 0.34 + i * 0.1, 5.8, 0.7)).join('');
}

/** Spirals that curl out of the silhouette, in uneven sizes and gaps so the edge never looks stamped. */
function edgeSpirals(ctx: ArtContext, paint: Painter, outline: readonly Point[], dim: number, ok: (p: Point) => boolean): string {
  const rand = seeded(17);
  const pens = [new Pen(), new Pen(), new Pen()];
  let rest = 0;
  along([...outline, ...outline.slice(0, 1)], 9).forEach(({ p, out }) => {
    if (rest-- > 0) return;
    const r = 7 + rand() * 7;
    const at = { x: p.x - out.x * r * 0.2, y: p.y - out.y * r * 0.2 };
    if (!ok(at)) return;
    rest = 1 + Math.floor(rand() * 4);
    const v = lightAt(ctx, at) - dim;
    pens[v > 0.55 ? 0 : v > 0.42 ? 1 : 2]?.spiral(at, r, rand() * TAU, rand() < 0.5 ? 1 : -1, r > 10 ? 4 : 3);
  });
  return pens.map((pen, i) => paint.coils(pen.d, 0.54 - i * 0.12, 4.4, 0.8)).join('');
}

/** A few drawn spirals where the light catches a clump. */
function accents(ctx: ArtContext, paint: Painter, group: readonly Clump[]): string {
  const rand = seeded(37);
  const pen = new Pen();
  group.forEach((c, i) => {
    if (lightAt(ctx, c) < 0.46 || i % 3 === 1) return;
    pen.spiral({ x: c.x - c.r * (0.1 + rand() * 0.3), y: c.y - c.r * (0.3 + rand() * 0.3) }, 10 + rand() * 4, rand() * TAU, rand() < 0.5 ? 1 : -1, 4);
  });
  return paint.coils(pen.d, 0.6, 4.4, 0.9);
}

/** The dark mass behind the coils, plus the shared shadow pool. */
function massDefs(ctx: ArtContext, paint: Painter, layer: string): string {
  // On light hair a near-black shadow would turn taupe, so it stays a rich mid-shade.
  const deep = paint.tone(lerp(0.02, 0.24, clamp(luminance(ctx.hair.base) * 3.2 - 0.15, 0, 1)));
  return (
    linear(sid(ctx, layer, 'mass'), [{ o: 0, c: paint.tone(0.26) }, { o: 1, c: paint.tone(0.06) }]) +
    radial(sid(ctx, layer, 'pool'), [{ o: 0, c: deep, a: 0.62 }, { o: 0.66, c: deep, a: 0.46 }, { o: 1, c: deep, a: 0 }])
  );
}

/* ---------------------------------------------------------------- hairline */

/** Soft shadow the hair drops on the skin. It fades out down the cheeks, so it never ends in a line. */
function hairlineShadow(ctx: ArtContext, layer: string, win: readonly Point[]): string {
  const { skin } = ctx;
  const [fade, soft] = [sid(ctx, layer, 'fade'), sid(ctx, layer, 'soft')];
  const line = win.filter((p) => p.y < 610);
  const box = padRect(polyBounds(line), 45);
  return (
    `<defs>${linear(fade, [{ o: 0, c: skin.deep, a: 0.6 }, { o: 0.55, c: skin.deep, a: 0.46 }, { o: 0.72, c: skin.deep, a: 0.34 }, { o: 1, c: skin.deep, a: 0 }], 0, 330, 0, 590, true)}` +
    `<filter id="${soft}" filterUnits="userSpaceOnUse" x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="9"/></filter></defs>` +
    `<path d="${openPath(line)}" fill="none" stroke="${url(fade)}" stroke-width="30" stroke-linejoin="round" filter="${url(soft)}"/>`
  );
}

/** Small coils along the hairline: a sparse fine row on the skin, then a fuller one, so the edge is graded. */
function hairlineCoils(ctx: ArtContext, paint: Painter, win: readonly Point[], partX: number, chaos: number): string {
  const { geo } = ctx;
  const rand = seeded(29);
  const row = (gap: number, onto: number, reach: number, size: number, keep: number): string[] => {
    const pens = [new Pen(), new Pen(), new Pen()];
    along(win, gap).forEach(({ p, out }) => {
      if (rand() > keep || p.y > 640) return;
      const down = clamp((p.y - geo.hairlineY - 50) / 120, 0, 1);
      // Swept away from the part on top, then hanging down past the temples.
      const away = p.x < partX ? -1 : 1;
      const side = p.x < geo.cx ? -1 : 1;
      const u = heading(lerp(away * (chaos ? 20 : 54), side * 148, down) + (rand() - 0.5) * (54 + chaos * 80));
      const skin = onto * (1 - down * 0.6) * (0.4 + rand());
      const from = { x: p.x - out.x * skin, y: p.y - out.y * skin };
      const len = reach * (0.55 + rand() * 0.9) * (1 - down * 0.2);
      const to = { x: from.x + u.x * len + out.x * down * 10, y: from.y + u.y * len };
      const v = lightAt(ctx, p) + (rand() - 0.5) * 0.26;
      pens[v > 0.56 ? 2 : v > 0.44 ? 1 : 0]?.coil(from, to, away * (rand() - 0.2) * 0.4, 3.3 * size, 5.2 * size, rand() < 0.5 ? 1 : -1, rand() < 0.7);
    });
    return pens.map((pen) => pen.d);
  };
  const fine = row(10, chaos ? 5 : 8, 19, 0.68, 0.9);
  const full = row(chaos ? 10 : 9, chaos ? 0 : -2, 44, 1.15, 0.95);
  return fine.map((d) => paint.coils(d, 0.36, 2.7, 0)).join('') + full.map((d, i) => paint.coils(d, 0.32 + i * 0.09, 5.2, 0.6)).join('');
}

/** Laid edges: neat swoops of baby hair at the temples and beside the part. */
function laidEdges(ctx: ArtContext, win: readonly Point[], partX: number): string {
  const { geo, hair } = ctx;
  const hw = geo.faceHalfWidthAt(452);
  const lineAt = (x: number): number => {
    const i = win.findIndex((p, k) => p.y < 490 && p.x <= x && (win[k + 1]?.x ?? -1) > x);
    const [a, b] = [win[i], win[i + 1]];
    return a && b ? lerp(a.y, b.y, (x - a.x) / (b.x - a.x)) : geo.hairlineY + 100;
  };
  // Each swoop: where it leaves the hairline, how far it sweeps out, how deep it dips, and how many hairs.
  const swoops: [x: number, w: number, h: number, hairs: number][] = [[0.2, 62, 21, 5], [0.52, 66, 30, 6]];
  let d = '';
  const swoop = (x: number, s: number, w: number, h: number, hairs: number): void => {
    for (let i = 0; i < hairs; i++) {
      // The roots fan out along the hairline; the tips gather into one curl.
      const at = (dx: number, dy: number): string => `${n(x + s * dx)} ${n(lineAt(x + s * dx) + dy)}`;
      const [root, dip] = [i * w * 0.1, h * (1 - i * 0.13)];
      d += `M${at(root, -5)}C${at(root - w * 0.02, dip * 0.9)} ${at(w * 0.4, dip * 1.45)} ${at(w * 0.84, h * 0.62 - i * 0.7)}`;
      if (i < 2) d += `C${at(w * 1.04, h * (0.3 - i * 0.05))} ${at(w * 1.02, -h * 0.05)} ${at(w * (0.86 + i * 0.03), h * 0.16)}`;
    }
  };
  [-1, 1].forEach((s) =>
    swoops.forEach(([fx, w, h, hairs]) => {
      // Leave the skin under the part clean.
      const toPart = (partX - geo.cx) * s - hw * fx;
      if (toPart < -14 || toPart > w + 14) swoop(geo.cx + s * hw * fx, s, w, h, hairs);
    }),
  );
  return `<path d="${d}" stroke="${mix(hair.line, hair.shade, 0.4)}" stroke-opacity="${n(clamp(1.05 - 2 * luminance(hair.base), 0.5, 0.9))}" stroke-width="2.1"/>`;
}

/* ------------------------------------------------------------- the styling */

/** The part, from the hairline up into the crown. */
function partLine(ctx: ArtContext, win: readonly Point[]): Point[] {
  const s = ctx.hair.style.part === 'left' ? -1 : 1;
  const x = ctx.geo.cx + s * 84;
  const y = win.reduce((best, p) => (Math.abs(p.x - x) < Math.abs(best.x - x) ? p : best)).y;
  return spline([{ x: x - s * 6, y: y + 4 }, { x: x + s * 2, y: y - 40 }, { x: x + s * 5, y: y - 84 }, { x, y: y - 128 }], 8);
}

/** A clean line of scalp, with the first coils on both sides rolling away from it. */
function parting(ctx: ArtContext, paint: Painter, layer: string, line: readonly Point[]): string {
  const { skin } = ctx;
  const rand = seeded(53);
  const steps = along(line, 5);
  const wide = (t: number): number => 5.2 * (1 - t) ** 0.6 + 0.4;
  const rim = (k: number): Point[] => steps.map(({ p, out, t }) => ({ x: p.x + out.x * wide(t) * k, y: p.y + out.y * wide(t) * k }));
  const first = line[0] ?? { x: 0, y: 0 };
  const last = line[line.length - 1] ?? first;
  const fill = sid(ctx, layer, 'scalp');
  const [left, right] = [new Pen(), new Pen()];
  along(line, 10).forEach(({ p, t }) => {
    [-1, 1].forEach((s) => {
      const u = heading(s * (74 - t * 40 + (rand() - 0.5) * 40));
      const from = { x: p.x + s * (wide(t) + 1.5 + rand() * 4), y: p.y + 2 };
      const len = 26 + rand() * 38;
      (s < 0 ? left : right).coil(from, { x: from.x + u.x * len, y: from.y + u.y * len }, s * (0.1 + rand() * 0.25), 3.9, 6.2, rand() < 0.5 ? 1 : -1);
    });
  });
  return (
    `<defs>${linear(fill, [{ o: 0, c: mix(skin.base, skin.shade, 0.35) }, { o: 0.5, c: skin.shade }, { o: 1, c: paint.tone(0.1) }], first.x, first.y, last.x, last.y, true)}</defs>` +
    `<path d="${polyPath([...rim(2.2), ...rim(-2.2).reverse()])}" fill="${paint.tone(0.04)}" stroke="none"/>` +
    `<path d="${polyPath([...rim(1), ...rim(-1).reverse()])}" fill="${url(fill)}" stroke="none"/>` +
    paint.coils(left.d, 0.58, 5.2, 0.9) +
    paint.coils(right.d, 0.52, 5.2, 0.9)
  );
}

/** Polished gold for the pins: the one fixed accessory colour here. */
const GOLD = '#E2AE4C';

/** Two slim gold pins holding the short side back, just beside the part. */
function goldPins(ctx: ArtContext, layer: string): string {
  const s = ctx.hair.style.part === 'left' ? -1 : 1;
  const { cx, hairlineY } = ctx.geo;
  const fill = sid(ctx, layer, 'gold');
  const pin = (x: number, y: number, deg: number, len: number): string => {
    const at = `translate(${n(cx + s * x)} ${n(y)})rotate(${n(s * deg)})`;
    return (
      `<g transform="${at}"><rect x="${-len / 2 + 1}" y="-1" width="${len}" height="13.5" rx="6.7" fill="${darken(ctx.hair.line, 0.3)}" fill-opacity=".6"/>` +
      `<rect x="${-len / 2}" y="-6.5" width="${len}" height="13" rx="6.5" fill="${url(fill)}"/>` +
      `<path d="M${-len / 2 + 8} -2.4H${len / 2 - 26}M${len / 2 - 18} -2.4h5" stroke="#fff" stroke-opacity=".85" stroke-width="2.4"/></g>`
    );
  };
  return (
    `<defs>${linear(fill, [{ o: 0, c: lighten(GOLD, 0.55) }, { o: 0.5, c: GOLD }, { o: 1, c: darken(GOLD, 0.3) }])}</defs>` +
    pin(164, hairlineY - 36, 27, 100) +
    pin(176, hairlineY - 60, 27, 72)
  );
}

/** Loose coils over the forehead for a girl who wears a fringe, on the full side of the part. */
function fringe(ctx: ArtContext, paint: Painter): string {
  const s = ctx.hair.style.part === 'left' ? -1 : 1;
  const { cx, hairlineY: top } = ctx.geo;
  const rand = seeded(61);
  const pens = [new Pen(), new Pen()];
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const x = cx + s * lerp(70, -150, t);
    const from = { x, y: top - 34 + Math.abs(t - 0.4) * 26 + rand() * 12 };
    const len = 48 + rand() * 24 + t * 14;
    const u = heading(180 + s * (12 + t * 26 + (rand() - 0.5) * 22));
    pens[i % 2]?.coil(from, { x: from.x + u.x * len, y: from.y + u.y * len }, s * 0.12, 4, 6.8, rand() < 0.5 ? 1 : -1);
  }
  return paint.coils(pens[0]?.d ?? '', 0.44, 6.2, 0.6) + paint.coils(pens[1]?.d ?? '', 0.56, 6.2, 1);
}

/* ---------------------------------------------------------------- the mess */

/** Locks that have lost their bounce, root to tip, as offsets from the face centre. */
function limpLocks(ctx: ArtContext): { line: Point[]; width: number; hairs: number }[] {
  const { cx, hairlineY: top, pimples } = ctx.geo;
  const gapX = ((pimples[0]?.x ?? cx) + (pimples[2]?.x ?? cx)) / 2 - cx + 1;
  const lock = (width: number, hairs: number, ...pts: [number, number][]): { line: Point[]; width: number; hairs: number } => ({
    line: spline(pts.map(([x, y]) => ({ x: cx + x, y }))),
    width,
    hairs,
  });
  return [
    lock(18, 5, [-232, 580], [-262, 650], [-250, 728], [-292, 800]),
    lock(12, 4, [-72, 150], [-104, 92], [-92, 44], [-48, 34]),
    lock(6, 3, [gapX + 6, top - 22], [gapX - 4, top + 6], [gapX + 2, top + 46]),
  ];
}

/** A stretched, uneven coil clump: a few waves that loosen and thin out towards the tip. */
function limpLock(paint: Painter, line: readonly Point[], width: number, hairs: number, seed: number): string {
  const rand = seeded(seed);
  const len = line.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - (line[i - 1]?.x ?? p.x), p.y - (line[i - 1]?.y ?? p.y)) : 0), 0);
  return Array.from({ length: hairs }, (_, i) => {
    const off = (i / Math.max(1, hairs - 1) - 0.5) * 2;
    const stop = 1 - rand() * 0.36;
    // Hairs pinch together halfway down, then fray apart at the tip.
    const wide = (t: number): number => off * width * (1 - 1.1 * t + 1.05 * t * t);
    const pts = along(line, len / 14)
      .filter(({ t }) => t <= stop)
      .map(({ p, out, t }) => ({ x: p.x + out.x * wide(t), y: p.y + out.y * wide(t) }));
    const pen = new Pen().wave(pts, len * stop, 3.6 + rand() * 3.4, 7 + rand() * 7, i % 2 ? 1 : -1, true);
    return paint.coils(pen.d, 0.42 + (i % 2) * 0.12, 5 + rand() * 1.4, 0.8);
  }).join('');
}

/** Where the scrunchie has slid to: near the end of the puff it was meant to hold. */
const TIE = { x: 316, y: 178, dir: 64 } as const;

/** The ponytail puff that did not make it: a neck of coils, a mint scrunchie sliding off, and the burst beyond. */
function failedPuff(ctx: ArtContext, paint: Painter, layer: string): string {
  const { cx } = ctx.geo;
  const { trim, base } = ctx.robe;
  const u = heading(TIE.dir);
  const at = (f: number, s: number): Point => ({ x: cx + TIE.x + u.x * f - u.y * s, y: TIE.y + u.y * f + u.x * s });
  const rand = seeded(71);
  const fan = (count: number, from: number, to: number, base0: number, tip: number, v: number, glint: number): string => {
    const pen = new Pen();
    for (let i = 0; i < count; i++) {
      const k = ((i + 0.5 + (rand() - 0.5) * 0.7) / count) * 2 - 1;
      pen.coil(at(from + rand() * 14, k * base0), at(to * (1 - Math.abs(k) * 0.35) + (rand() - 0.5) * 20, k * tip + (rand() - 0.5) * 12), k * 0.2 + (rand() - 0.5) * 0.3, 3.6 + rand() * 1.8, 5.8 + rand() * 3.4, rand() < 0.5 ? 1 : -1);
    }
    return paint.coils(pen.d, v, 6.4, glint);
  };
  // The scrunchie: a ruffled ring, far too loose now, so it hangs from the puff.
  const hang = { x: at(6, 0).x, y: at(6, 0).y + 25 };
  const tilt = (TIE.dir - 90) * RAD - 0.12;
  const on = (a: number, rx: number, ry: number): Point => {
    const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry];
    return { x: hang.x + x * Math.cos(tilt) - y * Math.sin(tilt), y: hang.y + x * Math.sin(tilt) + y * Math.cos(tilt) };
  };
  const ruffle = (rx: number, ry: number, wobble: number, count: number, a0: number, a1: number): Point[] =>
    Array.from({ length: count + 1 }, (_, i) => {
      const k = 1 + (i % 2 ? wobble : -wobble) * (0.7 + 0.6 * Math.abs(Math.sin(i * 1.7)));
      return on(lerp(a0, a1, i / count), rx * k, ry * k);
    });
  const folds = (a0: number, a1: number, count: number): string =>
    Array.from({ length: count }, (_, i) => {
      const a = lerp(a0, a1, (i + 0.5) / count);
      const [p, m, q] = [on(a, 19, 29), on(a + 0.13, 26, 38), on(a - 0.03, 31, 47)];
      return `M${n(p.x)} ${n(p.y)}Q${n(m.x)} ${n(m.y)} ${n(q.x)} ${n(q.y)}`;
    }).join('');
  const fill = sid(ctx, layer, 'tie');
  const band = (a0: number, a1: number, count: number, paintIt: string): string => {
    const [outer, inner] = [spline(ruffle(36, 55, 0.055, count, a0, a1), 4), spline(ruffle(14, 23, 0.07, Math.round(count * 0.7), a0, a1), 4).reverse()];
    return `<path d="${polyPath([...outer, ...inner])}" fill="${paintIt}" stroke="${darken(trim, 0.45)}" stroke-opacity=".4" stroke-width="1.8"/><path d="${folds(a0, a1, Math.round(count / 2))}" stroke="${darken(trim, 0.45)}" stroke-opacity=".5" stroke-width="2.6"/>`;
  };
  const shine = [on(2.5, 29, 45), on(2.95, 32, 48), on(3.35, 29, 45)].map((p) => `${n(p.x)} ${n(p.y)}`);
  return (
    `<defs>${linear(fill, [{ o: 0, c: mix(trim, base, 0.45) }, { o: 0.5, c: trim }, { o: 1, c: darken(trim, 0.24) }])}</defs>` +
    fan(9, -84, 6, 44, 15, 0.34, 0) +
    fan(17, 2, 92, 10, 66, 0.34, 0) +
    band(-Math.PI / 2 - 0.3, Math.PI / 2 + 0.3, 14, darken(trim, 0.18)) +
    fan(7, -76, 12, 32, 12, 0.48, 0.9) +
    fan(12, 4, 74, 10, 50, 0.46, 0.8) +
    fan(8, 4, 50, 8, 30, 0.54, 1) +
    band(Math.PI / 2 - 0.12, Math.PI * 1.5 + 0.12, 14, url(fill)) +
    `<path d="M${shine[0]}Q${shine[1]} ${shine[2]}" stroke="#fff" stroke-opacity=".8" stroke-width="4.4"/>`
  );
}

/** A leaf from who knows where. */
function leaf(ctx: ArtContext, layer: string): string {
  const green = darken(ctx.robe.trim, 0.12);
  const [r, g, b] = hexToRgb(green);
  const tint = mix(green, `#${[r * 0.7, g, b * 0.55].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`, 0.75);
  const fill = sid(ctx, layer, 'leaf');
  const deep = darken(tint, 0.45);
  return (
    `<defs>${linear(fill, [{ o: 0, c: lighten(tint, 0.35) }, { o: 0.5, c: tint }, { o: 1, c: darken(tint, 0.25) }])}</defs>` +
    `<g transform="translate(${n(ctx.geo.cx - 176)} 226)rotate(-38)">` +
    `<path d="M-40 10C-22 30 18 32 46 8C24 20 -10 20 -40 10Z" fill="${darken(ctx.hair.line, 0.3)}" fill-opacity=".5" stroke="none"/>` +
    `<path d="M-42 2C-26 -26 16 -30 48 0C18 24 -22 24 -42 2Z" fill="${url(fill)}" stroke="${deep}" stroke-opacity=".4" stroke-width="1.6"/>` +
    `<path d="M-58 6Q-50 1 -42 2Q0 -4 40 0M-24 0Q-16 -8 -8 -14M-6 -2Q4 -10 14 -14M-20 1Q-12 8 -2 12M0 -1Q10 6 22 10" stroke="${deep}" stroke-opacity=".6" stroke-width="2.2"/></g>`
  );
}

/** Single frizzy hairs escaping the outline. */
function frizz(paint: Painter, outline: readonly Point[], ok: (p: Point) => boolean): string {
  const rand = seeded(41);
  const d = along(outline, 26)
    .filter(({ p }) => rand() < 0.8 && ok(p))
    .map(({ p, out }) => {
      const turn = (rand() - 0.5) * 1.3;
      const len = 14 + rand() * 16;
      const [ux, uy] = [(out.x * Math.cos(turn) - out.y * Math.sin(turn)) * len, (out.x * Math.sin(turn) + out.y * Math.cos(turn)) * len];
      const s = (rand() < 0.5 ? -1 : 1) * 0.55;
      return `M${n(p.x - ux * 0.3)} ${n(p.y - uy * 0.3)}q${n(ux * 0.5 - uy * s)} ${n(uy * 0.5 + ux * s)} ${n(ux)} ${n(uy)}t${n(ux * 0.35 - uy * s * 0.6)} ${n(uy * 0.35 + ux * s * 0.6)}`;
    })
    .join('');
  return `<path d="${d}" stroke="${paint.tone(0.4)}" stroke-width="2" stroke-opacity=".85"/>`;
}

/* ------------------------------------------------------------------ layers */

/** Short layer names keep hundreds of references small: c1 and c2 are the back, c3 and c4 the front. */
const layerId = (part: 'back' | 'front', state: HairState): string => `c${(part === 'back' ? 1 : 3) + (state === 'wild' ? 0 : 1)}`;

/** Coils are strokes; everything filled says so itself. */
const strokes = (inner: string): string => `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;

/** The back starts well under the front and carries on behind the jaw and neck. */
const BACK_TOP = 400;

function back(ctx: ArtContext, state: HairState): string {
  const layer = layerId('back', state);
  const chaos = state === 'wild' ? 1 : 0;
  const paint = new Painter(ctx, layer);
  const group = clumps(ctx, state, 'back');
  const all = [...clumps(ctx, state, 'front'), ...group];
  const mass = silhouette(ctx, all, 0.86).filter((p) => p.y > BACK_TOP);
  const outline = silhouette(ctx, group, 0.94);
  const hold = silhouette(ctx, all, 1.06);
  const body =
    `<path d="${polyPath(mass)}" fill="${url(sid(ctx, layer, 'mass'))}" stroke="none"/>` +
    edgeSpirals(ctx, paint, outline, 0.1, (p) => p.y > 640) +
    clumpField(ctx, paint, layer, group, { seed: 11, ok: (p) => p.y > BACK_TOP && pointInPoly(hold, p.x, p.y), shade: (p) => pointInPoly(mass, p.x, p.y), dim: 0.1, chaos });
  return `<defs>${massDefs(ctx, paint, layer)}${paint.defs()}</defs>${strokes(body)}`;
}

function front(ctx: ArtContext, state: HairState): string {
  const layer = layerId('front', state);
  const { geo, hair } = ctx;
  const wild = state === 'wild';
  const chaos = wild ? 1 : 0;
  const paint = new Painter(ctx, layer);
  const group = clumps(ctx, state, 'front');
  const outline = silhouette(ctx, group, 0.94);
  const hold = silhouette(ctx, group, 1.08);
  const win = faceWindow(ctx, state);
  const opening = [...win, { x: geo.cx, y: STAGE.h }];
  const clear = (p: Point): boolean => !pointInPoly(opening, p.x, p.y);
  const part = partLine(ctx, win);
  const partX = wild ? geo.cx : (part[0]?.x ?? geo.cx);

  // The dark mass under the coils: the silhouette's upper part closed along the face opening.
  const low = 668;
  const inner = silhouette(ctx, group, 0.86);
  const crown = [...inner.slice(inner.length / 2), ...inner.slice(0, inner.length / 2)].filter((p) => p.y < low && clear(p));
  const mass = polyPath([...crown, ...win.filter((p) => p.y < low).reverse()]);

  const options: FieldOptions = {
    seed: wild ? 7 : 9,
    ok: (p) => clear(p) && pointInPoly(hold, p.x, p.y),
    shade: (p) => clear(p) && pointInPoly(inner, p.x, p.y),
    dim: wild ? 0.04 : 0,
    chaos,
  };
  const field = clumpField(ctx, paint, layer, group, options) + bridges(ctx, paint, group, wild ? 20 : 60, options) + (wild ? '' : accents(ctx, paint, group));
  const edge = edgeSpirals(ctx, paint, outline, 0.02, (p) => p.y < 690 && clear(p));
  const line = hairlineCoils(ctx, paint, win, partX, chaos);
  const extras = wild
    ? failedPuff(ctx, paint, layer) + leaf(ctx, layer) + limpLocks(ctx).map((l, i) => limpLock(paint, l.line, l.width, l.hairs, 80 + i)).join('')
    : (hair.style.fringe ? fringe(ctx, paint) : '') + parting(ctx, paint, layer, part) + goldPins(ctx, layer);

  // One broad light over the whole shape: warm on the fuller side of the crown, dusk on the far side.
  const full = !wild && hair.style.part === 'left' ? 60 : -130;
  const [glow, dusk] = [sid(ctx, layer, 'glow'), sid(ctx, layer, 'dusk')];
  const strength = (wild ? 0.08 : 0.15) * clamp(1.2 - 2 * luminance(hair.base), 0.4, 1);
  const veil = `<path d="${mass}" fill="${url(dusk)}" stroke="none"/><path d="${mass}" fill="${url(glow)}" stroke="none"/>`;
  const veilDefs =
    radial(glow, [{ o: 0, c: paint.tone(0.95), a: strength }, { o: 0.45, c: paint.tone(0.9), a: strength * 0.55 }, { o: 1, c: paint.tone(0.85), a: 0 }], geo.cx + full, 170, 260, undefined, undefined, true) +
    radial(dusk, [{ o: 0.55, c: paint.tone(0.03), a: 0 }, { o: 1, c: paint.tone(0.03), a: wild ? 0.26 : 0.34 }], geo.cx + full * 0.8, 250, 560, undefined, undefined, true);
  const body = `${wild ? frizz(paint, outline, (p) => p.y < 650 && clear(p)) : laidEdges(ctx, win, partX)}<path d="${mass}" fill="${url(sid(ctx, layer, 'mass'))}" stroke="none"/>${edge}${field}${veil}${line}${extras}`;
  return `${hairlineShadow(ctx, layer, win)}<defs>${massDefs(ctx, paint, layer)}${veilDefs}${paint.defs()}</defs>${strokes(body)}`;
}

/** Tight box around points, padded and kept on the stage. */
function boxOf(pts: readonly Point[], pad: number): Rect {
  const b = padRect(polyBounds(pts), pad);
  const [x, y] = [Math.max(0, Math.floor(b.x)), Math.max(0, Math.floor(b.y))];
  return { x, y, w: Math.min(STAGE.w, Math.ceil(b.x + b.w)) - x, h: Math.min(STAGE.h, Math.ceil(b.y + b.h)) - y };
}

const outlines = (ctx: ArtContext, part: 'back' | 'front'): Point[] =>
  (['styled', 'wild'] as const).flatMap((state) => silhouette(ctx, clumps(ctx, state, part), 1.05));

function backBounds(ctx: ArtContext): Rect {
  const sides = (['styled', 'wild'] as const).flatMap((state) => silhouette(ctx, clumps(ctx, state, 'front'), 1));
  return boxOf([...outlines(ctx, 'back'), ...sides].filter((p) => p.y > BACK_TOP), 16);
}

function frontBounds(ctx: ArtContext): Rect {
  const locks = limpLocks(ctx).flatMap((l) => l.line);
  const u = heading(TIE.dir);
  const burst = [-1, 1].map((s) => ({ x: ctx.geo.cx + TIE.x + u.x * 92, y: TIE.y + u.y * 92 + s * 60 }));
  return boxOf([...outlines(ctx, 'front'), ...locks, ...burst], 18);
}

export const coilyHair: HairModule = {
  backBounds,
  frontBounds,
  back,
  front,
};
