/**
 * Straight hair: the styled look (long, sleek, deep side part, inward-curved ends) and the wild
 * look (the same hair on a very bad day: frizz, cowlicks, one big tangle, one sad hair tie).
 *
 * Everything is combed from "flows": a few hand-placed guide strands per section, interpolated so
 * locks, strand lines and shine all follow the same hair direction.
 *
 * @author Krish Kowli
 */
import { mix } from '../../color';
import { linear, n, sid, url } from '../../svg';
import type { ArtContext, HairModule, LayerId, Rect } from '../../types';

type Pt = readonly [x: number, y: number];
/** Maps (u across the section, t from root to tip) to a stage point. */
type Flow = (u: number, t: number) => Pt;
type Profile = (s: number) => number;

/* ---------- Curves ---------- */

const catmull = (a: number, b: number, c: number, d: number, s: number): number =>
  0.5 * (2 * b + (c - a) * s + (2 * a - 5 * b + 4 * c - d) * s * s + (3 * b - a - 3 * c + d) * s * s * s);

const at = (pts: readonly Pt[], i: number): Pt => {
  const last = pts.length - 1;
  const p = (k: number): Pt => pts[k] ?? [0, 0];
  if (i < 0) return [2 * p(0)[0] - p(1)[0], 2 * p(0)[1] - p(1)[1]];
  if (i > last) return [2 * p(last)[0] - p(last - 1)[0], 2 * p(last)[1] - p(last - 1)[1]];
  return p(i);
};

/** Point on the smooth curve through `pts` at t in 0..1 (spaced by index, slightly extendable). */
function onCurve(pts: readonly Pt[], t: number): Pt {
  const f = t * (pts.length - 1);
  const i = Math.max(0, Math.min(pts.length - 2, Math.floor(f)));
  const s = f - i;
  const [a, b, c, d] = [at(pts, i - 1), at(pts, i), at(pts, i + 1), at(pts, i + 2)];
  return [catmull(a[0], b[0], c[0], d[0], s), catmull(a[1], b[1], c[1], d[1], s)];
}

/** Path writer: relative numbers, smooth-cubic shorthand, so hundreds of locks stay small. */
class Pen {
  private out = '';
  private x = 0;
  private y = 0;

  /** `grain` is the number of steps per pixel to round to: 10 for fine work, 1 or 2 for big shapes. */
  constructor(private readonly grain = 10) {}

  private snap(v: number): number {
    return Math.round(v * this.grain) / this.grain;
  }

  private rel(x: number, y: number): [number, number] {
    return [n(this.snap(x - this.x)), n(this.snap(y - this.y))];
  }

  move([x, y]: Pt): this {
    this.x = n(this.snap(x));
    this.y = n(this.snap(y));
    this.out += `M${this.x} ${this.y}`;
    return this;
  }

  /** Smooth curve from the current point through `pts` (whose first point is the current point). */
  through(pts: readonly Pt[]): this {
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b, c, d] = [at(pts, i - 1), at(pts, i), at(pts, i + 1), at(pts, i + 2)];
      const c1 = this.rel(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6);
      const c2 = this.rel(c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6);
      const end = this.rel(c[0], c[1]);
      // After the first piece, the first handle is always the mirror of the last one: use `s`.
      this.out += (i === 0 ? 'c' : 's') + (i === 0 ? [...c1, ...c2, ...end] : [...c2, ...end]).join(' ');
      this.x = n(this.x + end[0]);
      this.y = n(this.y + end[1]);
    }
    return this;
  }

  close(): this {
    this.out += 'Z';
    return this;
  }

  get d(): string {
    return this.out.replace(/(^|[^\d.])0\./g, '$1.').replace(/ -/g, '-');
  }
}

const outline = (left: readonly Pt[], right: readonly Pt[], grain = 10): string =>
  new Pen(grain).move(left[0] ?? [0, 0]).through(left).through([...right].reverse()).close().d;

const strandPath = (pts: readonly Pt[]): string => new Pen().move(pts[0] ?? [0, 0]).through(pts).d;

/* ---------- Locks ---------- */

/** Full at the root, a soft point at the tip. Higher `hold` keeps the lock wide for longer. */
const tapered =
  (hold = 4, soft = 0.8): Profile =>
  (s) =>
    Math.pow(Math.max(0, 1 - Math.pow(s, hold)), soft);
/** Pointed at both ends. */
const lens: Profile = (s) => Math.pow(Math.max(0, Math.sin(Math.PI * s)), 0.8);
/** Thin at the root, widest past the middle, pointed at the tip. */
const leaf: Profile = (s) => Math.pow(s, 0.45) * Math.pow(Math.max(0, 1 - Math.pow(s, 4)), 0.8);

/** Full width almost to the end, then a short smooth point: freshly trimmed hair. */
const trimmed = tapered(20, 0.85);
/** Eases out of the hair around it, full through the middle, long sharp tip. */
const blade: Profile = (s) => Math.min(1, Math.pow(s * 3.2, 0.7)) * Math.pow(Math.max(0, 1 - Math.pow(s, 2.6)), 0.9);

/** Comb guide strands (all with the same point count) into a flow field. */
const comb =
  (guides: readonly (readonly Pt[])[]): Flow =>
  (u, t) =>
    onCurve(
      guides.map((g) => onCurve(g, t)),
      u,
    );

interface FlowLock {
  /** Position across the section at the root and (optionally) at the tip. */
  u: number;
  uTip?: number;
  /** Half width in u. */
  w: number;
  t0?: number;
  t1?: number;
  profile?: Profile;
  steps?: number;
  /** How far to stay inside the section's edges, so shading never leaks past the silhouette. */
  inset?: number;
  /** Swing (in u) of the last stretch, so a blunt end is cut on a slant instead of straight across. */
  lean?: number;
  /** Above 1, samples bunch up towards the tip, for crisp rounded ends. */
  ease?: number;
}

/** A lock of hair that follows a flow. */
function flowLock(flow: Flow, { u, uTip = u, w, t0 = 0, t1 = 1, profile = tapered(), steps = 9, ease = 1, inset = 0.02, lean = 0 }: FlowLock): string {
  const keep = (v: number): number => Math.max(inset, Math.min(1 - inset, v));
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = 1 - (1 - i / steps) ** ease;
    const t = t0 + (t1 - t0) * s;
    const mid = u + (uTip - u) * s + lean * s ** 9;
    const h = w * profile(s);
    left.push(flow(keep(mid - h), t));
    right.push(flow(keep(mid + h), t));
  }
  return outline(left, right);
}

/* ---------- Markup ---------- */

const fill = (d: string, color: string, opacity = 1): string =>
  `<path d="${d}" fill="${color}"${opacity < 1 ? ` fill-opacity="${n(opacity)}"` : ''}/>`;
const stroke = (d: string, color: string, width: number, opacity = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"${opacity < 1 ? ` stroke-opacity="${n(opacity)}"` : ''}/>`;

type Rnd = (lo?: number, hi?: number) => number;

/** Small seeded random source, so the art is identical on every build. */
function seeded(seed: number): Rnd {
  let a = seed;
  return (lo = 0, hi = 1) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return lo + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo);
  };
}

/** The hairline the guide strands below were drawn against. */
const DRAWN_HAIRLINE = 330;

/** Face-relative placement: `dx` from the centre line on a standard face, fitted to this one. */
function placer({ geo }: ArtContext): (dx: number, y: number) => Pt {
  const k = geo.faceHalfWidthAt(452) / 228;
  const lift = geo.hairlineY - DRAWN_HAIRLINE;
  return (dx, y) => [geo.cx + dx * k, y + lift];
}

/** Brows do not narrow with the face, so hair passing them is pushed out until it clears the tail. */
function clearOfBrows({ geo }: ArtContext, [x, y]: Pt): Pt {
  const { peak, tail, line, thickness } = x < geo.cx ? geo.brows.left : geo.brows.right;
  if (y < peak.y - 4 || y > tail.y + thickness * 1.5) return [x, y];
  const reach = Math.max(...line.poly.filter((q) => q.y <= y).map((q) => Math.abs(q.x - geo.cx))) + thickness * 1.2;
  return [geo.cx + Math.sign(x - geo.cx) * Math.max(Math.abs(x - geo.cx), reach), y];
}

type Raw = readonly (readonly [dx: number, y: number])[];
const place = (ctx: ArtContext, raw: Raw): Pt[] => {
  const p = placer(ctx);
  return raw.map(([dx, y]) => clearOfBrows(ctx, p(dx, y)));
};

interface Ramps {
  defs: string;
  mid: string;
  light: string;
  dark: string;
}

/** Vertical ramps in stage space, shared by back and front so the two halves always match. */
function ramps(ctx: ArtContext, layer: LayerId): Ramps {
  const { base, shade, light, line } = ctx.hair;
  const id = (name: string): string => sid(ctx, layer, name);
  const ramp = (name: string, stops: readonly (readonly [y: number, c: string])[]): string =>
    linear(
      id(name),
      stops.map(([y, c]) => ({ o: (y - 120) / 1000, c })),
      0,
      120,
      0,
      1120,
      true,
    );
  const defs =
    ramp('mid', [
      [130, mix(base, light, 0.35)],
      [300, base],
      [470, mix(base, shade, 0.45)],
      [680, mix(base, light, 0.25)],
      [860, base],
      [1100, mix(base, shade, 0.75)],
    ]) +
    ramp('light', [
      [130, mix(light, base, 0.1)],
      [300, mix(base, light, 0.45)],
      [470, mix(base, light, 0.12)],
      [690, light],
      [880, mix(base, light, 0.4)],
      [1100, base],
    ]) +
    ramp('dark', [
      [130, mix(base, shade, 0.5)],
      [420, shade],
      [700, mix(base, shade, 0.75)],
      [1000, mix(shade, line, 0.35)],
    ]);
  return { defs, mid: url(id('mid')), light: url(id('light')), dark: url(id('dark')) };
}

/* ---------- Styled ---------- */

/** Guide strands for the heavy side (viewer's left), face edge first, silhouette last. */
const HEAVY: readonly Raw[] = [
  [[82, 314], [0, 326], [-90, 356], [-176, 395], [-222, 466], [-229, 570], [-222, 676], [-200, 784], [-186, 900], [-176, 986], [-148, 1040], [-102, 1066]],
  [[68, 232], [-24, 212], [-122, 250], [-202, 328], [-244, 430], [-257, 550], [-250, 670], [-234, 786], [-240, 904], [-238, 1004], [-202, 1070], [-140, 1106]],
  [[56, 136], [-50, 114], [-158, 150], [-236, 246], [-270, 378], [-286, 520], [-278, 656], [-268, 788], [-296, 912], [-302, 1022], [-258, 1100], [-178, 1144]],
];
/** Guide strands for the light side (viewer's right): less volume, a touch shorter. */
const LIGHT: readonly Raw[] = [
  [[82, 314], [120, 326], [168, 356], [204, 406], [221, 474], [228, 572], [221, 676], [202, 780], [190, 886], [180, 964], [156, 1014], [114, 1040]],
  [[68, 232], [122, 222], [184, 264], [226, 340], [245, 434], [254, 552], [247, 670], [234, 782], [238, 892], [234, 984], [202, 1046], [146, 1080]],
  [[56, 136], [120, 130], [190, 170], [240, 260], [265, 384], [276, 522], [269, 656], [262, 782], [283, 900], [288, 1002], [250, 1074], [180, 1116]],
];
/** Face-framing pieces that leave the hairline and curve round the cheek and jaw. */
const FRAME_HEAVY: readonly Raw[] = [
  [[40, 324], [-60, 350], [-142, 384], [-196, 440], [-212, 520], [-202, 606], [-178, 680], [-142, 738], [-96, 776]],
  [[50, 300], [-66, 322], [-160, 366], [-220, 440], [-242, 530], [-238, 622], [-214, 704], [-168, 768], [-96, 776]],
];
const FRAME_LIGHT: readonly Raw[] = [
  [[96, 322], [140, 342], [180, 376], [206, 430], [216, 500], [208, 580], [188, 646], [160, 698], [126, 730]],
  [[92, 300], [146, 316], [198, 356], [228, 430], [242, 516], [238, 600], [218, 672], [182, 722], [126, 730]],
];

interface LockCut {
  /** Section edges, 0..1. */
  a: number;
  b: number;
  /** How far down the flow the tip reaches. */
  end: number;
  tip: Profile;
  steps: number;
  /** Number of hairline strands drawn inside. */
  fine: number;
  lean?: number;
}

/** One readable lock: a body, a shadowed far edge, a lit face and a few fine strands. */
function lock(ctx: ArtContext, g: Ramps, flow: Flow, cut: LockCut, rnd: Rnd): string {
  const { a, b, end, tip, steps, lean } = cut;
  const mid = (a + b) / 2;
  const half = (b - a) / 2;
  const lo = Math.max(0, mid - half * 1.35);
  const hi = Math.min(1, mid + half * 1.35);
  const drift = rnd(-0.03, 0.03);
  const part = (u: number, w: number, from: number, to: number): string =>
    flowLock(flow, { u, uTip: Math.min(1 - w, Math.max(w, u + drift)), w, t0: end * from, t1: end * to, profile: lens, steps });
  const strands = Array.from({ length: cut.fine }, () => part(rnd(a, b), 0.006, rnd(0.02, 0.35), rnd(0.75, 0.97))).join('');
  return (
    fill(flowLock(flow, { u: (lo + hi) / 2, w: (hi - lo) / 2, t1: end, profile: tip, steps: steps + 5, ease: 1.3, inset: 0, lean }), g.mid) +
    fill(part(b - half * 0.2, half * 0.36, rnd(0.08, 0.3), rnd(0.84, 0.97)), g.dark, 0.7) +
    fill(part(a + half * 0.62, half * 0.52, rnd(0.02, 0.12), rnd(0.8, 0.97)), g.light, 0.9) +
    (cut.fine ? fill(part(a + half * 1.35, half * 0.1, 0.1, 0.94), g.light, 0.8) + fill(strands, ctx.hair.line, 0.35) : '')
  );
}

/** A glossy band across the section: a soft halo of long darts with crisp cores inside. */
function shineBand(ctx: ArtContext, flow: Flow, at: (u: number) => number, length: number, count: number, power: number, rnd: Rnd): string {
  const halo: string[] = [];
  const core: string[] = [];
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count + rnd(-0.012, 0.012);
    const c = at(u);
    const dart = (w: number, h: number, off: number): string =>
      flowLock(flow, { u: u + rnd(-0.01, 0.01), w, t0: c + off - h, t1: c + off + h, profile: lens, steps: 5 });
    halo.push(dart((0.62 / count) * rnd(0.9, 1.3), length * rnd(0.8, 1.1), 0));
    if (i % 3 !== 2) core.push(dart((0.36 / count) * rnd(0.7, 1.2), length * rnd(0.4, 0.62), rnd(-0.01, 0.01)));
  }
  const { light, shine } = ctx.hair;
  return halo.map((d) => fill(d, mix(light, shine, 0.35), 0.5 * power)).join('') + fill(core.join(''), shine, 0.8 * power);
}

function styledSection(ctx: ArtContext, g: Ramps, guides: readonly Raw[], cuts: readonly number[], seed: number): string {
  const rnd = seeded(seed);
  const flow = comb(guides.map((raw) => place(ctx, raw)));
  // The ends rest on the robe, so each tip drops a little shadow on it.
  const rest: string[] = [];
  const lowered: Flow = (u, t) => {
    const [x, y] = flow(u, t);
    return [x, y + 9];
  };
  const out: string[] = [
    fill(flowLock(flow, { u: 0.5, w: 0.5, t1: 0.94, profile: tapered(16, 0.6), steps: 15, ease: 1.3, inset: 0, lean: -0.2 }), g.dark),
  ];
  // Outer locks first so the face-side locks overlap them.
  for (let i = cuts.length - 2; i >= 0; i--) {
    const [a, b] = [cuts[i] ?? 0, cuts[i + 1] ?? 1];
    const end = i % 2 ? rnd(0.965, 0.98) : rnd(0.99, 1.01);
    const lean = (a - b) * 0.4;
    out.push(lock(ctx, g, flow, { a, b, end, tip: trimmed, steps: 8, fine: 2, lean }, rnd));
    rest.push(flowLock(lowered, { u: (a + b) / 2, w: (b - a) * 0.62, t0: end * 0.86, t1: end, profile: (s) => trimmed(0.86 + 0.14 * s), steps: 5, lean }));
  }
  // Both edges turn away from the light, which rounds the whole curtain.
  const turn = (u: number, w: number): string => flowLock(flow, { u, w, t0: 0.2, t1: 0.9, profile: lens, steps: 12, inset: 0.03 });
  for (const [u, w] of [[0.9, 0.12], [0.95, 0.07], [0.06, 0.08]] as const) out.push(fill(turn(u, w), ctx.hair.shade, 0.24));
  // Root shadow along the part, then shine on the crown and down the lengths.
  const roots = Array.from({ length: 18 }, (_, i) =>
    flowLock(flow, { u: (i + rnd(0.2, 0.8)) / 18, w: rnd(0.018, 0.045), t0: 0, t1: rnd(0.05, 0.17), profile: tapered(1.1, 1.1), steps: 4 }),
  );
  out.push(roots.map((d) => fill(d, ctx.hair.shade, 0.26)).join(''));
  out.push(shineBand(ctx, flow, (u) => 0.17 + 0.03 * Math.sin(u * Math.PI), 0.07, 15, 1, rnd));
  out.push(shineBand(ctx, flow, (u) => 0.55 + 0.05 * u, 0.09, 12, 0.9, rnd));
  return fill(rest.join(''), mix(ctx.robe.shade, ctx.skin.deep, 0.55), 0.45) + out.join('');
}

function framingPiece(ctx: ArtContext, g: Ramps, guides: readonly Raw[], seed: number): string {
  const rnd = seeded(seed);
  const flow = comb(guides.map((raw) => place(ctx, raw)));
  return (
    fill(flowLock(flow, { u: 0.72, uTip: 0.6, w: 0.28, t0: 0.02, t1: 0.95, profile: leaf }), g.dark) +
    fill(flowLock(flow, { u: 0.7, uTip: 0.62, w: 0.2, t0: 0.02, t1: 0.93, profile: leaf }), g.mid) +
    fill(flowLock(flow, { u: 0.4, uTip: 0.5, w: 0.4, t0: 0.02, profile: leaf }), g.mid) +
    fill(flowLock(flow, { u: 0.32, uTip: 0.46, w: 0.16, t0: 0.06, t1: 0.97, profile: leaf }), g.light, 0.9) +
    fill(flowLock(flow, { u: 0.6, uTip: 0.56, w: 0.06, t0: 0.08, t1: 0.96, profile: lens }), g.dark, 0.7) +
    fill([0.12, 0.48, 0.8].map((u) => flowLock(flow, { u, uTip: 0.5, w: 0.025, t0: 0.1, t1: 0.92, profile: lens })).join(''), ctx.hair.line, 0.35) +
    shineBand(ctx, (u, t) => flow(0.25 + u * 0.45, t), () => 0.55, 0.1, 3, 0.7, rnd)
  );
}

/** Soft shadow the hair casts on the skin, kept inside the face outline. */
function castShadow(ctx: ArtContext, layer: LayerId, edges: readonly (readonly Pt[])[]): string {
  const clip = sid(ctx, layer, 'face');
  const d = edges.map(strandPath).join('');
  const rings = Array.from({ length: 12 }, (_, i) => stroke(d, ctx.skin.deep, 60 - i * 4.6, 0.027)).join('');
  return `<defs><clipPath id="${clip}"><path d="${ctx.geo.face.d}"/></clipPath></defs><g clip-path="${url(clip)}">${rings}</g>`;
}

function styledFront(ctx: ArtContext): string {
  const layer = 'hairFrontStyled';
  const g = ramps(ctx, layer);
  const edge = (raw: Raw | undefined): Pt[] => place(ctx, (raw ?? []).slice(0, 8));
  const scalp = ribbon(place(ctx, [[83, 317], [68, 232], [56, 142]]), 8, tapered(1.2, 1), 5);
  return (
    `<defs>${g.defs}</defs>` +
    castShadow(ctx, layer, [edge(HEAVY[0]).slice(0, 4), edge(FRAME_HEAVY[0]).slice(2), edge(LIGHT[0]).slice(0, 4), edge(FRAME_LIGHT[0]).slice(2)]) +
    styledSection(ctx, g, LIGHT, [0, 0.16, 0.42, 0.55, 0.82, 1], 23) +
    framingPiece(ctx, g, FRAME_LIGHT, 5) +
    styledSection(ctx, g, HEAVY, [0, 0.11, 0.31, 0.44, 0.67, 0.8, 1], 11) +
    framingPiece(ctx, g, FRAME_HEAVY, 8) +
    fill(scalp, mix(ctx.skin.shade, ctx.hair.shade, 0.4), 0.9)
  );
}

function styledBack(ctx: ArtContext): string {
  const g = ramps(ctx, 'hairBackStyled');
  const { shade, line, base } = ctx.hair;
  const deep = sid(ctx, 'hairBackStyled', 'deep');
  const guides: readonly Raw[] = [
    [[-60, 200], [-190, 230], [-254, 380], [-262, 560], [-258, 740], [-264, 900], [-240, 1030]],
    [[0, 200], [0, 300], [0, 420], [0, 560], [0, 740], [0, 900], [0, 1040]],
    [[60, 200], [190, 230], [250, 380], [258, 560], [254, 740], [256, 900], [234, 1020]],
  ];
  const flow = comb(guides.map((raw) => place(ctx, raw)));
  const rnd = seeded(4);
  const folds: string[] = [];
  const lit: string[] = [];
  // Only the strips either side of the neck ever show, so that is where the strands go.
  for (let i = 0; i < 22; i++) {
    const u = i % 2 ? rnd(0.08, 0.36) : rnd(0.64, 0.92);
    const uTip = u + (0.5 - u) * rnd(-0.1, 0.3);
    folds.push(flowLock(flow, { u, uTip, w: rnd(0.006, 0.02), t0: rnd(0.3, 0.5), t1: rnd(0.84, 0.93), profile: lens, steps: 5 }));
    lit.push(flowLock(flow, { u: u + rnd(0.02, 0.05), uTip: uTip + rnd(0.01, 0.05), w: rnd(0.003, 0.009), t0: rnd(0.4, 0.55), t1: rnd(0.8, 0.92), profile: lens, steps: 5 }));
  }
  return (
    `<defs>${g.defs}${linear(deep, [{ o: 0, c: shade }, { o: 0.62, c: mix(shade, line, 0.55) }, { o: 1, c: mix(shade, line, 0.2) }])}</defs>` +
    fill(flowLock(flow, { u: 0.5, w: 0.5, profile: tapered(16, 0.6), steps: 10, ease: 1.3, inset: 0 }), url(deep)) +
    fill(folds.join(''), line, 0.4) +
    fill(lit.join(''), mix(shade, base, 0.6), 0.6)
  );
}

/* ---------- Wild ---------- */

/** A free lock along a hand-placed spine, `w` px at its widest. */
function ribbon(spine: readonly Pt[], w: number, profile: Profile = tapered(2.4, 0.9), steps = 7): string {
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const [x, y] = onCurve(spine, s);
    const [ax, ay] = onCurve(spine, s - 0.02);
    const [bx, by] = onCurve(spine, s + 0.02);
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const h = (w / 2) * profile(s);
    const nx = ((by - ay) / len) * h;
    const ny = (-(bx - ax) / len) * h;
    left.push([x + nx, y + ny]);
    right.push([x - nx, y - ny]);
  }
  return outline(left, right, w > 24 ? 1 : w > 8 ? 2 : 10);
}

/** Bend a spine more and more towards its tip, so copies of it fan out. */
const fan = (spine: readonly Pt[], dx: number, dy: number): Pt[] =>
  spine.map(([x, y], i) => {
    const s = (i / (spine.length - 1)) ** 1.6;
    return [x + dx * s, y + dy * s];
  });

/** A shaggy lock lying over the hair below it: contact shadow, body, shaded edge, lit facet, split end. */
function shag(ctx: ArtContext, g: Ramps, spine: readonly Pt[], w: number, rnd: Rnd): string {
  const side = rnd() > 0.5 ? 1 : -1;
  const split = fan(spine, rnd(10, 26) * side, rnd(-26, 14));
  const along = (ts: readonly number[], dx: number, dy: number): Pt[] =>
    ts.map((t): Pt => {
      const [x, y] = onCurve(spine, t);
      return [x + dx, y + dy];
    });
  const under = along([0, 0.2, 0.4, 0.6], 2, 8);
  return (
    fill(ribbon(under, w * 1.2, lens, 4), g.dark) +
    fill(ribbon(split, w * 0.62, blade, 5), g.dark) +
    fill(ribbon(spine, w, blade, 6), g.mid) +
    fill(ribbon(along([0.06, 0.32, 0.58, 0.84], w * 0.14, w * 0.2), w * 0.34, lens, 5), g.dark, 0.7) +
    fill(ribbon(along([0.05, 0.34, 0.62, 0.9], w * -0.05, w * -0.12), w * 0.34, lens, 5), g.light, 0.95) +
    fill(ribbon(fan(spine, rnd(-30, 30), rnd(-30, 20)), 4, lens, 4), ctx.hair.base)
  );
}

/** Straight hair that has been slept on: the flow wanders more the further it gets from the root. */
const frizzed =
  (flow: Flow, amp: number, seed: number): Flow =>
  (u, t) => {
    const [x, y] = flow(u, t);
    const a = amp * Math.min(1, t * 2.2);
    return [
      x + a * (Math.sin(t * 15 + u * 5 + seed) * 0.7 + Math.sin(t * 31 + u * 17 + seed * 2) * 0.3),
      y + a * 0.5 * Math.sin(t * 19 + u * 11 + seed),
    ];
  };

const WILD_LEFT: readonly Raw[] = [
  [[52, 322], [-10, 324], [-80, 334], [-156, 355], [-217, 426], [-228, 524], [-218, 616], [-212, 704], [-196, 800], [-182, 896], [-192, 984], [-160, 1050]],
  [[46, 226], [-40, 208], [-134, 232], [-214, 306], [-262, 412], [-276, 530], [-268, 646], [-272, 760], [-270, 866], [-248, 962], [-262, 1040], [-250, 1100]],
  [[34, 134], [-74, 104], [-180, 136], [-264, 226], [-308, 350], [-328, 490], [-316, 630], [-328, 766], [-350, 884], [-318, 984], [-336, 1052], [-372, 1096]],
];
const WILD_RIGHT: readonly Raw[] = [
  [[52, 322], [98, 326], [150, 350], [198, 404], [222, 476], [230, 566], [218, 664], [208, 760], [192, 860], [176, 940], [190, 1010], [158, 1062]],
  [[46, 226], [112, 206], [186, 240], [242, 318], [264, 420], [272, 546], [260, 664], [262, 776], [252, 876], [230, 956], [244, 1030], [216, 1092]],
  [[34, 134], [128, 108], [218, 146], [284, 238], [308, 356], [314, 520], [298, 660], [306, 790], [312, 890], [282, 970], [300, 1040], [330, 1080]],
];

type Clump = readonly [width: number, spine: Raw];

/** Dark clumps poking out from behind the head, filling the gaps between the front ones. */
const WILD_BEHIND: readonly Clump[] = [
  [60, [[-120, 230], [-230, 140], [-298, 82]]],
  [64, [[-200, 330], [-310, 250], [-376, 252]]],
  [64, [[-230, 470], [-319, 400], [-386, 408]]],
  [60, [[-230, 560], [-319, 550], [-393, 590]]],
  [64, [[-230, 700], [-319, 760], [-389, 800]]],
  [60, [[-220, 840], [-302, 910], [-341, 1000]]],
  [54, [[110, 230], [230, 130], [308, 92]]],
  [60, [[200, 330], [310, 250], [382, 300]]],
  [58, [[220, 560], [319, 560], [389, 520]]],
  [60, [[220, 740], [319, 780], [388, 780]]],
  [58, [[210, 860], [302, 930], [370, 930]]],
];
/** Shaggy locks over the front, drawn bottom tier first so the upper hair lies on top. */
const SHAG_LEFT: readonly Clump[] = [
  [46, [[-250, 760], [-255, 900], [-228, 1020], [-250, 1120]]],
  [44, [[-210, 700], [-196, 850], [-170, 960], [-186, 1060]]],
  [54, [[-267, 720], [-293, 850], [-327, 930], [-382, 960]]],
  [52, [[-260, 600], [-290, 730], [-319, 810], [-350, 880]]],
  [56, [[-250, 480], [-284, 600], [-329, 680], [-398, 706]]],
  [48, [[-236, 410], [-242, 540], [-250, 650], [-222, 770]]],
  [54, [[-190, 330], [-267, 420], [-319, 480], [-357, 570]]],
  [58, [[-150, 250], [-259, 310], [-327, 380], [-400, 384]]],
  [54, [[-100, 200], [-220, 220], [-293, 230], [-355, 176]]],
  [50, [[-50, 170], [-160, 150], [-230, 140], [-269, 84]]],
];
const SHAG_RIGHT: readonly Clump[] = [
  [46, [[250, 740], [260, 880], [236, 1000], [260, 1096]]],
  [44, [[206, 700], [204, 840], [176, 950], [196, 1040]]],
  [52, [[264, 700], [293, 820], [324, 900], [379, 1000]]],
  [48, [[240, 560], [260, 690], [250, 800], [272, 900]]],
  [52, [[250, 540], [293, 650], [336, 700], [388, 690]]],
];
/** Crown hair dragged sideways into the tangle, then the last flicks above it. */
const SHAG_CROWN: readonly Clump[] = [
  [46, [[130, 300], [196, 340], [240, 400], [284, 450]]],
  [50, [[110, 240], [196, 270], [250, 340], [293, 420]]],
  [50, [[90, 200], [200, 200], [278, 270], [302, 390]]],
  [46, [[70, 170], [180, 150], [267, 180], [348, 162]]],
  [40, [[50, 160], [130, 122], [190, 116], [236, 66]]],
];
/** Bed-head across the top: hair that ignores the part altogether. */
const SHAG_TOP: readonly Clump[] = [
  [44, [[120, 300], [40, 268], [-50, 270], [-128, 312]]],
  [48, [[-90, 232], [0, 200], [80, 214], [150, 262]]],
  [44, [[104, 186], [30, 158], [-60, 172], [-134, 214]]],
];
const COWLICKS: readonly Clump[] = [
  [34, [[-60, 170], [-110, 118], [-126, 84], [-160, 58]]],
  [34, [[-40, 170], [-74, 110], [-66, 72], [-30, 54]]],
  [40, [[0, 170], [-10, 104], [22, 62], [84, 60]]],
  [30, [[30, 170], [56, 122], [96, 104], [136, 122]]],
];

/** Broken little fringe hairs that fall between the pimples, never over them. */
const WISPS: readonly Clump[] = [
  [20, [[36, 304], [6, 330], [-8, 354], [8, 382]]],
  [17, [[-96, 316], [-126, 338], [-134, 358], [-122, 378]]],
  [14, [[-20, 310], [-34, 332], [-36, 348], [-26, 364]]],
  [18, [[88, 314], [114, 334], [120, 354], [108, 378]]],
  [14, [[150, 340], [164, 362], [164, 378], [154, 394]]],
];

function wildBack(ctx: ArtContext): string {
  const g = ramps(ctx, 'hairBackWild');
  const { shade, line, base } = ctx.hair;
  const deep = sid(ctx, 'hairBackWild', 'deep');
  const rnd = seeded(31);
  const mass = place(ctx, [
    [0, 130], [-150, 140], [-250, 230], [-290, 350], [-306, 470], [-290, 600], [-310, 730], [-290, 860], [-300, 950], [-230, 1040],
    [-120, 1004], [0, 1036], [104, 1000], [214, 1040], [286, 950], [270, 850], [296, 730], [280, 600], [300, 470], [290, 340], [240, 220], [140, 140], [0, 130],
  ]);
  const clumps = WILD_BEHIND.map(([w, raw]) => {
    const spine = place(ctx, raw);
    return (
      fill(ribbon(fan(spine, rnd(-20, 20), rnd(20, 44)), w * 0.7) + ribbon(fan(spine, rnd(-20, 20), rnd(-44, -20)), w * 0.6), shade) +
      fill(ribbon(spine, w), g.dark) +
      fill(ribbon(spine, w * 0.22, lens), base, 0.7)
    );
  });
  return (
    `<defs>${g.defs}${linear(deep, [{ o: 0, c: shade }, { o: 0.62, c: mix(shade, line, 0.55) }, { o: 1, c: mix(shade, line, 0.2) }])}</defs>` +
    flyaways(ctx, 56, 12) +
    clumps.join('') +
    fill(new Pen().move(mass[0] ?? [0, 0]).through(mass).close().d, url(deep))
  );
}

/** Static: fine strands standing off the outline in every direction. */
function flyaways(ctx: ArtContext, count: number, seed: number): string {
  const rnd = seeded(seed);
  const p = placer(ctx);
  const paths: string[] = [];
  for (let i = 0; i < count; i++) {
    // Round the head from lower left, over the crown, to lower right.
    const a = -0.22 * Math.PI + (i / (count - 1)) * 1.44 * Math.PI;
    const dir: Pt = [-Math.cos(a), -Math.sin(a) * 1.25];
    const r = rnd(230, 270);
    const reach = rnd(90, 165);
    const swing = rnd(35, 80) * (rnd() > 0.5 ? 1 : -1);
    const pt = (k: number, side: number): Pt => p(dir[0] * k - dir[1] * side * 0.7, 480 + dir[1] * k + dir[0] * side);
    const tip = pt(r + reach, swing);
    if (Math.abs(tip[0] - ctx.geo.cx) > 420 || tip[1] < 40) continue;
    paths.push(ribbon([pt(r, 0), pt(r + reach * 0.4, swing * -0.12), pt(r + reach * 0.8, swing * 0.3), tip], 4, tapered(1.3, 1), 4));
  }
  const half = Math.ceil(paths.length / 2);
  return fill(paths.slice(0, half).join(''), ctx.hair.base) + fill(paths.slice(half).join(''), ctx.hair.shade);
}

function wildSection(ctx: ArtContext, g: Ramps, guides: readonly Raw[], cuts: readonly number[], ends: readonly number[], seed: number): string {
  const rnd = seeded(seed);
  const flow = frizzed(comb(guides.map((raw) => place(ctx, raw))), 9, seed);
  const out: string[] = [fill(flowLock(flow, { u: 0.5, w: 0.5, t1: 0.74, profile: tapered(9, 0.6), steps: 13, inset: 0 }), g.dark)];
  for (let i = cuts.length - 2; i >= 0; i--) {
    const [a, b] = [cuts[i] ?? 0, cuts[i + 1] ?? 1];
    out.push(lock(ctx, g, flow, { a, b, end: ends[i] ?? 0.9, tip: tapered(5, 0.9), steps: 6, fine: 0 }, rnd));
  }
  // Strands that lost the plot and cross the others.
  const stray = Array.from({ length: 8 }, () => {
    const u = rnd(0.06, 0.94);
    return flowLock(flow, { u, uTip: u + rnd(-0.3, 0.3), w: 0.009, t0: rnd(0, 0.4), t1: rnd(0.6, 1), profile: lens, steps: 6 });
  });
  out.push(fill(stray.slice(0, 4).join(''), ctx.hair.light, 0.8), fill(stray.slice(4).join(''), ctx.hair.line, 0.4));
  return out.join('');
}

/** The tangle: strands doubling back through each other until nobody knows which is which. */
function tangle(ctx: ArtContext, g: Ramps, c: Pt, r: number, seed: number): string {
  const rnd = seeded(seed);
  const polar = (a: number, k: number): Pt => [c[0] + Math.cos(a) * r * k, c[1] + Math.sin(a) * r * k * 1.08];
  const lumps = [1, 0.9, 1.08, 0.94, 1.02, 0.88, 1.1, 0.95, 1].map((k, i) => polar((i / 8) * Math.PI * 2, k * 0.9));
  const out: string[] = [];
  // Loose ends spring out everywhere except across her face.
  const spikes = Array.from({ length: 9 }, (_, i) => {
    const a = -1.7 + i * 0.44 + rnd(-0.12, 0.12);
    return ribbon([polar(a, 0.7), polar(a + 0.12, 1.1), polar(a + rnd(-0.2, 0.4), rnd(1.22, 1.42))], rnd(12, 22), undefined, 5);
  });
  out.push(fill(spikes.join(''), g.mid));
  out.push(fill(new Pen().move(lumps[0] ?? c).through(lumps).close().d, ctx.hair.shade));
  const gap = mix(ctx.hair.shade, ctx.hair.line, 0.35);
  const fuzz: string[] = [];
  for (let i = 0; i < 12; i++) {
    let a = rnd(0, Math.PI * 2);
    const reach = i < 8 ? 1.02 : 0.88;
    const spine = Array.from({ length: i < 7 ? 5 : 4 }, (_, k) => {
      a += k % 2 ? rnd(0.7, 1.3) : rnd(1.7, 2.6);
      return polar(a, reach * (k === 2 ? rnd(0.2, 0.6) : rnd(0.72, 1.04)));
    });
    const w = rnd(17, 28);
    out.push(fill(ribbon(spine, w + 6, lens, 7), gap), fill(ribbon(spine, w, lens, 7), i % 4 === 1 ? g.dark : g.mid));
    out.push(fill(ribbon(spine.map(([x, y]) => [x - 2, y - 3] as const), w * 0.3, lens, 7), ctx.hair.light, 0.9));
    const b = rnd(-1.7, 1.9);
    fuzz.push(ribbon([polar(b, 0.8), polar(b + 0.15, 1.12), polar(b + rnd(-0.1, 0.5), rnd(1.2, 1.42))], 4, tapered(1.3, 1), 4));
  }
  out.push(fill(fuzz.join(''), ctx.hair.base));
  return out.join('');
}

/** One sad scrunchie hanging off a strand it was supposed to be holding. */
function hairTie(ctx: ArtContext, g: Ramps, from: Pt, c: Pt): string {
  const { base, trim } = ctx.robe;
  const deep = mix(trim, ctx.makeup.liner, 0.42);
  const cloth = sid(ctx, 'hairFrontWild', 'scrunchie');
  const lobes = 11;
  // A slumped, ruffled ring: `k` is the distance from the hole (0) to the outer frill (1).
  const spot = (a: number, k: number): Pt => {
    const rx = 15 + 23 * k;
    const ry = 20 + 25 * k + (Math.sin(a) > 0 ? 5 * k * Math.sin(a) : 0);
    const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry];
    return [c[0] + x * 0.98 - y * 0.2, c[1] + x * 0.2 + y * 0.98];
  };
  const ring = (k: number, frill: number): string => {
    const pts = Array.from({ length: lobes * 4 + 1 }, (_, i) => {
      const a = (i / (lobes * 4)) * Math.PI * 2;
      return spot(a, k + frill * Math.cos(a * lobes));
    });
    return new Pen().move(pts[0] ?? c).through(pts).close().d;
  };
  const pleats = Array.from({ length: lobes }, (_, i) => {
    const a = ((i + 0.5) / lobes) * Math.PI * 2;
    return ribbon([spot(a - 0.1, 0.02), spot(a + 0.02, 0.45), spot(a, 0.92)], 6.5, tapered(1.6, 1), 3);
  }).join('');
  const glints = Array.from({ length: lobes }, (_, i) => {
    const a = (i / lobes) * Math.PI * 2;
    return ribbon([spot(a - 0.13, 0.62), spot(a, 0.74), spot(a + 0.13, 0.62)], 5.5, lens, 3);
  }).join('');
  const top = spot(-Math.PI / 2, 0.5);
  const strand: Pt[] = [from, [from[0] + 34, from[1] + (top[1] - from[1]) * 0.4], [top[0] + 12, top[1] - 60], [top[0] + 3, top[1] - 16], [top[0] - 4, top[1] + 10]];
  const tail: Pt[] = [[top[0] + 5, top[1] - 26], [top[0] - 9, top[1] - 4], [top[0] - 5, top[1] + 24], [top[0] - 14, top[1] + 66]];
  return (
    `<defs>${linear(cloth, [{ o: 0, c: mix(trim, base, 0.45) }, { o: 0.45, c: trim }, { o: 1, c: mix(trim, deep, 0.4) }])}</defs>` +
    fill(ribbon(strand, 22, tapered(6, 0.35), 8), g.dark) +
    fill(ribbon(strand, 15, tapered(6, 0.35), 8), g.mid) +
    fill(ribbon(strand.map(([x, y]) => [x - 2, y] as const), 5, lens, 7), ctx.hair.light) +
    `<path fill-rule="evenodd" d="${ring(1, 0.13)}${ring(0, -0.06)}" fill="${url(cloth)}"/>` +
    fill(pleats, deep, 0.6) +
    fill(glints, base, 0.75) +
    stroke(ring(0.02, -0.06), deep, 3, 0.7) +
    fill(ribbon(fan(tail, 22, -6), 12, blade), g.dark) +
    fill(ribbon(tail, 17, tapered(2.6, 0.9)), g.mid) +
    fill(ribbon(tail.map(([x, y]) => [x - 1.5, y] as const), 5, lens, 5), ctx.hair.light)
  );
}

function wildFront(ctx: ArtContext): string {
  const layer = 'hairFrontWild';
  const g = ramps(ctx, layer);
  const rnd = seeded(77);
  const edge = (raw: Raw | undefined): Pt[] => place(ctx, (raw ?? []).slice(0, 7));
  // The knot sits beside the brow tail, just clear of it, whatever the face width.
  const size = 84;
  const { tail, thickness } = ctx.geo.brows.right;
  const knot: Pt = [tail.x + thickness * 1.1 + size * 1.2, tail.y - 28];
  const clearOfPimples = ([w, raw]: Clump): boolean =>
    place(ctx, raw).every(([x, y]) => ctx.geo.pimples.every((q) => Math.hypot(q.x - x, q.y - y) > q.r + w / 2 + 2));
  const shags = (list: readonly Clump[]): string => list.map(([w, raw]) => shag(ctx, g, place(ctx, raw), w, rnd)).join('');
  return (
    `<defs>${g.defs}</defs>` +
    castShadow(ctx, layer, [edge(WILD_LEFT[0]), edge(WILD_RIGHT[0])]) +
    shags(COWLICKS) +
    wildSection(ctx, g, WILD_RIGHT, [0, 0.24, 0.44, 0.7, 1], [0.92, 0.8, 0.98, 0.86], 3) +
    wildSection(ctx, g, WILD_LEFT, [0, 0.18, 0.34, 0.55, 0.72, 1], [0.86, 0.98, 0.8, 1, 0.9], 9) +
    shags(SHAG_RIGHT) +
    shags(SHAG_LEFT) +
    shags(SHAG_CROWN) +
    shags(SHAG_TOP) +
    shags(WISPS.filter(clearOfPimples)) +
    hairTie(ctx, g, [knot[0] + 4, knot[1] + 62], [knot[0] + 30, knot[1] + 338]) +
    tangle(ctx, g, knot, size, 3)
  );
}

/* ---------- Module ---------- */

const BACK: Rect = { x: 16, y: 28, w: 868, h: 1034 };
const FRONT: Rect = { x: 4, y: 24, w: 894, h: 1116 };

export const straightHair: HairModule = {
  backBounds: () => BACK,
  frontBounds: () => FRONT,
  back: (ctx, state) => (state === 'wild' ? wildBack(ctx) : styledBack(ctx)),
  front: (ctx, state) => (state === 'wild' ? wildFront(ctx) : styledFront(ctx)),
};
