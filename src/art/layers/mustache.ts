/**
 * The comic mustache for the messy look: a fuzzy little handlebar made of individual hairs that
 * follow the lip outward and flick up at the tips. Same design on every girl, set a clear strip
 * above her lip, in the same colours as her unibrow. Its fluff, tilt and curl vary a little with
 * her own features.
 *
 * @author Krish Kowli
 */
import { darken, hexToRgb, lighten, luminance, mix } from '../color';
import { padRect } from '../shapes';
import { n } from '../svg';
import type { ArtContext, Geometry, LayerDef, Point, Rect } from '../types';
import { r1, smoothstep, vivid } from './eyes';

/** Clear strip above the lip (the soft clamp adds about 2 px, so 7 to 8 px show) and the design height. */
const GAP = 5.5;
const HEIGHT = 30;

/** Her own take on the design: bushier or sleeker, a touch crooked, tips curled high or low. */
interface Quirk {
  /** Multiplier on thickness and stray fuzz. */
  fluff: number;
  /** Degrees the whole mustache leans, clockwise positive. */
  tilt: number;
  /** Multiplier on how high the tips curl. */
  curl: number;
}

function quirkOf({ brows, eyes, mouth }: Geometry): Quirk {
  const seed = (k: number): number => {
    const v = Math.sin(mouth.w * 12.9898 + brows.right.peak.y * 78.233 + eyes.right.w * k) * 43758.5453;
    return v - Math.floor(v);
  };
  const lean = seed(3.1) * 2 - 1;
  return {
    fluff: 1 + (brows.right.thickness / 18 - 1) * 1.1,
    tilt: Math.sign(lean) * (1.6 + 3 * Math.abs(lean)),
    curl: 0.82 + 0.4 * seed(7.7),
  };
}

/** Small seeded random source, so the fuzz is identical on every build. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One hair: a fine curved sliver, fullest near the root third and pointed at both ends. */
function hairPath(root: Point, mid: Point, tip: Point, w: number): string {
  const dx = tip.x - root.x;
  const dy = tip.y - root.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * w;
  const ny = (dx / len) * w;
  return (
    `M${r1(root.x)} ${r1(root.y)}Q${r1(mid.x - nx)} ${r1(mid.y - ny)} ${r1(tip.x)} ${r1(tip.y)}` +
    `Q${r1(mid.x + nx)} ${r1(mid.y + ny)} ${r1(root.x)} ${r1(root.y)}Z`
  );
}

// ---- The handlebar shape ----

type Cubic = readonly [Point, Point, Point, Point];

/** Half a handlebar in zone-relative units: x 0..1 from the centre out, y 0..1 down the zone. */
const BODY: Cubic = [
  { x: 0.01, y: 0.38 },
  { x: 0.34, y: 0.14 },
  { x: 0.52, y: 1.06 },
  { x: 0.8, y: 0.84 },
];
/** The waxed tip, curling up and back in. */
const CURL: Cubic = [
  { x: 0.8, y: 0.84 },
  { x: 0.99, y: 0.7 },
  { x: 1.12, y: 0.02 },
  { x: 0.83, y: 0 },
];
/** Where along the spine (0..1) the body hands over to the curl. */
const TURN = 0.66;

function bezier([a, b, c, d]: Cubic, t: number, k: 'x' | 'y'): number {
  const q = 1 - t;
  return q * q * q * a[k] + 3 * q * q * t * b[k] + 3 * q * t * t * c[k] + t * t * t * d[k];
}

/** Top edge of the lips at `x`; past the corners it carries on at corner height. */
function lipTopAt({ mouth }: Geometry, x: number): number {
  const poly = mouth.whole.poly;
  const reach = Math.min(Math.abs(x - mouth.cx), mouth.w / 2 - 0.5);
  let top = mouth.cy;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b || a.x === b.x) continue;
    const k = (mouth.cx + reach - a.x) / (b.x - a.x);
    if (k >= 0 && k <= 1) top = Math.min(top, a.y + (b.y - a.y) * k);
  }
  return top;
}

/** The zone the design is laid out in: same height on every girl, hung from her own lip line. */
function hairZone(geo: Geometry): Rect {
  const { x, w } = geo.mustache;
  return { x, y: lipTopAt(geo, geo.cx + w * 0.2) - GAP - HEIGHT * 1.13, w, h: HEIGHT };
}

/** Eases a point upward as it nears the clear strip, so the fringe follows the lip like a trimmed edge. */
function keepClear(geo: Geometry, p: Point, slack: number): Point {
  const limit = lipTopAt(geo, p.x) - GAP - slack;
  const soft = 7;
  const over = p.y - (limit - soft);
  return over <= 0 ? p : { x: p.x, y: limit - soft * Math.exp(-over / soft) };
}

/** Rounds off the end by her philtrum: each half starts as a soft tuft, not a cut. */
const tuft = (t: number): number => 0.44 + 0.56 * smoothstep(0, 0.16, t);

function halfShape(zone: Rect, dir: 1 | -1, { fluff, tilt, curl }: Quirk): { at: (t: number, v: number) => Point } {
  const cx = zone.x + zone.w / 2;
  const lean = Math.tan((tilt * Math.PI) / 180);
  const spine = (t: number): Point => {
    const [seg, s] = t < TURN ? [BODY, t / TURN] : [CURL, (t - TURN) / (1 - TURN)];
    const base = BODY[3].y;
    const y = t < TURN ? bezier(seg, s, 'y') : base + (bezier(seg, s, 'y') - base) * curl;
    const dx = (dir * bezier(seg, s, 'x') * zone.w) / 2;
    return { x: cx + dx, y: zone.y + y * zone.h + dx * lean };
  };
  /** Half thickness: full over the lip, slim at the curled tip. */
  const thick = (t: number): number => {
    const swell = 0.25 + 0.22 * Math.sin(Math.min(1, t / 0.6) * Math.PI);
    return zone.h * fluff * (t < 0.45 ? swell : swell * (1 - ((t - 0.45) / 0.55) ** 1.15) + 0.03 * (1 - smoothstep(0.8, 1, t)));
  };
  return {
    at: (t0, v) => {
      const t = Math.max(0, Math.min(1, t0));
      const p = spine(t);
      const q = spine(Math.min(1, t + 0.02));
      const r = spine(Math.max(0, t - 0.02));
      const len = Math.hypot(q.x - r.x, q.y - r.y) || 1;
      const w = thick(t) * tuft(t) * v;
      return { x: p.x + ((-(q.y - r.y) * dir) / len) * w, y: p.y + (((q.x - r.x) * dir) / len) * w };
    },
  };
}

// ---- Hairs ----

type Tone = 'back' | 'mid' | 'front' | 'lit';

function growHairs(geo: Geometry, dir: 1 | -1, quirk: Quirk, rand: () => number, out: Record<Tone, string[]>): void {
  const { at } = halfShape(hairZone(geo), dir, quirk);
  // Hairs that reach for the nostrils get squashed: it is a mustache, not nose hair.
  const roof = geo.nose.nostrilY + 13;
  const nearNose = geo.nose.wingHalf + 6;
  const fit = (p: Point, slack: number): Point => {
    const q = keepClear(geo, p, slack);
    return q.y < roof && Math.abs(q.x - geo.cx) < nearNose ? { x: q.x, y: roof - (roof - q.y) * 0.3 } : q;
  };
  const hair = (root: Point, mid: Point, tip: Point, w: number): string => {
    const slack = rand() * 4;
    return hairPath(fit(root, slack), fit(mid, slack), fit(tip, slack), w);
  };
  const grow = (tone: Tone, count: number, reach: number, width: number, spread: number, wild: number): void => {
    for (let i = 0; i < count; i++) {
      const t = ((i + rand()) / count) * 0.92;
      const v = (rand() * 2 - 1) * spread;
      const dt = reach * (0.7 + rand() * 0.6) * (1 - t * 0.45);
      const flare = (rand() - 0.4) * wild * (1 - t * 0.6);
      const root = at(t, v * 0.94);
      const mid = at(t + dt * 0.5, v + flare * 0.3);
      const tip = at(t + dt, v * 0.92 + flare);
      out[tone].push(hair(root, mid, tip, width * (0.75 + rand() * 0.5) * (1 - t * 0.3)));
    }
  };
  grow('back', 105, 0.2, 1.55, 1, 0.9);
  grow('mid', 120, 0.19, 1.25, 0.97, 0.65);
  grow('front', 95, 0.17, 0.95, 0.9, 0.7);
  grow('lit', 52, 0.18, 0.95, 0.8, 0.34);
  // Loose fuzz that refuses to lie flat, longest along the bottom edge.
  const strays = Math.round(60 * quirk.fluff ** 2);
  for (let i = 0; i < strays; i++) {
    const below = rand() < 0.5;
    const side = below ? 1 : -1;
    const t = 0.05 + rand() * 0.6;
    const lift = ((below ? 0.35 : 0.25) + rand() * 0.35) * quirk.fluff;
    out.front.push(hair(at(t, side * 0.75), at(t + 0.035, side * 1.08), at(t + 0.06 + rand() * 0.05, side * (1 + lift)), 0.6));
  }
}

/**
 * Her brow colours, by the same recipe as the unibrow (`browTones` in brows.ts, keep them in step):
 * hair colour eased towards her skin's own shadow, cool black warmed to brown on light skin, then
 * deepened only until it stands out from her skin.
 */
function furTones({ hair, skin }: ArtContext): Record<'base' | 'dark' | 'light', string> {
  const ground = luminance(skin.base) + 0.05;
  const ink = darken(mix(skin.deep, hair.shade, 0.25), 0.62);
  const readable = (tone: string, contrast: number): string => {
    let out = tone;
    for (let k = 0.1; k <= 1 && ground / (luminance(out) + 0.05) < contrast; k += 0.1) out = mix(tone, ink, k);
    return out;
  };
  const [r, , blue] = hexToRgb(hair.base);
  const cool = smoothstep(-6, 5, blue - r) * smoothstep(0.1, 0.5, luminance(skin.base));
  const cocoa = vivid(darken(mix(skin.deep, skin.lipDeep, 0.45), 0.7), 0.25);
  const base = mix(hair.base, cocoa, 0.85 * cool);
  const light = mix(hair.light, cocoa, 0.8 * cool);
  const line = mix(hair.line, cocoa, 0.62 * cool);
  const ease = 0.06 + 0.26 * luminance(skin.base) * (1 - smoothstep(0.02, 0.22, luminance(line))) * (1 - 0.7 * cool);
  return {
    base: readable(mix(mix(line, base, 0.35), skin.deep, ease), 2.2),
    dark: readable(mix(darken(line, 0.12), skin.deep, ease * 0.75), 2.6),
    light: readable(mix(mix(base, light, 0.6), skin.deep, ease * 0.6), 1.65),
  };
}

function buildMustache(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const zone = hairZone(geo);
  const quirk = quirkOf(geo);
  const out: Record<Tone, string[]> = { back: [], mid: [], front: [], lit: [] };
  growHairs(geo, 1, quirk, seeded(11), out);
  growHairs(geo, -1, quirk, seeded(29), out);

  // A faint shadow on the skin, built from stacked translucent strokes along each half.
  const shadow = ([1, -1] as const)
    .map((dir) => {
      const { at } = halfShape({ ...zone, y: zone.y + 3 }, dir, quirk);
      const pts = Array.from({ length: 9 }, (_, i) => at((i / 8) * 0.92, 0.2));
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${n(p.x)} ${n(p.y)}`).join('');
      return Array.from(
        { length: 7 },
        (_, i) =>
          `<path d="${d}" fill="none" stroke="${mix(skin.shade, skin.deep, 0.5)}" stroke-opacity="0.06" stroke-width="${26 - i * 3}" stroke-linecap="round" stroke-linejoin="round"/>`,
      ).join('');
    })
    .join('');

  const fur = furTones(ctx);
  // The deeper the skin, the more the lit hairs have to do: they lift the shape off her lip and cheek.
  const deep = Math.max(0, Math.min(1, (0.6 - luminance(skin.base)) / 0.48));
  const tones: Record<Tone, readonly [string, number]> = {
    back: [fur.dark, 0.92],
    mid: [mix(fur.base, fur.dark, 0.35), 1],
    front: [mix(fur.base, fur.light, 0.18), 1],
    lit: [mix(fur.light, lighten(skin.base, 0.12), 0.28 * deep), 0.9],
  };

  // A soft underlay in her hair colour keeps the silhouette solid when the hairs are a pixel wide.
  const underlay = ([1, -1] as const)
    .map((dir) => {
      const { at } = halfShape(zone, dir, quirk);
      const edge = (v: number): string[] =>
        Array.from({ length: 15 }, (_, i) => {
          const p = keepClear(geo, at(0.03 + (i / 14) * 0.95, v), 2.5);
          return `${n(p.x)} ${n(p.y)}`;
        });
      return `<path d="M${[...edge(-0.62), ...edge(0.62).reverse()].join('L')}Z" fill="${fur.dark}" fill-opacity="0.7"/>`;
    })
    .join('');
  const hairs = (Object.keys(tones) as Tone[])
    .map((k) => `<path d="${out[k].join('')}" fill="${tones[k][0]}" fill-opacity="${tones[k][1]}"/>`)
    .join('');
  return shadow + underlay + hairs;
}

export const mustacheLayers: LayerDef[] = [
  {
    id: 'mustache',
    detail: 2.6,
    z: 47,
    bounds: ({ geo }) => padRect(hairZone(geo), 24),
    build: buildMustache,
    uses: ({ hair }) => hair,
  },
];
