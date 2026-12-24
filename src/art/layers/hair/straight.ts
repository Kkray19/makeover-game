/**
 * Straight hair: the styled look (a fresh blowout: lifted roots, an S-curve down each side, layers
 * that end in pointed locks, cut to `ctx.hair.style`) and the wild look (straight hair on a very bad
 * day: frizz, cowlicks, one big tangle, one sad hair tie).
 *
 * Everything is combed from "flows": a few hand-placed guide strands per section, interpolated so
 * bodies, strand lines and shine all follow the same hair direction. The styled lengths are single
 * brushed locks, each with its own shaded edge, lit face and shine.
 *
 * @author Krish Kowli
 */
import { hexToRgb, luminance, mix, rgbToHex } from '../../color';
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

const strandPath = (pts: readonly Pt[], grain = 1): string => new Pen(grain).move(pts[0] ?? [0, 0]).through(pts).d;

/** A strand that tapers to a point at both ends: two curves, no stroke. */
function sliver(pts: readonly Pt[], w: number, grain = 2): string {
  const edge = (h: number): Pt[] =>
    pts.map(([x, y], i): Pt => {
      if (i === 0 || i === pts.length - 1) return [x, y];
      const [a, b] = [at(pts, i - 1), at(pts, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [x + ((b[1] - a[1]) / len) * h, y - ((b[0] - a[0]) / len) * h];
    });
  return outline(edge(w / 2), edge(-w / 2), grain);
}

/* ---------- Locks ---------- */

/** Full at the root, a soft point at the tip. Higher `hold` keeps the lock wide for longer. */
const tapered =
  (hold = 4, soft = 0.8): Profile =>
  (s) =>
    Math.pow(Math.max(0, 1 - Math.pow(s, hold)), soft);
/** Pointed at both ends. */
const lens: Profile = (s) => Math.pow(Math.max(0, Math.sin(Math.PI * s)), 0.8);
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
}

/** A lock of hair that follows a flow. */
function flowLock(flow: Flow, { u, uTip = u, w, t0 = 0, t1 = 1, profile = tapered(), steps = 9, inset = 0.02 }: FlowLock): string {
  const keep = (v: number): number => Math.max(inset, Math.min(1 - inset, v));
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const t = t0 + (t1 - t0) * s;
    const mid = u + (uTip - u) * s;
    const h = w * profile(s);
    left.push(flow(keep(mid - h), t));
    right.push(flow(keep(mid + h), t));
  }
  return outline(left, right, 2);
}

/** A free lock along a hand-placed spine, `w` px at its widest. */
function ribbon(spine: readonly Pt[], w: number, profile: Profile = tapered(2.4, 0.9), steps = 7): string {
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const [x, y] = onCurve(spine, s);
    const [nx, ny] = normalAt(spine, s);
    const h = (w / 2) * profile(s);
    left.push([x + nx * h, y + ny * h]);
    right.push([x - nx * h, y - ny * h]);
  }
  return outline(left, right, w > 8 ? 1 : 10);
}

/** Unit normal of a spine: on its left when travelling root to tip. */
function normalAt(spine: readonly Pt[], s: number): Pt {
  const [ax, ay] = onCurve(spine, s - 0.02);
  const [bx, by] = onCurve(spine, s + 0.02);
  const len = Math.hypot(bx - ax, by - ay) || 1;
  return [(by - ay) / len, -(bx - ax) / len];
}

/* ---------- Markup ---------- */

const fill = (d: string, color: string, opacity = 1): string =>
  `<path d="${d}" fill="${color}"${opacity < 1 ? ` fill-opacity="${n(opacity)}"` : ''}/>`;
const stroke = (d: string, color: string, width: number, opacity = 1): string =>
  `<path d="${d}" fill="none" stroke-linecap="round" stroke="${color}" stroke-width="${n(width)}"${opacity < 1 ? ` stroke-opacity="${n(opacity)}"` : ''}/>`;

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

/** Hair falling beside the cheek starts just inside the face outline, so it covers the ear, then eases off the jaw. */
const hug = (ctx: ArtContext, pts: readonly Pt[]): Pt[] =>
  pts.map(([x, y]) => {
    if (y < 484 || y > 690) return [x, y];
    const ease = Math.max(0, Math.min(1, (y - 600) / 80));
    const reach = Math.min(Math.abs(x - ctx.geo.cx), ctx.geo.faceHalfWidthAt(y) - 9 + 22 * ease * ease * (3 - 2 * ease));
    return [ctx.geo.cx + Math.sign(x - ctx.geo.cx) * reach, y];
  });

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
      [1100, mix(base, shade, 0.5)],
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

/** Strand colours from the gap between strands up to the lit rim. */
interface Tones {
  gap: string;
  low: string;
  high: string;
  rim: string;
}

/** The darker the hair, the more its lit strands borrow from the sheen: otherwise they vanish. */
function tones({ hair }: ArtContext, behind = false): Tones {
  const { base, shade, light, shine, line } = hair;
  const dark = 1 - Math.min(1, luminance(base) / 0.2);
  const rim = mix(light, shine, 0.25 + 0.4 * dark);
  if (behind) return { gap: line, low: mix(shade, line, 0.5), high: mix(shade, base, 0.75), rim: mix(base, rim, 0.45) };
  return { gap: mix(shade, line, 0.7), low: shade, high: light, rim };
}

interface Combing {
  count: number;
  /** Where strands start and stop along the flow. */
  from?: readonly [number, number];
  to?: readonly [number, number];
  /** Part of the section they cover. */
  across?: readonly [number, number];
  drift?: number;
  steps?: number;
  /** Set to get tapered strands to fill, this wide; otherwise the path is for stroking. */
  taper?: number;
  /** Scales `to`, so strands can follow an uneven hem. */
  hem?: (u: number) => number;
}

/** Many fine strands along a flow, as one path. */
function strands(flow: Flow, rnd: Rnd, { count, from = [0, 0], to = [0.7, 0.96], across = [0.02, 0.98], drift = 0.02, steps = 6, taper, hem = () => 1 }: Combing): string {
  const [lo, hi] = across;
  const keep = (v: number): number => Math.max(lo, Math.min(hi, v));
  return Array.from({ length: count }, (_, i) => {
    const u = lo + ((i + rnd()) / count) * (hi - lo);
    const [du, t0, t1] = [rnd(-drift, drift), rnd(...from), rnd(...to) * hem(u)];
    const pts = Array.from({ length: steps + 1 }, (_, k) => flow(keep(u + (du * k) / steps), t0 + ((t1 - t0) * k) / steps));
    return taper ? sliver(pts, taper * rnd(0.7, 1.4)) : strandPath(pts);
  }).join('');
}

/** A whole section as one shape from the part (t = 0) down to its hem, `hem(u)` along the flow. */
function curtain(flow: Flow, hem: (u: number) => number, steps = 13): string {
  const side = (u: number): Pt[] => Array.from({ length: steps }, (_, i) => flow(u, (i / steps) * hem(u)));
  const ends = Array.from({ length: 15 }, (_, i) => flow(i / 14, hem(i / 14)));
  const pts = [...side(0), ...ends, ...side(1).reverse()];
  return new Pen(4).move(pts[0] ?? [0, 0]).through(pts).close().d;
}

/* ---------- Styled: a fresh blowout ---------- */

/** Guides are drawn for a part on the viewer's right and mirrored for a left one. Below here, length applies. */
const JAW_Y = 640;

interface Blowout {
  /** Places guide points: part side, length and bounce applied. */
  at: (raw: Raw) => Pt[];
  /** 1 = as drawn, less = sleeker. */
  bounce: number;
}

function blowout(ctx: ArtContext): Blowout {
  const { part, length, fringe } = ctx.hair.style;
  const dir = part === 'right' ? 1 : -1;
  const stretch = 1 + (length - 1) * 1.7;
  const bounce = fringe ? 1.1 : 0.72;
  const at = (raw: Raw): Pt[] => place(ctx, raw.map(([dx, y]) => [dx * dir, y > JAW_Y ? JAW_Y + (y - JAW_Y) * stretch : y] as const));
  return { at, bounce };
}

/** Jaw to hem: in at the neck, out over the collar, ends turned under. `x` is the column it hangs from. */
const lengths = (side: 1 | -1, x: number, tip: number, bounce: number): Raw =>
  ([[x - 26 * bounce, 732], [x - 13 * bounce, 822], [x + 17 * bounce, 904], [x + 8 * bounce, 978], [tip, 1036]] as const).map(([dx, y]) => [dx * side, y] as const);

/** Guide strands from the part to the jaw, face edge first, silhouette last. The roots lift off the part. */
const HEAVY: readonly Raw[] = [
  [[66, 304], [0, 316], [-84, 343], [-156, 390], [-203, 458], [-214, 545], [-206, 640]],
  [[60, 206], [-28, 192], [-122, 226], [-200, 308], [-246, 412], [-259, 530], [-248, 640]],
  [[52, 98], [-30, 86], [-140, 110], [-230, 202], [-280, 334], [-299, 478], [-291, 620]],
];
const LIGHT: readonly Raw[] = [
  [[66, 304], [100, 319], [150, 350], [192, 400], [211, 466], [216, 548], [206, 640]],
  [[60, 206], [122, 200], [188, 246], [236, 332], [257, 432], [263, 535], [248, 640]],
  [[52, 98], [116, 88], [198, 124], [259, 220], [290, 348], [301, 486], [291, 620]],
];
const COLUMNS: readonly (readonly [x: number, tip: number])[] = [[190, 124], [236, 176], [284, 230]];

/** Shorter layers over each side: one ends at the jaw, one at the collarbone, one on the shoulder. */
type Layered = readonly [width: number, spine: Raw];
const LAYERS: readonly Layered[] = [
  // Widths are at the fullest point; the last one is drawn over the jaw (see `hugJaw`).
  [50, [[222, 330], [262, 450], [272, 580], [252, 706], [246, 810], [262, 886], [226, 962]]],
  [46, [[186, 348], [236, 462], [244, 590], [214, 704], [204, 790], [204, 850], [158, 902]]],
  [42, [[152, 312], [218, 398], [241, 490], [234, 586], [204, 664], [166, 712], [137, 742]]],
];
/** Loose tips that leave the silhouette. */
const TIPS_HEAVY: readonly Layered[] = [
  [20, [[-276, 560], [-290, 680], [-300, 760], [-346, 816]]],
  [24, [[-262, 760], [-288, 860], [-318, 930], [-364, 950]]],
  [20, [[-250, 850], [-284, 940], [-296, 1000], [-330, 1040]]],
];
const TIPS_LIGHT: readonly Layered[] = [
  [18, [[280, 620], [292, 720], [306, 800], [352, 856]]],
  [24, [[262, 790], [292, 890], [314, 958], [356, 986]]],
];
/** Curtain fringe, shortest hair (by the part) to longest: it sweeps over the forehead and stops above the brows. */
const FRINGE_HEAVY: readonly Raw[] = [
  [[63, 296], [55, 322], [40, 348], [14, 376]],
  [[62, 276], [22, 316], [-34, 352], [-102, 378]],
  [[58, 254], [-12, 304], [-104, 356], [-190, 396]],
];
const FRINGE_LIGHT: readonly Raw[] = [
  [[66, 296], [73, 322], [88, 348], [112, 376]],
  [[67, 276], [94, 314], [126, 350], [166, 382]],
  [[70, 254], [118, 302], [166, 350], [206, 402]],
];
/** The longest fringe hair clears the brow tail and melts into the front layers. */
const FRINGE_LONG: readonly Layered[] = [
  [34, [[34, 262], [-58, 326], [-152, 390], [-212, 462], [-230, 548], [-248, 628]]],
  [30, [[82, 262], [142, 330], [200, 402], [228, 474], [242, 552], [260, 628]]],
];

/** The part, from just inside the forehead up to the crown. Both looks share it. */
const part = (crown: number): Raw => [[67.5, 313], [64.5, 268], [59.5, 212], [52, crown]];

/** Clean hair: on cool dark shades the shine turns a soft blue-black instead of violet-grey. */
function washed(ctx: ArtContext): ArtContext {
  const { hair } = ctx;
  const cool = (hex: string, amount: number): string => {
    const [r, g, b] = hexToRgb(hex);
    return b > r ? mix(hex, rgbToHex([r * 0.74, g * 0.87, b * 0.88]), amount) : hex;
  };
  return { ...ctx, hair: { ...hair, base: cool(hair.base, 0.5), light: cool(hair.light, 0.9), shine: cool(hair.shine, 1) } };
}

interface Satin extends Ramps {
  /** The same values fading in from nothing below the temple, for locks that grow out of the hair above. */
  melt: { mid: string; light: string; dark: string; rim: string };
  tone: Tones;
  shade: string;
  shine: string;
  /** Shine that fades out both ways from a ring following the curve of the head. */
  rings: readonly string[];
}

function satin(ctx: ArtContext, layer: LayerId): Satin {
  const { geo, hair } = ctx;
  const g = ramps(ctx, layer);
  const k = geo.faceHalfWidthAt(452) / 228;
  const tone = tones(ctx);
  const shine = mix(hair.shine, hair.light, 0.15);
  const falloff = [[-1, 0], [-0.5, 0.42], [0, 1], [0.45, 0.42], [1, 0]] as const;
  const sizes = [0.955, 1, 1.04];
  const ids = sizes.map((_, i) => sid(ctx, layer, `ring${i}`));
  const ring = (id: string, scale: number): string => {
    const stops = falloff.map(([o, a]) => `<stop offset="${((1 + o * 0.13) / 1.2).toFixed(3)}" stop-color="${shine}" stop-opacity="${a}"/>`).join('');
    return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1.2" gradientTransform="translate(${geo.cx} 604) scale(${n(376 * k * scale)} ${n(392 * scale)})">${stops}</radialGradient>`;
  };
  const melt = (name: string, top: number, color: string, low: string): [string, string] => {
    const id = sid(ctx, layer, `melt-${name}`);
    return [url(id), linear(id, [{ o: 0, c: color, a: 0 }, { o: 0.3, c: color }, { o: 1, c: low }], 0, top, 0, top + 540, true)];
  };
  const [mid, midDef] = melt('mid', 410, mix(hair.base, hair.light, 0.15), hair.base);
  const [light, lightDef] = melt('light', 520, hair.light, mix(hair.base, hair.light, 0.3));
  const [dark, darkDef] = melt('dark', 520, mix(hair.base, hair.shade, 0.8), hair.shade);
  const [rim, rimDef] = melt('rim', 540, tone.rim, tone.rim);
  return {
    ...g,
    melt: { mid, light, dark, rim },
    defs: g.defs + midDef + lightDef + darkDef + rimDef + ids.map((id, i) => ring(id, sizes[i] ?? 1)).join(''),
    rings: ids.map(url),
    shine,
    shade: hair.shade,
    tone,
  };
}

/** A band inside a lock, between two fractions of its width (-1 and 1 are the edges), pointed at both ends. */
function facet(spine: readonly Pt[], w: number, shape: Profile, across: readonly [number, number], along: readonly [number, number], steps = 5): string {
  const [left, right]: [Pt[], Pt[]] = [[], []];
  for (let i = 0; i <= steps; i++) {
    const q = i / steps;
    const s = along[0] + (along[1] - along[0]) * q;
    const [x, y] = onCurve(spine, s);
    const [nx, ny] = normalAt(spine, s);
    const h = (w / 2) * shape(s);
    const c = (across[0] + across[1]) / 2;
    const e = ((across[1] - across[0]) / 2) * Math.max(0, Math.sin(Math.PI * q)) ** 0.7;
    left.push([x + nx * h * (c - e), y + ny * h * (c - e)]);
    right.push([x + nx * h * (c + e), y + ny * h * (c + e)]);
  }
  return outline(left, right, (across[1] - across[0]) * w > 18 ? 1 : 2);
}

/** Eases out of the hair above it, stays full, then narrows to one clean point. */
const lick: Profile = (s) => Math.min(1, Math.pow(s * 2.6, 0.75)) * Math.pow(Math.max(0, 1 - Math.pow(s, 2.3)), 0.95);

interface LockLook {
  /** Where along the lock its highlight sits. */
  glint?: number;
  /** Strength of the shadow it drops on the hair under it. It stops short of the tip, which hangs free. */
  drop?: number;
  /** Grows out of the hair above: its values fade in below the temple. */
  melts?: boolean;
  /** Lies underneath: dark, with no shine. */
  under?: boolean;
}

/** One brushed lock: drop shadow, body, a turned-away edge, a lit face, fine strands and its own shine. */
function lock(g: Satin, spine: readonly Pt[], w: number, rnd: Rnd, { glint = 0.45, drop = 0.34, melts = false, under = false }: LockLook = {}): string {
  const [mx, my] = normalAt(spine, 0.55);
  const lit = mx * 0.5 + my * 0.85 > 0 ? -1 : 1;
  const [light, dark, low, rim] = melts ? [g.melt.light, g.melt.dark, g.melt.dark, g.melt.rim] : [g.light, g.dark, g.tone.low, g.tone.rim];
  const band = (lo: number, hi: number, a: number, b: number, steps = 3): string => facet(spine, w, lick, [lo * lit, hi * lit], [a, b], steps);
  const fine = (count: number, color: string, opacity: number): string => {
    const lines = Array.from({ length: count }, (_, i) => {
      const o = -0.76 + ((i + rnd(0.1, 0.9)) / count) * 1.52;
      const [t0, t1] = [melts ? rnd(0.02, 0.12) : rnd(0.04, 0.24), under ? rnd(0.68, 0.8) : rnd(0.76, 0.9)];
      return strandPath(
        Array.from({ length: 5 }, (_, k): Pt => {
          const s = t0 + ((t1 - t0) * k) / 4;
          const [[x, y], [nx, ny]] = [onCurve(spine, s), normalAt(spine, s)];
          const h = (w / 2) * lick(s) * o;
          return [x + nx * h, y + ny * h];
        }),
        2,
      );
    });
    return stroke(lines.join(''), color, 1.5, opacity);
  };
  const body = fill(ribbon(spine, w, lick, 7), under ? dark : melts ? g.melt.mid : g.mid);
  if (under) return body + fine(3, low, 0.6) + fine(3, light, 0.55);
  const glints = Math.max(2, Math.round(w / 12));
  const shines = Array.from({ length: glints }, (_, i) => {
    const o = -0.32 + ((i + rnd(0.2, 0.8)) / glints) * 0.98;
    const mid = glint + rnd(-0.05, 0.05);
    const reach = rnd(0.12, 0.21);
    return band(o, o + rnd(3.5, 7) / w, mid - reach, mid + reach, 2);
  }).join('');
  const many = Math.max(2, Math.round(w / 11));
  const small = w < 26;
  const shadow = facet(spine.map(([x, y]): Pt => [x, y + w * 0.17]), w * 1.06, lick, [-1, 1], [melts ? 0.4 : 0.04, 0.8], 4);
  return (
    (drop ? fill(shadow, g.shade, drop) : '') +
    body +
    fill(band(-0.94, -0.3, 0.04, 0.95, 4), dark, 0.5) +
    (small ? '' : fill(band(-0.94, -0.62, melts ? 0.34 : 0.1, 0.93, 4), g.shade, 0.4)) +
    fill(band(-0.16, 0.8, 0.04, 0.94, 4), light, 0.75) +
    (small ? '' : fine(many, low, 0.5)) +
    fine(many, rim, 0.45) +
    (small ? '' : fill(band(-0.2, 0.74, glint - 0.26, glint + 0.26), g.shine, 0.28)) +
    fill(shines, g.shine, 0.7)
  );
}

/** Spine of a lock that rides a section's flow. */
const ride = (flow: Flow, [u0, u1]: readonly [number, number], [t0, t1]: readonly [number, number], count = 6): Pt[] =>
  Array.from({ length: count + 1 }, (_, i) => flow(u0 + ((u1 - u0) * i) / count, t0 + ((t1 - t0) * i) / count));

/** The pointed ends of a side, back tier first: across the section, width, and where each starts and stops. */
const ENDS: readonly (readonly [u: number, uTip: number, w: number, t0: number, t1: number])[] = [
  [0.3, 0.34, 46, 0.52, 0.965],
  [0.62, 0.62, 46, 0.52, 0.975],
  [0.1, 0.06, 38, 0.5, 0.93],
  [0.88, 0.95, 44, 0.48, 0.955],
  [0.7, 0.76, 46, 0.46, 1],
  [0.2, 0.18, 42, 0.46, 0.985],
  [0.46, 0.48, 50, 0.44, 1.02],
];

interface Side {
  flow: Flow;
  edge: readonly Pt[];
  ends: readonly Pt[][];
}

function side(ctx: ArtContext, style: Blowout, tops: readonly Raw[], dir: 1 | -1): Side {
  const guides = tops.map((top, i) => style.at([...top, ...lengths(dir, ...(COLUMNS[i] ?? [236, 176]), style.bounce)]));
  const [face = [], ...outer] = guides;
  const flow = comb([hug(ctx, face), ...outer]);
  return { flow, edge: face, ends: ENDS.map(([u, uTip, , t0, t1]) => ride(flow, [u, uTip], [t0, t1])) };
}

/** One side of the head, part to hem. */
function styledSection(g: Satin, { flow, ends }: Side, seed: number): string {
  const rnd = seeded(seed);
  const hem = (u: number): number => 0.8 + 0.02 * Math.sin(u * 11 + 1);
  const panels = (count: number, w: number): string =>
    Array.from({ length: count }, (_, i) => {
      const u = 0.06 + ((i + rnd(0.15, 0.85)) / count) * 0.88;
      return flowLock(flow, { u, uTip: u + rnd(-0.05, 0.05), w: w * rnd(0.6, 1.4), t0: rnd(0, 0.1), t1: rnd(0.7, 0.8), profile: lens, steps: 5 });
    }).join('');
  // Nested slivers along an edge: a smooth turn away from the light.
  const turn = (u: number, widths: readonly number[], t0: number, t1: number): string =>
    widths.map((w) => fill(flowLock(flow, { u: u ? 1 - w / 2 : w / 2, w: w / 2, t0, t1, profile: (s) => Math.sin(Math.PI * s) ** 0.45, steps: 8, inset: 0 }), g.shade, 0.2)).join('');
  // Feathered shadow where the hair leaves the part.
  const roots = (count: number, w: number, reach: number): string =>
    Array.from({ length: count }, (_, i) => flowLock(flow, { u: (i + rnd(0.2, 0.8)) / count, w: w * rnd(0.6, 1.4), t1: reach * rnd(0.45, 1.2), profile: tapered(1.1, 1.1), steps: 2 })).join('');
  const caught = ([[11, 5.5], [13, 3.4], [12, 2]] as const).map(([count, taper], i) => fill(strands(flow, rnd, { count, to: [0.42, 0.54], steps: 4, taper }), g.rings[i] ?? '', 0.8)).join('');
  const halo = flowLock(flow, { u: 0.5, w: 0.5, t1: 0.5, profile: () => 1, steps: 7, inset: 0 });
  return (
    fill(curtain(flow, hem), g.mid) +
    fill(panels(6, 0.055), g.dark, 0.5) +
    fill(panels(5, 0.05), g.light, 0.55) +
    turn(1, [0.4, 0.26, 0.13], 0.08, 0.86) +
    turn(0, [0.24, 0.13], 0.3, 0.84) +
    stroke(strands(flow, rnd, { count: 14, to: [0.7, 0.82], steps: 5 }), g.tone.low, 2, 0.5) +
    stroke(strands(flow, rnd, { count: 14, to: [0.7, 0.82], steps: 5 }), g.tone.high, 1.8, 0.5) +
    stroke(strands(flow, rnd, { count: 10, to: [0.7, 0.82], steps: 5 }), g.tone.gap, 1.1, 0.4) +
    stroke(strands(flow, rnd, { count: 11, from: [0.02, 0.3], to: [0.6, 0.8], steps: 4 }), g.tone.rim, 1.5, 0.45) +
    fill(halo, g.rings[1] ?? '', 0.36) +
    caught +
    fill(roots(16, 0.044, 0.16), g.shade, 0.42) +
    fill(roots(20, 0.034, 0.07), g.shade, 0.5) +
    ends.map((spine, i) => lock(g, spine, ENDS[i]?.[2] ?? 40, rnd, { under: i < 3, melts: true, glint: 0.54 + 0.08 * (i % 2) })).join('')
  );
}

/** The part: an unbroken sliver of scalp that opens softly into the forehead and fades out at the crown. */
function parting(ctx: ArtContext, layer: LayerId, line: readonly Pt[], w: number, show: number, rnd: Rnd): string {
  const { skin, hair } = ctx;
  const id = sid(ctx, layer, 'scalp');
  const [front, top] = [line[0] ?? [0, 0], line[line.length - 1] ?? [0, 0]];
  const tone = tones(ctx);
  // Opens like a narrow funnel at the hairline, then thins to nothing.
  const funnel: Profile = (s) => 0.95 - 0.7 * s + 1.5 * Math.max(0, 1 - s / 0.16) ** 2;
  // A few stray hairs lie slantwise over it, sheer enough that the scalp shows through.
  const across = (spots: readonly number[], width: number): string =>
    spots
      .map((spot, i) => {
        const [x, y] = onCurve(line, spot + rnd(-0.03, 0.03));
        const s = i % 2 ? 1 : -1;
        return sliver([[x - s * rnd(7, 11), y - rnd(5, 9)], [x + s * rnd(20, 30), y - rnd(0, 3)], [x + s * rnd(72, 98), y + rnd(9, 17)]], width);
      })
      .join('');
  const seam = Array.from({ length: 6 }, (_, i) => onCurve(line, 0.07 + i * 0.186));
  return (
    `<defs>${linear(
      id,
      [
        { o: 0, c: mix(skin.base, skin.shade, 0.3), a: 0 },
        { o: 0.09, c: mix(skin.base, skin.shade, 0.35), a: 0.85 * show },
        { o: 0.3, c: mix(skin.base, hair.base, 0.3), a: 0.95 * show },
        { o: 0.62, c: mix(skin.shade, hair.base, 0.45), a: 0.75 * show },
        { o: 0.95, c: mix(skin.shade, hair.shade, 0.7), a: 0 },
      ],
      0,
      front[1],
      0,
      top[1],
      true,
    )}</defs>` +
    [5.6, 4.4, 3.2, 2.2].map((k) => fill(ribbon(seam, w * k, lens, 8), hair.shade, 0.17)).join('') +
    [1.9, 1.45].map((k) => fill(ribbon(line, w * k, funnel, 10), url(id), 0.22)).join('') +
    fill(ribbon(line, w, funnel, 10), url(id)) +
    fill(across([0.34, 0.6], 1.8), tone.low, 0.6) +
    fill(across([0.22, 0.5], 1.7), tone.high, 0.6)
  );
}

/** Fine new growth along a hairline, so hair grows out of the skin instead of ending in an edge. */
function babyHairs(ctx: ArtContext, flow: Flow, rnd: Rnd, count: number, t0: number, t1: number): string {
  const hairs = Array.from({ length: count }, (_, i) => {
    const t = t0 + ((i + rnd()) / count) * (t1 - t0);
    return sliver([flow(-rnd(0.012, 0.045), t), flow(-0.005, t + 0.045), flow(rnd(0.03, 0.07), t + rnd(0.09, 0.13))], 1.4);
  }).join('');
  return fill(hairs, ctx.hair.base, 0.6);
}

/** Soft shadow the hair casts on the face and ears: one blurred stroke, clipped to the skin. */
function castShadow(ctx: ArtContext, layer: LayerId, edges: readonly (readonly Pt[])[], w = 30, opacity = 0.36): string {
  const [clip, blur] = [sid(ctx, layer, 'face'), sid(ctx, layer, 'soft')];
  const { face, ears, cx } = ctx.geo;
  // Three separate shapes: joined into one path, their overlaps cancel out and leave holes.
  const skin = [face.d, ears.left.d, ears.right.d].map((d) => `<path d="${d}"/>`).join('');
  const d = edges.map((e) => strandPath(e.map(([x, y]): Pt => [x + 3, y + 7]))).join('');
  return (
    `<defs><clipPath id="${clip}">${skin}</clipPath>` +
    `<filter id="${blur}" filterUnits="userSpaceOnUse" x="${n(cx - 330)}" y="220" width="660" height="620" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="11"/></filter></defs>` +
    `<g clip-path="${url(clip)}"><g filter="${url(blur)}">${stroke(d, ctx.skin.deep, w, opacity)}</g></g>`
  );
}

/** Soft shadow each lock drops on the robe, kept inside the shoulder line so none lands on the wall. */
function robeShadow(ctx: ArtContext, layer: LayerId, locks: string): string {
  const [clip, blur] = [sid(ctx, layer, 'robe'), sid(ctx, layer, 'rest')];
  const { cx, neck, stage } = ctx.geo;
  const base = Math.max(...neck.poly.map((q) => q.y));
  const shoulder = `M${cx - 406} ${stage.h}C${cx - 394} ${base + 128} ${cx - 360} ${base + 50} ${cx - 304} ${base + 8}C${cx - 260} ${base - 28} ${cx - 220} ${base - 42} ${cx - 196} ${base - 46}L${cx - 150} ${base - 104}H${cx + 150}L${cx + 196} ${base - 46}C${cx + 220} ${base - 42} ${cx + 260} ${base - 28} ${cx + 304} ${base + 8}C${cx + 360} ${base + 50} ${cx + 394} ${base + 128} ${cx + 406} ${stage.h}Z`;
  return (
    `<defs><clipPath id="${clip}"><path d="${shoulder}"/></clipPath>` +
    `<filter id="${blur}" filterUnits="userSpaceOnUse" x="${cx - 400}" y="820" width="800" height="${stage.h - 820}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="6"/></filter></defs>` +
    `<g clip-path="${url(clip)}"><g filter="${url(blur)}"><path transform="translate(7 13)" d="${locks}" fill="${mix(ctx.robe.shade, ctx.hair.shade, 0.5)}" fill-opacity=".6"/></g></g>`
  );
}

function styledFront(plain: ArtContext): string {
  const ctx = washed(plain);
  const layer = 'hairFrontStyled';
  const g = satin(ctx, layer);
  const rnd = seeded(41);
  const style = blowout(ctx);
  const [heavy, light] = [side(ctx, style, HEAVY, -1), side(ctx, style, LIGHT, 1)];
  // Loose tips reach further out the bouncier the blowout.
  const loosen = (raw: Raw): Raw => raw.map(([dx, y]) => [Math.sign(dx) * (Math.abs(dx) > 284 ? 284 + (Math.abs(dx) - 284) * style.bounce : Math.abs(dx)), y] as const);
  const spines = (list: readonly Layered[]): (readonly [number, Pt[]])[] => list.map(([w, raw]) => [w, style.at(loosen(raw))] as const);
  // The shortest layer runs alongside her own jaw without cutting into it, so the cheek stays one curve.
  const { cx, faceHalfWidthAt } = ctx.geo;
  const hugJaw = (pts: readonly Pt[]): Pt[] =>
    pts.map(([x, y]) => (y > 560 && y < 720 ? [cx + Math.sign(x - cx) * Math.min(Math.abs(x - cx), faceHalfWidthAt(y) + 22), y] : [x, y]));
  const flip = (raw: Raw): Raw => raw.map(([dx, y]) => [-dx, y] as const);
  const draw = (list: readonly (readonly [number, Pt[]])[], look?: LockLook): string => list.map(([w, spine]) => lock(g, spine, w, rnd, look)).join('');
  const [tipsHeavy, tipsLight] = [spines(TIPS_HEAVY), spines(TIPS_LIGHT)];
  const resting = [...heavy.ends, ...light.ends].map((s, i) => ribbon(s, ENDS[i % ENDS.length]?.[2] ?? 40, lick, 4)).join('') + [...tipsHeavy, ...tipsLight].map(([w, s]) => ribbon(s, w, lick, 4)).join('');
  const fringed = ctx.hair.style.fringe;
  const long = fringed ? spines(FRINGE_LONG) : [];
  const fans = fringed ? ([[FRINGE_HEAVY, 7], [FRINGE_LIGHT, 5]] as const).map(([raws, count]) => ({ flow: comb(raws.map(style.at)), count })) : [];
  // Longest first, so each shorter wisp lies on the one behind it. Tips land unevenly: soft, not a cut line.
  const wisps = fans.map(({ flow, count }) =>
    Array.from({ length: count }, (_, i) => {
      const u = 1 - (i + 0.35) / count;
      return lock(g, ride(flow, [u + 0.05, u], [0, rnd(0.84, 1.06)], 4), rnd(17, 23) * (0.6 + 0.5 * u), rnd, { glint: 0.5, drop: 0 });
    }).join('') + fill(strands(flow, rnd, { count: count + 3, from: [0.05, 0.3], to: [0.94, 1.12], across: [0.02, 0.96], drift: 0.09, steps: 3, taper: 2.2 }), g.tone.high),
  );
  return (
    `<defs>${g.defs}</defs>` +
    robeShadow(ctx, layer, resting) +
    castShadow(ctx, layer, [heavy.edge.slice(0, 7), light.edge.slice(0, 7), ...long.map(([, s]) => s), ...fans.map(({ flow }) => ride(flow, [0, 1], [0.8, 0.8]))]) +
    draw([...tipsHeavy, ...tipsLight], { drop: 0 }) +
    babyHairs(ctx, light.flow, rnd, 16, 0.05, 0.3) +
    babyHairs(ctx, heavy.flow, rnd, 16, 0.05, 0.3) +
    styledSection(g, light, 23) +
    styledSection(g, heavy, 11) +
    draw(spines([...LAYERS, ...LAYERS.map(([w, raw]) => [w, flip(raw)] as const)]).map(([w, pts], i) => [w, i % 3 === 2 ? hugJaw(pts) : pts] as const), { glint: 0.52, melts: true }) +
    parting(ctx, layer, style.at(part(110)), 5.2, 1, rnd) +
    draw(long, { glint: 0.45, drop: 0 }) +
    wisps.join('')
  );
}

function styledBack(plain: ArtContext): string {
  const ctx = washed(plain);
  const g = ramps(ctx, 'hairBackStyled');
  const { shade, line } = ctx.hair;
  const deep = sid(ctx, 'hairBackStyled', 'deep');
  // Always long enough to disappear behind the collar; the front locks alone show the length.
  const guides: readonly Raw[] = [
    [[-60, 200], [-190, 230], [-250, 380], [-262, 560], [-232, 720], [-226, 840], [-204, 960]],
    [[0, 200], [0, 300], [0, 420], [0, 560], [0, 720], [0, 840], [0, 970]],
    [[60, 200], [190, 230], [250, 380], [262, 560], [232, 720], [226, 840], [204, 960]],
  ];
  const flow = comb(guides.map((raw) => place(ctx, raw)));
  const tone = tones(ctx, true);
  const rnd = seeded(4);
  // Only the strips either side of the neck ever show, so that is where the strands go.
  const both = (count: number): string =>
    ([[0.08, 0.38], [0.62, 0.92]] as const).map((across) => strands(flow, rnd, { count, from: [0.3, 0.5], to: [0.84, 0.95], across })).join('');
  return (
    `<defs>${g.defs}${linear(deep, [{ o: 0, c: shade }, { o: 0.62, c: mix(shade, line, 0.55) }, { o: 1, c: mix(shade, line, 0.2) }])}</defs>` +
    fill(curtain(flow, (u) => 0.98 - 0.05 * Math.abs(2 * u - 1) ** 5, 10), url(deep)) +
    stroke(both(9), tone.gap, 4, 0.35) +
    stroke(both(12), tone.high, 2, 0.5) +
    stroke(both(8), tone.rim, 1.2, 0.5)
  );
}

/* ---------- Wild ---------- */

/** Bend a spine more and more towards its tip, so copies of it fan out. */
const fan = (spine: readonly Pt[], dx: number, dy: number): Pt[] =>
  spine.map(([x, y], i) => {
    const s = (i / (spine.length - 1)) ** 1.6;
    return [x + dx * s, y + dy * s];
  });

/** Fine tapered strands riding a spine, sorted into four values by which way each one faces the light. */
function wisps(t: Tones, spine: readonly Pt[], w: number, count: number, rnd: Rnd, shape: Profile, splay: number): string {
  const sorted: string[][] = [[], [], [], []];
  const [mx, my] = normalAt(spine, 0.45);
  for (let i = 0; i < count; i++) {
    const o = ((i + rnd()) / count) * 2 - 1;
    const [t0, t1] = [rnd(0, 0.2), rnd(0.88, 1.12)];
    const lit = -(mx * 0.5 + my * 0.85) * o + rnd(-0.6, 0.6);
    // The deepest and the brightest strands are hairlines; the values between them carry the body.
    const value = lit < -0.4 ? 0 : lit < 0 ? 1 : lit < 0.4 ? 2 : 3;
    const steps = value % 3 ? 3 : 2;
    const pts = Array.from({ length: steps + 1 }, (_, k): Pt => {
      const s = t0 + ((t1 - t0) * k) / steps;
      const [x, y] = onCurve(spine, s);
      const [nx, ny] = normalAt(spine, s);
      const h = o * (w / 2) * (0.86 * shape(Math.min(1, s)) + splay * s ** 3);
      return [x + nx * h, y + ny * h];
    });
    sorted[value]?.push(sliver(pts, value % 3 ? rnd(2.2, 3.8) : rnd(2, 2.7), 1));
  }
  return [t.gap, t.low, t.high, t.rim].map((color, i) => (sorted[i]?.length ? fill(sorted[i].join(''), color) : '')).join('');
}

/** A shaggy lock of many fine strands: contact shadow (if it lies on hair), split body, facets, strands. */
function tuft(t: Tones, body: string, low: string, spine: readonly Pt[], w: number, rnd: Rnd, lying = true): string {
  const side = rnd() > 0.5 ? 1 : -1;
  const along = (ts: readonly number[], dx: number, dy: number): Pt[] =>
    ts.map((s): Pt => {
      const [x, y] = onCurve(spine, s);
      return [x + dx, y + dy];
    });
  const shape = fill(ribbon(fan(spine, rnd(10, 24) * side, rnd(-24, 12)), w * 0.55, blade, 4), low) + fill(ribbon(spine, w * 0.92, blade, 5), body);
  // Little ones are all strands: facets would never show.
  if (w < 24) return shape + wisps(t, spine, w, Math.max(3, Math.round(w / 5)), rnd, blade, 0.3);
  return (
    (lying ? fill(ribbon(along([0.02, 0.16, 0.3, 0.44], 1, 7), w, lens, 3), t.low, 0.6) : '') +
    shape +
    fill(ribbon(along([0.06, 0.33, 0.6, 0.86], w * 0.1, w * 0.17), w * 0.34, lens, 3), t.low, 0.5) +
    fill(ribbon(along([0.05, 0.33, 0.61, 0.88], w * -0.05, w * -0.12), w * 0.3, lens, 3), t.high, 0.6) +
    wisps(t, spine, w, Math.round(w / 6.2), rnd, blade, 0.3)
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
  [[66, 306], [0, 319], [-80, 337], [-156, 364], [-208, 432], [-212, 524], [-204, 616], [-200, 704], [-190, 800], [-180, 896], [-190, 984], [-160, 1050]],
  [[56, 226], [-34, 206], [-130, 232], [-214, 306], [-262, 412], [-276, 530], [-268, 646], [-272, 760], [-270, 866], [-248, 962], [-262, 1040], [-250, 1100]],
  [[46, 146], [-64, 108], [-176, 138], [-262, 226], [-308, 350], [-328, 490], [-316, 630], [-328, 766], [-350, 884], [-318, 984], [-336, 1052], [-372, 1096]],
];
const WILD_RIGHT: readonly Raw[] = [
  [[66, 306], [104, 324], [152, 352], [196, 406], [214, 476], [212, 566], [204, 664], [198, 760], [188, 860], [176, 940], [190, 1010], [158, 1062]],
  [[56, 226], [118, 210], [186, 240], [242, 318], [264, 420], [272, 546], [260, 664], [262, 776], [252, 876], [230, 956], [244, 1030], [216, 1092]],
  [[46, 146], [130, 110], [218, 146], [284, 238], [308, 356], [314, 520], [298, 660], [306, 790], [312, 890], [282, 970], [300, 1040], [330, 1080]],
];

type Clump = readonly [width: number, spine: Raw];

/** Places a spike, easing its reach so that no tip leaves the layer bounds on a wide face. */
const placeSpike = (ctx: ArtContext, raw: Raw): Pt[] =>
  place(ctx, raw).map(([x, y]) => {
    const d = Math.abs(x - ctx.geo.cx);
    return [ctx.geo.cx + Math.sign(x - ctx.geo.cx) * (d > 372 ? 372 + (d - 372) * 0.45 : d), y];
  });

/** Clumps poking out from behind the head, filling the gaps between the front ones. */
const WILD_BEHIND: readonly Clump[] = [
  [60, [[-120, 230], [-230, 140], [-298, 82]]],
  [40, [[-170, 270], [-270, 190], [-352, 150]]],
  [60, [[-200, 330], [-310, 250], [-376, 252]]],
  [40, [[-220, 400], [-318, 330], [-392, 340]]],
  [60, [[-230, 470], [-319, 400], [-386, 408]]],
  [44, [[-230, 520], [-316, 490], [-372, 512]]],
  [56, [[-230, 560], [-319, 560], [-393, 606]]],
  [40, [[-230, 640], [-312, 660], [-360, 730]]],
  [60, [[-230, 700], [-319, 770], [-386, 812]]],
  [44, [[-230, 790], [-300, 850], [-372, 880]]],
  [56, [[-220, 840], [-302, 920], [-341, 1010]]],
  [50, [[110, 230], [230, 130], [308, 92]]],
  [38, [[170, 280], [270, 200], [350, 196]]],
  [56, [[200, 330], [310, 250], [382, 300]]],
  [40, [[220, 440], [310, 400], [372, 356]]],
  [54, [[220, 560], [319, 560], [389, 520]]],
  [40, [[220, 640], [306, 650], [372, 700]]],
  [56, [[220, 740], [319, 780], [388, 780]]],
  [40, [[214, 800], [300, 860], [352, 852]]],
  [54, [[210, 860], [302, 930], [370, 944]]],
];
/** Ragged ends hanging below the back mass, either side of the neck. */
const WILD_ENDS: readonly Clump[] = [
  [46, [[-250, 860], [-262, 960], [-236, 1046]]],
  [40, [[-200, 850], [-196, 950], [-214, 1040]]],
  [34, [[-150, 830], [-156, 910], [-136, 990]]],
  [46, [[250, 850], [262, 950], [240, 1040]]],
  [40, [[200, 850], [192, 950], [210, 1030]]],
  [34, [[150, 830], [150, 910], [132, 980]]],
];
/** Shaggy locks over the front, drawn bottom tier first so the upper hair lies on top. */
const SHAG_LEFT: readonly Clump[] = [
  [44, [[-250, 760], [-255, 900], [-228, 1020], [-250, 1120]]],
  [40, [[-206, 700], [-194, 850], [-170, 960], [-186, 1060]]],
  [48, [[-267, 720], [-293, 850], [-327, 930], [-382, 960]]],
  [46, [[-260, 600], [-290, 730], [-319, 810], [-350, 880]]],
  [50, [[-250, 480], [-284, 600], [-329, 680], [-398, 706]]],
  [42, [[-232, 410], [-238, 540], [-248, 650], [-222, 770]]],
  [48, [[-190, 330], [-267, 420], [-319, 480], [-357, 570]]],
  [52, [[-150, 250], [-259, 310], [-327, 380], [-400, 384]]],
];
const SHAG_RIGHT: readonly Clump[] = [
  [44, [[250, 740], [260, 880], [236, 1000], [260, 1096]]],
  [40, [[206, 700], [204, 840], [176, 950], [196, 1040]]],
  [46, [[264, 700], [293, 820], [324, 900], [379, 1000]]],
  [42, [[240, 560], [260, 690], [250, 800], [272, 900]]],
  [46, [[250, 540], [293, 650], [336, 700], [388, 690]]],
];
/** The first locks either side of the part, lying along the forehead. */
const SHAG_BROW: readonly Clump[] = [
  [36, [[84, 302], [156, 328], [220, 384], [284, 450]]],
  [38, [[50, 296], [-20, 300], [-100, 326], [-190, 392]]],
];
/** Crown hair off the light side of the part, dragged sideways into the tangle. */
const SHAG_CROWN: readonly Clump[] = [
  [44, [[74, 262], [170, 262], [244, 330], [293, 420]]],
  [44, [[66, 220], [170, 196], [262, 262], [302, 390]]],
  [42, [[62, 180], [160, 150], [267, 180], [348, 162]]],
  [36, [[56, 158], [120, 116], [190, 112], [236, 66]]],
];
/** Bed-head off the heavy side of the part: it knows where the part is and ignores it. */
const SHAG_TOP: readonly Clump[] = [
  [46, [[50, 262], [-40, 252], [-140, 290], [-232, 384]]],
  [48, [[48, 226], [-50, 200], [-160, 236], [-262, 300]]],
  [46, [[46, 190], [-60, 152], [-180, 186], [-326, 156]]],
  [42, [[44, 164], [-50, 116], [-150, 122], [-262, 76]]],
];
const COWLICKS: readonly Clump[] = [
  [30, [[-60, 170], [-110, 118], [-126, 84], [-160, 58]]],
  [30, [[-20, 170], [-60, 110], [-52, 72], [-14, 52]]],
  [36, [[40, 180], [22, 112], [44, 66], [104, 60]]],
  [28, [[60, 170], [84, 122], [124, 104], [164, 122]]],
];

/** Broken little fringe hairs that fall between the pimples, never over them. */
const WISPS: readonly Clump[] = [
  [20, [[30, 304], [2, 328], [-14, 352], [2, 382]]],
  [17, [[-96, 322], [-126, 342], [-134, 360], [-122, 380]]],
  [14, [[-24, 312], [-40, 332], [-42, 348], [-30, 364]]],
  [18, [[92, 314], [114, 334], [120, 354], [108, 378]]],
  [14, [[150, 344], [164, 364], [164, 380], [154, 396]]],
];

function wildBack(ctx: ArtContext): string {
  const layer = 'hairBackWild';
  const g = ramps(ctx, layer);
  const { shade, line } = ctx.hair;
  const deep = sid(ctx, layer, 'deep');
  const rnd = seeded(31);
  const tone = tones(ctx, true);
  const guides: readonly Raw[] = [
    [[-60, 190], [-196, 210], [-276, 330], [-284, 500], [-270, 680], [-282, 860], [-246, 1020]],
    [[0, 190], [0, 290], [0, 410], [0, 560], [0, 720], [0, 880], [0, 1030]],
    [[60, 190], [190, 206], [270, 330], [280, 500], [264, 680], [274, 860], [240, 1010]],
  ];
  const flow = frizzed(comb(guides.map((raw) => place(ctx, raw))), 13, 5);
  const hem = (u: number): number => 0.93 + 0.035 * Math.sin(u * 23) + 0.025 * Math.sin(u * 47 + 1);
  const body = mix(shade, line, 0.25);
  const shags = (list: readonly Clump[], paint: string): string => list.map(([w, raw]) => tuft(tone, paint, tone.low, placeSpike(ctx, raw), w, rnd)).join('');
  const both = (count: number, drift: number): string =>
    ([[0.02, 0.4], [0.6, 0.98]] as const).map((across) => strands(flow, rnd, { count, from: [0.12, 0.45], to: [0.8, 0.99], across, drift })).join('');
  return (
    `<defs>${g.defs}${linear(deep, [{ o: 0, c: shade }, { o: 0.62, c: mix(shade, line, 0.55) }, { o: 1, c: mix(shade, line, 0.2) }])}</defs>` +
    flyaways(ctx, 70, 12) +
    shags(WILD_BEHIND, g.dark) +
    fill(curtain(flow, hem, 16), url(deep)) +
    shags(WILD_ENDS, body) +
    stroke(both(10, 0.1), tone.gap, 4.5, 0.4) +
    stroke(both(16, 0.12), tone.high, 2.2, 0.6) +
    stroke(both(11, 0.16), tone.rim, 1.4, 0.65)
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
    paths.push(ribbon([pt(r, 0), pt(r + reach * 0.4, swing * -0.12), pt(r + reach * 0.8, swing * 0.3), tip], 3.2, tapered(1.3, 1), 4));
  }
  const half = Math.ceil(paths.length / 2);
  return fill(paths.slice(0, half).join(''), ctx.hair.base) + fill(paths.slice(half).join(''), ctx.hair.shade);
}

function wildFlow(ctx: ArtContext, guides: readonly Raw[], seed: number): Flow {
  const [face = [], ...outer] = guides.map((raw) => place(ctx, raw));
  return frizzed(comb([hug(ctx, face), ...outer]), 7, seed);
}

function wildSection(ctx: ArtContext, g: Ramps, flow: Flow, seed: number): string {
  const rnd = seeded(seed);
  const tone = tones(ctx);
  const hem = (u: number): number => 0.85 + 0.03 * Math.sin(u * 13 + seed) + 0.02 * Math.sin(u * 31 + seed);
  const locks = (count: number, w: number, to: readonly [number, number]): string =>
    Array.from({ length: count }, (_, i) => {
      const u = 0.08 + ((i + rnd(0.2, 0.8)) / count) * 0.86;
      return flowLock(flow, { u, uTip: u + rnd(-0.1, 0.1), w: w * rnd(0.7, 1.3), t0: rnd(0, 0.15), t1: rnd(...to), profile: blade, steps: 5 });
    }).join('');
  const loose = (count: number, drift: number, taper: number): string =>
    strands(flow, rnd, { count, from: [0, 0.3], to: [0.72, 1], across: [0.12, 0.98], drift, steps: 4, taper });
  return (
    fill(curtain(flow, hem), g.dark) +
    fill(locks(4, 0.1, [0.9, 1]), g.dark) +
    fill(locks(5, 0.09, [0.86, 0.98]), g.mid) +
    fill(locks(4, 0.05, [0.8, 0.98]), g.light, 0.6) +
    fill(loose(6, 0.12, 2.6), tone.gap, 0.6) +
    fill(loose(8, 0.12, 2.6), tone.high, 0.8) +
    fill(loose(6, 0.2, 2), tone.rim, 0.8)
  );
}

/** The tangle: skeins of fine strands doubling back through each other, ends springing out. */
function tangle(ctx: ArtContext, g: Ramps, c: Pt, r: number, seed: number): string {
  const rnd = seeded(seed);
  const tone = tones(ctx);
  const polar = (a: number, k: number): Pt => [c[0] + Math.cos(a) * r * k, c[1] + Math.sin(a) * r * k * 1.06];
  const lumps = [1, 0.86, 1.04, 0.9, 1.02, 0.84, 1.06, 0.92, 1].map((k, i) => polar((i / 8) * Math.PI * 2, k * 0.87));
  // Loose ends spring out everywhere except across her face.
  const loose = (count: number, reach: number, w: number): string =>
    Array.from({ length: count }, (_, i) => {
      const a = -1.75 + ((i + rnd()) / count) * 3.7;
      const bend = rnd(-0.35, 0.35);
      return sliver([polar(a - bend, 0.6), polar(a, 1), polar(a + bend * 0.5, rnd(1.12, reach - 0.06)), polar(a + bend * 1.8, rnd(1.2, reach))], w);
    }).join('');
  const spikes = Array.from({ length: 6 }, (_, i) => {
    const a = -1.7 + i * 0.64 + rnd(-0.12, 0.12);
    return tuft(tone, g.mid, tone.low, [polar(a - 0.2, 0.7), polar(a + 0.06, 1.06), polar(a + rnd(-0.2, 0.4), rnd(1.22, 1.42))], rnd(14, 22), rnd, false);
  }).join('');
  const lit = mix(ctx.hair.base, ctx.hair.light, 0.65);
  const skeins = Array.from({ length: 13 }, (_, i) => {
    // First loops round the rim, then strands diving back and forth through the middle.
    let a = i * 2.4 + rnd(0, 0.8);
    const spine =
      i < 6
        ? Array.from({ length: 5 }, (_, k) => polar(a + k * rnd(0.55, 0.75), rnd(0.72, 0.98)))
        : Array.from({ length: 5 }, (_, k) => {
            a += k % 2 ? rnd(0.6, 1.1) : rnd(1.8, 2.5);
            return polar(a, k === 2 ? rnd(0.15, 0.45) : rnd(0.66, 0.98));
          });
    const w = rnd(15, 24);
    const loop = `<path d="${ribbon(spine, w, lens, 7)}" fill="${i % 3 === 2 ? lit : g.mid}" stroke="${tone.gap}" stroke-width="3" stroke-opacity=".75"/>`;
    return loop + wisps(tone, spine, w * 0.9, 4, rnd, lens, 0.12);
  }).join('');
  return (
    fill(loose(14, 1.44, 2.6), ctx.hair.shade) +
    spikes +
    fill(new Pen(2).move(lumps[0] ?? c).through(lumps).close().d, tone.gap) +
    skeins +
    fill(loose(10, 1.36, 2.4), tone.high)
  );
}

/** One sad scrunchie hanging off a strand it was supposed to be holding. */
function hairTie(ctx: ArtContext, g: Ramps, from: Pt, c: Pt): string {
  const { base, trim } = ctx.robe;
  const deep = mix(trim, ctx.makeup.liner, 0.42);
  const cloth = sid(ctx, 'hairFrontWild', 'scrunchie');
  const tone = tones(ctx);
  const rnd = seeded(19);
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
  const even = tapered(6, 0.35);
  return (
    `<defs>${linear(cloth, [{ o: 0, c: mix(trim, base, 0.45) }, { o: 0.45, c: trim }, { o: 1, c: mix(trim, deep, 0.4) }])}</defs>` +
    fill(ribbon(strand, 17, even, 8), g.dark) +
    wisps(tone, strand, 19, 7, rnd, even, 0) +
    `<path fill-rule="evenodd" d="${ring(1, 0.13)}${ring(0, -0.06)}" fill="${url(cloth)}"/>` +
    fill(pleats, deep, 0.6) +
    fill(glints, base, 0.75) +
    stroke(ring(0.02, -0.06), deep, 3, 0.7) +
    tuft(tone, g.mid, tone.low, tail, 17, rnd)
  );
}

function wildFront(ctx: ArtContext): string {
  const layer = 'hairFrontWild';
  const g = ramps(ctx, layer);
  const rnd = seeded(77);
  const tone = tones(ctx);
  const edge = (raw: Raw | undefined): Pt[] => place(ctx, (raw ?? []).slice(0, 7));
  // The knot sits beside the brow tail, just clear of it, whatever the face width.
  const size = 84;
  const { tail, thickness } = ctx.geo.brows.right;
  const knot: Pt = [tail.x + thickness * 1.1 + size * 1.2, tail.y - 28];
  const clearOfPimples = ([w, raw]: Clump): boolean =>
    place(ctx, raw).every(([x, y]) => ctx.geo.pimples.every((q) => Math.hypot(q.x - x, q.y - y) > q.r + w / 2 + 2));
  const shags = (list: readonly Clump[], lying = true): string => list.map(([w, raw]) => tuft(tone, g.mid, g.dark, placeSpike(ctx, raw), w, rnd, lying)).join('');
  const [left, right] = [wildFlow(ctx, WILD_LEFT, 9), wildFlow(ctx, WILD_RIGHT, 3)];
  const rooted = (count: number, taper: number): string =>
    [left, right].map((flow) => strands(flow, rnd, { count, from: [0, 0.02], to: [0.1, 0.26], across: [0.04, 0.94], drift: 0.05, steps: 3, taper })).join('');
  // The same part as the styled look, after a night of being argued with.
  const crooked = place(ctx, part(152)).map(([x, y], i): Pt => [x + ([0, 6, -5, 0][i] ?? 0), y]);
  return (
    `<defs>${g.defs}</defs>` +
    castShadow(ctx, layer, [edge(WILD_LEFT[0]), edge(WILD_RIGHT[0])]) +
    shags(COWLICKS, false) +
    stroke(strandPath(place(ctx, part(160).map(([x, y]) => [x, y - 10] as const))), ctx.hair.shade, 14) +
    wildSection(ctx, g, right, 3) +
    wildSection(ctx, g, left, 9) +
    parting(ctx, layer, crooked, 5.6, 0.9, rnd) +
    shags(SHAG_RIGHT) +
    shags(SHAG_LEFT) +
    shags(SHAG_CROWN) +
    shags(SHAG_TOP) +
    shags(SHAG_BROW, false) +
    fill(rooted(8, 2.4), tone.high, 0.8) +
    fill(rooted(6, 1.8), tone.rim, 0.8) +
    shags(WISPS.filter(clearOfPimples), false) +
    hairTie(ctx, g, [knot[0] + 4, knot[1] + 62], [knot[0] + 30, knot[1] + 338]) +
    tangle(ctx, g, knot, size, 3)
  );
}

/* ---------- Module ---------- */

const BACK: Rect = { x: 24, y: 36, w: 848, h: 1030 };
const FRONT: Rect = { x: 28, y: 36, w: 868, h: 1126 };

export const straightHair: HairModule = {
  backBounds: () => BACK,
  frontBounds: () => FRONT,
  back: (ctx, state) => (state === 'wild' ? wildBack(ctx) : styledBack(ctx)),
  front: (ctx, state) => (state === 'wild' ? wildFront(ctx) : styledFront(ctx)),
};
