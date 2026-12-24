/**
 * The comic mustache for the messy look: a fuzzy little handlebar made of individual hairs that
 * follow the lip outward and flick up at the tips. Same design on every girl, coloured from her
 * own hair and skin.
 *
 * @author Krish Kowli
 */
import { darken, luminance, mix } from '../color';
import { padRect } from '../shapes';
import { n } from '../svg';
import type { ArtContext, LayerDef, Point, Rect } from '../types';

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
    `M${n(root.x)} ${n(root.y)}Q${n(mid.x - nx)} ${n(mid.y - ny)} ${n(tip.x)} ${n(tip.y)}` +
    `Q${n(mid.x + nx)} ${n(mid.y + ny)} ${n(root.x)} ${n(root.y)}Z`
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
  { x: 1.08, y: 0.1 },
  { x: 0.86, y: -0.04 },
];
/** Where along the spine (0..1) the body hands over to the curl. */
const TURN = 0.66;

function bezier([a, b, c, d]: Cubic, t: number, k: 'x' | 'y'): number {
  const q = 1 - t;
  return q * q * q * a[k] + 3 * q * q * t * b[k] + 3 * q * t * t * c[k] + t * t * t * d[k];
}

function halfShape(zone: Rect, dir: 1 | -1): { at: (t: number, v: number) => Point } {
  const cx = zone.x + zone.w / 2;
  const spine = (t: number): Point => {
    const [seg, s] = t < TURN ? [BODY, t / TURN] : [CURL, (t - TURN) / (1 - TURN)];
    return { x: cx + (dir * bezier(seg, s, 'x') * zone.w) / 2, y: zone.y + bezier(seg, s, 'y') * zone.h };
  };
  /** Half thickness: full over the lip, slim at the curled tip. */
  const thick = (t: number): number => {
    const swell = 0.25 + 0.22 * Math.sin(Math.min(1, t / 0.6) * Math.PI);
    return zone.h * (t < 0.45 ? swell : swell * (1 - ((t - 0.45) / 0.55) ** 1.15) + 0.03);
  };
  return {
    at: (t0, v) => {
      const t = Math.max(0, Math.min(1, t0));
      const p = spine(t);
      const q = spine(Math.min(1, t + 0.02));
      const r = spine(Math.max(0, t - 0.02));
      const len = Math.hypot(q.x - r.x, q.y - r.y) || 1;
      const w = thick(t) * v;
      return { x: p.x + ((-(q.y - r.y) * dir) / len) * w, y: p.y + (((q.x - r.x) * dir) / len) * w };
    },
  };
}

// ---- Hairs ----

type Tone = 'back' | 'mid' | 'front' | 'lit';

function growHairs(zone: Rect, dir: 1 | -1, rand: () => number, out: Record<Tone, string[]>): void {
  const { at } = halfShape(zone, dir);
  const grow = (tone: Tone, count: number, reach: number, width: number, spread: number, wild: number): void => {
    for (let i = 0; i < count; i++) {
      const t = ((i + rand()) / count) * 0.92;
      const v = (rand() * 2 - 1) * spread;
      const dt = reach * (0.7 + rand() * 0.6) * (1 - t * 0.45);
      const flare = (rand() - 0.4) * wild * (1 - t * 0.6);
      const root = at(t, v * 0.94);
      const mid = at(t + dt * 0.5, v + flare * 0.3);
      const tip = at(t + dt, v * 0.92 + flare);
      out[tone].push(hairPath(root, mid, tip, width * (0.75 + rand() * 0.5) * (1 - t * 0.3)));
    }
  };
  grow('back', 95, 0.2, 1.55, 1, 0.9);
  grow('mid', 115, 0.19, 1.25, 0.97, 0.65);
  grow('front', 80, 0.17, 0.95, 0.9, 0.7);
  grow('lit', 18, 0.16, 0.7, 0.6, 0.3);
  // Loose fuzz that refuses to lie flat, longest along the bottom edge.
  for (let i = 0; i < 30; i++) {
    const below = rand() < 0.55;
    const side = below ? 1 : -1;
    const t = 0.05 + rand() * 0.6;
    const lift = (below ? 0.35 : 0.25) + rand() * 0.35;
    out.front.push(hairPath(at(t, side * 0.75), at(t + 0.035, side * 1.08), at(t + 0.06 + rand() * 0.05, side * (1 + lift)), 0.6));
  }
}

/** Her hair line colour, deepened only when it would otherwise vanish against her skin. */
function hairInk(line: string, skinBase: string): string {
  const most = luminance(skinBase) * 0.38;
  const have = luminance(line);
  return have <= most ? line : darken(line, 1 - (most / have) ** 0.45);
}

function buildMustache({ geo, hair, skin }: ArtContext): string {
  const zone = geo.mustache;
  const out: Record<Tone, string[]> = { back: [], mid: [], front: [], lit: [] };
  growHairs(zone, 1, seeded(11), out);
  growHairs(zone, -1, seeded(29), out);

  // A faint shadow on the skin, built from stacked translucent strokes along each half.
  const shadow = ([1, -1] as const)
    .map((dir) => {
      const { at } = halfShape({ ...zone, y: zone.y + 3 }, dir);
      const pts = Array.from({ length: 9 }, (_, i) => at((i / 8) * 0.92, 0.2));
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${n(p.x)} ${n(p.y)}`).join('');
      return Array.from(
        { length: 7 },
        (_, i) =>
          `<path d="${d}" fill="none" stroke="${mix(skin.shade, skin.deep, 0.5)}" stroke-opacity="0.06" stroke-width="${26 - i * 3}" stroke-linecap="round" stroke-linejoin="round"/>`,
      ).join('');
    })
    .join('');

  const ink = hairInk(hair.line, skin.base);
  const tones: Record<Tone, readonly [string, number]> = {
    back: [mix(ink, skin.base, 0.36), 0.78],
    mid: [mix(ink, skin.base, 0.18), 0.88],
    front: [mix(darken(ink, 0.12), skin.base, 0.04), 0.92],
    lit: [mix(hair.light, skin.base, 0.15), 0.8],
  };
  const hairs = (Object.keys(tones) as Tone[])
    .map((k) => `<path d="${out[k].join('')}" fill="${tones[k][0]}" fill-opacity="${tones[k][1]}"/>`)
    .join('');
  return shadow + hairs;
}

export const mustacheLayers: LayerDef[] = [
  {
    id: 'mustache',
    z: 47,
    bounds: ({ geo }) => padRect(geo.mustache, 16),
    build: buildMustache,
  },
];
