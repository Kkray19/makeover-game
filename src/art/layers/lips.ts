/**
 * Lips. At rest: chapped on the bad day, then her own soft lips, then satin lipstick plus gloss. All
 * are painted inside `geo.mouth.whole`, the lipstick tool's target, and the soft and the painted lips
 * share one parting line, so the swap under the finger never shows a fringe or a step. Then
 * `lipsSmile`, her own smile from `geo.smile`, in place of the resting mouth. Every lipstick tone is
 * derived from the shade.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { padRect, polyBounds } from '../shapes';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, Geometry, LayerDef, Point, Rect } from '../types';
import { r1, vivid } from './eyes';

type Side = 'upper' | 'lower';

const WHITE = '#FFFFFF';

/** Lip-relative coordinates: `u` runs corner to corner (-1..1), `v` from the parting line (0) to the edge (1). */
interface LipMap {
  box: Rect;
  half: number;
  part: (u: number) => Point;
  at: (u: number, v: number, side: Side) => Point;
}

// ---- Path helpers ----

const pt = (p: Point): string => `${r1(p.x)} ${r1(p.y)}`;

/** A smooth open path through (near) the given points. */
function smooth(pts: readonly Point[], start: 'M' | 'L' = 'M'): string {
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first || !last) return '';
  let d = `${start}${pt(first)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    if (!p || !q) continue;
    const end = i === pts.length - 2 ? q : { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    d += `Q${pt(p)} ${pt(end)}`;
  }
  return d;
}

/** A closed ribbon between two edges sampled left to right. */
const ribbon = (top: readonly Point[], bottom: readonly Point[]): string =>
  `${smooth(top)}${smooth([...bottom].reverse(), 'L')}Z`;

/** A thin curved sliver, pointed at both ends (creases, cracks). */
function sliver(a: Point, b: Point, bend: number, w: number): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const c = (o: number): Point => ({ x: (a.x + b.x) / 2 + nx * o, y: (a.y + b.y) / 2 + ny * o });
  return `M${pt(a)}Q${pt(c(bend + w))} ${pt(b)}Q${pt(c(bend - w))} ${pt(a)}Z`;
}

/** Evenly spaced samples of `f` for u in [from, to]. */
const sample = (f: (u: number) => Point, from: number, to: number, count: number): Point[] =>
  Array.from({ length: count + 1 }, (_, i) => f(from + ((to - from) * i) / count));

// ---- Lip mapping ----

/** Vertical extent of a closed polygon at `x`. */
function yRangeAt(poly: readonly Point[], x: number): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    if (!b || a.x === b.x) return;
    if ((a.x <= x && b.x >= x) || (b.x <= x && a.x >= x)) {
      const y = a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  });
  return [min, max];
}

function lineYAt(poly: readonly Point[], x: number): number {
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    if (a && b && x >= a.x && x <= b.x && b.x > a.x) return a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
  }
  return poly[0]?.y ?? 0;
}

/**
 * The resting mouth. The parting line dips under the bow and curves up to the corners, a small
 * private smile. On the bad day it is flat and droops at the ends (a little more on the left).
 */
function lipMap({ mouth }: Geometry, glum = false): LipMap {
  const half = mouth.w / 2;
  const x = (u: number): number => mouth.cx + Math.max(-0.995, Math.min(0.995, u)) * half;
  const bell = (u: number, at: number, width: number): number => Math.exp(-(((Math.abs(u) - at) / width) ** 2));
  const dip = (u: number): number => {
    const sag = Math.max(0, (Math.abs(u) - 0.4) / 0.6);
    const droop = glum ? (u < 0 ? 0.34 : 0.24) : 0.04;
    const curve = glum ? 0 : 0.09 * (1 - u * u);
    return mouth.upperH * (curve + droop * sag * sag * (3 - 2 * sag) + 0.05 * bell(u, 0, 0.14) - 0.12 * bell(u, 0.3, 0.22));
  };
  const part = (u: number): Point => ({ x: x(u), y: lineYAt(mouth.line.poly, x(u)) + dip(u) });
  return {
    box: polyBounds(mouth.whole.poly),
    half,
    part,
    at: (u, v, side) => {
      const p = part(u);
      const [top, bottom] = yRangeAt(mouth.whole.poly, p.x);
      return { x: p.x, y: p.y + ((side === 'upper' ? top : bottom) - p.y) * v };
    },
  };
}

const lipsBounds = ({ geo }: ArtContext): Rect => padRect(polyBounds(geo.mouth.whole.poly), 14);

/** The upper lip as a closed area, down to the shaped parting line (overshoots the top; it is clipped). */
function upperArea(map: LipMap): string {
  const { x, y, w } = map.box;
  return `${smooth(sample(map.part, -1, 1, 24))}L${n(x + w + 2)} ${n(y - 3)}L${n(x - 2)} ${n(y - 3)}Z`;
}

/** The dark seam between the lips: thickest under the bow, fading into the corners. */
function seam(map: LipMap, weight: number): string {
  const t = (u: number): number => weight * (0.2 + 0.8 * Math.exp(-((u / 0.5) ** 2))) * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 6));
  const top = sample((u) => ({ x: map.part(u).x, y: map.part(u).y - t(u) * 0.55 }), -1, 1, 24);
  const bottom = sample((u) => ({ x: map.part(u).x, y: map.part(u).y + t(u) }), -1, 1, 24);
  return ribbon(top, bottom);
}

/** A curve kept in `defs`, so the strokes stacked on it need not repeat it. */
const track = (id: string, d: string): string => `<path id="${id}" d="${d}"/>`;

/** Stacked translucent strokes along a track: a soft shadow that hugs a curve without needing a blur filter. */
const softStroke = (id: string, color: string, width: number, opacity: number, steps = 7): string =>
  `<g fill="none" stroke="${color}" stroke-opacity="${(opacity / steps).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round">` +
  Array.from({ length: steps }, (_, i) => `<use href="#${id}" stroke-width="${n((width * (steps - i)) / steps)}"/>`).join('') +
  '</g>';

type OnLip = (u: number, v: number, side: Side) => Point;

/** A tapered band that follows a lip at depth `v`: the shape of every light on it. */
function band(at: OnLip, side: Side, u0: number, u1: number, v: number, thick: number): string {
  const edge = (sign: number): Point[] =>
    Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * Math.PI;
      return at((u0 + u1) / 2 - ((u1 - u0) / 2) * Math.cos(a), v + sign * thick * 0.5 * Math.sin(a) ** 0.75, side);
    });
  return ribbon(edge(-1), edge(1));
}

/** The same band stacked from wide to narrow: a soft light with no blur. */
const softBand = (at: OnLip, side: Side, u0: number, u1: number, v: number, thick: number, color: string, opacity: number, steps = 7): string =>
  Array.from({ length: steps }, (_, i) => {
    const k = (steps - i) / steps;
    const mid = (u0 + u1) / 2;
    const reach = ((u1 - u0) / 2) * (0.55 + 0.45 * k);
    return `<path d="${band(at, side, mid - reach, mid + reach, v, thick * k)}" fill="${color}" fill-opacity="${(opacity / steps).toFixed(3)}"/>`;
  }).join('');

/** Wet gloss: a long window of light on the lower lip, its echo on the right, and a glint under each bow peak. */
const glossOn = (at: OnLip, tint: string): string => {
  const light = (side: Side, u0: number, u1: number, v: number, thick: number, o: number): string =>
    softBand(at, side, u0 - 0.03, u1 + 0.03, v, thick * 2, tint, o * 0.7, 4) + `<path d="${band(at, side, u0, u1, v, thick)}" fill="${WHITE}" fill-opacity="${o}"/>`;
  return (
    softBand(at, 'lower', -0.72, 0.68, 0.44, 0.8, tint, 0.62, 12) +
    light('lower', -0.52, -0.08, 0.36, 0.17, 0.95) +
    light('lower', 0.0, 0.09, 0.4, 0.15, 0.9) +
    light('lower', 0.34, 0.56, 0.38, 0.09, 0.6) +
    `<path d="${band(at, 'lower', -0.44, 0.44, 0.86, 0.07)}" fill="${tint}" fill-opacity="0.5"/>` +
    light('upper', -0.36, -0.14, 0.62, 0.15, 0.85) +
    light('upper', 0.15, 0.32, 0.64, 0.12, 0.6)
  );
};

/** Everything both lip states share: the clip, the two shaded lips, corner shadows, rim and seam. */
interface LipTones {
  upper: readonly [string, string, string];
  lower: readonly [string, string, string, string, string];
  shadow: string;
  shadowAlpha: number;
  corner: string;
  cornerAlpha: number;
  rim: string;
  rimAlpha: number;
  seam: string;
  seamWeight: number;
}

function paintLips(ctx: ArtContext, layer: string, map: LipMap, tones: LipTones, detail: string): string {
  const id = (name: string): string => sid(ctx, layer, name);
  const { mouth } = ctx.geo;
  const { x, y, w, h } = map.box;
  const mid = map.part(0).y;
  const [u0, u1, u2] = tones.upper;
  const [l0, l1, l2, l3, l4] = tones.lower;
  const defs =
    `<clipPath id="${id('clip')}"><path d="${mouth.whole.d}"/></clipPath>` +
    track(id('part'), smooth(sample(map.part, -1, 1, 24))) +
    track(id('edge'), mouth.whole.d) +
    linear(id('upper'), [{ o: 0, c: u0 }, { o: 0.45, c: u1 }, { o: 1, c: u2 }], 0, y, 0, mid + 2, true) +
    linear(
      id('lower'),
      [{ o: 0, c: l0 }, { o: 0.24, c: l1 }, { o: 0.52, c: l2 }, { o: 0.8, c: l3 }, { o: 1, c: l4 }],
      0,
      mid - 2,
      0,
      y + h,
      true,
    ) +
    linear(
      id('corner'),
      [
        { o: 0, c: tones.corner, a: tones.cornerAlpha },
        { o: 0.13, c: tones.corner, a: tones.cornerAlpha * 0.5 },
        { o: 0.3, c: tones.corner, a: 0 },
        { o: 0.7, c: tones.corner, a: 0 },
        { o: 0.87, c: tones.corner, a: tones.cornerAlpha * 0.5 },
        { o: 1, c: tones.corner, a: tones.cornerAlpha },
      ],
      x,
      0,
      x + w,
      0,
      true,
    );
  const area = `x="${n(x - 3)}" y="${n(y - 3)}" width="${n(w + 6)}" height="${n(h + 6)}"`;
  return (
    `<defs>${defs}</defs><g clip-path="${url(id('clip'))}">` +
    `<rect ${area} fill="${url(id('lower'))}"/>` +
    softStroke(id('part'), tones.shadow, mouth.lowerH * 0.62, tones.shadowAlpha, 11) +
    `<path d="${upperArea(map)}" fill="${url(id('upper'))}"/>` +
    detail +
    `<rect ${area} fill="${url(id('corner'))}"/>` +
    softStroke(id('edge'), tones.rim, 7, tones.rimAlpha, 6) +
    `<path d="${seam(map, tones.seamWeight)}" fill="${tones.seam}"/></g>`
  );
}

// ---- Bare lips (messy look) ----

/** Fine dry lines as [u, v start, v end, side, width]. */
const CRACKS: ReadonlyArray<readonly [number, number, number, Side, number]> = [
  [-0.64, 0.2, 0.7, 'lower', 0.7],
  [-0.2, 0.08, 0.5, 'lower', 0.75],
  [-0.07, 0.62, 0.92, 'lower', 0.6],
  [0.24, 0.1, 0.42, 'lower', 0.7],
  [0.62, 0.2, 0.66, 'lower', 0.7],
  [-0.5, 0.2, 0.66, 'upper', 0.6],
  [-0.1, 0.2, 0.7, 'upper', 0.65],
  [0.12, 0.16, 0.6, 'upper', 0.6],
  [0.56, 0.2, 0.62, 'upper', 0.6],
];

/** Peeling flakes as [u, v, side, length, height, degrees], sizes relative to the lower lip height. */
const FLAKES: ReadonlyArray<readonly [number, number, Side, number, number, number]> = [
  [-0.37, 0.48, 'lower', 0.72, 0.34, 10],
  [0.42, 0.42, 'lower', 0.56, 0.3, -22],
  [0.29, 0.5, 'upper', 0.54, 0.25, 12],
  [-0.33, 0.46, 'upper', 0.38, 0.2, -14],
];

/** A torn shard of dry skin in unit space: the first half of the points is its lifted upper edge. */
const SHARD: ReadonlyArray<readonly [number, number]> = [
  [-0.54, 0.16],
  [-0.36, -0.34],
  [-0.08, -0.3],
  [0.16, -0.56],
  [0.54, -0.3],
  [0.4, 0.14],
  [0.2, 0.06],
  [0.02, 0.46],
  [-0.2, 0.2],
];

/** A shard placed on the lip: its closed outline, or just the lifted edge. */
function shardPath(c: Point, len: number, h: number, turn: number, flip: boolean, part: 'all' | 'edge'): string {
  const a = (turn * Math.PI) / 180;
  const pts = SHARD.map(([x, y]) => {
    const lx = (flip ? -x : x) * len;
    const ly = y * h;
    return { x: c.x + lx * Math.cos(a) - ly * Math.sin(a), y: c.y + lx * Math.sin(a) + ly * Math.cos(a) };
  });
  if (part === 'edge') return smooth(pts.slice(0, 5));
  const count = pts.length;
  // Corners stay torn: each is only slightly rounded.
  const cut = (i: number, j: number): Point => {
    const p = pts[(i + count) % count] ?? c;
    const q = pts[(j + count) % count] ?? c;
    return { x: p.x + (q.x - p.x) * 0.3, y: p.y + (q.y - p.y) * 0.3 };
  };
  return `${pts.map((p, i) => `${i ? 'L' : 'M'}${pt(cut(i, i - 1))}Q${pt(p)} ${pt(cut(i, i + 1))}`).join('')}Z`;
}

function buildBare(ctx: ArtContext): string {
  const { skin } = ctx;
  const { lowerH } = ctx.geo.mouth;
  const map = lipMap(ctx.geo, true);
  // 0 on light skin, 1 on the deepest.
  const depth = Math.max(0, Math.min(1, (0.6 - luminance(skin.base)) / 0.48));
  // Drained of colour: her own lip tone pulled towards her skin shadow. Never greyed on deep skin.
  const dull = mix(mix(skin.lip, skin.shade, 0.46 - 0.2 * depth), skin.eyebag, 0.12 * (1 - depth));
  // Dry skin is a lighter version of her own lip: pushed far enough to stay crisp at phone size.
  const flake = mix(mix(skin.lip, skin.pimpleHead, 0.62), skin.blush, 0.22 * depth);
  const edge = lighten(mix(flake, skin.pimpleHead, 0.5), 0.35);
  const under = darken(skin.lipDeep, 0.18 + 0.16 * depth);
  const raw = mix(darken(skin.lipDeep, 0.3), skin.pimple, 0.25);

  const cracks = CRACKS.map(([u, a, b, side, w], i) =>
    sliver(map.at(u * 0.95, a, side), map.at(u * 1.05, b, side), (i % 2 ? 0.9 : -0.9) + u * 1.6, w),
  ).join('');

  const flakes = FLAKES.map(([u, v, side, len, h, turn], i) => {
    const c = map.at(u, v, side);
    const [L, H, flip] = [len * lowerH, h * lowerH, i % 2 === 1];
    return (
      `<path d="${shardPath({ x: c.x + 0.9, y: c.y + 2.2 }, L * 1.04, H * 1.06, turn, flip, 'all')}" fill="${under}" fill-opacity="0.75"/>` +
      `<path d="${shardPath(c, L, H, turn, flip, 'all')}" fill="${flake}"/>` +
      `<path d="${shardPath(c, L * 0.94, H * 0.9, turn, flip, 'edge')}" fill="none" stroke="${edge}" stroke-width="1.5" stroke-linecap="round"/>`
    );
  }).join('');

  // One deep split in the lower lip: raw inside, with a dry lifted rim on both sides.
  const splitAt = (dx: number, wide: number, from: number, to: number): string => {
    const pts = [0, 0.3, 0.6, 1].map((t, i) => {
      const p = map.at(0.07 + [0, 0.035, -0.01, 0.03][i]!, from + (to - from) * t, 'lower');
      return { p, w: wide * (1 - t ** 1.4) };
    });
    const left = pts.map(({ p, w }) => ({ x: p.x + dx - w, y: p.y }));
    const right = pts.map(({ p, w }) => ({ x: p.x + dx + w, y: p.y }));
    return `${smooth(left)}${smooth([...right].reverse(), 'L')}Z`;
  };
  const split =
    `<path d="${splitAt(0, 3.7, -0.04, 0.88)}" fill="${flake}" fill-opacity="0.9"/>` +
    `<path d="${splitAt(0.2, 2.3, -0.06, 0.8)}" fill="${raw}"/>`;

  // The grumpy part: shadow gathers under both ends of the mouth, so the corners look turned down.
  const scowl = ([-1, 1] as const)
    .map((dir) => {
      const pts = [0.5, 0.68, 0.84, 0.97].map((u) => map.at(dir * u, u * u * 0.5, 'lower'));
      const id = sid(ctx, 'lipsBare', dir < 0 ? 'scowl-left' : 'scowl-right');
      return `<defs>${track(id, smooth(pts))}</defs>${softStroke(id, under, lowerH * 0.34, 0.75, 8)}`;
    })
    .join('');

  const detail = scowl + `<path d="${cracks}" fill="${under}" fill-opacity="0.55"/>` + split + flakes;

  return paintLips(
    ctx,
    'lipsBare',
    map,
    {
      upper: [mix(dull, skin.lipDeep, 0.06), mix(dull, skin.lipDeep, 0.2), mix(dull, skin.lipDeep, 0.46)],
      lower: [mix(dull, skin.lipDeep, 0.3), mix(dull, skin.lipDeep, 0.08), mix(dull, flake, 0.12), dull, mix(dull, skin.lipDeep, 0.24)],
      shadow: skin.lipDeep,
      shadowAlpha: 0.42,
      corner: under,
      cornerAlpha: 0.6,
      rim: skin.lipDeep,
      rimAlpha: 0.3,
      seam: darken(skin.lipDeep, 0.3),
      seamWeight: 2,
    },
    detail,
  );
}

// ---- Her own lips, washed (soft and bare) ----

/** Her lips at their healthiest: her own tone with the blood back in it. */
export const ownLips = (skin: ArtContext['skin']): string => vivid(mix(skin.lip, skin.blush, 0.36), 0.12);

/** Round, blur-free light on both lips: pillows on the lower one, a soft spot on each bow peak. */
function volume(ctx: ArtContext, layer: string, map: LipMap, glow: string, k: number): string {
  const { upperH, lowerH } = ctx.geo.mouth;
  const id = sid(ctx, layer, 'glow');
  const pillow = (u: number, v: number, side: Side, rx: number, ry: number, o: number, turn: number): string => {
    const p = map.at(u, v, side);
    return `<ellipse cx="${n(p.x)}" cy="${n(p.y)}" rx="${n(rx)}" ry="${n(ry)}" transform="rotate(${turn} ${n(p.x)} ${n(p.y)})" fill="${url(id)}" fill-opacity="${n(o * k)}"/>`;
  };
  return (
    `<defs>${radial(id, [{ o: 0, c: glow, a: 0.92 }, { o: 0.3, c: glow, a: 0.74 }, { o: 0.65, c: glow, a: 0.26 }, { o: 1, c: glow, a: 0 }])}</defs>` +
    pillow(0, 0.54, 'lower', map.half * 0.8, lowerH * 0.44, 0.5, 0) +
    pillow(-0.28, 0.46, 'lower', map.half * 0.38, lowerH * 0.34, 0.72, 12) +
    pillow(0.28, 0.46, 'lower', map.half * 0.38, lowerH * 0.34, 0.58, -12) +
    pillow(-0.25, 0.64, 'upper', map.half * 0.36, upperH * 0.3, 0.72, -11) +
    pillow(0.25, 0.64, 'upper', map.half * 0.36, upperH * 0.3, 0.6, 11)
  );
}

/** Fine vertical lip lines that fan out from the middle: skin, not plastic. */
const creasesOf = (map: LipMap): string =>
  [-0.68, -0.53, -0.39, -0.26, -0.13, 0.12, 0.25, 0.4, 0.54, 0.7]
    .map((u, i) => {
      const lower = sliver(map.at(u * 0.94, 0.05, 'lower'), map.at(u * 1.05, 0.56 + (i % 3) * 0.14, 'lower'), u * 2.4, 0.7);
      const upper = sliver(map.at(u * 0.94, 0.08, 'upper'), map.at(u * 1.04, 0.56 + (i % 2) * 0.2, 'upper'), -u * 1.6, 0.55);
      return lower + upper;
    })
    .join('');

function buildSoft(ctx: ArtContext): string {
  const { skin, geo } = ctx;
  const map = lipMap(geo);
  const own = ownLips(skin);
  const deep = mix(skin.lipDeep, own, 0.12);
  const lit = vivid(mix(lighten(own, 0.32), skin.blush, 0.3), 0.15);
  const id = (name: string): string => sid(ctx, 'lipsSoft', name);
  const sheen = map.at(-0.2, 0.36, 'lower');
  // Bare lips melt into the skin: no pencil-sharp cut-out.
  const melt = softStroke(id('edge'), mix(own, skin.base, 0.45), 6, 0.6, 5);
  return (
    melt +
    paintLips(
      ctx,
      'lipsSoft',
      map,
      {
        upper: [mix(own, skin.base, 0.12), mix(own, deep, 0.14), mix(own, deep, 0.5)],
        lower: [mix(own, deep, 0.26), mix(own, deep, 0.04), lighten(own, 0.07), own, mix(own, deep, 0.18)],
        shadow: deep,
        shadowAlpha: 0.34,
        corner: skin.lipDeep,
        cornerAlpha: 0.34,
        rim: mix(own, skin.base, 0.35),
        rimAlpha: 0.4,
        seam: darken(skin.lipDeep, 0.22),
        seamWeight: 1.4,
      },
      volume(ctx, 'lipsSoft', map, lit, 0.72) +
        `<path d="${creasesOf(map)}" fill="${skin.lipDeep}" fill-opacity="0.08"/>` +
        `<defs>${radial(id('sheen'), [{ o: 0, c: WHITE, a: 0.34 }, { o: 0.5, c: WHITE, a: 0.14 }, { o: 1, c: WHITE, a: 0 }])}</defs>` +
        `<ellipse cx="${n(sheen.x)}" cy="${n(sheen.y)}" rx="${n(map.half * 0.24)}" ry="${n(geo.mouth.lowerH * 0.12)}" transform="rotate(6 ${n(sheen.x)} ${n(sheen.y)})" fill="${url(id('sheen'))}"/>`,
    )
  );
}

// ---- Lipstick (painted on the resting mouth) ----

interface StickTones {
  /** The shade itself, or her own healthy lips when she wears none. */
  base: string;
  /** The shade pushed towards its own shadow, 0..1. */
  dark: (t: number) => string;
  /** The shade's satin light. */
  glow: string;
  /** Pale tint for gloss halos. */
  tint: string;
  /** 0 for a strong shade, 1 for a pale nude. */
  nude: number;
}

/**
 * Lights and darks for any shade. Deep shades need stronger lights to keep their shape. Darks are
 * pushed away from white so a rose shadow turns raspberry, not grey, and very pale nudes shade into
 * her own flush, not brown.
 */
function stickTones({ lipstick: worn, skin }: ArtContext): StickTones {
  const bare = worn === skin.lip;
  const lipstick = bare ? ownLips(skin) : worn;
  const lum = Math.min(1, luminance(lipstick) / 0.45);
  const nude = Math.max(0, Math.min(1, (luminance(lipstick) - 0.3) / 0.3));
  const rich = (t: number): string => lighten(darken(lipstick, t * (0.5 + 0.1 * lum)), -t * 0.7 * lum);
  const rosy = (t: number): string => mix(mix(lipstick, skin.blush, Math.min(0.7, t * 1.3)), skin.lipDeep, t * 0.5);
  const clear = darken(lipstick, -0.55 * (1 - lum));
  return {
    base: lipstick,
    dark: (t) => (bare ? mix(lipstick, darken(skin.lipDeep, 0.2 * t), Math.min(1, t * 1.15)) : mix(rich(t), rosy(t), nude)),
    glow: lighten(clear, 0.24 + 0.08 * (1 - lum) + 0.2 * nude),
    tint: lighten(darken(lipstick, -0.4 * (1 - lum)), 0.55),
    nude,
  };
}

function buildColor(ctx: ArtContext): string {
  const map = lipMap(ctx.geo);
  const { base: lipstick, dark, glow, nude } = stickTones(ctx);
  return paintLips(
    ctx,
    'lipsColor',
    map,
    {
      upper: [mix(lipstick, glow, 0.1), dark(0.08), dark(0.36)],
      lower: [dark(0.13), dark(0.02), mix(lipstick, glow, 0.3), lipstick, dark(0.2)],
      shadow: dark(0.8),
      shadowAlpha: 0.34,
      corner: dark(0.8),
      cornerAlpha: 0.32,
      rim: dark(0.6),
      rimAlpha: 0.36,
      seam: darken(dark(0.72), 0.24 - 0.04 * nude),
      seamWeight: 1.5,
    },
    volume(ctx, 'lipsColor', map, glow, 1) + `<path d="${creasesOf(map)}" fill="${dark(0.7)}" fill-opacity="0.09"/>`,
  );
}

// ---- Gloss ----

const buildShine = (ctx: ArtContext): string => glossOn(lipMap(ctx.geo).at, stickTones(ctx).tint);

// ---- Her smile (finished look) ----

/** The four edges of a smiling mouth, each a function of `u` (-1 left corner .. 1 right corner). */
interface SmileMap {
  half: number;
  upperOut: (u: number) => Point;
  upperIn: (u: number) => Point;
  lowerIn: (u: number) => Point;
  lowerOut: (u: number) => Point;
  /** Bottom edge of the teeth. */
  teeth: (u: number) => Point;
  /** Height of the opening at its widest, 0 when closed. */
  gap: number;
  /** A point on a lip: `v` runs from the inner edge (0) to the outer edge (1). */
  at: (u: number, v: number, side: Side) => Point;
}

/**
 * One U curve carries the whole mouth: the upper lip bends with it, the teeth and the lower lip hang
 * from it. A tilt lifts the right corner, drops the left one, and slides the opening towards the
 * raised side.
 */
function smileMap({ smile }: Geometry): SmileMap {
  const { open, tilt, lift, upperH, lowerH } = smile;
  const half = smile.w / 2;
  const clampU = (u: number): number => Math.max(-1, Math.min(1, u));
  const dome = (u: number, p: number, q: number): number => Math.max(0, 1 - Math.abs(clampU(u)) ** p) ** q;
  const bell = (u: number, at: number, width: number): number => Math.exp(-(((Math.abs(u) - at) / width) ** 2));
  const gap = open > 0 ? 8 + 19 * open : 0;

  // The middle sinks as the corners rise, so the smile is a curve and never a tray.
  const sink = 3 + 7 * Math.min(1, open * 1.5);
  const inUp = (u: number): number => {
    const corner = lift * (u > 0 ? 1.08 + 0.2 * tilt : 1.08 - 0.5 * tilt);
    return smile.cy + sink - (corner + sink) * Math.abs(clampU(u)) ** 2.15 + 1.4 * bell(u, 0, 0.13);
  };
  // The opening runs from `from` to `to`, widest at `peak`: the lips meet just short of each corner.
  const to = 0.95;
  const from = -to + 0.4 * tilt;
  const peak = 0.3 * tilt;
  const parted = (u: number): number => gap * (u < peak ? dome((u - peak) / (peak - from), 2.7 - 0.6 * tilt, 0.9 + tilt) : dome((u - peak) / (to - peak), 2.7, 0.9));
  const upperT = upperH * (0.92 - 0.12 * open);
  const lowerT = lowerH * (0.86 - 0.2 * open);
  const bow = (u: number): number => 1 + 0.1 * bell(u, 0.19, 0.15) - 0.2 * bell(u, 0, 0.1);
  const teethH = gap * (1 - 0.2 * Math.min(1, open / 0.8));

  const inLow = (u: number): number => inUp(u) + parted(u);
  const point = (y: (u: number) => number) => (u: number): Point => ({ x: smile.cx + clampU(u) * half, y: y(u) });
  const outUp = (u: number): number => Math.max(smile.top, inUp(u) - upperT * dome(u, 1.7, 0.95) * bow(u));
  // On a smirk the lower lip stays full where the opening closes, so its outline is still one curve.
  const outLow = (u: number): number =>
    inLow(u) + lowerT * dome(u, 2.6, 0.78) + 0.55 * tilt * Math.max(0, gap * dome(u, 2.5, 0.95) - parted(u));
  return {
    half,
    gap,
    upperOut: point(outUp),
    upperIn: point(inUp),
    lowerIn: point(inLow),
    lowerOut: point(outLow),
    teeth: point((u) => inUp(u) + teethH * dome((u - peak * 0.6) / 0.92, 2.9, 0.8)),
    at: (u, v, side) => point((k) => (side === 'upper' ? inUp(k) + (outUp(k) - inUp(k)) * v : inLow(k) + (outLow(k) - inLow(k)) * v))(u),
  };
}

/** Samples packed towards the corners, where the curves turn fastest. */
const along = (f: (u: number) => Point, from = -1, to = 1, count = 30): Point[] =>
  Array.from({ length: count + 1 }, (_, i) => f(from + ((to - from) * (1 - Math.cos((i / count) * Math.PI))) / 2));

function smileBounds({ geo }: ArtContext): Rect {
  const map = smileMap(geo);
  return padRect(polyBounds([...along(map.upperOut), ...along(map.lowerOut)]), 30);
}

/** Her upper teeth from the middle out, each as a share of a front tooth. */
const TEETH = [1, 0.82, 0.84, 0.7, 0.56];
/** How far out the row of teeth reaches, as a share of the smile. */
const TEETH_REACH = 0.93;

/** Inside an open smile: warm dark, a hint of tongue, and a row of real teeth in the lip's shadow. */
function mouthInside(ctx: ArtContext, map: SmileMap, mouthDark: string): string {
  const { skin, geo } = ctx;
  const id = (name: string): string => sid(ctx, 'lipsSmile', name);
  const openD = ribbon(along(map.upperIn), along(map.lowerIn));
  const floor = map.lowerIn(0).y;
  const total = TEETH.reduce((a, b) => a + b, 0);
  const ends = TEETH.map((_, i) => (TEETH.slice(0, i + 1).reduce((a, b) => a + b, 0) / total) * TEETH_REACH).slice(0, -1);
  const joints = [...ends.map((u) => -u).reverse(), 0, ...ends];
  // The biting edge: one smooth arc with a small rounded notch where two teeth meet.
  const bite = (u: number): Point => {
    const p = map.teeth(u);
    const notch = Math.max(...joints.map((j) => Math.exp(-((((u - j) * map.half) / 2.1) ** 2)) * (1 - 0.6 * Math.abs(j))));
    return { x: p.x, y: p.y - 0.1 * map.gap * notch };
  };
  const gum = sample((u) => ({ x: map.upperIn(u).x, y: map.upperIn(u).y - 3 }), -TEETH_REACH, TEETH_REACH, 24);
  const edge = sample(bite, TEETH_REACH, -TEETH_REACH, 150);
  const teethD = `M${[...gum, ...edge].map(pt).join('L')}Z`;
  const enamel = '#FFFDF8';
  const shaded = mix(enamel, mix(skin.lipDeep, skin.blush, 0.5), 0.42);
  const seams = joints
    .map((j) => {
      const [top, bottom] = [map.upperIn(j).y, bite(j).y];
      return sliver({ x: map.upperIn(j).x, y: top + (bottom - top) * 0.12 }, { x: map.upperIn(j).x + j * 0.8, y: bottom + 0.6 }, j * 1.6, 0.62);
    })
    .join('');
  const x0 = geo.smile.cx - map.half * 0.92;
  const x1 = geo.smile.cx + map.half * 0.92;
  return (
    `<defs><clipPath id="${id('openClip')}"><path d="${openD}"/></clipPath>` +
    linear(id('deep'), [{ o: 0, c: darken(mouthDark, 0.25) }, { o: 1, c: mix(mouthDark, skin.lipDeep, 0.35) }], 0, map.upperIn(0).y, 0, floor, true) +
    linear(id('teeth'), [{ o: 0, c: shaded }, { o: 0.14, c: mix(enamel, shaded, 0.5) }, { o: 0.3, c: enamel }, { o: 0.7, c: enamel }, { o: 0.86, c: mix(enamel, shaded, 0.5) }, { o: 1, c: shaded }], x0, 0, x1, 0, true) +
    radial(id('tongue'), [{ o: 0, c: mix(skin.blush, skin.lip, 0.4), a: 0.95 }, { o: 0.55, c: mix(skin.blush, skin.lipDeep, 0.5), a: 0.75 }, { o: 1, c: skin.lipDeep, a: 0 }]) +
    // The dark runs on a little under both lips, so no skin glints through the seam.
    `</defs><path d="${openD}" fill="${mouthDark}" stroke="${mouthDark}" stroke-width="2" stroke-linejoin="round"/>` +
    `<g clip-path="${url(id('openClip'))}"><path d="${openD}" fill="${url(id('deep'))}"/>` +
    (geo.smile.open > 0.9 ? `<ellipse cx="${n(geo.smile.cx)}" cy="${n(floor + 2)}" rx="${n(map.half * 0.46)}" ry="${n(map.gap * 0.42)}" fill="${url(id('tongue'))}"/>` : '') +
    `<path d="${teethD}" fill="${url(id('teeth'))}"/><path d="${seams}" fill="${mix(shaded, skin.lipDeep, 0.3)}" fill-opacity="0.42"/>` +
    softStroke(id('upperIn'), mix(mouthDark, skin.lipDeep, 0.5), 2 + map.gap * 0.36, 0.4, 7) +
    '</g>'
  );
}

/** The skin a smile moves: a light on the lifted cheek, a fine curved dimple line beside each corner, a soft shadow under the lip. */
function smileSkin(ctx: ArtContext, map: SmileMap): string {
  const { skin } = ctx;
  const id = (name: string): string => sid(ctx, 'lipsSmile', name);
  const crease = mix(skin.deep, skin.blush, 0.25);
  const corners = ([-1, 1] as const)
    .map((dir) => {
      const c = map.upperIn(dir);
      const at = (dx: number, dy: number): Point => ({ x: c.x + dir * dx, y: c.y + dy });
      const lit = at(19, -9);
      const arc = smooth([at(8, -10), at(11.5, -5), at(11.8, 1), at(9, 6)]);
      return (
        `<ellipse cx="${n(lit.x)}" cy="${n(lit.y)}" rx="10" ry="14" fill="${url(id('cheek'))}"/>` +
        `<defs>${track(id(`fold${dir}`), arc)}</defs>${softStroke(id(`fold${dir}`), skin.shade, 9, 0.42, 6)}` +
        `<path d="${sliver(at(8, -10), at(9, 6), dir * -3.6, 1.3)}" fill="${crease}" fill-opacity="0.42"/>` +
        `<path d="${sliver(at(-7, 3.6), at(4.5, -3), dir * 0.9, 1.3)}" fill="${mix(skin.lipDeep, skin.deep, 0.4)}" fill-opacity="0.7"/>`
      );
    })
    .join('');
  const base = map.lowerOut(0);
  return (
    `<defs>${radial(id('cheek'), [{ o: 0, c: skin.light, a: 0.55 }, { o: 0.5, c: skin.light, a: 0.25 }, { o: 1, c: skin.light, a: 0 }])}` +
    `${radial(id('chin'), [{ o: 0, c: mix(skin.shade, skin.deep, 0.35), a: 0.6 }, { o: 0.5, c: skin.shade, a: 0.34 }, { o: 1, c: skin.shade, a: 0 }])}</defs>` +
    `<ellipse cx="${n(base.x)}" cy="${n(base.y + 1)}" rx="${n(map.half * 0.58)}" ry="12" fill="${url(id('chin'))}"/>${corners}`
  );
}

function buildSmile(ctx: ArtContext): string {
  const { geo, lipLiner, lined, glossy, skin } = ctx;
  const { lowerH, upperH } = geo.smile;
  const id = (name: string): string => sid(ctx, 'lipsSmile', name);
  const map = smileMap(geo);
  const { base, dark, glow, tint, nude } = stickTones(ctx);
  const upperD = ribbon(along(map.upperOut), along(map.upperIn));
  const lowerD = ribbon(along(map.lowerIn), along(map.lowerOut));
  const { x, y, w, h } = polyBounds([...along(map.upperOut), ...along(map.lowerOut)]);
  const outer = smooth(along(map.upperOut)) + smooth(along(map.lowerOut));
  const seam = darken(dark(0.75), 0.25 - 0.05 * nude);
  const light = (side: Side, u0: number, u1: number, v: number, thick: number, o: number): string => softBand(map.at, side, u0, u1, v, thick, glow, o, 7);
  const defs =
    track(id('upperIn'), smooth(along(map.upperIn))) +
    track(id('lowerIn'), smooth(along(map.lowerIn))) +
    track(id('outer'), outer) +
    `<clipPath id="${id('upperClip')}"><path d="${upperD}"/></clipPath><clipPath id="${id('lowerClip')}"><path d="${lowerD}"/></clipPath>` +
    linear(id('sides'), [{ o: 0, c: dark(0.8), a: 0.42 }, { o: 0.1, c: dark(0.8), a: 0.16 }, { o: 0.24, c: dark(0.8), a: 0 }, { o: 0.76, c: dark(0.8), a: 0 }, { o: 0.9, c: dark(0.8), a: 0.16 }, { o: 1, c: dark(0.8), a: 0.42 }], x, 0, x + w, 0, true);

  // Satin lips, and her pencil line feathered into them. Every light and shadow follows the curve of the smile.
  const area = `x="${n(x - 2)}" y="${n(y - 2)}" width="${n(w + 4)}" height="${n(h + 4)}"`;
  const pencil = darken(lipLiner, 0.24);
  const feather = lined ? softStroke(id('outer'), pencil, 10, 0.55, 6) : '';
  const upper =
    `<g clip-path="${url(id('upperClip'))}"><rect ${area} fill="${dark(0.04)}"/>` +
    softStroke(id('upperIn'), dark(0.7), upperH * 0.72, 0.46, 9) +
    light('upper', -0.66, -0.03, 0.62, 0.72, 0.9) +
    light('upper', 0.03, 0.66, 0.62, 0.72, 0.78) +
    softStroke(id('outer'), dark(0.5), 4, 0.3, 5) +
    `${feather}<rect ${area} fill="${url(id('sides'))}"/></g>`;
  const lower =
    `<g clip-path="${url(id('lowerClip'))}"><rect ${area} fill="${base}"/>` +
    softStroke(id('lowerIn'), dark(0.7), lowerH * 0.42, 0.4, 9) +
    softStroke(id('outer'), dark(0.6), lowerH * 0.44, 0.44, 9) +
    light('lower', -0.8, 0.8, 0.48, 0.74, 0.7) +
    light('lower', -0.62, 0.02, 0.44, 0.6, 0.4) +
    `${feather}<rect ${area} fill="${url(id('sides'))}"/></g>`;
  const rim = `<path d="${ribbon(along((u) => ({ x: map.upperIn(u).x, y: map.upperIn(u).y - 0.8 })), along((u) => ({ x: map.upperIn(u).x, y: map.upperIn(u).y + (map.gap > 0 ? 0.3 : 1) })))}" fill="${seam}"/>`;
  const line = lined ? `<path d="${outer}" fill="none" stroke="${pencil}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" stroke-opacity="0.9"/>` : '';
  const mouthDark = darken(mix(skin.lipDeep, dark(0.7), 0.5), 0.44);

  return (
    `<defs>${defs}</defs>${smileSkin(ctx, map)}<path d="${upperD}${lowerD}" fill="${dark(0.7)}"/>` +
    `${map.gap > 0 ? mouthInside(ctx, map, mouthDark) : ''}${upper}${lower}${rim}${line}${glossy ? glossOn(map.at, tint) : ''}`
  );
}

export const lipLayers: LayerDef[] = [
  { id: 'lipsBare', z: 70, bounds: lipsBounds, build: buildBare, detail: 2.6 },
  { id: 'lipsSoft', z: 70.5, bounds: lipsBounds, build: buildSoft, detail: 2.6 },
  { id: 'lipsColor', z: 72, bounds: lipsBounds, build: buildColor, uses: (c) => c.lipstick, detail: 2.6 },
  { id: 'lipsShine', z: 74, bounds: lipsBounds, build: buildShine, uses: (c) => c.lipstick, detail: 2.6 },
  { id: 'lipsSmile', z: 75, bounds: smileBounds, build: buildSmile, uses: (c) => [c.lipstick, c.lined && c.lipLiner, c.glossy], detail: 2.2 },
];
