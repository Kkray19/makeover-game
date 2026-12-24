/**
 * Curly hair: wild (messy) and styled (finished) looks.
 *
 * Every curl is one continuous ribbon of hair following a spine. It leaves the root as a loose wave
 * and winds up into a spiral towards the tip: the swing, the width and the length of a turn all
 * change along the way. Each half turn is shaded from one bend to the next, so the light falls on
 * the front of every coil and the far side drops into shadow, with soft strand lines and slivers of
 * shine that follow the wave.
 *
 * Styled = waves from a soft side part that gather into defined spirals around the face.
 * Wild = the same curls after the worst day: springy, frizzy, going wherever they like.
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

const gauss = (d: number, w: number): number => Math.exp(-((d / w) ** 2));

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Catmull-Rom between `b` and `c`. */
const cubic = (a: number, b: number, c: number, d: number, t: number): number =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

type Xy = readonly [number, number];

/** Compact number with one decimal. */
const num = (v: number): string => String(r1(v)).replace(/^(-?)0\./, '$1.');

/** Joins numbers with as few separators as SVG allows. */
const join = (vs: readonly number[]): string => vs.map((v, i) => { const s = num(v); return i && !s.startsWith('-') ? ` ${s}` : s; }).join('');

/**
 * Smooth path through points in relative commands. Each joint mirrors the last handle, so `s`
 * carries most of it. `start` = 'M' opens a subpath, 'L' continues the one before. `grid` is the
 * rounding step: shapes need 0.1 px, thin details inside them do not.
 */
function flow(pts: readonly Xy[], start = 'M', grid = 0.1): string {
  const snap = (v: number): number => Math.round(v / grid) * grid;
  const at = (i: number): Xy => pts[Math.max(0, Math.min(pts.length - 1, i))] as Xy;
  let [x, y] = [snap(at(0)[0]), snap(at(0)[1])];
  let d = `${start}${join([x, y])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const [dx, dy] = [snap(c[0] - x), snap(c[1] - y)];
    const lead = i ? [] : [(c[0] - a[0]) / 6, (c[1] - a[1]) / 6];
    d += `${i ? 's' : 'c'}${join([...lead, c[0] - (e[0] - b[0]) / 6 - x, c[1] - (e[1] - b[1]) / 6 - y, dx, dy].map(snap))}`;
    [x, y] = [x + dx, y + dy];
  }
  return d;
}

/** One bend from `a` through `m` to `b`, whole pixels: the cheapest curve, for details inside a shape. */
const arc = (a: Xy, m: Xy, b: Xy): string => `q${join([2 * m[0] - (3 * a[0] + b[0]) / 2, 2 * m[1] - (3 * a[1] + b[1]) / 2, b[0] - a[0], b[1] - a[1]].map(Math.round))}`;

// ---------------------------------------------------------------------------------------------
// Values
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
    { edge: mix(deep, h.shade, 0.5), mid: mix(h.shade, h.base, 0.2), lit: mix(h.shade, h.base, 0.75), glint: mix(h.base, h.light, 0.3), line: deep },
    { edge: mix(deep, h.shade, 0.8), mid: mix(h.shade, h.base, 0.6), lit: mix(h.base, h.light, 0.3), glint: mix(h.base, h.light, 0.9), line: h.line },
    { edge: h.shade, mid: mix(h.shade, h.base, 0.95), lit: mix(h.base, h.light, 0.75), glint: mix(h.light, h.shine, 0.35), line: h.line },
    { edge: mix(h.shade, h.base, 0.3), mid: mix(h.base, h.light, 0.25), lit: mix(h.light, h.shine, 0.15), glint: mix(h.light, h.shine, 0.65), line: h.line },
    { edge: mix(h.shade, h.base, 0.6), mid: mix(h.base, h.light, 0.6), lit: mix(h.light, h.shine, 0.4), glint: h.shine, line: h.shade },
  ];
}

/**
 * Shading for half a turn, along the diagonal of its box: from one bend, across, to the next.
 * `f` = front of a coil, fading out where it rolls over the edge, `b` = its far side, which runs on
 * underneath; `x` = the other diagonal.
 */
function shadeDefs(ctx: ArtContext, layer: string, used: ReadonlySet<string>): string {
  const deep = deepOf(ctx.hair);
  return toneRamp(ctx.hair)
    .map((t, i) => {
      const pair = (k: string, stops: Parameters<typeof linear>[1]): string => {
        const id = sid(ctx, layer, `${k}${i}`);
        if (!used.has(id) && !used.has(`${id}x`)) return '';
        return linear(id, stops, 0, 0, 1, 1) + `<linearGradient id="${id}x" href="#${id}" x1="1" y1="0" x2="0" y2="1"/>`;
      };
      return (
        pair('f', [{ o: 0.17, c: mix(t.edge, t.mid, 0.3), a: 0 }, { o: 0.32, c: mix(t.edge, t.mid, 0.9) }, { o: 0.45, c: t.lit }, { o: 0.6, c: t.mid }, { o: 0.69, c: mix(t.edge, t.mid, 0.7) }, { o: 0.83, c: mix(t.edge, t.mid, 0.2), a: 0 }]) +
        pair('b', [{ o: 0.1, c: mix(t.edge, t.mid, 0.15) }, { o: 0.32, c: mix(t.edge, deep, 0.3) }, { o: 0.56, c: mix(t.edge, t.mid, 0.32) }, { o: 0.72, c: mix(t.edge, deep, 0.2) }, { o: 0.9, c: mix(t.edge, t.mid, 0.15) }])
      );
    })
    .join('');
}

// ---------------------------------------------------------------------------------------------
// Curls
// ---------------------------------------------------------------------------------------------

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
      line.push({ x: cubic(a.x, b.x, c.x, d.x, t), y: cubic(a.y, b.y, c.y, d.y, t) });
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

/** One curl: a ribbon of hair that swings from side to side of its spine, half a turn at a time. */
interface Coil {
  /** Spine on the stage, root to tip. */
  path: Track;
  /** Swing to each side, half width of the ribbon and length of a full turn, in px at arc length `s`. */
  swing: (s: number) => number;
  half: (s: number) => number;
  turn: (s: number) => number;
  /** Value 0..5 at arc length `s`. */
  tone: (s: number) => number;
  /** Arc length up to which the hair is still a flat wave. After that it winds. */
  flat?: number;
  hand?: 1 | -1;
  /** Where in the turn the curl starts, in sixths. */
  phase?: number;
  /** Opacity of the soft shadow on the hair behind. */
  shadow?: number;
  /** 1 = a small or far-off curl, 2 = one in front. */
  detail?: 1 | 2;
}

class Painter {
  readonly rand: () => number;
  private readonly chin: number;
  private locks = 0;
  /** Id of the clip that keeps contact shadows off the wall. */
  within = '';
  /** Ids of the shared gradients the curls ended up using. */
  readonly used = new Set<string>();
  constructor(
    private readonly ctx: ArtContext,
    private readonly layer: string,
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

  /** Moves a point outwards so hair with half width `room` stays clear of the brow tail on every face. */
  offBrow(q: Point, room: number): Point {
    const { cx, brows } = this.ctx.geo;
    const { tail } = brows.right;
    const d = q.x - cx;
    if (Math.abs(d) < 150) return q;
    const need = (tail.x - cx + room) * gauss(q.y - tail.y, 130);
    return { x: cx + Math.sign(d) * Math.max(Math.abs(d), need), y: q.y };
  }

  shape(pts: ReadonlyArray<readonly [number, number]>): string {
    return blob(pts.map(([x, y]) => this.pt(x, y)));
  }

  /** Warm soft shadow the hair drops on the skin along the hairline, never past the edge of the face. */
  castShadow(pts: ReadonlyArray<readonly [number, number]>): string {
    const d = flow(pts.map(([x, y]): Xy => { const q = this.pt(x, y); return [q.x, q.y]; }));
    const [id, clip] = [sid(this.ctx, this.layer, 'cast'), sid(this.ctx, this.layer, 'castc')];
    const passes = [50, 46, 42, 38, 34, 30, 26, 22, 18, 14, 10].map((w) => `<use href="#${id}" stroke-width="${w}"/>`).join('');
    return (
      `<defs><path id="${id}" d="${d}" stroke-linecap="round"/><clipPath id="${clip}"><path d="${this.ctx.geo.face.d}"/></clipPath></defs>` +
      `<g clip-path="${url(clip)}"><g fill="none" stroke="${this.ctx.skin.deep}" stroke-opacity=".042">${passes}</g></g>`
    );
  }

  /** Draws one curl: shadow, the far sides of its turns, then the fronts with their strands and shine. */
  coil(c: Coil): string {
    const { len } = c.path;
    const [hand, detail, flat, phase] = [c.hand ?? 1, c.detail ?? 2, c.flat ?? 0, c.phase ?? 0];
    const grid = detail > 1 ? 0.5 : 1;
    // Walk down the spine a sixth of a turn at a time. Every third step is a bend, where the swing is widest.
    interface Step { s: number; x: number; y: number; w: number }
    const steps: Step[] = [];
    for (let [s, k] = [0, phase]; ; k++) {
      const { p, t } = c.path.at(Math.min(s, len));
      const a = (k * Math.PI) / 3 - Math.PI / 2;
      const swing = c.swing(s);
      const [across, along] = [hand * swing * Math.sin(a), 0.3 * smooth((s - flat + 60) / 90) * swing * Math.cos(a)];
      steps.push({ s, x: p.x + t.y * across + t.x * along, y: p.y - t.x * across + t.y * along, w: c.half(s) * (0.76 + 0.24 * Math.abs(Math.cos(a))) });
      if (s >= len) break;
      s = Math.min(len, s + c.turn(s) / 6);
      if (len - s < 3) s = len;
    }
    const n = steps.length;
    const at = (i: number): Step => steps[Math.max(0, Math.min(n - 1, i))] as Step;
    /** Point at step `i` (fractions allowed), `off` ribbon half widths to the side. */
    const spot = (i: number, off: number): Xy => {
      const side = (m: number): Xy => {
        const [q, a, b] = [at(m), at(m - 1), at(m + 1)];
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return [q.x + ((b.y - a.y) / l) * q.w * off, q.y - ((b.x - a.x) / l) * q.w * off];
      };
      const [j, u] = [Math.floor(i), i - Math.floor(i)];
      if (!u) return side(j);
      const [o, p, q, r] = [side(j - 1), side(j), side(j + 1), side(j + 2)];
      return [cubic(o[0], p[0], q[0], r[0], u), cubic(o[1], p[1], q[1], r[1], u)];
    };
    const run = (from: number, to: number, off: number, count: number): Xy[] =>
      Array.from({ length: count + 1 }, (_, i) => spot(lerp(from, to, i / count), off));
    const strip = (from: number, to: number, count = to - from): string => `${flow(run(from, to, -1, count), 'M', grid)}${flow(run(to, from, 1, count), 'L', grid)}Z`;
    /** Short tapered sliver, and a short strand, both inside half a turn. */
    const glide = (from: number, to: number, o1: number, o2: number): string => {
      const [a, b, m] = [spot(from, (o1 + o2) / 2), spot(to, (o1 + o2) / 2), (from + to) / 2];
      return `M${join(a.map(Math.round))}${arc(a, spot(m, o1), b)}${arc(b, spot(m, o2), a)}Z`;
    };
    const strand = (from: number, to: number, off: number): string => {
      const a = spot(from, off);
      return `M${join(a.map(Math.round))}${arc(a, spot((from + to) / 2, off), spot(to, off))}`;
    };
    /** Long tapered sliver between two offsets. */
    const sliver = (from: number, to: number, o1: number, o2: number, count: number): string => {
      const mid = (o1 + o2) / 2;
      const side = (o: number, back: boolean): Xy[] =>
        Array.from({ length: count + 1 }, (_, j) => {
          const u = (back ? count - j : j) / count;
          return spot(lerp(from, to, u), mid + (o - mid) * Math.sin(Math.PI * u));
        });
      return `${flow(side(o1, false), 'M', 1)}${flow(side(o2, true).slice(1, -1), 'L', 1)}Z`;
    };
    /** Which side of the ribbon faces the light around step `i`. */
    const lit = (i: number): number => {
      const [a, b] = [spot(i, -1), spot(i, 1)];
      return (b[0] - a[0]) * LIGHT.x + (b[1] - a[1]) * LIGHT.y > 0 ? 1 : -1;
    };

    const ramp = toneRamp(this.ctx.hair);
    const value = (v: number): Tone => ramp[Math.max(0, Math.min(5, Math.round(v)))] as Tone;
    const far: string[] = [];
    const near: string[] = [];
    let nearLines = '';
    // Slivers of one colour share one path.
    const under = new Map<string, string>();
    const shine = new Map<string, string>();
    const add = (to: Map<string, string>, color: string, d: string): void => { to.set(color, (to.get(color) ?? '') + d); };
    const paint = (from: Map<string, string>, opacity: number): string => `<g fill-opacity="${opacity}">${[...from].map(([color, d]) => `<path d="${d}" fill="${color}"/>`).join('')}</g>`;

    // The wave part is one long shape. It ends at a bend.
    let bend = (3 - (phase % 3)) % 3;
    while (flat && bend < n - 4 && at(bend).s < flat) bend += 3;
    if (flat) {
      const up = lit(bend * 0.4);
      const end = Math.min(n - 1, bend + 1);
      const [a, b] = [at(0), at(end)];
      const [root, mid] = [value(c.tone(0)), value(c.tone(at(bend).s * 0.5))];
      const id = sid(this.ctx, this.layer, `k${this.locks++}`);
      const stops = [{ o: 0, c: root.edge }, { o: 0.2, c: mix(root.mid, mid.mid, 0.5) }, { o: 0.46, c: mid.lit }, { o: 0.74, c: mid.mid }, { o: 1, c: mid.edge }];
      near.push(linear(id, stops, a.x, a.y, b.x, b.y, true) + `<path d="${strip(0, end)}" fill="${url(id)}"/>`);
      add(under, root.edge, sliver(0, bend + 0.4, -0.3 * up, -1.02 * up, Math.round(bend * 0.8)));
      nearLines += [0.7, 0.36, 0, -0.36].map((o, j) => flow(run(0.5 + (j % 2) * 0.7, bend - (j % 3) * 0.5, o * up, Math.round(bend * 0.8)), 'M', 1)).join('');
      add(shine, mid.glint, sliver(bend * 0.22, bend * 0.7, 0.72 * up, 0.4 * up, 4) + sliver(bend * 0.3, bend * 0.8, 0.24 * up, 0.08 * up, 4));
    }
    // After that, half a turn at a time, from bend to bend.
    for (let i = flat ? bend : bend - 3; i < n - 1; i += 3) {
      const [from, to] = [Math.max(0, i), Math.min(n - 1, i + 3)];
      const mid = (from + to) / 2;
      const tone = Math.max(0, Math.min(5, Math.round(c.tone(at(Math.round(mid)).s) + (this.rand() - 0.5) * 0.4)));
      const [a, b] = [at(from), at(to)];
      // The far side runs on under the front, which only reaches past the bends as far as it needs to fade out.
      const half = (kind: string, past: number): string => {
        const id = sid(this.ctx, this.layer, `${kind}${tone}${(b.x - a.x) * (b.y - a.y) >= 0 ? '' : 'x'}`);
        this.used.add(id);
        return `<path d="${strip(Math.max(0, from - past), Math.min(n - 1, to + past), to - from + 2)}" fill="${url(id)}"/>`;
      };
      const front = (((i + phase) % 6) + 6) % 6 === 0;
      if (!front || i <= bend || i + 3 >= n - 1) far.push(half('b', 1.4));
      if (!front) continue;
      near.push(half('f', 0.6));
      // Strands, a rolled-under lower side and slivers of shine on the side facing the light.
      const up = lit(mid);
      nearLines += [0.5, -0.06].slice(0, detail).map((o, j) => strand(from + 0.25 * j + 0.1, to - 0.45 + 0.25 * j, o * up)).join('');
      if (to - from < 2 || tone < 2) continue;
      add(under, value(tone).edge, glide(from + 0.1, to - 0.1, -0.2 * up, -1.02 * up));
      add(shine, value(tone).glint, glide(from + 0.55, to - 0.85, 0.78 * up, 0.38 * up) + (detail > 1 ? glide(from + 0.8, to - 0.7, 0.26 * up, 0.06 * up) : ''));
    }

    return (
      this.dropShadow(c, steps.filter((q, i) => i % 2 === 0 && q.s < len * 0.8).map((q): Xy => [q.x, q.y])) +
      far.join('') +
      near.join('') +
      paint(under, 0.42) +
      `<path d="${nearLines}" fill="none" stroke="${value(c.tone(len * 0.5)).line}" stroke-width="1.1" stroke-opacity=".3"/>` +
      paint(shine, 0.6)
    );
  }

  /** Limits contact shadows to where there is hair (or robe) behind: never the wall, never the face. */
  shadowClip(mass: readonly Xy[], extra?: readonly Xy[]): string {
    this.within = sid(this.ctx, this.layer, 'within');
    return `<clipPath id="${this.within}"><path d="${this.shape(mass)}${this.ctx.geo.face.d}" clip-rule="evenodd"/>${extra ? `<path d="${this.shape(extra)}"/>` : ''}</clipPath>`;
  }

  /** Soft contact shadow along a curl: it separates it from the ones behind. */
  private dropShadow(c: Coil, spine: readonly Xy[]): string {
    if (!c.shadow || spine.length < 3) return '';
    const id = sid(this.ctx, this.layer, `d${this.locks++}`);
    const wide = c.half(c.path.len * 0.6) * 2;
    return (
      `<g fill="none" stroke="${deepOf(this.ctx.hair)}" stroke-opacity="${c.shadow}"${this.within ? ` clip-path="${url(this.within)}"` : ''}><path id="${id}" d="${flow(spine, 'M', 1)}" stroke-width="${r1(wide + 3)}"/>` +
      [7, 12, 18, 25].map((e) => `<use href="#${id}" stroke-width="${r1(wide + e)}"/>`).join('') + '</g>'
    );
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

  /** A flat, shiny clump of hair along a line, shaded across and with one shine band in the middle. */
  clump(line: (u: number) => { p: Point; t: Point }, half: (u: number) => number, dark: number, light: number): string {
    const tones = toneRamp(this.ctx.hair);
    const tone = (v: number): Tone => tones[Math.max(0, Math.min(5, Math.round(v)))] as Tone;
    const [base, hot] = [tone(dark), tone(light)];
    // Which side faces the light, judged once so the shading never flips along the clump.
    const { t: mid } = line(0.5);
    const side = mid.y * LIGHT.x - mid.x * LIGHT.y > 0 ? 1 : -1;
    const at = (u: number, off: number): Xy => {
      const { p, t } = line(u);
      const d = side * off * half(u) * -1;
      return [p.x + t.y * d, p.y - t.x * d];
    };
    const run = (from: number, to: number, off: (u: number) => number, k: number): Xy[] =>
      Array.from({ length: k + 1 }, (_, i): Xy => at(from + ((to - from) * i) / k, off(i / k)));
    const sliver = (from: number, to: number, o1: number, o2: number): string => {
      const bow = (o: number) => (u: number): number => (o1 + o2) / 2 + (o - (o1 + o2) / 2) * Math.sin(Math.PI * u);
      return `${flow(run(from, to, bow(o1), 4), 'M', 0.5)}${flow(run(to, from, bow(o2), 4), 'L', 0.5)}Z`;
    };
    const id = sid(this.ctx, this.layer, `k${this.locks++}`);
    const [g0, g1] = [at(0, 0), at(1, 0)];
    const body = `${flow(run(0, 1, () => -1, 6))}${flow(run(1, 0, () => 1, 6), 'L')}Z`;
    const lines = [-0.7, -0.35, 0, 0.35, 0.7].map((o, i) => flow(run(0.02 + 0.03 * (i % 3), 0.86 + 0.03 * (i % 4), () => o, 4), 'M', 1)).join('');
    const fine = [-0.84, -0.5, -0.18].map((o, i) => flow(run(0.24 - 0.03 * (i % 3), 0.72 + 0.04 * (i % 2), () => o, 3), 'M', 1)).join('');
    const stops = [{ o: 0, c: base.edge }, { o: 0.18, c: base.mid }, { o: 0.5, c: hot.lit }, { o: 0.82, c: base.mid }, { o: 1, c: base.mid }];
    return (
      linear(id, stops, g0[0], g0[1], g1[0], g1[1], true) +
      `<path d="${body}" fill="${url(id)}"/>` +
      `<path d="${sliver(0, 1, 0.3, 1.02)}" fill="${base.edge}" fill-opacity=".55"/>` +
      `<path d="${lines}" fill="none" stroke="${base.line}" stroke-width="1.3" stroke-opacity=".5"/>` +
      `<path d="${fine}" fill="none" stroke="${hot.glint}" stroke-width=".9" stroke-opacity=".5"/>` +
      `<path d="${sliver(0.3, 0.69, -0.66, -0.46)}${sliver(0.35, 0.74, -0.34, -0.2)}${sliver(0.28, 0.58, -0.06, 0.04)}" fill="${hot.glint}" fill-opacity=".6"/>`
    );
  }

  /** A clump through given points with pointed ends, for tangles. */
  wisp(pts: readonly Point[], width: number, dark: number, light: number): string {
    const path = track(pts);
    return this.clump((u) => path.at(u * path.len), (u) => (width / 2) * (0.06 + 0.94 * Math.sin(Math.PI * u) ** 0.6), dark, light);
  }
}

type LightMap = (x: number, y: number) => number;

// ---------------------------------------------------------------------------------------------
// Styled: a soft side part, waves from the root, defined spirals from the brows down
// ---------------------------------------------------------------------------------------------

/** One side of the crown: the hairline and the outline, both running from the part down to the ears. */
interface Side {
  low: readonly Xy[];
  top: readonly Xy[];
  /** Added to every value on this side: the light comes from the left. */
  tone: number;
}

const LONG_SIDE: Side = {
  low: [[73, 298], [14, 302], [-62, 318], [-140, 350], [-198, 402], [-229, 462], [-236, 530]],
  top: [[62, 122], [2, 98], [-98, 102], [-200, 162], [-276, 266], [-318, 388], [-338, 500]],
  tone: 0,
};
const SHORT_SIDE: Side = {
  low: [[75, 298], [118, 303], [172, 332], [212, 390], [233, 456], [240, 530]],
  top: [[64, 122], [122, 102], [208, 138], [274, 232], [310, 360], [328, 500]],
  tone: -0.3,
};

/** A curl from the part to its tip. */
interface Lock {
  /** Where it lies on the crown: 0 = along the hairline, 1 = along the outline. */
  v: number;
  /** Half width on the crown. */
  flat: number;
  /** Swing and half width of the spiral. */
  swing: number;
  half: number;
  tone: number;
  hand: 1 | -1;
  phase: number;
  /** Spine below the crown. */
  pts: readonly Xy[];
  /** Share of the crown after which it winds. */
  coil: number;
  detail?: 1 | 2;
}

/** Back to front: outline curls first, the ones framing the face last. */
const LONG_LOCKS: readonly Lock[] = [
  { v: 0.93, flat: 23, swing: 23, half: 17, tone: 2.4, hand: 1, phase: 0, pts: [[-350, 610], [-344, 720], [-358, 820], [-326, 915]], coil: 0.56, detail: 1 },
  { v: 0.6, flat: 22, swing: 21, half: 16, tone: 2.2, hand: -1, phase: 3, pts: [[-268, 610], [-254, 720], [-266, 830], [-240, 940]], coil: 0.72, detail: 1 },
  { v: 0.78, flat: 24, swing: 26, half: 20, tone: 3.3, hand: -1, phase: 5, pts: [[-320, 615], [-302, 735], [-324, 855], [-286, 965]], coil: 0.62 },
  { v: 0.28, flat: 22, swing: 20, half: 15, tone: 2.8, hand: 1, phase: 6, pts: [[-240, 615], [-222, 720], [-238, 830], [-208, 940]], coil: 0.76, detail: 1 },
  { v: 0.47, flat: 24, swing: 27, half: 20, tone: 3.7, hand: 1, phase: 2, pts: [[-276, 600], [-280, 730], [-256, 870], [-270, 1005]], coil: 0.7 },
  { v: 0.12, flat: 20, swing: 19, half: 14, tone: 3.4, hand: -1, phase: 1, pts: [[-238, 610], [-220, 705], [-234, 805], [-196, 900]], coil: 0.8 },
];
const SHORT_LOCKS: readonly Lock[] = [
  { v: 0.93, flat: 23, swing: 22, half: 16, tone: 2.6, hand: -1, phase: 2, pts: [[340, 600], [334, 710], [348, 815], [316, 905]], coil: 0.56, detail: 1 },
  { v: 0.6, flat: 21, swing: 20, half: 16, tone: 2.4, hand: 1, phase: 5, pts: [[264, 600], [252, 715], [262, 825], [236, 925]], coil: 0.72, detail: 1 },
  { v: 0.78, flat: 23, swing: 25, half: 19, tone: 3.5, hand: 1, phase: 7, pts: [[312, 605], [296, 720], [318, 840], [280, 950]], coil: 0.62 },
  { v: 0.28, flat: 21, swing: 19, half: 15, tone: 2.9, hand: -1, phase: 4, pts: [[242, 605], [224, 710], [240, 820], [210, 925]], coil: 0.76, detail: 1 },
  { v: 0.46, flat: 23, swing: 26, half: 19, tone: 3.9, hand: -1, phase: 0, pts: [[272, 595], [276, 720], [252, 855], [266, 985]], coil: 0.7 },
  { v: 0.12, flat: 19, swing: 18, half: 14, tone: 3.6, hand: 1, phase: 3, pts: [[240, 600], [222, 695], [236, 795], [198, 890]], coil: 0.8 },
];

/** Fall-off of the light below the jaw and towards the neck. */
const styledLight: LightMap = (x, y) =>
  0.5 * gauss(y - 610, 110) * smooth((Math.abs(x) - 200) / 80) - 0.9 * smooth((y - 680) / 140) * smooth((240 - Math.abs(x)) / 70) - 0.8 * smooth((y - 800) / 150);

/** Stage point at `v` across the crown and `u` along the hair, from the part to the ear. */
function crownAt(p: Painter, side: Side): (v: number, u: number) => Point {
  const low = track(side.low.map(([x, y]) => p.offBrow(p.pt(x, y), 27)));
  const top = track(side.top.map(([x, y]) => p.pt(x, y)));
  return (v, u) => {
    const [a, b] = [low.at(u * low.len).p, top.at(u * top.len).p];
    return { x: lerp(a.x, b.x, v), y: lerp(a.y, b.y, v) };
  };
}

/** Shape of a curl along its length: a wave that opens into a spiral, tightening and thinning at the tip. */
function curlShape(path: Track, root: number, flatHalf: number, swing: number, half: number): Pick<Coil, 'path' | 'swing' | 'half' | 'turn' | 'flat'> {
  const { len } = path;
  const wind = (s: number): number => smooth((s - root + 70) / 110);
  const taper = (s: number): number => smooth((len - s) / 140);
  return {
    path,
    flat: root,
    swing: (s) => lerp(lerp(2, 9, smooth(s / 160)), swing, wind(s)) * (0.45 + 0.55 * taper(s)),
    half: (s) => lerp(flatHalf * (0.55 + 0.45 * smooth(s / 90)), half, wind(s)) * (0.06 + 0.94 * smooth((len - s) / 90)),
    turn: (s) => lerp(140, swing * 4.8, wind(s)) * (0.62 + 0.38 * taper(s)),
  };
}

function styledLock(p: Painter, ctx: ArtContext, side: Side, k: Lock): string {
  const at = crownAt(p, side);
  const crown = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 1].map((u) => at(k.v, u));
  const root = track(crown).len * k.coil;
  const path = track([...crown, ...k.pts.map(([x, y]) => p.pt(x, y))]);
  return p.coil({
    ...curlShape(path, root, k.flat, k.swing, k.half),
    tone: (s) => {
      const q = path.at(s).p;
      return k.tone + side.tone - 1.2 * (1 - smooth(s / 110)) + styledLight(q.x - ctx.geo.cx, q.y);
    },
    hand: k.hand,
    phase: k.phase,
    shadow: k.v > 0.9 ? 0 : 0.08,
    detail: k.detail ?? 2,
  });
}

/** The part: hair dips into soft shade on both sides of a thin line of scalp that closes towards the crown. */
function partLine(p: Painter, ctx: ArtContext, layer: string): string {
  const line = (k: number): Xy[] => ([[74, 293, 3], [72.4, 262, 2.3], [70.6, 228, 1.5], [68.6, 184, 0.4]] as const).map(([x, y, w]): Xy => { const q = p.pt(x + k * w, y); return [q.x, q.y]; });
  const id = sid(ctx, layer, 'part');
  const scalp = mix(ctx.skin.shade, ctx.hair.shade, 0.35);
  const valley = flow(([[73, 270], [70, 232], [67, 190], [65, 156]] as const).map(([x, y]): Xy => { const q = p.pt(x, y); return [q.x, q.y]; }));
  return (
    `<g fill="none" stroke="${toneRamp(ctx.hair)[1]?.edge ?? ctx.hair.shade}" stroke-opacity=".16" stroke-linecap="round">${[3, 8, 14, 21, 29].map((w) => `<path d="${valley}" stroke-width="${w}"/>`).join('')}</g>` +
    linear(id, [{ o: 0, c: scalp, a: 0 }, { o: 0.6, c: scalp, a: 0.6 }, { o: 1, c: scalp, a: 0.9 }]) +
    `<path d="${flow(line(-1))}${flow(line(1).reverse(), 'L')}Z" fill="${url(id)}"/>`
  );
}

function styledFront(p: Painter, ctx: ArtContext, layer: string): string {
  const h = ctx.hair;
  const hairline: readonly Xy[] = [
    [-222, 600], [-236, 480], [-204, 392], [-140, 342], [-62, 312], [14, 298], [74, 294], [120, 300], [174, 328], [214, 390], [236, 480], [226, 600],
  ];
  const base = (side: Side): string => {
    const at = crownAt(p, side);
    const edge = (v: number, back: boolean): Xy[] => Array.from({ length: 9 }, (_, i): Xy => { const q = at(v, (back ? 8 - i : i) / 8); return [q.x, q.y]; });
    return `${flow(edge(0.03, false))}${flow(edge(0.97, true), 'L')}Z`;
  };
  return (
    p.shadowClip(STYLED_BACK_MASS, SHOULDERS) +
    p.castShadow(hairline) +
    `<path d="${base(LONG_SIDE)}${base(SHORT_SIDE)}" fill="${mix(h.shade, h.base, 0.15)}"/>` +
    SHORT_LOCKS.map((k) => styledLock(p, ctx, SHORT_SIDE, k)).join('') +
    LONG_LOCKS.map((k) => styledLock(p, ctx, LONG_SIDE, k)).join('') +
    partLine(p, ctx, layer)
  );
}

const STYLED_BACK_MASS: readonly Xy[] = [
  [66, 128], [-60, 124], [-186, 184], [-262, 280], [-306, 400], [-322, 520], [-326, 660], [-306, 780], [-250, 870], [-120, 900],
  [0, 880], [120, 900], [246, 870], [300, 780], [318, 660], [314, 520], [296, 380], [240, 240], [160, 150],
];

/** The robe, where hanging curls may also drop a shadow. */
const SHOULDERS: readonly Xy[] = [[-150, 880], [-190, 900], [-262, 955], [-330, 1010], [-330, 1060], [330, 1060], [330, 1010], [262, 955], [190, 900], [150, 880]];

/** Curls behind the shoulders: [spine, swing, half width, value]. */
const STYLED_BACK: ReadonlyArray<readonly [pts: readonly Xy[], swing: number, half: number, tone: number]> = [
  [[[-118, 620], [-134, 720], [-122, 830], [-142, 930]], 21, 16, 0.4],
  [[[118, 620], [134, 720], [122, 830], [142, 930]], 21, 16, 0.4],
  [[[-306, 440], [-326, 590], [-312, 740], [-330, 880]], 22, 17, 1.2],
  [[[300, 440], [318, 590], [306, 740], [322, 870]], 22, 17, 1.2],
  [[[-178, 600], [-186, 720], [-172, 840], [-188, 950]], 23, 17, 1],
  [[[178, 600], [184, 720], [172, 840], [186, 945]], 23, 17, 1],
  [[[-232, 560], [-236, 700], [-226, 830], [-240, 950]], 23, 17, 1.4],
  [[[230, 560], [234, 700], [224, 830], [238, 945]], 23, 17, 1.4],
];

function styledBack(p: Painter, ctx: ArtContext): string {
  return (
    `<path d="${p.shape(STYLED_BACK_MASS)}" fill="${deepOf(ctx.hair)}"/>` +
    STYLED_BACK.map(([pts, swing, half, tone], i) =>
      p.coil({ ...curlShape(track(pts.map(([x, y]) => p.pt(x, y))), 0, half, swing, half), tone: () => tone, hand: i % 2 ? 1 : -1, phase: i * 3, detail: 1 }),
    ).join('')
  );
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

/** One curl that has lost its mind: every turn a bit off in size and place. */
interface Wild {
  pts: readonly Xy[];
  /** Rough half width of the whole curl. */
  r: number;
  tone: number;
  hand?: 1 | -1;
  /** Length of a turn as a multiple of `r`. */
  pitch?: number;
  tip?: number;
  shadow?: number;
  detail?: 1 | 2;
}

function wildCurl(p: Painter, ctx: ArtContext, k: Wild): string {
  const path = track(k.pts.map(([x, y]) => p.offBrow(p.pt(x, y), k.r * 1.15 + 11)));
  const { len } = path;
  const [a, b, c] = [p.rand() * 6, p.rand() * 6, p.rand() * 6];
  const tip = k.tip ?? 0.5;
  const size = (s: number): number => k.r * (0.75 + 0.25 * smooth(s / 60)) * lerp(tip, 1, smooth((len - s) / Math.min(150, len * 0.6)));
  return p.coil({
    path,
    swing: (s) => size(s) * 0.72 * (1 + 0.24 * Math.sin(s / 29 + a)),
    half: (s) => size(s) * 0.5 * (1 + 0.2 * Math.sin(s / 23 + b)) * (0.1 + 0.9 * smooth((len - s) / 36)),
    turn: (s) => size(s) * (k.pitch ?? 3.2) * (1 + 0.22 * Math.sin(s / 37 + c)),
    tone: (s) => { const q = path.at(s).p; return k.tone + wildLight(q.x - ctx.geo.cx, q.y); },
    hand: k.hand ?? 1,
    phase: Math.floor(p.rand() * 6),
    shadow: k.shadow ?? 0,
    detail: k.detail ?? 1,
  });
}

/** Curls shooting outwards from the head, each with its own idea of where to go. */
function burst(p: Painter, ctx: ArtContext, angles: readonly number[], from: number, to: number, r: number, tone: number, shadow = 0): string {
  return angles
    .map((a, i) => {
      const lean = (p.rand() - 0.5) * 34;
      const f = to * (0.94 + p.rand() * 0.1);
      return wildCurl(p, ctx, {
        pts: [inCloud(a, from), inCloud(a + lean * 0.7, from + (f - from) * 0.4), inCloud(a - lean * 0.4, from + (f - from) * 0.75), inCloud(a + lean, f)],
        r: r * (0.75 + p.rand() * 0.5),
        tone: tone + (p.rand() - 0.5) * 0.8,
        hand: i % 2 ? 1 : -1,
        pitch: 3 + p.rand() * 0.7,
        tip: 0.55,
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
const WILD_SIDES: readonly Wild[] = [
  // Flat, slept-on side.
  { pts: [[-196, 250], [-276, 330], [-266, 440], [-296, 550], [-266, 660], [-312, 770], [-286, 850]], r: 35, tone: 2, hand: -1, pitch: 3.4 },
  { pts: [[-150, 270], [-238, 340], [-254, 440], [-248, 550], [-232, 670], [-280, 780], [-236, 880], [-262, 940]], r: 38, tone: 3, pitch: 3.4, shadow: 0.09 },
  { pts: [[-250, 490], [-234, 610], [-206, 710], [-232, 800], [-184, 870]], r: 29, tone: 2.8, hand: -1, shadow: 0.09 },
  // Exploded side.
  { pts: [[190, 230], [326, 280], [326, 400], [378, 500], [346, 610], [384, 720], [352, 810]], r: 37, tone: 2, pitch: 3.4 },
  { pts: [[170, 270], [250, 336], [258, 440], [252, 550], [252, 660], [322, 770], [270, 860], [310, 930]], r: 40, tone: 3, hand: -1, pitch: 3.4, shadow: 0.09 },
  { pts: [[256, 500], [232, 610], [208, 720], [240, 820], [196, 900]], r: 27, tone: 2.8, shadow: 0.09 },
];

/** In the shade beside the neck. */
const WILD_NECK: readonly Wild[] = [
  { pts: [[-110, 660], [-150, 750], [-120, 840], [-156, 925]], r: 30, tone: 1.2 },
  { pts: [[-180, 650], [-200, 760], [-176, 860], [-214, 930]], r: 32, tone: 1.7, hand: -1 },
  { pts: [[116, 660], [140, 750], [126, 850], [160, 925]], r: 30, tone: 1.2, hand: -1 },
  { pts: [[190, 650], [200, 760], [186, 860], [226, 935]], r: 32, tone: 1.7 },
];

const WILD_CROWN: readonly Wild[] = [
  // Two springs that gave up on gravity.
  { pts: [[-96, 180], [-128, 112], [-84, 70], [-128, 34]], r: 20, tone: 3.2, pitch: 2.6, tip: 0.6 },
  { pts: [[20, 150], [-4, 96], [38, 64], [6, 30]], r: 18, tone: 3, pitch: 2.6, tip: 0.6, hand: -1 },
  // Deep in the shade, filling the gaps above the forehead.
  { pts: [[-84, 150], [-50, 220], [-84, 270], [-60, 316]], r: 36, tone: 1.2, hand: -1 },
  { pts: [[-10, 160], [30, 220], [-6, 268], [6, 310]], r: 36, tone: 1.3 },
  { pts: [[84, 170], [70, 230], [104, 276], [92, 316]], r: 36, tone: 1.2, hand: -1 },
  // Temples and the back of the crown.
  { pts: [[-90, 236], [-160, 270], [-206, 330], [-246, 400], [-250, 460]], r: 30, tone: 2.2 },
  { pts: [[100, 236], [170, 262], [214, 326], [250, 396], [256, 460]], r: 30, tone: 2.2, hand: -1 },
  { pts: [[190, 150], [262, 190], [290, 260], [340, 300], [352, 370]], r: 36, tone: 2.6 },
  { pts: [[-60, 140], [-150, 156], [-200, 230], [-262, 256], [-280, 340]], r: 38, tone: 2.9, shadow: 0.09 },
  { pts: [[80, 160], [176, 166], [216, 236], [276, 260], [290, 340]], r: 37, tone: 2.8, hand: -1, shadow: 0.09 },
  // Falling over the forehead.
  { pts: [[30, 150], [2, 200], [44, 244], [12, 284], [30, 330]], r: 33, tone: 2.6 },
  { pts: [[70, 190], [110, 236], [100, 280], [146, 322]], r: 27, tone: 2.4 },
  { pts: [[-70, 190], [-96, 240], [-64, 280], [-104, 330]], r: 27, tone: 2.4, hand: -1 },
  { pts: [[-60, 130], [-130, 176], [-128, 244], [-186, 280], [-180, 344]], r: 35, tone: 3.5, hand: -1, shadow: 0.09, detail: 2 },
  { pts: [[60, 176], [130, 206], [140, 262], [190, 290], [184, 344]], r: 33, tone: 3.4, shadow: 0.09, detail: 2 },
  { pts: [[-10, 110], [-50, 160], [-4, 215], [-42, 268], [-8, 324]], r: 35, tone: 3.8, shadow: 0.09, detail: 2 },
  { pts: [[44, 140], [84, 190], [44, 236], [88, 280], [62, 324]], r: 32, tone: 3.5, hand: -1, shadow: 0.09 },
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

function wildBack(p: Painter, ctx: ArtContext): string {
  const h = ctx.hair;
  const every = (step: number, off: number): number[] => Array.from({ length: Math.floor(300 / step) + 1 }, (_, i) => -150 + off + i * step + (p.rand() - 0.5) * 6);
  return (
    p.strands(flyaways(p, 64, 0.86, 92), h.shade, 1.3, 0.75) +
    p.strands(flyaways(p, 130, 0.9, 48), h.base, 1.1, 0.75) +
    `<path d="${cloudShape(p, 0.84, 0.05)}" fill="${deepOf(h)}"/>` +
    burst(p, ctx, every(18, 4), 0.62, 0.96, 36, 1.7) +
    burst(p, ctx, every(33, 10), 0.54, 0.84, 40, 1.4) +
    WILD_NECK.map((c) => wildCurl(p, ctx, c)).join('')
  );
}

/** Where there is always hair behind: contact shadows stay inside it. */
const WILD_MASS: readonly Xy[] = Array.from({ length: 34 }, (_, i) => inCloud(-150 + i * 9, 0.8));

function wildFront(p: Painter, ctx: ArtContext): string {
  const h = ctx.hair;
  const cap = p.shape([
    [40, 118], [-120, 130], [-230, 220], [-290, 380], [-288, 520], [-284, 640], [-244, 650], [-240, 560], [-242, 470], [-220, 392], [-140, 318], [-60, 296], [10, 312], [62, 296],
    [130, 310], [218, 386], [246, 470], [244, 560], [250, 650], [290, 640], [294, 520], [290, 380], [230, 222], [140, 130],
  ]);
  const tieCurl: Wild = { pts: [[-150, 170], [-250, 130], [-340, 150], [-390, 220], [-392, 310]], r: 19, tone: 3.4, pitch: 2.5, tip: 0.6 };
  return (
    p.shadowClip(WILD_MASS) +
    p.castShadow([[-230, 600], [-236, 470], [-204, 378], [-120, 318], [0, 316], [70, 314], [150, 318], [210, 380], [236, 470], [226, 600]]) +
    `<path d="${cap}" fill="${mix(deepOf(h), h.shade, 0.6)}"/>` +
    burst(p, ctx, [-26], 0.6, 0.96, 33, 2.6) +
    burst(p, ctx, [50], 0.64, 0.99, 35, 2.4) +
    WILD_SIDES.map((c) => wildCurl(p, ctx, c)).join('') +
    WILD_CROWN.map((c) => wildCurl(p, ctx, c)).join('') +
    knot(p, h, 140, 142, 72) +
    p.strands(flyaways(p, 14, 0.8, 52), h.light, 0.9, 0.5) +
    hairTie(ctx, p.pt(-392, 298)) +
    wildCurl(p, ctx, tieCurl)
  );
}

/** Draws one look with its own painter, then puts the gradients it used in front. */
function layer(ctx: ArtContext, name: string, seed: number, draw: (p: Painter, ctx: ArtContext, layer: string) => string): string {
  const p = new Painter(ctx, name, seed);
  const art = draw(p, ctx, name);
  return `<defs>${shadeDefs(ctx, name, p.used)}</defs>${art}`;
}

export const curlyHair: HairModule = {
  backBounds: () => ({ x: 12, y: 8, w: 880, h: 964 }),
  frontBounds: () => ({ x: 12, y: 8, w: 886, h: 1016 }),
  back: (ctx: ArtContext, state: HairState) => (state === 'wild' ? layer(ctx, 'cbw', 23, wildBack) : layer(ctx, 'cbs', 5, styledBack)),
  front: (ctx: ArtContext, state: HairState) => (state === 'wild' ? layer(ctx, 'cfw', 41, wildFront) : layer(ctx, 'cfs', 11, styledFront)),
};
