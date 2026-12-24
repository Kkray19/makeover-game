/**
 * Curly hair: wild (messy) and styled (finished) looks.
 *
 * Every curl is a corkscrew built along a spine: a soft shadow, then one ribbon turn after another.
 * The turns are a few shared templates (one per value) placed with `<use>` and an affine matrix, so
 * each turn has real shading, strand lines and shine for a few bytes of markup. A light map picks
 * the value of each turn from where it sits on the head, so all the curls read as one hairstyle.
 *
 * @author Krish Kowli
 */
import { darken, mix } from '../../color';
import { linear, sid, url } from '../../svg';
import type { ArtContext, HairModule, HairPalette, HairState, Point } from '../../types';

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** Small seeded random stream: the same hair on every build. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t: number): number => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

// ---------------------------------------------------------------------------------------------
// Values and ribbon templates
// ---------------------------------------------------------------------------------------------

interface Tone {
  edge: string;
  mid: string;
  lit: string;
  glint: string;
  line: string;
}

/** The gap colour deep inside the hair. */
const deepOf = (h: HairPalette): string => darken(h.line, 0.1);

/** Six values from the deepest underlayer to the shine band. */
function toneRamp(h: HairPalette): Tone[] {
  const deep = deepOf(h);
  return [
    { edge: deep, mid: mix(deep, h.shade, 0.6), lit: mix(h.shade, h.base, 0.15), glint: mix(h.shade, h.base, 0.6), line: deep },
    { edge: mix(deep, h.shade, 0.4), mid: mix(h.shade, h.base, 0.25), lit: mix(h.shade, h.base, 0.85), glint: mix(h.base, h.light, 0.4), line: deep },
    { edge: mix(deep, h.shade, 0.75), mid: mix(h.shade, h.base, 0.7), lit: mix(h.base, h.light, 0.4), glint: h.light, line: h.line },
    { edge: h.shade, mid: mix(h.base, h.light, 0.1), lit: mix(h.base, h.light, 0.9), glint: mix(h.light, h.shine, 0.45), line: h.line },
    { edge: mix(h.shade, h.base, 0.4), mid: mix(h.base, h.light, 0.5), lit: mix(h.light, h.shine, 0.3), glint: mix(h.light, h.shine, 0.8), line: h.line },
    { edge: mix(h.shade, h.base, 0.8), mid: h.light, lit: mix(h.light, h.shine, 0.65), glint: h.shine, line: h.shade },
  ];
}

type Xy = readonly [number, number];

/** Compact number: two decimals in template space, one in stage space. */
const num = (v: number): string => String(Math.abs(v) > 20 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100).replace(/^(-?)0\./, '$1.');

/** Smooth path through points. Each joint mirrors the last handle, so `S` carries most of it. */
function flow(pts: readonly Xy[], start = 'M', closed = false): string {
  const k = pts.length;
  const at = (i: number): Xy => pts[closed ? (i + k) % k : Math.max(0, Math.min(k - 1, i))] as Xy;
  let d = `${start}${num(at(0)[0])} ${num(at(0)[1])}`;
  for (let i = 0; i < (closed ? k : k - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const first = i ? 'S' : `C${num(b[0] + (c[0] - a[0]) / 6)} ${num(b[1] + (c[1] - a[1]) / 6)} `;
    d += `${first}${num(c[0] - (e[0] - b[0]) / 6)} ${num(c[1] - (e[1] - b[1]) / 6)} ${num(c[0])} ${num(c[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/**
 * A strand wound round a cylinder, seen slightly from above: points along it from angle `from` to
 * `to` (0 = facing us, 90 = right edge), shifted by `off` (-1 upper edge, 1 lower edge).
 * Unit space: x in radii, y in turns.
 */
function wind(from: number, to: number, off: number, width: number, steps: number): Xy[] {
  return Array.from({ length: steps + 1 }, (_, i): Xy => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    const c = Math.cos(a);
    return [Math.sin(a), a / (2 * Math.PI) + 0.12 * c + (off * width * (0.56 + 0.44 * Math.abs(c))) / 2];
  });
}

/** Closed strip between two offsets of the same winding. */
const strip = (from: number, to: number, o1: number, o2: number, width: number, steps: number): string =>
  `${flow(wind(from, to, o1, width, steps))}${flow(wind(to, from, o2, width, steps), 'L')}Z`;

/** Tapered highlight between two angles. */
function lens(from: number, to: number, off: number, fat: number, width: number): string {
  const top = wind(from, to, off, width, 4);
  const low = wind(from, to, off + fat, width, 4);
  const back = [3, 2, 1].map((i): Xy => {
    const [t, l] = [top[i] as Xy, low[i] as Xy];
    const k = i === 2 ? 1 : 0.72;
    return [t[0] + (l[0] - t[0]) * k, t[1] + (l[1] - t[1]) * k];
  });
  return `${flow(top)}${flow([top[4] as Xy, ...back, top[0] as Xy], 'L')}Z`;
}

/** Shared outlines of one turn winding down to the right (mirrored for the other hand). */
const turnParts = (width: number): Record<string, string> => ({
  body: flow([...wind(-64, 64, -1, width, 4), [1.03, 0.27], ...wind(66, -62, 1, width, 4), [-1.03, -0.25]], 'M', true),
  under: strip(-62, 66, 0.4, 0.98, width, 4),
  over: strip(-66, 58, -0.98, -0.66, width, 4),
  lines: [-0.6, -0.3, 0.16, 0.5].map((o, i) => flow(wind(-72 + i * 5, 56 + i * 6, o, width, 3))).join(''),
  fine: [-0.78, -0.44, -0.1, 0.32, 0.66].map((o, i) => flow(wind(-66 + i * 4, 30 + ((i * 17) % 40), o, width, 3))).join(''),
  glint: lens(-60, 14, -0.5, 0.17, width) + lens(-44, 34, -0.2, 0.14, width) + lens(-64, -8, 0, 0.1, width),
  behind: flow([...wind(-246, -114, -1, width, 4), [-1.01, -0.25], ...wind(-114, -246, 1, width, 4), [1.01, -0.75]], 'M', true),
  behindLine: [-0.4, 0.3].map((o) => flow(wind(-240, -120, o, width, 3))).join(''),
});

/** One turn per tone in unit space: x across the curl, y along it, lit from local left. */
function bandDefs(ctx: ArtContext, layer: string): string {
  const parts = turnParts(0.7);
  const id = (k: string): string => sid(ctx, layer, k);
  const shared = Object.entries(parts).map(([k, d]) => `<path id="${id(k)}" d="${d}"/>`).join('');
  const tones = toneRamp(ctx.hair).map((t, i) => {
    const turn = (hand: 1 | -1): string => {
      const flip = hand === 1 ? '' : ' transform="scale(-1 1)"';
      const g = url(id(`g${hand === 1 ? 'a' : 'b'}${i}`));
      const u = (k: string, attrs: string): string => `<use href="#${id(k)}"${flip} ${attrs}/>`;
      const stroke = (c: string, w: number, o: number): string => `fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}"`;
      return (
        `<g id="${id(`${hand === 1 ? 'af' : 'bf'}${i}`)}">` +
        u('body', `fill="${g}"`) +
        u('under', `fill="${t.edge}" fill-opacity=".5"`) +
        u('over', `fill="${t.edge}" fill-opacity=".45"`) +
        u('lines', stroke(t.line, 0.026, 0.45)) +
        u('fine', stroke(t.glint, 0.016, 0.4)) +
        u('glint', `fill="${t.glint}" fill-opacity=".85"`) +
        `</g><g id="${id(`${hand === 1 ? 'a' : 'b'}${i}`)}">` +
        u('behind', `fill="${t.edge}"`) +
        u('behindLine', stroke(t.mid, 0.05, 0.6)) +
        `<use href="#${id(`${hand === 1 ? 'af' : 'bf'}${i}`)}"/></g>`
      );
    };
    const stops = [{ o: 0, c: t.edge }, { o: 0.12, c: t.mid }, { o: 0.32, c: t.lit }, { o: 0.62, c: t.mid }, { o: 1, c: t.edge }];
    return linear(id(`ga${i}`), stops, 0, 0, 1, 0) + linear(id(`gb${i}`), stops, 1, 0, 0, 0) + turn(1) + turn(-1);
  });
  return shared + tones.join('');
}

// ---------------------------------------------------------------------------------------------
// Curls
// ---------------------------------------------------------------------------------------------

interface Curl {
  /** Spine points root to tip: [x offset from the face centre, stage y]. */
  pts: ReadonlyArray<readonly [number, number]>;
  r: number;
  /** Base value 0..5 before the light map. */
  tone: number;
  hand?: 1 | -1;
  /** Turn length as a multiple of the radius. */
  pitch?: number;
  /** Extra turn length at the root, where hair is still a wave. */
  loose?: number;
  /** Length of the smooth, wavy root section before the ringlet starts. */
  wave?: number;
  /** How far the wavy root swings, as a multiple of the radius. */
  sway?: number;
  root?: number;
  tip?: number;
  /** 0 = tidy, 1 = every turn a bit off in size, place and value. */
  mess?: number;
  /** Opacity of the soft shadow under this curl. */
  shadow?: number;
}

interface Track {
  len: number;
  at: (s: number) => { p: Point; t: Point };
}

/** Smooth curve through points, addressable by arc length. */
function track(pts: readonly Point[]): Track {
  const line: Point[] = [];
  const ctl = (i: number): Point => pts[Math.max(0, Math.min(pts.length - 1, i))] as Point;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [ctl(i - 1), ctl(i), ctl(i + 1), ctl(i + 2)];
    for (let k = 0; k < 16; k++) {
      const t = k / 16;
      const f = (p0: number, p1: number, p2: number, p3: number): number =>
        0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
      line.push({ x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) });
    }
  }
  line.push(ctl(pts.length - 1));
  const cum = [0];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1] as Point, line[i] as Point];
    cum.push((cum[i - 1] as number) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return {
    len: cum[cum.length - 1] as number,
    at: (s) => {
      let i = 1;
      while (i < cum.length - 1 && (cum[i] as number) < s) i++;
      const [a, b] = [line[i - 1] as Point, line[i] as Point];
      const seg = (cum[i] as number) - (cum[i - 1] as number) || 1;
      const u = (s - (cum[i - 1] as number)) / seg;
      return { p: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }, t: { x: (b.x - a.x) / seg, y: (b.y - a.y) / seg } };
    },
  };
}

/** Closed smooth path through points (quadratics through the midpoints). */
function blob(pts: readonly Point[]): string {
  const mid = (a: Point, b: Point): string => `${r1((a.x + b.x) / 2)} ${r1((a.y + b.y) / 2)}`;
  const at = (i: number): Point => pts[i % pts.length] as Point;
  return `M${mid(at(0), at(1))}${pts.map((_, i) => `Q${r1(at(i + 1).x)} ${r1(at(i + 1).y)} ${mid(at(i + 1), at(i + 2))}`).join('')}Z`;
}

/** Direction towards the light. */
const LIGHT: Point = { x: -0.45, y: -0.89 };

type LightMap = (x: number, y: number) => number;

class Painter {
  readonly rand: () => number;
  private readonly chin: number;
  private locks = 0;
  constructor(
    private readonly ctx: ArtContext,
    private readonly layer: string,
    private readonly light: LightMap,
    seed: number,
  ) {
    this.rand = rng(seed);
    this.chin = Math.max(...ctx.geo.face.poly.map((q) => q.y));
  }

  /**
   * Curl coordinates to stage. The hair is drawn for a reference face (half width 228 at the brows,
   * hairline at 330, chin at 784) and follows the real one, so every girl's curls sit on her own face.
   */
  pt(x: number, y: number): Point {
    const { cx, hairlineY, faceHalfWidthAt } = this.ctx.geo;
    const [kx, ky] = [faceHalfWidthAt(452) / 228, (this.chin - hairlineY) / (784 - 330)];
    return { x: cx + Math.max(-400, Math.min(400, x * kx)), y: hairlineY + (y - 330) * ky };
  }

  shape(pts: ReadonlyArray<readonly [number, number]>): string {
    return blob(pts.map(([x, y]) => this.pt(x, y)));
  }

  /** Warm soft shadow the hair drops on the skin along the hairline. */
  castShadow(pts: ReadonlyArray<readonly [number, number]>): string {
    const d = flow(pts.map(([x, y]): Xy => { const q = this.pt(x, y); return [q.x, q.y]; }));
    const id = sid(this.ctx, this.layer, 'cast');
    const passes = [48, 42, 36, 30, 24, 18, 12].map((w) => `<use href="#${id}" stroke-width="${w}"/>`).join('');
    return `<defs><path id="${id}" d="${d}" stroke-linecap="round"/></defs><g fill="none" stroke="${this.ctx.skin.deep}" stroke-opacity=".065">${passes}</g>`;
  }

  curl(c: Curl): string {
    const path = track(c.pts.map(([x, y]) => this.pt(x, y)));
    const { len } = path;
    const root = c.root ?? 0.55;
    const tip = c.tip ?? 0.36;
    const wob = this.rand() * 6;
    const radius = (s: number): number =>
      c.r * (root + (1 - root) * smooth(s / Math.min(len * 0.4, 200))) * (tip + (1 - tip) * smooth((len - s) / Math.min(len * 0.45, 200))) * (1 + 0.07 * Math.sin(s / 47 + wob));
    const hand = c.hand ?? 1;
    const turns: string[] = [];
    for (let s = c.wave ?? 0; s < len; ) {
      const mess = c.mess ?? 0;
      // A curl grows out of its wavy root: the first turns are tighter.
      const grow = c.wave ? 0.6 + 0.4 * smooth((s - c.wave) / (c.r * 3.4)) : 1;
      const R = radius(s) * grow * (1 + mess * 0.4 * (this.rand() - 0.5));
      const loose = 1 + (c.loose ?? 0.9) * (1 - smooth((s - (c.wave ?? 0)) / 170));
      const h = R * (c.pitch ?? 1.7) * loose * (1 - 0.16 * smooth((s - len + 170) / 170)) * (0.92 + this.rand() * 0.18 + mess * 0.5 * (this.rand() - 0.4));
      const { p } = path.at(Math.min(len, s + h * 0.2));
      const [q0, q1] = [path.at(Math.max(0, s - h * 0.5)).p, path.at(Math.min(len, s + h * 0.9)).p];
      const ql = Math.hypot(q1.x - q0.x, q1.y - q0.y) || 1;
      const t = { x: (q1.x - q0.x) / ql, y: (q1.y - q0.y) / ql };
      const [nx, ny] = [t.y, -t.x];
      const sx = nx * LIGHT.x + ny * LIGHT.y > 0 ? -1 : 1;
      const tone = Math.max(0, Math.min(5, Math.round(c.tone + this.light(p.x - this.ctx.geo.cx, p.y) + (this.rand() - 0.5) * (0.7 + mess))));
      const m = [R * sx * nx, R * sx * ny, h * t.x, h * t.y, p.x + mess * 10 * (this.rand() - 0.5), p.y + mess * 10 * (this.rand() - 0.5)].map(r1).join(' ');
      turns.push(`<use href="#${sid(this.ctx, this.layer, `${hand * sx > 0 ? 'a' : 'b'}${turns.length ? '' : 'f'}${tone}`)}" transform="matrix(${m})"/>`);
      s += h;
    }
    return (c.shadow ? this.shadow(path, radius, c.shadow, (c.wave ?? 0) * 1.5) : '') + turns.reverse().join('') + (c.wave ? this.lock(c, path, radius, c.wave) : '');
  }

  /** Fine loose hairs: each starts at a point, heads off at an angle (degrees, 0 = up) and coils up towards its tip. */
  strands(list: ReadonlyArray<readonly [x: number, y: number, angle: number, length: number]>, color: string, width: number, opacity: number): string {
    const d = list
      .map(([x, y, angle, length]) => {
        const steps = Math.max(6, Math.round(length / 7));
        const step = length / steps;
        const bend = (this.rand() - 0.5) * 1.4;
        const turn = 0.75 + this.rand() * 0.5;
        const phase = this.rand() * 6;
        const curl = 0.7 + this.rand() * 0.9;
        let q = this.pt(x, y);
        let out = `M${r1(q.x)} ${r1(q.y)}`;
        for (let i = 0; i < steps && q.x > 16 && q.x < 884 && q.y > 14; i++) {
          const u = i / steps;
          const heading = (a: number): number => (angle * Math.PI) / 180 + bend * u + Math.sin(a * turn + phase) * curl * (0.35 + u);
          const [h0, h1] = [heading(i), heading(i + 0.5)];
          const m = { x: q.x + (Math.sin(h0) * step) / 2, y: q.y - (Math.cos(h0) * step) / 2 };
          q = { x: m.x + (Math.sin(h1) * step) / 2, y: m.y - (Math.cos(h1) * step) / 2 };
          out += `${i ? 'T' : `Q${r1(m.x)} ${r1(m.y)} `}${r1(q.x)} ${r1(q.y)}`;
        }
        return out;
      })
      .join('');
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round"/>`;
  }

  /** The root of a curl: a smooth, wavy clump combed away from the part. */
  private lock(c: Curl, path: Track, radius: (s: number) => number, wave: number): string {
    const end = Math.min(path.len, wave + c.r * 1.5);
    const wob = this.rand() * 6;
    return this.clump(
      (u) => path.at(u * end),
      (u) => radius(u * end) * (0.92 + 0.12 * Math.sin((u * end) / 21 + wob)) * (1 - 0.92 * smooth((u - 0.62) / 0.38)),
      (u) => Math.sin((u * end) / 17 + wob) * c.r * (c.sway ?? 0.24) * smooth(u * 1.5),
      c.tone,
      c.tone + 1.5,
    );
  }

  /** A flat, shiny clump of hair along a line, shaded across and with one shine band in the middle. */
  clump(line: (u: number) => { p: Point; t: Point }, half: (u: number) => number, sway: (u: number) => number, dark: number, light: number): string {
    const tones = toneRamp(this.ctx.hair);
    const tone = (v: number): Tone => tones[Math.max(0, Math.min(5, Math.round(v)))] as Tone;
    const [base, hot] = [tone(dark), tone(light)];
    // Which side faces the light, judged once so the shading never flips along the clump.
    const { t: mid } = line(0.5);
    const side = mid.y * LIGHT.x - mid.x * LIGHT.y > 0 ? 1 : -1;
    const at = (u: number, off: number): Xy => {
      const { p, t } = line(u);
      const d = side * off * half(u) * -1 + sway(u);
      return [p.x + t.y * d, p.y - t.x * d];
    };
    const run = (from: number, to: number, off: (u: number) => number, k: number): Xy[] =>
      Array.from({ length: k + 1 }, (_, i): Xy => at(from + ((to - from) * i) / k, off(i / k)));
    const sliver = (from: number, to: number, o1: number, o2: number): string => {
      const bow = (o: number) => (u: number): number => (o1 + o2) / 2 + (o - (o1 + o2) / 2) * Math.sin(Math.PI * u);
      return `${flow(run(from, to, bow(o1), 6))}${flow(run(to, from, bow(o2), 6), 'L')}Z`;
    };
    const id = sid(this.ctx, this.layer, `k${this.locks++}`);
    const [g0, g1] = [at(0, 0), at(1, 0)];
    const body = `${flow(run(0, 1, () => -1, 6))}${flow(run(1, 0, () => 1, 6), 'L')}Z`;
    const lines = [-0.7, -0.42, -0.16, 0.12, 0.4, 0.7].map((o, i) => flow(run(0.02 + 0.03 * (i % 3), 0.86 + 0.03 * (i % 4), () => o, 5))).join('');
    const fine = [-0.84, -0.56, -0.28, 0, 0.26].map((o, i) => flow(run(0.24 - 0.03 * (i % 3), 0.72 + 0.04 * (i % 2), () => o, 4))).join('');
    const stops = [{ o: 0, c: base.edge }, { o: 0.18, c: base.mid }, { o: 0.5, c: hot.lit }, { o: 0.82, c: base.mid }, { o: 1, c: base.mid }];
    return (
      linear(id, stops, g0[0], g0[1], g1[0], g1[1], true) +
      `<path d="${body}" fill="${url(id)}"/>` +
      `<path d="${sliver(0, 1, 0.3, 1.02)}" fill="${base.edge}" fill-opacity=".55"/>` +
      `<path d="${lines}" fill="none" stroke="${base.line}" stroke-width="1.3" stroke-opacity=".5"/>` +
      `<path d="${fine}" fill="none" stroke="${hot.glint}" stroke-width=".9" stroke-opacity=".5"/>` +
      `<path d="${sliver(0.3, 0.69, -0.66, -0.46)}${sliver(0.35, 0.74, -0.34, -0.2)}${sliver(0.28, 0.58, -0.06, 0.04)}" fill="${hot.glint}" fill-opacity=".8"/>`
    );
  }

  /** A clump through given points with pointed ends, for tangles. */
  wisp(pts: readonly Point[], width: number, dark: number, light: number): string {
    const path = track(pts);
    return this.clump((u) => path.at(u * path.len), (u) => (width / 2) * (0.16 + 0.84 * Math.sin(Math.PI * u) ** 0.6), () => 0, dark, light);
  }

  /** Soft tapered shadow that separates a curl from the ones behind it. */
  private shadow(path: Track, radius: (s: number) => number, opacity: number, start: number): string {
    const end = path.len * 0.86;
    const steps = Math.max(3, Math.round((end - start) / 90));
    const ring = (grow: number): string => {
      const L: Point[] = [];
      const R: Point[] = [];
      for (let i = 0; i <= steps; i++) {
        const s = start + ((end - start) * i) / steps;
        const { p, t } = path.at(s);
        // Fades out where the curl runs across the forehead, so it never greys the skin.
        const down = Math.abs(t.y);
        const w = radius(s) * (0.8 + (grow - 0.8) * down) * (i === steps || i === 0 ? 0.7 : 1);
        const inner = radius(s) * 0.8;
        // Only on the side away from the face: the curls behind this one all sit further out.
        const out = p.x < this.ctx.geo.cx ? -1 : 1;
        const [a, b] = t.y * out > 0 ? [w, inner] : [inner, w];
        L.push({ x: p.x + t.y * a, y: p.y - t.x * a + 5 * down });
        R.unshift({ x: p.x - t.y * b, y: p.y + t.x * b + 5 * down });
      }
      return `<path d="${blob([...L, ...R])}" fill="${this.ctx.hair.line}" fill-opacity="${opacity}"/>`;
    };
    return ring(1.24) + ring(1.1);
  }
}

// ---------------------------------------------------------------------------------------------
// Styled: side-parted ringlets, shoulder to collarbone length
// ---------------------------------------------------------------------------------------------

const gauss = (d: number, w: number): number => Math.exp(-((d / w) ** 2));

/** Shine across the crown, light on the fullest part of the sides, dark in under the jaw. */
const styledLight: LightMap = (x, y) => {
  const d = Math.hypot(x / 330, (y - 470) / 370);
  const crown = y < 470 ? 1.5 * gauss(d - 0.8, 0.1) * (x < 90 ? 1 : 0.8) : 0;
  const sides = 0.8 * gauss(y - 610, 90) * smooth((Math.abs(x) - 190) / 80);
  const under = 1.1 * smooth((y - 660) / 140) * smooth((230 - Math.abs(x)) / 90);
  const ends = 0.7 * smooth((y - 800) / 140);
  return crown + sides - under - ends;
};

const STYLED_BACK_MASS: readonly Xy[] = [
  [70, 106], [-60, 124], [-186, 178], [-262, 262], [-308, 350], [-328, 470], [-326, 640], [-304, 790], [-240, 900], [-120, 930],
  [0, 900], [120, 930], [236, 900], [296, 790], [318, 640], [322, 480], [296, 336], [224, 228], [140, 146],
];

const STYLED_BACK: readonly Curl[] = [
  // In the shade beside the neck.
  { pts: [[-120, 640], [-150, 740], [-128, 850], [-150, 940]], r: 30, tone: 1 },
  { pts: [[120, 640], [146, 740], [130, 850], [150, 940]], r: 30, tone: 1, hand: -1 },
  { pts: [[-190, 640], [-206, 760], [-186, 860], [-206, 950]], r: 32, tone: 1.4 },
  { pts: [[190, 640], [204, 760], [188, 860], [206, 950]], r: 32, tone: 1.4, hand: -1 },
  // Outermost curls, rooted at the back of the part.
  { pts: [[92, 136], [10, 122], [-90, 148], [-206, 232], [-298, 376], [-342, 520], [-312, 670], [-342, 790], [-366, 850]], r: 36, tone: 1.6, root: 0.85, wave: 310, sway: 0.1 },
  { pts: [[74, 136], [150, 142], [228, 196], [290, 292], [316, 420], [338, 570], [302, 710], [334, 815], [356, 866]], r: 35, tone: 1.6, root: 0.85, wave: 180, sway: 0.1, hand: -1 },
  { pts: [[-246, 330], [-298, 440], [-298, 580], [-284, 720], [-318, 840], [-300, 910]], r: 28, tone: 1, shadow: 0.18 },
  { pts: [[226, 330], [286, 440], [288, 580], [272, 720], [308, 830], [288, 900]], r: 28, tone: 1, shadow: 0.18, hand: -1 },
];

const STYLED_FRONT: readonly Curl[] = [
  // Long side, swept across from the part, crown to hairline.
  { pts: [[94, 182], [10, 160], [-90, 186], [-194, 268], [-264, 392], [-304, 540], [-262, 680], [-300, 820], [-264, 925]], r: 41, tone: 2.5, pitch: 2.2, root: 0.8, wave: 205, shadow: 0.18 },
  { pts: [[-214, 400], [-262, 500], [-230, 620], [-212, 730], [-240, 840], [-190, 930]], r: 26, tone: 1.5, shadow: 0.18 },
  { pts: [[100, 232], [16, 206], [-84, 228], [-180, 302], [-248, 416], [-276, 550], [-234, 680], [-262, 800], [-226, 890], [-244, 958]], r: 42, tone: 3.4, pitch: 2.2, root: 0.85, wave: 235, shadow: 0.2 },
  { pts: [[106, 288], [30, 266], [-62, 282], [-158, 342], [-240, 440], [-240, 530], [-214, 630], [-220, 730], [-182, 800], [-196, 850]], r: 32, tone: 3.7, pitch: 2.15, root: 1, wave: 185, shadow: 0.2 },
  // Short side, tucked down from the part.
  { pts: [[90, 184], [160, 184], [224, 242], [262, 336], [280, 470], [302, 610], [256, 750], [296, 860], [262, 940]], r: 40, tone: 2.4, pitch: 2.2, root: 0.8, wave: 95, shadow: 0.18, hand: -1 },
  { pts: [[96, 236], [156, 230], [208, 286], [248, 380], [262, 490], [270, 620], [228, 750], [262, 870], [226, 965]], r: 38, tone: 3.1, pitch: 2.15, root: 0.95, wave: 120, shadow: 0.2, hand: -1 },
  { pts: [[102, 290], [150, 286], [196, 330], [240, 412], [244, 500], [216, 600], [218, 700], [186, 790], [204, 850]], r: 29, tone: 3.6, pitch: 2.15, root: 1.05, wave: 75, shadow: 0.2, hand: -1 },
];

function styledFront(ctx: ArtContext, layer: string): string {
  const p = new Painter(ctx, layer, styledLight, 11);
  const cap = p.shape([
    [70, 176], [-70, 176], [-200, 262], [-280, 390], [-280, 480], [-242, 470], [-212, 392], [-134, 322], [-40, 300], [50, 300], [104, 328],
    [158, 312], [218, 386], [244, 470], [276, 480], [276, 390], [214, 270], [140, 180],
  ]);
  const hairline: readonly Xy[] = [
    [-220, 560], [-236, 470], [-200, 376], [-120, 322], [-20, 308], [60, 310], [106, 326], [160, 322], [210, 382], [236, 470], [224, 560],
  ];
  return p.castShadow(hairline) + `<path d="${cap}" fill="${ctx.hair.shade}"/>` + STYLED_FRONT.map((c) => p.curl(c)).join('');
}

function styledBack(ctx: ArtContext, layer: string): string {
  const p = new Painter(ctx, layer, styledLight, 5);
  return `<path d="${p.shape(STYLED_BACK_MASS)}" fill="${deepOf(ctx.hair)}"/>` + STYLED_BACK.map((c) => p.curl(c)).join('');
}

// ---------------------------------------------------------------------------------------------
// Wild: the same curls after the worst day, lopsided, frizzy and knotted
// ---------------------------------------------------------------------------------------------

/** Outline of the cloud as [angle from up in degrees, reach in px] around (0, 500). Slept on one side. */
const CLOUD: readonly Xy[] = [
  [-160, 440], [-146, 486], [-130, 424], [-108, 344], [-82, 322], [-58, 366], [-36, 470], [-14, 456], [4, 418], [22, 452],
  [46, 510], [68, 450], [92, 404], [116, 440], [136, 514], [150, 500], [160, 440],
];

function reach(angle: number): number {
  for (let i = 1; i < CLOUD.length; i++) {
    const [a, b] = [CLOUD[i - 1] as Xy, CLOUD[i] as Xy];
    if (angle <= b[0]) return a[1] + (b[1] - a[1]) * smooth((angle - a[0]) / (b[0] - a[0]));
  }
  return 440;
}

/** Point in the cloud: angle from up, distance as a fraction of the outline. */
function inCloud(angle: number, f: number): Xy {
  const a = (angle * Math.PI) / 180;
  const d = reach(angle) * f;
  return [Math.sin(a) * d, 500 - Math.cos(a) * d];
}

const wildLight: LightMap = (x, y) => {
  const top = 0.9 * smooth((330 - y) / 260) * (x < 60 ? 1 : 0.7);
  const under = 1.2 * smooth((y - 640) / 160) * smooth((250 - Math.abs(x)) / 90);
  return top - under - 0.6 * smooth((y - 780) / 140);
};

function cloudShape(p: Painter, f: number, wobble: number): string {
  const pts: Xy[] = [];
  for (let a = -156; a <= 156; a += 8) pts.push(inCloud(a, f + (p.rand() - 0.5) * wobble));
  return p.shape([...pts, [120, 900], [-120, 900]]);
}

/** Curls shooting outwards from the head, each with its own idea of where to go. */
function burst(p: Painter, angles: readonly number[], from: number, to: number, r: number, tone: number, shadow = 0): string {
  return angles
    .map((a, i) => {
      const lean = (p.rand() - 0.5) * 34;
      const f = to * (0.94 + p.rand() * 0.1);
      return p.curl({
        pts: [inCloud(a, from), inCloud(a + lean * 0.7, from + (f - from) * 0.4), inCloud(a - lean * 0.4, from + (f - from) * 0.75), inCloud(a + lean, f)],
        r: r * (0.75 + p.rand() * 0.5),
        tone: tone + (p.rand() - 0.5) * 0.8,
        hand: i % 2 ? 1 : -1,
        pitch: 1.4 + p.rand() * 0.45,
        tip: 0.55,
        root: 0.8,
        loose: 0,
        mess: 0.4,
        shadow,
      });
    })
    .join('');
}

function flyaways(p: Painter, count: number, from: number, length: number): (readonly [number, number, number, number])[] {
  return Array.from({ length: count }, (_, i) => {
    const a = -152 + (304 * (i + p.rand())) / count;
    const [x, y] = inCloud(a, from + p.rand() * 0.08);
    return [x, y, a + (p.rand() - 0.5) * 70, length * (0.5 + p.rand() * 0.8)] as const;
  });
}

/** Curls that fell out of whatever this was: rooted on the crown, flopping or springing any old way. */
const WILD_SIDES: readonly Curl[] = [
  // Flat, slept-on side.
  { pts: [[-196, 250], [-276, 330], [-266, 440], [-296, 550], [-266, 660], [-312, 770], [-286, 850]], r: 35, tone: 2, hand: -1, pitch: 1.8, mess: 0.4 },
  { pts: [[-150, 270], [-238, 340], [-254, 440], [-248, 550], [-232, 670], [-280, 780], [-236, 880], [-262, 940]], r: 38, tone: 3, pitch: 1.9, mess: 0.4, shadow: 0.18 },
  { pts: [[-246, 500], [-230, 610], [-206, 710], [-232, 800], [-184, 870]], r: 25, tone: 2.8, hand: -1, mess: 0.3, loose: 0.2, shadow: 0.18 },
  // Exploded side.
  { pts: [[190, 230], [326, 280], [326, 400], [378, 500], [346, 610], [384, 720], [352, 810]], r: 37, tone: 2, pitch: 1.9, mess: 0.4 },
  { pts: [[170, 270], [250, 336], [258, 440], [252, 550], [252, 660], [322, 770], [270, 860], [310, 930]], r: 40, tone: 3, hand: -1, pitch: 1.9, mess: 0.4, shadow: 0.18 },
  { pts: [[256, 500], [232, 610], [208, 720], [240, 820], [196, 900]], r: 27, tone: 2.8, mess: 0.3, loose: 0.2, shadow: 0.18 },
];

/** In the shade beside the neck. */
const WILD_NECK: readonly Curl[] = [
  { pts: [[-110, 660], [-150, 750], [-120, 840], [-156, 925]], r: 30, tone: 1.2, mess: 0.4 },
  { pts: [[-180, 650], [-200, 760], [-176, 860], [-214, 930]], r: 32, tone: 1.7, mess: 0.4, hand: -1 },
  { pts: [[116, 660], [140, 750], [126, 850], [160, 925]], r: 30, tone: 1.2, mess: 0.4, hand: -1 },
  { pts: [[190, 650], [200, 760], [186, 860], [226, 935]], r: 32, tone: 1.7, mess: 0.4 },
];

const WILD_CROWN: readonly Curl[] = [
  // Two springs that gave up on gravity.
  { pts: [[-96, 180], [-128, 112], [-84, 70], [-128, 34]], r: 20, tone: 3.2, pitch: 1.9, mess: 0.2, loose: 0, tip: 0.6 },
  { pts: [[20, 150], [-4, 96], [38, 64], [6, 30]], r: 18, tone: 3, pitch: 1.9, mess: 0.2, loose: 0, tip: 0.6, hand: -1 },
  { pts: [[-140, 220], [-196, 270], [-190, 330], [-228, 372]], r: 25, tone: 2, mess: 0.3 },
  { pts: [[150, 230], [212, 262], [214, 316], [254, 356]], r: 26, tone: 2, mess: 0.3, hand: -1 },
  { pts: [[190, 150], [262, 190], [290, 260], [340, 300], [352, 370]], r: 33, tone: 2.2, mess: 0.4 },
  { pts: [[120, 236], [190, 240], [236, 292], [268, 352], [262, 420]], r: 30, tone: 2.8, mess: 0.4, hand: -1, shadow: 0.18 },
  { pts: [[-110, 240], [-176, 262], [-214, 320], [-250, 372], [-246, 430]], r: 28, tone: 2.8, mess: 0.4, shadow: 0.18 },
  { pts: [[84, 200], [96, 250], [140, 272], [130, 318]], r: 27, tone: 2.2, mess: 0.3 },
  { pts: [[-60, 200], [-120, 250], [-120, 312]], r: 26, tone: 2.2, mess: 0.3, hand: -1 },
  { pts: [[-60, 150], [-150, 160], [-190, 230], [-250, 250], [-262, 320]], r: 34, tone: 2.6, mess: 0.4, shadow: 0.18 },
  { pts: [[80, 160], [176, 160], [210, 230], [270, 240], [290, 310]], r: 34, tone: 2.5, hand: -1, mess: 0.4, shadow: 0.18 },
  { pts: [[-50, 120], [-116, 170], [-112, 240], [-176, 270], [-172, 326]], r: 34, tone: 3.2, hand: -1, mess: 0.4, shadow: 0.18 },
  { pts: [[60, 170], [120, 200], [122, 256], [180, 276], [186, 330]], r: 31, tone: 3.1, mess: 0.4, shadow: 0.18 },
  { pts: [[0, 110], [-46, 160], [-26, 220], [-84, 256], [-84, 304]], r: 32, tone: 3.6, mess: 0.4, shadow: 0.18 },
  { pts: [[30, 130], [62, 180], [30, 230], [66, 268], [44, 312]], r: 28, tone: 3.5, hand: -1, mess: 0.4, shadow: 0.18 },
];

/** The knot, back to front, as clumps [width, value, ...points] in units of its radius: no plan, no way out. */
const KNOT: ReadonlyArray<readonly [w: number, tone: number, pts: readonly Xy[]]> = [
  [0.3, 1.6, [[0.1, -0.6], [0.1, -1.2], [0.5, -1.5], [0.84, -1.16], [0.6, -0.5]]],
  [0.26, 1.4, [[-0.6, 0], [-1.2, -0.3], [-1.3, 0.16], [-0.7, 0.36]]],
  [0.7, 1, [[0.1, 1.06], [0.86, 0.72], [1.02, 0], [0.7, -0.66], [0.04, -0.98]]],
  [0.7, 1.6, [[0.3, -0.96], [-0.5, -0.86], [-0.96, -0.2], [-0.84, 0.5], [-0.2, 1.02]]],
  [0.56, 1.6, [[-0.86, 0.3], [-0.5, 0.86], [0.2, 0.96], [0.84, 0.56]]],
  [0.62, 2.2, [[-0.8, -0.5], [-0.24, -0.62], [0.36, -0.3], [0.7, 0.3], [0.66, 0.86]]],
  [0.52, 2.4, [[0.9, -0.36], [0.4, -0.02], [-0.1, 0.4], [-0.8, 0.52]]],
  [0.46, 3, [[-0.5, -0.92], [-0.66, -0.36], [-0.34, 0.16], [0.14, 0.5], [0.2, 1]]],
  [0.4, 3.2, [[-0.94, 0.12], [-0.4, -0.12], [0.2, -0.5], [0.74, -0.66]]],
  [0.3, 3.4, [[0.96, 0.24], [0.5, 0.1], [0.24, 0.34], [0.46, 0.66], [0.8, 0.5]]],
];

function knot(p: Painter, h: HairPalette, x: number, y: number, R: number): string {
  const q = p.pt(x, y);
  const body = blob(Array.from({ length: 9 }, (_, i): Point => ({ x: q.x + Math.cos(i * 0.7) * R * 0.98, y: q.y + Math.sin(i * 0.7) * R * 0.94 })));
  return (
    `<path d="${body}" fill="${deepOf(h)}" fill-opacity=".45" transform="translate(-14 12)"/>` +
    `<path d="${body}" fill="${deepOf(h)}"/>` +
    KNOT.map(([w, tone, pts]) => p.wisp(pts.map(([u, v]) => ({ x: q.x + u * R, y: q.y + v * R })), w * R, tone, tone + 1.4)).join('')
  );
}

/** One sad, stretched-out hair tie, still holding on to the end of a curl. */
function hairTie(ctx: ArtContext, at: Point): string {
  const c = ctx.robe.trim;
  const ringPath = `M${r1(at.x)} ${r1(at.y)}c-15 1 -22 15 -20 30c2 16 14 25 24 23c13 -2 21 -14 18 -30c-2 -14 -10 -23 -22 -23Z`;
  const stroke = (d: string, color: string, w: number, o = 1): string =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return (
    stroke(ringPath, darken(mix(c, ctx.hair.line, 0.35), 0.2), 12) +
    stroke(ringPath, c, 8) +
    stroke(`M${r1(at.x - 17)} ${r1(at.y + 22)}c0 -8 4 -15 11 -18M${r1(at.x + 9)} ${r1(at.y + 50)}c6 -3 10 -9 10 -17`, mix(c, '#ffffff', 0.65), 2.6, 0.9) +
    // Snapped threads.
    stroke(`M${r1(at.x + 4)} ${r1(at.y + 53)}c-2 7 4 9 1 17M${r1(at.x - 1)} ${r1(at.y + 53)}c-5 5 -2 9 -7 13`, darken(c, 0.15), 1.8)
  );
}

function wildBack(ctx: ArtContext, layer: string): string {
  const p = new Painter(ctx, layer, wildLight, 23);
  const h = ctx.hair;
  const every = (step: number, off: number): number[] => Array.from({ length: Math.floor(300 / step) + 1 }, (_, i) => -150 + off + i * step + (p.rand() - 0.5) * 6);
  return (
    p.strands(flyaways(p, 64, 0.86, 92), h.shade, 1.3, 0.75) +
    p.strands(flyaways(p, 130, 0.9, 48), h.base, 1.1, 0.75) +
    `<path d="${cloudShape(p, 0.84, 0.05)}" fill="${deepOf(h)}"/>` +
    burst(p, every(15, 4), 0.5, 0.95, 32, 1.4) +
    burst(p, every(19, 14), 0.4, 0.82, 36, 2.1) +
    WILD_NECK.map((c) => p.curl(c)).join('')
  );
}

function wildFront(ctx: ArtContext, layer: string): string {
  const p = new Painter(ctx, layer, wildLight, 41);
  const h = ctx.hair;
  const cap = p.shape([
    [40, 118], [-120, 130], [-230, 220], [-290, 380], [-280, 520], [-244, 470], [-220, 392], [-140, 318], [-60, 296], [10, 312], [62, 296],
    [130, 310], [218, 386], [246, 470], [286, 520], [290, 380], [230, 222], [140, 130],
  ]);
  const tieCurl: Curl = { pts: [[-150, 170], [-250, 130], [-340, 150], [-390, 220], [-392, 310]], r: 19, tone: 3.4, pitch: 2.3, tip: 0.6, root: 0.9, mess: 0.2, loose: 0 };
  return (
    p.castShadow([[-230, 600], [-236, 470], [-204, 378], [-120, 318], [0, 316], [70, 314], [150, 318], [210, 380], [236, 470], [226, 600]]) +
    `<path d="${cap}" fill="${mix(deepOf(h), h.shade, 0.6)}"/>` +
    burst(p, [-40, -28, -16, -5, 8], 0.46, 0.95, 29, 2.3) +
    burst(p, [34, 45, 56, 68], 0.58, 0.98, 27, 2.1) +
    WILD_SIDES.map((c) => p.curl(c)).join('') +
    WILD_CROWN.map((c) => p.curl(c)).join('') +
    knot(p, h, 140, 142, 72) +
    p.strands(flyaways(p, 14, 0.8, 52), h.light, 0.9, 0.5) +
    hairTie(ctx, p.pt(-392, 298)) +
    p.curl(tieCurl)
  );
}

function layer(ctx: ArtContext, name: string, draw: (ctx: ArtContext, layer: string) => string): string {
  return `<defs>${bandDefs(ctx, name)}</defs>${draw(ctx, name)}`;
}

export const curlyHair: HairModule = {
  backBounds: () => ({ x: 12, y: 8, w: 880, h: 964 }),
  frontBounds: () => ({ x: 12, y: 8, w: 876, h: 980 }),
  back: (ctx: ArtContext, state: HairState) => layer(ctx, `cb${state[0]}`, state === 'wild' ? wildBack : styledBack),
  front: (ctx: ArtContext, state: HairState) => layer(ctx, `cf${state[0]}`, state === 'wild' ? wildFront : styledFront),
};
