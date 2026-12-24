/**
 * Coily hair: a full, rounded afro of defined coils (styled) and the same hair after a very bad
 * day (wild). Both looks and both layers come from one generator: a silhouette, tufts scattered
 * inside it, and tight coils growing out of every tuft.
 *
 * Coils are batched into a few shared paths by depth and value. Each path is written once and
 * stroked several times (outline, body, lit side, glint), so hundreds of shaded coils stay small.
 *
 * @author Krish Kowli
 */
import type { ArtContext, HairModule, HairState, Point, Rect } from '../../types';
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
/** One decimal is plenty for loose strands. */
const r1 = (v: number): number => Math.round(v * 10) / 10;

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
  // Tallest at the crown, fullest beside the jaw: a soft rounded shape rather than a plain circle.
  styled: { base: 354, bumps: [[0, 20, 34], [-138, 24, 26], [138, 24, 26], [-52, 6, 11], [-26, -4, 8], [-98, 5, 10], [24, 5, 9], [47, 7, 11], [84, -4, 9], [104, 5, 9], [180, -10, 30]] },
  // Slept on one side, exploded on the other.
  wild: {
    base: 338,
    bumps: [
      [-82, -62, 24], [-44, 16, 12], [-14, -58, 10], [17, 36, 13], [38, -24, 7], [66, 62, 15],
      [92, -16, 7], [116, 46, 14], [146, -20, 9], [-126, 30, 13], [-152, -26, 12],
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
  const { cx, hairlineY, faceHalfWidthAt } = ctx.geo;
  // The wild hairline sits a touch higher, clear of the topmost forehead spots.
  const top = hairlineY - (state === 'wild' ? 5 : 0);
  const hw = faceHalfWidthAt(452);
  const side = (s: number): Point[] => [
    { x: cx + s * hw * 0.3, y: top + 3 },
    { x: cx + s * hw * 0.57, y: top + 19 },
    { x: cx + s * hw * 0.79, y: top + 52 },
    { x: cx + s * hw * 0.94, y: top + 100 },
    { x: cx + s * hw * 0.98, y: top + 160 },
    { x: cx + s * (faceHalfWidthAt(560) - 6), y: 560 },
    { x: cx + s * (faceHalfWidthAt(620) - 1), y: 620 },
    { x: cx + s * (faceHalfWidthAt(670) + 6), y: 672 },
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

/* ------------------------------------------------------------------- coils */

/** Coil paths are written in whole thirds of a pixel (compact) and drawn inside a scaled-down group. */
const UNIT = 3;
const UNSCALE = `scale(${(1 / UNIT).toFixed(5)})`;

/** Compact relative path writer. */
class Pen {
  d = '';
  private x = 0;
  private y = 0;
  private write(cmd: string, pts: readonly Point[]): this {
    const v = pts.flatMap((p) => [Math.round(p.x * UNIT) - this.x, Math.round(p.y * UNIT) - this.y]);
    this.d += cmd + v.map((q, i) => (i > 0 && q >= 0 ? ` ${q}` : `${q}`)).join('');
    this.x += v[v.length - 2] ?? 0;
    this.y += v[v.length - 1] ?? 0;
    return this;
  }
  move(p: Point): this {
    return this.write(this.d ? 'm' : 'M', [p]);
  }
  /** Quadratic or cubic, by the number of points after the start. */
  curve(pts: Curve): this {
    return this.write(pts.length === 3 ? 'q' : 'c', pts.slice(1));
  }
}

/** Bezier control points: 3 for a quadratic, 4 for a cubic. */
type Curve = readonly Point[];

/** Point on a curve (de Casteljau). */
function curveAt(curve: Curve, t: number): Point {
  let pts = [...curve];
  while (pts.length > 1) {
    pts = pts.slice(1).map((b, i) => {
      const a = pts[i] ?? b;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    });
  }
  return pts[0] ?? { x: 0, y: 0 };
}

/**
 * One visible band of a coil. Bands are always drawn starting from the side that faces the light,
 * so a single dash pattern paints the lit part of every band.
 */
interface Band {
  curves: Curve[];
  /** 0 at the root of the coil, 1 at its tip. */
  t: number;
  /** The far side of an open spring: dark, and behind the front bands. */
  behind?: boolean;
}

const LIGHT = { x: -0.5, y: -0.87 };

/** One slanted band across a coil at `c`, with the axis pointing along `dir`. `bow` rounds it. */
function band(c: Point, dir: number, r: number, slant: number, hand: number, bow = 1): Curve {
  const [ux, uy] = [Math.cos(dir), Math.sin(dir)];
  const [vx, vy] = [-uy * hand, ux * hand];
  const at = (side: number, up: number): Point => ({ x: c.x + vx * r * side + ux * up, y: c.y + vy * r * side + uy * up });
  const pts = [at(-1, -slant), at(-0.27, r * 1.08 * bow), at(1, slant)];
  return vx * LIGHT.x + vy * LIGHT.y > 0 ? pts.reverse() : pts;
}

/** A tight coil seen from the side: slanted bands wound around a short, bent axis. */
function ringlet(p: Point, dir: number, radius: number, turns: number, bend: number, hand: number): Band[] {
  const out: Band[] = [];
  const pitch = radius * 0.86;
  let { x, y } = p;
  for (let k = 0; k < turns; k++) {
    const t = turns > 1 ? k / (turns - 1) : 0.5;
    const r = radius * (0.84 + 0.2 * Math.sin(Math.PI * (0.1 + t * 0.72)) - 0.36 * t ** 4);
    const a = dir + bend * k;
    out.push({ curves: [band({ x, y }, a, r, pitch * 0.46, hand)], t });
    x += Math.cos(a) * pitch;
    y += Math.sin(a) * pitch;
  }
  return out;
}

/** A long coil that has lost its bounce and stretched out along `line`, like a worn spring. */
function spring(line: readonly Point[], radius: number, pitch: number, hand: number): Band[] {
  const stops = along(line, pitch);
  return stops.flatMap(({ p, dir }, k) => {
    const t = k / Math.max(1, stops.length - 1);
    const r = radius * (0.72 + 0.34 * Math.sin(Math.PI * (0.12 + t * 0.7)) - 0.3 * t ** 6);
    const axis = dir + Math.PI / 2;
    const half = { x: p.x + Math.cos(axis) * pitch * 0.5, y: p.y + Math.sin(axis) * pitch * 0.5 };
    const front: Band = { curves: [band(p, axis, r, pitch * 0.25, hand, 0.8)], t: 0.75 };
    const far: Band = { curves: [band(half, axis, r * 0.94, pitch * 0.25, -hand, -0.8)], t: 0, behind: true };
    return k < stops.length - 1 ? [far, front] : [front];
  });
}

/** A coil seen end-on: a small spiral, drawn from its outer end in towards the centre. */
function spiral(p: Point, radius: number, hand: number): Band[] {
  const segs = 5;
  const start = Math.atan2(LIGHT.y, LIGHT.x) - hand * 1.1;
  const pt = (i: number): Point => {
    const r = radius * (1 - 0.78 * (i / segs) ** 1.15);
    return { x: p.x + Math.cos(start + hand * i * 1.7) * r, y: p.y + Math.sin(start + hand * i * 1.7) * r };
  };
  const curves: Curve[] = [];
  for (let i = 0; i < segs; i++) {
    const [a, d, m1, m2] = [pt(i), pt(i + 1), pt(i + 1 / 3), pt(i + 2 / 3)];
    // Cubic through the two inner sample points.
    const mid = (p0: number, q1: number, q2: number, p3: number): number => (-5 * p0 + 18 * q1 - 9 * q2 + 2 * p3) / 6;
    const c1 = { x: mid(a.x, m1.x, m2.x, d.x), y: mid(a.y, m1.y, m2.y, d.y) };
    const c2 = { x: mid(d.x, m2.x, m1.x, a.x), y: mid(d.y, m2.y, m1.y, a.y) };
    curves.push([a, c1, c2, d]);
  }
  return [{ curves, t: 0.8 }];
}

/* ----------------------------------------------------------------- shading */

interface Tone {
  body: string;
  lit: string;
  glint: string;
  glintA: number;
}

/** Warm a highlight with the light on her skin, unless the skin is the darker of the two. */
const warmed = (c: string, glow: string, t: number): string => (luminance(glow) > luminance(c) ? mix(c, glow, t) : lighten(c, t * 0.4));
const sheenOf = ({ hair, skin }: ArtContext): string => warmed(hair.shine, skin.light, 0.28);
const outlineOf = ({ hair }: ArtContext): string => mix(hair.line, hair.shade, 0.2);

/** Coil values from deep shadow to sheen: each is a tube with a body, a lit side and a glint. */
function tones(ctx: ArtContext): Tone[] {
  const { base, shade, light } = ctx.hair;
  const sheen = sheenOf(ctx);
  return [
    { body: mix(shade, base, 0.4), lit: mix(shade, base, 0.95), glint: light, glintA: 0.3 },
    { body: mix(shade, base, 0.95), lit: mix(base, light, 0.6), glint: mix(light, sheen, 0.3), glintA: 0.6 },
    { body: mix(base, light, 0.45), lit: mix(light, sheen, 0.2), glint: mix(light, sheen, 0.7), glintA: 0.85 },
    { body: mix(base, light, 1), lit: mix(light, sheen, 0.74), glint: warmed(sheen, ctx.skin.highlight, 0.38), glintA: 1 },
  ];
}

/** Overall light on the rounded mass, 0 (shadow) to 1 (sheen). Shared by both layers. */
function lightAt(ctx: ArtContext, x: number, y: number): number {
  const nx = (x - ctx.geo.cx) / 355;
  const ny = (y - HEAD_Y) / 375;
  const r = Math.hypot(nx, ny);
  const facing = 0.36 - 0.3 * ny - 0.12 * nx;
  const band = gauss(r - 0.64, 0.11) * clamp(0.6 - ny - nx * 0.35, 0, 1.2) * 0.5;
  const rim = clamp((r - 0.84) / 0.18, 0, 1) * 0.22;
  return facing + band - rim;
}

/** Collects coils into depth and value batches, then writes them as a few shared paths. */
class CoilBatch {
  private readonly bands: { depth: number; bias: number; band: Band; at: Point; r: number }[] = [];
  private readonly puffs: string[];
  constructor(
    private readonly ctx: ArtContext,
    private readonly layer: string,
    private readonly depths: number,
    private readonly dim = 0,
  ) {
    this.puffs = Array.from({ length: depths }, () => '');
  }

  /** Add a coil at `depth`, or up to `lift` depths nearer if it would merge with a coil there. */
  add(depth: number, bands: readonly Band[], bias: number, lift = 2): void {
    const placed = bands.map((b) => {
      const first = b.curves[0] ?? [];
      const [a, d] = [curveAt(first, 0), curveAt(first, 1)];
      const at = b.curves.length === 1 ? curveAt(first, 0.5) : { x: (a.x + d.x) / 2, y: (a.y + d.y) / 2 };
      return { band: b, at, r: Math.hypot(a.x - d.x, a.y - d.y) / 2 };
    });
    const top = this.depths - 1;
    let at = clamp(depth, 0, top);
    const clash = (): boolean =>
      this.bands.some((o) => o.depth === at && placed.some((q) => Math.hypot(o.at.x - q.at.x, o.at.y - q.at.y) < (o.r + q.r) * 0.85));
    for (let i = 0; i < lift && at < top && clash(); i++) at++;
    for (const q of placed) this.bands.push({ ...q, bias, depth: q.band.behind ? Math.max(0, at - 1) : at });
  }

  /** A soft dark pool under a tuft, so tufts separate from the ones behind. */
  puff(depth: number, p: Point, r: number): void {
    this.puffs[depth] = `${this.puffs[depth] ?? ''}<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(r)}"/>`;
  }

  /** Sort every band into its depth and value batch, leaving out bands buried under nearer coils. */
  private sorted(): string[][] {
    const slots = Array.from({ length: this.depths }, () => [0, 1, 2, 3].map(() => new Pen()));
    for (const { depth, bias, band: b, at } of this.bands) {
      const probes = b.curves.flatMap((c) => [curveAt(c, 0), curveAt(c, 0.5), curveAt(c, 1)]);
      const buried = probes.every((q) =>
        this.bands.some((o) => o.depth > depth && Math.hypot(o.at.x - q.x, o.at.y - q.y) < o.r * 0.8),
      );
      if (buried) continue;
      const l = b.behind ? 0 : lightAt(this.ctx, at.x, at.y) + bias - this.dim + (b.t - 0.5) * 0.16;
      const pen = slots[depth]?.[l < 0.27 ? 0 : l < 0.5 ? 1 : l < 0.7 ? 2 : 3];
      b.curves.forEach((c, i) => {
        if (i === 0) pen?.move(curveAt(c, 0));
        pen?.curve(c);
      });
    }
    return slots.map((slot) => slot.map((pen) => pen.d));
  }

  /**
   * Write everything out. `echo` lays a dim, mirrored or nudged copy of the same coils underneath
   * (no extra path data), so gaps between coils show deeper coils instead of flat darkness. Its
   * `clip` is the id of the path to keep it inside.
   */
  markup(echo?: { transform: string; clip: string }): string {
    const { ctx, layer } = this;
    const line = outlineOf(ctx);
    const pool = sid(ctx, layer, 'pool');
    const ramp = tones(ctx);
    const width = (px: number): string => `stroke-width="${n(px * UNIT)}"`;
    /** Show only `len` px of every band, starting `from` px in. */
    const dash = (from: number, len: number): string =>
      `stroke-dasharray="${n(len * UNIT)} 900" stroke-dashoffset="${n((len - from) * UNIT + 900)}"`;
    let defs = this.puffs.some(Boolean)
      ? radial(pool, [{ o: 0, c: ctx.hair.shade, a: 0.66 }, { o: 0.6, c: ctx.hair.shade, a: 0.48 }, { o: 1, c: ctx.hair.shade, a: 0 }])
      : '';
    let body = '';
    let refs = '';
    this.sorted().forEach((slot, i) => {
      if (this.puffs[i]) body += `<g fill="${url(pool)}">${this.puffs[i]}</g>`;
      const used = slot.flatMap((d, v) => {
        const tone = ramp[v];
        if (!d || !tone) return [];
        const id = sid(ctx, layer, `c${i}-${v}`);
        defs += `<path id="${id}" d="${d}"/>`;
        return [{ ref: `<use href="#${id}"`, tone }];
      });
      if (!used.length) return;
      refs += used.map(({ ref }) => `${ref}/>`).join('');
      const pass = (attrs: (t: Tone) => string): string => used.map(({ ref, tone }) => `${ref}${attrs(tone)}/>`).join('');
      body +=
        `<g transform="${UNSCALE}" fill="none" stroke-linecap="round">` +
        `<g stroke="${line}" ${width(8.5)}>${pass(() => '')}</g>` +
        `<g ${width(6)}>${pass((t) => ` stroke="${t.body}"`)}</g>` +
        `<g ${width(3.75)} ${dash(4, 8.5)}>${pass((t) => ` stroke="${t.lit}"`)}</g>` +
        `<g ${width(1.5)} ${dash(5.5, 5)} transform="translate(-1.5 -3)">${pass((t) => ` stroke="${t.glint}" stroke-opacity="${t.glintA}"`)}</g></g>`;
    });
    if (!echo) return `<defs>${defs}</defs>${body}`;
    const { shade, base, light } = ctx.hair;
    const [id, clip] = [sid(ctx, layer, 'echo'), sid(ctx, layer, 'echo-clip')];
    return (
      `<defs>${defs}<g id="${id}">${refs}</g><clipPath id="${clip}"><use href="#${echo.clip}"/></clipPath></defs>` +
      // The invisible rect keeps the clipped group on canvas in cropped previews (resvg aborts otherwise).
      `<g clip-path="${url(clip)}"><rect width="${STAGE.w}" height="${STAGE.h}" fill-opacity="0"/><g transform="${echo.transform} ${UNSCALE}" fill="none" stroke-linecap="round">` +
      `<use href="#${id}" stroke="${mix(shade, base, 0.6)}" ${width(5)}/>` +
      `<use href="#${id}" stroke="${mix(base, light, 0.35)}" ${width(2.25)} ${dash(4.5, 6.5)}/></g></g>${body}`
    );
  }
}

/* ------------------------------------------------------------------- field */

/** A coil placed one by one (rims, clumps, loose coils) rather than grown from a tuft. */
interface Placed {
  p: Point;
  dir: number;
  size: number;
  turns: number;
  depth: number;
  bias: number;
}

interface FieldOptions {
  layer: string;
  seed: number;
  box: Rect;
  /** Coils root in here. */
  inside: (p: Point) => boolean;
  /** Coil tips stay in here. */
  within: (p: Point) => boolean;
  gap: number;
  dim: number;
  echo: { transform: string; clip: string };
  /** 0 = groomed, 1 = every coil for itself. */
  chaos: number;
  placed: Placed[];
  extra?: (batch: CoilBatch) => void;
}

const TUFT_GAP = 60;
const TUFT_LEVELS = 3;
const RINGS = 3;
const TOP_DEPTH = TUFT_LEVELS * RINGS + 1;

/** Fill a region with tufts of coils. */
function coilField(ctx: ArtContext, o: FieldOptions): string {
  const rand = seeded(o.seed);
  const batch = new CoilBatch(ctx, o.layer, TOP_DEPTH + 1, o.dim);
  /** How far a coil can grow from `p` before it leaves the shape. */
  const room = (p: Point, dir: number): number => {
    let d = 8;
    while (d < 60 && o.within({ x: p.x + Math.cos(dir) * d, y: p.y + Math.sin(dir) * d })) d += 6;
    return d;
  };

  const tufts = scatter(rand, o.box, TUFT_GAP, 2600, o.inside).map((p) => ({
    ...p,
    z: Math.floor(rand() * TUFT_LEVELS),
    hand: rand() < 0.5 ? 1 : -1,
    lift: (rand() - 0.5) * 0.12,
  }));
  for (const t of tufts) {
    const c = { x: t.x + 4, y: t.y + 7 };
    const fits = (r: number): boolean =>
      [0, 1, 2, 3, 4, 5, 6, 7].every((k) => o.inside({ x: c.x + Math.cos(k * 0.785) * r, y: c.y + Math.sin(k * 0.785) * r }));
    let r = 52;
    while (r > 14 && !fits(r)) r -= 6;
    batch.puff(1 + t.z * RINGS, c, r);
  }

  o.extra?.(batch);
  for (const r of o.placed) {
    const hand = r.p.x < ctx.geo.cx ? 1 : -1;
    batch.add(r.depth, ringlet(r.p, r.dir, r.size, r.turns, (rand() - 0.5) * 0.6, hand), r.bias);
  }

  for (const p of scatter(rand, o.box, o.gap, 12000, o.inside)) {
    let tuft = tufts[0];
    let near = Infinity;
    for (const t of tufts) {
      const d = Math.hypot(p.x - t.x, p.y - t.y);
      if (d < near) [near, tuft] = [d, t];
    }
    if (!tuft) continue;
    // Coils follow the overall flow away from the face, fanning out a little within each tuft.
    const [dx, dy] = [p.x - tuft.x, p.y - tuft.y];
    const flow = Math.atan2(p.y - (ctx.geo.hairlineY + 60), p.x - ctx.geo.cx);
    const w = clamp(near / 34, 0, 0.9) / (near || 1);
    const fan = Math.atan2(Math.sin(flow) + w * dy, Math.cos(flow) + w * dx) + (rand() - 0.5) * (0.6 + o.chaos * 1.9);
    const dir = room(p, fan) < 20 ? flow : fan;
    const bias = clamp((-dx * 0.5 - dy) / 36, -1, 1) * 0.2 + (near < 20 ? 0.07 : 0) + tuft.lift + (rand() - 0.5) * 0.1;
    const ring = near < 13 ? 2 : near < 26 ? 1 : 0;
    const size = 0.9 + rand() * 0.25;
    const turns = Math.min(clamp(Math.floor(room(p, dir) / 7.2), 2, 7), 5 + Math.floor(rand() * 2.4));
    const roomy = [0, 1, 2, 3].every((k) => o.within({ x: p.x + Math.cos(k * 1.57) * 15, y: p.y + Math.sin(k * 1.57) * 15 }));
    const coil =
      roomy && rand() < (ring === 2 ? 0.5 : 0.1)
        ? spiral(p, 10.2 * size, tuft.hand)
        : ringlet(p, dir, 8.6 * size, turns, (rand() - 0.5) * 0.44, tuft.hand);
    batch.add(1 + tuft.z * RINGS + ring, coil, bias);
  }
  return batch.markup(o.echo);
}

/* ---------------------------------------------------------------- the mess */

const polar = (ctx: ArtContext, deg: number, r: number): Point => ({
  x: ctx.geo.cx + Math.sin(deg * RAD) * r,
  y: HEAD_Y - Math.cos(deg * RAD) * r,
});

/** Clumps that stick out at rude angles: position on the head, reach, coil count, tilt and splay. */
const CLUMPS: readonly { deg: number; from: number; to: number; count: number; lean: number; fan: number }[] = [
  { deg: -37, from: 300, to: 424, count: 5, lean: -14, fan: 26 },
  { deg: -88, from: 236, to: 346, count: 4, lean: 26, fan: 34 },
  { deg: 14, from: 318, to: 404, count: 4, lean: 20, fan: 34 },
  { deg: 55, from: 335, to: 462, count: 5, lean: -10, fan: 22 },
  { deg: 88, from: 325, to: 432, count: 4, lean: 16, fan: 30 },
  { deg: 124, from: 318, to: 442, count: 4, lean: 10, fan: 28 },
  { deg: -120, from: 300, to: 410, count: 4, lean: -14, fan: 34 },
];

function clumps(ctx: ArtContext, batch: CoilBatch, rand: Rand): void {
  for (const c of CLUMPS) {
    for (let i = 0; i < c.count; i++) {
      const u = i / (c.count - 1) - 0.5;
      const root = polar(ctx, c.deg + u * 11, c.from);
      const len = (c.to - c.from) * (1 - Math.abs(u) * 0.55 - rand() * 0.14);
      const size = 8.4 + rand() * 1.4;
      const turns = Math.round(len / (size * 0.86));
      const bend = ((rand() - 0.5) * 34 * RAD) / turns;
      const dir = (c.deg - 90 + c.lean + u * c.fan) * RAD - (bend * turns) / 2;
      batch.add(1 + (i % 2) * 2, ringlet(root, dir, size, turns, bend, 1), 0.1 + rand() * 0.12, 3);
    }
  }
}

/** Long coils that have lost their bounce, as centre lines from root to tip. */
const looseCoils = (ctx: ArtContext): Record<'antenna' | 'flop' | 'tieCoil' | 'kiss', Point[]> & { tie: Point } => {
  const { cx, hairlineY: top, pimples } = ctx.geo;
  const gapX = ((pimples[0]?.x ?? cx) + (pimples[2]?.x ?? cx)) / 2 - cx + 1;
  const at = (...pts: [number, number][]): Point[] => spline(pts.map(([x, y]) => ({ x: cx + x, y })));
  return {
    antenna: at([-40, 170], [-46, 118], [-72, 70], [-116, 46], [-152, 62], [-150, 96]),
    flop: at([-250, 606], [-282, 676], [-266, 752], [-288, 816], [-322, 856]),
    tieCoil: at([296, 610], [330, 690], [306, 768], [326, 850], [322, 884]),
    // One curl on the forehead, dropped into the gap between the two left-hand spots.
    kiss: at([gapX + 4, top - 14], [gapX - 3, top + 10], [gapX + 1, top + 30], [gapX - 4, top + 48]),
    tie: { x: cx + 322, y: 896 },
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

/** Skeins of the knot, back to front: tilt in degrees, first and last strand position (-1..1), tone. */
const SKEINS: readonly (readonly [tilt: number, from: number, to: number, tone: number])[] = [
  [8, -0.92, 0.92, 0],
  [108, -0.9, -0.14, 1],
  [40, 0.2, 0.9, 1],
  [160, -0.88, -0.2, 2],
  [74, -0.34, 0.36, 2],
  [18, 0.36, 0.88, 3],
  [132, 0.1, 0.58, 2],
  [-14, -0.5, -0.32, 3],
];

/** One big tangled knot: skeins of hair wound over each other like yarn, with loops escaping. */
function knot(ctx: ArtContext, layer: string, c: Point, size: number): string {
  const rand = seeded(9);
  const ramp = tones(ctx);
  const line = outlineOf(ctx);
  const strand = (name: string, d: string, tone: Tone | undefined, w: number): string => {
    const id = sid(ctx, layer, name);
    const pass = (stroke: string | undefined, width: number, more = ''): string =>
      `<use href="#${id}" stroke="${stroke}" stroke-width="${n(width)}"${more}/>`;
    return (
      `<defs><path id="${id}" d="${d}"/></defs>` +
      pass(line, w + 3.6) +
      pass(tone?.body, w) +
      pass(tone?.lit, w * 0.5, ` stroke-dasharray="64 900" stroke-dashoffset="-${n(size * 0.42)}" transform="translate(-.8 -1.2)"`) +
      pass(tone?.glint, w * 0.22, ` stroke-opacity=".85" stroke-dasharray="24 900" stroke-dashoffset="-${n(size * 0.66)}" transform="translate(-1.4 -2)"`)
    );
  };

  // Loops that worked themselves free, tucked in behind the ball.
  const escaped = [-2.45, -1.2, -0.2, 0.9, 2.3]
    .map((a, i) => {
      const [rx, ry, reach] = [size * 0.44, size * (0.2 + rand() * 0.08), size * (0.84 + (i % 2) * 0.16)];
      const turn = a + (rand() - 0.5) * 0.9;
      return smoothPath(
        Array.from({ length: 15 }, (_, k) => {
          const t = -2.7 + (5.4 * k) / 14;
          const [x, y] = [Math.cos(t) * rx, Math.sin(t) * ry];
          return {
            x: c.x + Math.cos(a) * reach + x * Math.cos(turn) - y * Math.sin(turn),
            y: c.y + Math.sin(a) * reach + x * Math.sin(turn) + y * Math.cos(turn),
          };
        }),
      );
    })
    .join('');
  let out = strand('knot-out', escaped, ramp[1], 5.4);
  out += `<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(size * 0.95)}" fill="${line}"/>`;

  // Each skein is a few strands running pole to pole around the ball.
  SKEINS.forEach(([tilt, from, to, tone], s) => {
    const a = tilt * RAD;
    const count = Math.round((to - from) / 0.165);
    let d = '';
    for (let i = 0; i <= count; i++) {
      const k = from + ((to - from) * i) / count + (rand() - 0.5) * 0.06;
      const half = size * Math.sqrt(1 - Math.min(0.96, k * k)) * (0.93 + rand() * 0.1);
      const pts = Array.from({ length: 6 }, (_, j) => {
        const t = -1.45 + (2.9 * j) / 5;
        const x = Math.sin(t) * half;
        const y = size * (k * (0.68 + 0.32 * Math.cos(t)) + 0.035 * Math.sin(t * 2.2 + s + i * 0.5));
        return { x: c.x + x * Math.cos(a) - y * Math.sin(a), y: c.y + x * Math.sin(a) + y * Math.cos(a) };
      });
      // Start every strand from its upper end so the lit dash lands on the lit side.
      d += smoothPath(Math.cos(a) * LIGHT.x + Math.sin(a) * LIGHT.y > 0 ? pts.reverse() : pts);
    }
    out += strand(`knot${s}`, d, ramp[tone], 6.2);
  });
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${out}</g>`;
}

/** One sad little scrunchie, barely hanging on to the end of a stretched-out coil. */
function hairTie(ctx: ArtContext, layer: string, c: Point): string {
  const { trim, base } = ctx.robe;
  const deep = darken(trim, 0.42);
  const ring = (r: number, wobble: number, count: number): string => {
    const pts = Array.from({ length: count * 4 + 1 }, (_, i) => {
      const a = (i / (count * 4)) * Math.PI * 2;
      const k = r + Math.cos(a * count) * wobble;
      return { x: c.x + Math.cos(a) * k * 0.88 + Math.sin(a) * 2, y: c.y + Math.sin(a) * k };
    });
    return `${smoothPath(pts)}Z`;
  };
  const folds = Array.from({ length: 11 }, (_, i) => {
    const a = ((i + 0.5) / 11) * Math.PI * 2;
    const at = (r: number, t: number): string => `${n(c.x + Math.cos(t) * r * 0.88 + Math.sin(t) * 2)} ${n(c.y + Math.sin(t) * r)}`;
    return `M${at(17, a)}Q${at(24, a + 0.12)} ${at(30, a - 0.02)}`;
  }).join('');
  const fill = sid(ctx, layer, 'tie');
  return (
    `<defs>${linear(fill, [{ o: 0, c: mix(trim, base, 0.35) }, { o: 0.45, c: trim }, { o: 1, c: darken(trim, 0.2) }])}</defs>` +
    `<path fill-rule="evenodd" d="${ring(34, 3.2, 11)}${ring(14, 1.6, 9)}" fill="${url(fill)}"/>` +
    `<path d="${folds}" fill="none" stroke="${deep}" stroke-opacity=".6" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M${n(c.x - 21)} ${n(c.y - 12)}Q${n(c.x - 16)} ${n(c.y - 22)} ${n(c.x - 7)} ${n(c.y - 25)}" fill="none" stroke="${mix(base, '#ffffff', 0.5)}" stroke-opacity=".85" stroke-width="3.6" stroke-linecap="round"/>`
  );
}

/** Single frizzy hairs escaping the outline. */
function frizz(ctx: ArtContext, outline: readonly Point[], rand: Rand): string {
  const d = along(outline, 26)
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
  return `<path d="${d}" fill="none" stroke="${mix(ctx.hair.line, ctx.hair.base, 0.6)}" stroke-width="1.6" stroke-linecap="round" stroke-opacity=".8"/>`;
}

/* ------------------------------------------------------------------ layers */

const layerId = (part: 'Back' | 'Front', state: HairState): string => `hair${part}${state === 'wild' ? 'Wild' : 'Styled'}`;

/** Styled hair is symmetrical enough to mirror its echo; wild hair just nudges it. */
const echoOf = ({ geo }: ArtContext, state: HairState): string =>
  state === 'styled' ? `translate(${n(geo.cx * 2)} 0) scale(-1 1)` : 'translate(9 -12)';

/** The front stops just past the ears; the back starts well under it and carries on behind the jaw. */
const SIDE_END = 650;
const BACK_TOP = 380;

const closed = (poly: readonly Point[]): Point[] => [...poly, ...poly.slice(0, 1)];

/** Coils along the outer edge, tips level so the silhouette stays crisp (or not, when wild). */
function rim(ctx: ArtContext, outline: readonly Point[], chaos: number, seed: number): Placed[] {
  const rand = seeded(seed);
  return along(closed(inset(ctx, outline, 27)), 15).map(({ p, dir }) => ({
    p,
    dir: dir + (rand() - 0.5) * (0.8 + chaos * 1.2),
    size: 7.8 + rand() * 1.8,
    turns: 4 + (rand() < chaos * 0.4 ? 2 : 0),
    depth: 0,
    bias: -0.05,
  }));
}

function back(ctx: ArtContext, state: HairState): string {
  const layer = layerId('Back', state);
  const { hair, geo } = ctx;
  const outline = silhouette(ctx, state);
  const core = inset(ctx, outline, 26);
  const limit = inset(ctx, outline, 4);
  const fill = sid(ctx, layer, 'mass');
  const mass = polyPath(core.filter((p) => p.y > BACK_TOP + 14));
  const chaos = state === 'wild' ? 1 : 0;
  const showing = (p: Point): boolean => Math.abs(p.x - geo.cx) > Math.max(72, geo.faceHalfWidthAt(Math.min(p.y, 770)) - 24);
  const field = coilField(ctx, {
    layer,
    seed: 11,
    box: { ...polyBounds(core), y: 590, h: 260 },
    inside: (p) => pointInPoly(core, p.x, p.y) && showing(p),
    within: (p) => pointInPoly(limit, p.x, p.y),
    gap: 20,
    dim: 0.1,
    echo: { transform: echoOf(ctx, state), clip: sid(ctx, layer, 'shape') },
    chaos,
    placed: rim(ctx, outline, chaos, 3).filter(({ p }) => p.y > 560 && showing({ x: p.x - Math.sign(p.x - geo.cx) * (state === 'wild' ? 36 : 0), y: p.y })),
  });
  return (
    `<defs>${linear(fill, [{ o: 0, c: hair.shade }, { o: 1, c: hair.line }])}<path id="${sid(ctx, layer, 'shape')}" d="${mass}"/></defs>` +
    `<use href="#${sid(ctx, layer, 'shape')}" fill="${url(fill)}"/>${field}`
  );
}

/** Soft shadow the hair drops on the forehead, and fine baby hairs swept towards the temples. */
function hairlineEdge(ctx: ArtContext, layer: string, win: readonly Point[], chaos: number): string {
  const { geo, hair, skin } = ctx;
  const rand = seeded(23);
  const wisps = along(win, 6)
    .filter(({ p }) => p.y < geo.hairlineY + 175)
    .map(({ p, dir }) => {
      const s = p.x < geo.cx ? -1 : 1;
      const [ux, uy] = [Math.cos(dir), Math.sin(dir)];
      const [tx, ty] = [-uy * s, ux * s];
      const len = 13 + rand() * 9;
      const drop = 5 + rand() * (4 - chaos * 2);
      return `M${r1(p.x + ux * 4)} ${r1(p.y + uy * 4)}q${r1(-ux * drop * 1.5)} ${r1(-uy * drop * 1.5)} ${r1(tx * len - ux * drop)} ${r1(ty * len - uy * drop)}`;
    })
    .join('');
  const line = sid(ctx, layer, 'hairline');
  const shadow = [44, 38, 32, 27, 22, 17, 12].map((w) => `<use href="#${line}" stroke-width="${w}"/>`).join('');
  return (
    `<defs><path id="${line}" d="${openPath(win.filter((p) => p.y < SIDE_END - 60))}"/></defs>` +
    `<g fill="none" stroke="${skin.deep}" stroke-opacity=".07" stroke-linejoin="round">${shadow}</g>` +
    `<path d="${wisps}" fill="none" stroke="${hair.line}" stroke-opacity=".5" stroke-width="1.5" stroke-linecap="round"/>`
  );
}

function front(ctx: ArtContext, state: HairState): string {
  const layer = layerId('Front', state);
  const { hair, geo } = ctx;
  const outline = silhouette(ctx, state);
  const core = inset(ctx, outline, 26);
  const limit = inset(ctx, outline, 4);
  const win = faceWindow(ctx, state);
  const opening = [...win, { x: geo.cx, y: STAGE.h }];
  const wild = state === 'wild';
  const chaos = wild ? 1 : 0;
  const rand = seeded(31);

  // The mass behind the coils: the outline's upper part closed along the face opening.
  const crown = [...core.slice(core.length / 2), ...core.slice(0, core.length / 2)].filter((p) => p.y < SIDE_END - 30);
  const mass = polyPath([...crown, ...win.filter((p) => p.y < SIDE_END - 20).reverse()]);

  // Small coils along the hairline, swept back towards the temples (or any which way, when wild).
  const hairline = along(win, 10)
    .filter(({ p }) => p.y < SIDE_END - 24)
    .map(({ p, dir }): Placed => {
      const side = clamp((p.x - geo.cx) / 60, -1, 1);
      const [lean, loose] = p.y < geo.hairlineY + 110 ? [0.5 * side, wild ? 1.8 : 1] : [0.25 * side, 0.8];
      return {
        p: { x: p.x + Math.cos(dir) * rand() * 7, y: p.y + Math.sin(dir) * rand() * 7 },
        dir: dir + lean + (rand() - 0.5) * loose,
        size: 4.8 + rand() * 2.6,
        turns: 3 + Math.floor(rand() * 3),
        // Spread through the depths, so fuller coils from the crown overlap them here and there.
        depth: 2 + Math.floor(rand() * 5),
        bias: -0.1 + rand() * 0.24,
      };
    });
  const field = coilField(ctx, {
    layer,
    seed: 7,
    box: polyBounds(core),
    inside: (p) => p.y < SIDE_END - 24 && pointInPoly(core, p.x, p.y) && [[-7, 0], [7, 0], [0, 9]].every(([dx = 0, dy = 0]) => !pointInPoly(opening, p.x + dx, p.y + dy)),
    within: (p) => pointInPoly(limit, p.x, p.y) && !pointInPoly(opening, p.x, p.y),
    gap: wild ? 23.5 : 20,
    dim: 0,
    echo: { transform: echoOf(ctx, state), clip: sid(ctx, layer, 'shape') },
    chaos,
    placed: [...rim(ctx, outline, chaos, 3).filter(({ p }) => p.y < SIDE_END - 30), ...hairline],
    extra: wild ? (batch) => clumps(ctx, batch, seeded(17)) : undefined,
  });

  const [fill, glow, dusk] = ['mass', 'glow', 'dusk'].map((k) => sid(ctx, layer, k)) as [string, string, string];
  const sheen = warmed(sheenOf(ctx), ctx.skin.highlight, 0.25);
  const light =
    linear(fill, [{ o: 0, c: mix(hair.shade, hair.base, 0.3) }, { o: 1, c: hair.line }]) +
    radial(glow, [{ o: 0, c: sheen, a: 0.15 }, { o: 0.5, c: sheen, a: 0.07 }, { o: 1, c: sheen, a: 0 }], geo.cx - 90, 180, 200, undefined, undefined, true) +
    radial(dusk, [{ o: 0.55, c: hair.line, a: 0 }, { o: 1, c: hair.line, a: wild ? 0.36 : 0.5 }], geo.cx - 40, 270, 440, undefined, undefined, true);
  const shape = `<use href="#${sid(ctx, layer, 'shape')}"`;
  const body =
    `<defs>${light}<path id="${sid(ctx, layer, 'shape')}" d="${mass}"/></defs>${hairlineEdge(ctx, layer, win, chaos)}${wild ? frizz(ctx, outline, seeded(41)) : ''}` +
    `${shape} fill="${url(fill)}"/>${field}${shape} fill="${url(dusk)}"/>${shape} fill="${url(glow)}"/>`;
  return wild ? body + mess(ctx, layer) : body;
}

/** The comic extras: loose springs, the knot, and the hair tie that has given up. */
function mess(ctx: ArtContext, layer: string): string {
  const { antenna, flop, tieCoil, kiss, tie } = looseCoils(ctx);
  const loose = new CoilBatch(ctx, `${layer}-loose`, 2, -0.12);
  loose.add(1, spring(antenna, 11, 18, 1), 0.05, 0);
  loose.add(1, spring(kiss, 6.6, 11.5, 1), 0.1, 0);
  loose.add(1, spring(flop, 11.5, 19, 1), 0.22, 0);
  loose.add(1, spring(tieCoil, 11, 21, -1), 0.24, 0);
  return knot(ctx, layer, polar(ctx, 38, 296), 62) + hairTie(ctx, layer, tie) + loose.markup();
}

/** Tight box around points, padded and kept on the stage. */
function boxOf(pts: readonly Point[], pad: number): Rect {
  const b = padRect(polyBounds(pts), pad);
  const [x, y] = [Math.max(0, Math.floor(b.x)), Math.max(0, Math.floor(b.y))];
  return { x, y, w: Math.min(STAGE.w, Math.ceil(b.x + b.w)) - x, h: Math.min(STAGE.h, Math.ceil(b.y + b.h)) - y };
}

const backBounds = (ctx: ArtContext): Rect =>
  boxOf([...silhouette(ctx, 'styled'), ...silhouette(ctx, 'wild')].filter((p) => p.y > BACK_TOP), 14);

function frontBounds(ctx: ArtContext): Rect {
  const { antenna, flop, tieCoil, tie } = looseCoils(ctx);
  const tips = CLUMPS.flatMap((c) => [-0.5, 0, 0.5].map((u) => {
    const root = polar(ctx, c.deg + u * 11, c.from);
    const a = (c.deg + c.lean + u * c.fan) * RAD;
    return { x: root.x + Math.sin(a) * (c.to - c.from), y: root.y - Math.cos(a) * (c.to - c.from) };
  }));
  const edge = [...silhouette(ctx, 'styled'), ...silhouette(ctx, 'wild')].filter((p) => p.y < SIDE_END);
  return boxOf([...edge, ...tips, ...antenna, ...flop, ...tieCoil, { x: tie.x, y: tie.y + 24 }], 16);
}

export const coilyHair: HairModule = {
  backBounds,
  frontBounds,
  back,
  front,
};
