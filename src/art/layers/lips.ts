/**
 * Lips. At rest: bare and chapped, then satin lipstick plus gloss. `geo.mouth.whole` is the lipstick
 * tool's target, so `lipsBare` and `lipsColor` are painted inside that one clip and share one parting
 * line: the swap under the finger never shows a fringe or a step. Then `lipsSmile`, her own smile
 * from `geo.smile`, drawn over the resting mouth. Every lipstick tone is derived from the shade.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { padRect, polyBounds } from '../shapes';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, Geometry, LayerDef, Point, Rect } from '../types';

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

const pt = (p: Point): string => `${n(p.x)} ${n(p.y)}`;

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
 * The resting mouth. One parting line serves both the chapped and the painted lips, so they can meet
 * at any paint edge. It is flat with a small dip under the bow, and droops at the ends (a little
 * more on the left): glum when chapped, a soft pout once painted.
 */
function lipMap({ mouth }: Geometry): LipMap {
  const half = mouth.w / 2;
  const x = (u: number): number => mouth.cx + Math.max(-0.995, Math.min(0.995, u)) * half;
  const bell = (u: number, at: number, width: number): number => Math.exp(-(((Math.abs(u) - at) / width) ** 2));
  const dip = (u: number): number => {
    const sag = Math.max(0, (Math.abs(u) - 0.4) / 0.6);
    return mouth.upperH * ((u < 0 ? 0.34 : 0.24) * sag * sag * (3 - 2 * sag) + 0.03 * bell(u, 0, 0.16) - 0.12 * bell(u, 0.32, 0.25));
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

/** Stacked translucent strokes: a soft shadow that hugs a curve without needing a blur filter. */
const softStroke = (d: string, color: string, width: number, opacity: number, steps = 7): string =>
  Array.from({ length: steps }, (_, i) => {
    const w = (width * (steps - i)) / steps;
    return `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${(opacity / steps).toFixed(3)}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join('');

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
  const partD = smooth(sample(map.part, -1, 1, 24));
  const [u0, u1, u2] = tones.upper;
  const [l0, l1, l2, l3, l4] = tones.lower;
  const defs =
    `<clipPath id="${id('clip')}"><path d="${mouth.whole.d}"/></clipPath>` +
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
    softStroke(partD, tones.shadow, mouth.lowerH * 0.62, tones.shadowAlpha, 11) +
    `<path d="${upperArea(map)}" fill="${url(id('upper'))}"/>` +
    detail +
    `<rect ${area} fill="${url(id('corner'))}"/>` +
    softStroke(mouth.whole.d, tones.rim, 7, tones.rimAlpha, 6) +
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
  const map = lipMap(ctx.geo);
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
      return softStroke(smooth(pts), under, lowerH * 0.34, 0.75, 8);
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

/** After a wash: the same mouth in her own healthy colour, no cracks and no flakes. */
function buildSoft(ctx: ArtContext): string {
  const { skin } = ctx;
  const map = lipMap(ctx.geo);
  const { lip, lipDeep } = skin;
  return paintLips(
    ctx,
    'lipsSoft',
    map,
    {
      upper: [mix(lip, lipDeep, 0.04), mix(lip, lipDeep, 0.16), mix(lip, lipDeep, 0.4)],
      lower: [mix(lip, lipDeep, 0.24), mix(lip, lipDeep, 0.04), lighten(lip, 0.1), lip, mix(lip, lipDeep, 0.2)],
      shadow: lipDeep,
      shadowAlpha: 0.36,
      corner: darken(lipDeep, 0.1),
      cornerAlpha: 0.4,
      rim: lipDeep,
      rimAlpha: 0.24,
      seam: darken(lipDeep, 0.3),
      seamWeight: 1.7,
    },
    '',
  );
}

// ---- Lipstick (painted on the resting mouth) ----

interface StickTones {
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
function stickTones({ lipstick, skin }: ArtContext): StickTones {
  const lum = Math.min(1, luminance(lipstick) / 0.45);
  const nude = Math.max(0, Math.min(1, (luminance(lipstick) - 0.3) / 0.3));
  const rich = (t: number): string => lighten(darken(lipstick, t * (0.5 + 0.1 * lum)), -t * 0.7 * lum);
  const rosy = (t: number): string => mix(mix(lipstick, skin.blush, Math.min(0.7, t * 1.3)), skin.lipDeep, t * 0.5);
  const vivid = darken(lipstick, -0.55 * (1 - lum));
  return {
    dark: (t) => mix(rich(t), rosy(t), nude),
    glow: lighten(vivid, 0.24 + 0.08 * (1 - lum) + 0.2 * nude),
    tint: lighten(darken(lipstick, -0.4 * (1 - lum)), 0.55),
    nude,
  };
}

function buildColor(ctx: ArtContext): string {
  const { lipstick } = ctx;
  const map = lipMap(ctx.geo);
  const id = (name: string): string => sid(ctx, 'lipsColor', name);
  const { upperH, lowerH } = ctx.geo.mouth;
  const { dark, glow, nude } = stickTones(ctx);

  // Satin volume: two pillows on the lower lip and one soft light on each bow peak.
  const pillow = (u: number, v: number, side: Side, rx: number, ry: number, o: number, turn: number): string => {
    const p = map.at(u, v, side);
    return `<ellipse cx="${n(p.x)}" cy="${n(p.y)}" rx="${n(rx)}" ry="${n(ry)}" transform="rotate(${turn} ${n(p.x)} ${n(p.y)})" fill="${url(id('glow'))}" fill-opacity="${o}"/>`;
  };
  const volume =
    `<defs>${radial(id('glow'), [{ o: 0, c: glow, a: 1 }, { o: 0.45, c: glow, a: 0.6 }, { o: 1, c: glow, a: 0 }])}</defs>` +
    pillow(0, 0.6, 'lower', map.half * 0.74, lowerH * 0.36, 0.42, 0) +
    pillow(-0.3, 0.5, 'lower', map.half * 0.36, lowerH * 0.32, 0.8, 13) +
    pillow(0.3, 0.5, 'lower', map.half * 0.36, lowerH * 0.32, 0.66, -13) +
    pillow(-0.26, 0.62, 'upper', map.half * 0.32, upperH * 0.26, 0.74, -10) +
    pillow(0.26, 0.62, 'upper', map.half * 0.32, upperH * 0.26, 0.62, 10);

  // Barely-there lip creases keep it satin rather than plastic.
  const creases = [-0.62, -0.46, -0.32, -0.18, -0.05, 0.08, 0.21, 0.35, 0.49, 0.64]
    .map((u, i) => {
      const lower = sliver(map.at(u * 0.94, 0.06, 'lower'), map.at(u * 1.05, 0.62 + (i % 3) * 0.12, 'lower'), u * 2.4, 0.75);
      const upper = sliver(map.at(u * 0.94, 0.08, 'upper'), map.at(u * 1.04, 0.6 + (i % 2) * 0.16, 'upper'), -u * 1.6, 0.55);
      return lower + upper;
    })
    .join('');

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
      seamWeight: 1.75,
    },
    volume + `<path d="${creases}" fill="${dark(0.7)}" fill-opacity="0.09"/>`,
  );
}

// ---- Gloss ----

function buildShine(ctx: ArtContext): string {
  const map = lipMap(ctx.geo);
  const id = (name: string): string => sid(ctx, 'lipsShine', name);
  const { mouth } = ctx.geo;
  const { tint } = stickTones(ctx);

  // A round-ended gloss streak at depth `v` of the lower lip, from u0 to u1. It is placed in lip
  // space, so it curves up with the smile, and it is fatter toward the centre, like poured light.
  const streak = (u0: number, u1: number, v: number, thick: number): string => {
    const fat = u0 + u1 < 0 ? 1 : -1;
    const edge = (sign: number): Point[] =>
      Array.from({ length: 17 }, (_, i) => {
        const a = (i / 16) * Math.PI;
        const p = map.at((u0 + u1) / 2 - ((u1 - u0) / 2) * Math.cos(a), v, 'lower');
        const t = mouth.lowerH * thick * 0.5 * Math.sin(a) ** 0.7 * (1 - 0.14 * fat * Math.cos(a));
        return { x: p.x, y: p.y + sign * t };
      });
    return ribbon(edge(-1), edge(1));
  };
  const glowAt = map.at(-0.08, 0.46, 'lower');
  const twinkle = (u: number, v: number, r: number): string => {
    const p = map.at(u, v, 'upper');
    const k = r * 0.2;
    return (
      `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(r * 1.05)}" fill="${url(id('halo'))}"/>` +
      `<path d="M${n(p.x)} ${n(p.y - r)}Q${n(p.x + k)} ${n(p.y - k)} ${n(p.x + r)} ${n(p.y)}Q${n(p.x + k)} ${n(p.y + k)} ${n(p.x)} ${n(p.y + r)}` +
      `Q${n(p.x - k)} ${n(p.y + k)} ${n(p.x - r)} ${n(p.y)}Q${n(p.x - k)} ${n(p.y - k)} ${n(p.x)} ${n(p.y - r)}Z" fill="${WHITE}" fill-opacity="0.95"/>`
    );
  };
  return (
    `<defs>` +
    radial(id('halo'), [{ o: 0, c: tint, a: 0.6 }, { o: 0.5, c: tint, a: 0.25 }, { o: 1, c: tint, a: 0 }]) +
    linear(id('gloss'), [{ o: 0, c: WHITE, a: 0.98 }, { o: 0.55, c: WHITE, a: 0.9 }, { o: 1, c: WHITE, a: 0.55 }]) +
    `</defs>` +
    `<ellipse cx="${n(glowAt.x)}" cy="${n(glowAt.y)}" rx="${n(map.half * 0.56)}" ry="${n(mouth.lowerH * 0.36)}" fill="${url(id('halo'))}" fill-opacity="0.7"/>` +
    `<path d="${streak(-0.52, -0.03, 0.42, 0.17)}" fill="${url(id('gloss'))}"/>` +
    `<path d="${streak(0.05, 0.15, 0.42, 0.15)}" fill="${url(id('gloss'))}"/>` +
    `<path d="${streak(0.24, 0.5, 0.42, 0.11)}" fill="${WHITE}" fill-opacity="0.55"/>` +
    `<path d="${streak(-0.4, 0.4, 0.87, 0.07)}" fill="${tint}" fill-opacity="0.42"/>` +
    twinkle(-0.27, 0.6, 4.6) +
    twinkle(0.25, 0.64, 3.2)
  );
}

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
 * One U curve carries the whole mouth: both lips and the teeth hang from it. A tilt lifts the right
 * corner, drops the left one, and slides the opening towards the raised side.
 */
function smileMap({ smile }: Geometry): SmileMap {
  const { open, tilt, lift, upperH, lowerH } = smile;
  const half = smile.w / 2;
  const clampU = (u: number): number => Math.max(-1, Math.min(1, u));
  const dome = (u: number, p: number, q: number): number => Math.max(0, 1 - Math.abs(clampU(u)) ** p) ** q;
  const bell = (u: number, at: number, width: number): number => Math.exp(-(((Math.abs(u) - at) / width) ** 2));
  const gap = open > 0 ? 6 + 19 * open : 0;

  const spine = (u: number): number => smile.cy - lift * (u > 0 ? 1 + 0.3 * tilt : 1 - 0.55 * tilt) * Math.abs(clampU(u)) ** 2.1;
  // The opening runs from `from` to `to`, widest at `peak`: the lips meet just short of each corner.
  const to = 0.95;
  const from = -to + 0.4 * tilt;
  const peak = 0.3 * tilt;
  const parted = (u: number): number => gap * (u < peak ? dome((u - peak) / (peak - from), 2.5 - 0.2 * tilt, 0.95 + tilt) : dome((u - peak) / (to - peak), 2.5, 0.95));
  const upperT = upperH * (0.92 - 0.12 * open);
  const lowerT = lowerH * (0.88 - 0.24 * open);
  const bow = (u: number): number => 1 + 0.07 * bell(u, 0.2, 0.2) - 0.2 * bell(u, 0, 0.12);
  const teethH = gap * (1 - 0.27 * Math.min(1, open / 0.8));
  // An open smile sinks a little in the middle, so even the upper lip bends into the U.
  const sink = (u: number): number => 1 + 4 * Math.min(1, open * 1.6) * (1 - Math.abs(clampU(u)) ** 2);

  const inUp = (u: number): number => spine(u) + sink(u) - 0.06 * parted(u);
  const inLow = (u: number): number => spine(u) + sink(u) + 0.94 * parted(u);
  const point = (y: (u: number) => number) => (u: number): Point => ({ x: smile.cx + clampU(u) * half, y: y(u) });
  const outUp = (u: number): number => Math.max(smile.top, inUp(u) - upperT * dome(u, 1.9, 0.92) * bow(u));
  // On a smirk the lower lip stays full where the opening closes, so its outline is still one curve.
  const outLow = (u: number): number =>
    inLow(u) + lowerT * dome(u, 2.4, 0.8) + 0.55 * tilt * Math.max(0, gap * dome(u, 2.5, 0.95) - parted(u));
  return {
    half,
    gap,
    upperOut: point(outUp),
    upperIn: point(inUp),
    lowerIn: point(inLow),
    lowerOut: point(outLow),
    teeth: point((u) => inUp(u) + teethH * dome((u - peak * 0.6) / 0.92, 3.4, 0.75)),
    at: (u, v, side) => point((k) => (side === 'upper' ? inUp(k) + (outUp(k) - inUp(k)) * v : inLow(k) + (outLow(k) - inLow(k)) * v))(u),
  };
}

/** Samples packed towards the corners, where the curves turn fastest. */
const along = (f: (u: number) => Point, from = -1, to = 1, count = 40): Point[] =>
  Array.from({ length: count + 1 }, (_, i) => f(from + ((to - from) * (1 - Math.cos((i / count) * Math.PI))) / 2));

function smileBounds({ geo }: ArtContext): Rect {
  const map = smileMap(geo);
  return padRect(polyBounds([...along(map.upperOut), ...along(map.lowerOut)]), 26);
}

function buildSmile(ctx: ArtContext): string {
  const { geo, skin, lipstick, lipLiner, lined, glossy } = ctx;
  const { open, lowerH, upperH } = geo.smile;
  const id = (name: string): string => sid(ctx, 'lipsSmile', name);
  const map = smileMap(geo);
  const { dark, glow, tint, nude } = stickTones(ctx);
  const box = polyBounds([...along(map.upperOut), ...along(map.lowerOut)]);
  const upperD = ribbon(along(map.upperOut), along(map.upperIn));
  const lowerD = ribbon(along(map.lowerIn), along(map.lowerOut));
  const wholeD = ribbon(along(map.upperOut), along(map.lowerOut));
  const openD = ribbon(along(map.upperIn), along(map.lowerIn));
  const mouthDark = darken(mix(skin.lipDeep, dark(0.7), 0.5), 0.44);

  // A tapered band that follows a lip at depth `v`; stacked, it makes a soft light with no blur.
  const band = (side: Side, u0: number, u1: number, v: number, thick: number): string => {
    const edge = (sign: number): Point[] =>
      Array.from({ length: 21 }, (_, i) => {
        const a = (i / 20) * Math.PI;
        return map.at((u0 + u1) / 2 - ((u1 - u0) / 2) * Math.cos(a), v + sign * thick * 0.5 * Math.sin(a) ** 0.75, side);
      });
    return ribbon(edge(-1), edge(1));
  };
  const softBand = (side: Side, u0: number, u1: number, v: number, thick: number, color: string, opacity: number, steps = 7): string =>
    Array.from({ length: steps }, (_, i) => {
      const k = (steps - i) / steps;
      const mid = (u0 + u1) / 2;
      const reach = ((u1 - u0) / 2) * (0.55 + 0.45 * k);
      return `<path d="${band(side, mid - reach, mid + reach, v, thick * k)}" fill="${color}" fill-opacity="${(opacity / steps).toFixed(3)}"/>`;
    }).join('');

  const defs =
    `<clipPath id="${id('upperClip')}"><path d="${upperD}"/></clipPath>` +
    `<clipPath id="${id('lowerClip')}"><path d="${lowerD}"/></clipPath>` +
    `<clipPath id="${id('openClip')}"><path d="${openD}"/></clipPath>` +
    linear(id('sides'), [{ o: 0, c: dark(0.85), a: 0.5 }, { o: 0.1, c: dark(0.85), a: 0.2 }, { o: 0.24, c: dark(0.85), a: 0 }, { o: 0.76, c: dark(0.85), a: 0 }, { o: 0.9, c: dark(0.85), a: 0.2 }, { o: 1, c: dark(0.85), a: 0.5 }], box.x, 0, box.x + box.w, 0, true) +
    linear(id('gloss'), [{ o: 0, c: WHITE, a: 0.96 }, { o: 0.55, c: WHITE, a: 0.86 }, { o: 1, c: WHITE, a: 0.5 }]) +
    radial(id('dimple'), [{ o: 0, c: skin.deep, a: 0.62 }, { o: 0.45, c: skin.deep, a: 0.3 }, { o: 1, c: skin.deep, a: 0 }]) +
    radial(id('cheek'), [{ o: 0, c: skin.light, a: 0.6 }, { o: 0.5, c: skin.light, a: 0.28 }, { o: 1, c: skin.light, a: 0 }]) +
    radial(id('chin'), [{ o: 0, c: mix(skin.shade, skin.deep, 0.35), a: 0.6 }, { o: 0.5, c: skin.shade, a: 0.34 }, { o: 1, c: skin.shade, a: 0 }]);

  // Skin around the smile: a lifted cheek and a dimple that grows out of each corner, and a soft
  // shadow under the lower lip.
  const corners = ([-1, 1] as const)
    .map((dir) => {
      const c = map.upperIn(dir);
      const at = (dx: number, dy: number): Point => ({ x: c.x + dir * dx, y: c.y + dy });
      const fold = mix(skin.deep, skin.lipDeep, 0.5);
      // The mouth line runs on past the corner and fades up into the dimple.
      return (
        `<ellipse cx="${n(c.x + dir * 10)}" cy="${n(c.y - 10)}" rx="15" ry="13" fill="${url(id('cheek'))}"/>` +
        `<ellipse cx="${n(c.x + dir * 3)}" cy="${n(c.y)}" rx="11" ry="13" transform="rotate(${dir * 14} ${n(c.x + dir * 3)} ${n(c.y)})" fill="${url(id('dimple'))}"/>` +
        `<path d="${sliver(at(-8, 3.4), at(5, -2.4), dir * 0.9, 1.7)}" fill="${fold}" fill-opacity="0.6"/>`
      );
    })
    .join('');
  const base = map.lowerOut(0);
  const underLip = `<ellipse cx="${n(base.x)}" cy="${n(base.y + 1)}" rx="${n(map.half * 0.58)}" ry="12" fill="${url(id('chin'))}"/>`;

  // Inside an open smile: warm dark, a hint of tongue, one soft band of teeth in the lip's shadow.
  const inside = (): string => {
    if (map.gap <= 0) return '';
    const top = map.upperIn(0).y;
    const floor = map.lowerIn(0).y;
    const teethD = ribbon(along((u) => ({ x: map.upperIn(u).x, y: map.upperIn(u).y - 3 }), -0.94, 0.94), along(map.teeth, -0.94, 0.94));
    const enamel = '#FFFCF7';
    const shaded = mix(enamel, mix(skin.lipDeep, skin.blush, 0.3), 0.5);
    const gaps = [-0.5, -0.33, -0.165, 0, 0.165, 0.33, 0.5]
      .map((u) => sliver(map.upperIn(u), { x: map.teeth(u).x, y: map.teeth(u).y - 1 }, u * 1.2, 0.5))
      .join('');
    return (
      `<defs>` +
      linear(id('deep'), [{ o: 0, c: darken(mouthDark, 0.25) }, { o: 1, c: mix(mouthDark, skin.lipDeep, 0.35) }], 0, top, 0, floor, true) +
      linear(id('teeth'), [{ o: 0, c: shaded }, { o: 0.16, c: mix(enamel, shaded, 0.45) }, { o: 0.32, c: enamel }, { o: 0.68, c: enamel }, { o: 0.84, c: mix(enamel, shaded, 0.45) }, { o: 1, c: shaded }], box.x + map.half * 0.12, 0, box.x + box.w - map.half * 0.12, 0, true) +
      radial(id('tongue'), [{ o: 0, c: mix(skin.blush, skin.lip, 0.4), a: 0.95 }, { o: 0.55, c: mix(skin.blush, skin.lipDeep, 0.5), a: 0.75 }, { o: 1, c: skin.lipDeep, a: 0 }]) +
      `</defs><g clip-path="${url(id('openClip'))}">` +
      `<path d="${openD}" fill="${url(id('deep'))}"/>` +
      (open > 0.9 ? `<ellipse cx="${n(geo.smile.cx)}" cy="${n(floor + 2)}" rx="${n(map.half * 0.46)}" ry="${n(map.gap * 0.42)}" fill="${url(id('tongue'))}"/>` : '') +
      `<path d="${teethD}" fill="${url(id('teeth'))}"/>` +
      `<path d="${gaps}" fill="${shaded}" fill-opacity="0.22"/>` +
      softStroke(smooth(along(map.upperIn)), mix(mouthDark, skin.lipDeep, 0.4), 3 + map.gap * 0.34, 0.42, 7) +
      `</g>`
    );
  };

  // Satin lips. Every light and shadow follows the curve of the smile.
  const { x, y, w, h } = box;
  const area = `x="${n(x - 2)}" y="${n(y - 2)}" width="${n(w + 4)}" height="${n(h + 4)}"`;
  const outer = smooth(along(map.upperOut)) + smooth(along(map.lowerOut));
  const upper =
    `<g clip-path="${url(id('upperClip'))}"><rect ${area} fill="${dark(0.05)}"/>` +
    softStroke(smooth(along(map.upperIn)), dark(0.7), upperH * 0.72, 0.42, 8) +
    softBand('upper', -0.7, -0.02, 0.6, 0.7, glow, 0.85) +
    softBand('upper', 0.02, 0.7, 0.6, 0.7, glow, 0.75) +
    softStroke(outer, dark(0.55), 4.5, 0.36, 5) +
    `<rect ${area} fill="${url(id('sides'))}"/></g>`;
  const lower =
    `<g clip-path="${url(id('lowerClip'))}"><rect ${area} fill="${lipstick}"/>` +
    softStroke(smooth(along(map.lowerIn)), dark(0.7), lowerH * 0.5, 0.46, 9) +
    softStroke(outer, dark(0.6), lowerH * 0.42, 0.42, 8) +
    softBand('lower', -0.78, 0.78, 0.5, 0.7, glow, 0.85, 9) +
    `<rect ${area} fill="${url(id('sides'))}"/></g>`;
  const rims =
    `<path d="${ribbon(along((u) => ({ x: map.upperIn(u).x, y: map.upperIn(u).y - 0.8 })), along((u) => ({ x: map.upperIn(u).x, y: map.upperIn(u).y + (map.gap > 0 ? 0.3 : 1) })))}" fill="${darken(dark(0.75), 0.25 - 0.05 * nude)}"/>`;

  // A pencil line in the shade she picked, when she wore liner.
  const line = lined ? `<path d="${outer}" fill="none" stroke="${darken(lipLiner, 0.18)}" stroke-width="2.6" stroke-linejoin="round" stroke-opacity="0.8"/>` : '';
  const gloss = !glossy
    ? ''
    :
    softBand('lower', -0.6, 0.5, 0.4, 0.5, tint, 0.55, 5) +
    `<path d="${band('lower', -0.56, -0.08, 0.4, 0.2)}" fill="${url(id('gloss'))}"/>` +
    `<path d="${band('lower', 0.0, 0.1, 0.4, 0.18)}" fill="${url(id('gloss'))}"/>` +
    `<path d="${band('lower', 0.3, 0.58, 0.4, 0.13)}" fill="${WHITE}" fill-opacity="0.6"/>` +
    `<path d="${band('lower', -0.42, 0.42, 0.86, 0.07)}" fill="${tint}" fill-opacity="0.45"/>` +
    `<path d="${band('upper', -0.36, -0.13, 0.66, 0.17)}" fill="${WHITE}" fill-opacity="0.72"/>` +
    `<path d="${band('upper', 0.15, 0.32, 0.66, 0.14)}" fill="${WHITE}" fill-opacity="0.5"/>`;

  return `<defs>${defs}</defs>${underLip}${corners}<path d="${wholeD}" fill="${dark(0.7)}"/>${inside()}${upper}${lower}${rims}${line}${gloss}`;
}

export const lipLayers: LayerDef[] = [
  { id: 'lipsBare', z: 70, bounds: lipsBounds, build: buildBare, detail: 2.6 },
  { id: 'lipsSoft', z: 70.5, bounds: lipsBounds, build: buildSoft, detail: 2.6 },
  { id: 'lipsColor', z: 72, bounds: lipsBounds, build: buildColor, uses: (c) => c.lipstick, detail: 2.6 },
  { id: 'lipsShine', z: 74, bounds: lipsBounds, build: buildShine, uses: (c) => c.lipstick, detail: 2.6 },
  { id: 'lipsSmile', z: 75, bounds: smileBounds, build: buildSmile, uses: (c) => [c.lipstick, c.lined && c.lipLiner, c.glossy], detail: 2.2 },
];
