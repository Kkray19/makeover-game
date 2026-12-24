/**
 * Lips: bare and chapped (messy), and satin lipstick plus gloss (finished). `geo.mouth.whole` is
 * the lipstick tool's target, so `lipsBare` and `lipsColor` are both painted inside that one clip:
 * the swap under the finger never shows a fringe. Every lipstick tone is derived from the shade.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { padRect, polyBounds } from '../shapes';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, Geometry, LayerDef, Point, Rect } from '../types';

type Side = 'upper' | 'lower';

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

function lipMap({ mouth }: Geometry): LipMap {
  const half = mouth.w / 2;
  const x = (u: number): number => mouth.cx + Math.max(-0.995, Math.min(0.995, u)) * half;
  // The parting line gets a soft centre dip, so the mouth has a natural "M" instead of a flat bar.
  const dip = (u: number): number =>
    mouth.upperH * (0.1 * Math.exp(-((u / 0.15) ** 2)) - 0.09 * Math.exp(-(((Math.abs(u) - 0.38) / 0.2) ** 2)));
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

const lipsBounds = ({ geo }: ArtContext): Rect => padRect(polyBounds(geo.mouth.whole.poly), 8);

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

/** Cracks as [u, v start, v end, side, width]. */
const CRACKS: ReadonlyArray<readonly [number, number, number, Side, number]> = [
  [-0.52, 0.12, 0.62, 'lower', 0.7],
  [-0.36, 0.06, 0.8, 'lower', 1],
  [-0.2, 0.1, 0.52, 'lower', 0.7],
  [-0.05, 0.04, 0.86, 'lower', 1.25],
  [0.1, 0.12, 0.56, 'lower', 0.7],
  [0.24, 0.06, 0.76, 'lower', 1],
  [0.4, 0.1, 0.66, 'lower', 0.8],
  [0.55, 0.14, 0.52, 'lower', 0.6],
  [-0.46, 0.14, 0.7, 'upper', 0.6],
  [-0.27, 0.1, 0.72, 'upper', 0.8],
  [-0.1, 0.16, 0.6, 'upper', 0.6],
  [0.13, 0.12, 0.74, 'upper', 0.8],
  [0.31, 0.14, 0.62, 'upper', 0.6],
  [0.48, 0.16, 0.68, 'upper', 0.6],
];

/** Dry lifted flakes as [u, v, side, width, height, degrees]. */
const FLAKES: ReadonlyArray<readonly [number, number, Side, number, number, number]> = [
  [-0.44, 0.36, 'lower', 6, 2.6, 16],
  [-0.2, 0.62, 'lower', 8.5, 3.2, -6],
  [-0.13, 0.34, 'lower', 4.6, 2.1, -14],
  [0.32, 0.5, 'lower', 7.5, 3, -16],
  [0.17, 0.7, 'lower', 4.4, 2, 8],
  [-0.19, 0.5, 'upper', 6, 2.6, -18],
  [0.21, 0.44, 'upper', 5, 2.2, 14],
];

function buildBare(ctx: ArtContext): string {
  const { skin } = ctx;
  const map = lipMap(ctx.geo);
  const id = (name: string): string => sid(ctx, 'lipsBare', name);
  const dull = mix(skin.lip, skin.shade, 0.4);
  const pale = mix(dull, skin.pimpleHead, 0.55);

  // Cracks: a dark sliver with a pale lifted edge beside it.
  const crack = (dx: number): string =>
    CRACKS.map(([u, a, b, side, w], i) => {
      const from = map.at(u * 0.95, a, side);
      const to = map.at(u * 1.05, b, side);
      return sliver({ x: from.x + dx, y: from.y }, { x: to.x + dx, y: to.y }, (i % 2 ? 0.9 : -0.9) + u * 1.6, w);
    }).join('');

  // One dry pale patch on the lower lip, plus a few peeling flakes.
  const c = map.at(-0.27, 0.52, 'lower');
  const patch =
    radial(id('patch'), [{ o: 0, c: pale, a: 0.85 }, { o: 0.55, c: pale, a: 0.6 }, { o: 1, c: pale, a: 0 }]) +
    `<ellipse cx="${n(c.x)}" cy="${n(c.y)}" rx="${n(map.half * 0.34)}" ry="${n(ctx.geo.mouth.lowerH * 0.3)}" fill="${url(id('patch'))}"/>`;
  const flakes = FLAKES.map(([u, v, side, w, h, turn], i) => {
    const p = map.at(u, v, side);
    // A soft little scale of dry skin, lit on top with a shadow where it lifts.
    const pts = Array.from({ length: 11 }, (_, k) => {
      const a = (k / 10) * Math.PI * 2;
      const wob = 1 + 0.16 * Math.sin(a * 3 + i * 2.1) + 0.08 * Math.sin(a * 5 + i);
      return { x: Math.cos(a) * w * 0.5 * wob, y: Math.sin(a) * h * 0.5 * wob };
    });
    const d = `${smooth(pts)}Z`;
    const place = (dy: number): string => `transform="translate(${n(p.x)} ${n(p.y + dy)}) rotate(${turn})"`;
    return `<path d="${d}" ${place(0.8)} fill="${skin.lipDeep}" fill-opacity="0.4"/><path d="${d}" ${place(0)} fill="${pale}" fill-opacity="0.66"/>`;
  }).join('');

  const detail =
    patch +
    `<path d="${crack(1.2)}" fill="${pale}" fill-opacity="0.5"/>` +
    `<path d="${crack(0)}" fill="${skin.lipDeep}" fill-opacity="0.75"/>` +
    flakes;

  return paintLips(
    ctx,
    'lipsBare',
    map,
    {
      upper: [mix(dull, skin.lipDeep, 0.1), mix(dull, skin.lipDeep, 0.24), mix(dull, skin.lipDeep, 0.5)],
      lower: [mix(dull, skin.lipDeep, 0.3), dull, mix(dull, skin.light, 0.14), dull, mix(dull, skin.lipDeep, 0.22)],
      shadow: skin.lipDeep,
      shadowAlpha: 0.5,
      corner: skin.lipDeep,
      cornerAlpha: 0.6,
      rim: skin.lipDeep,
      rimAlpha: 0.32,
      seam: darken(skin.lipDeep, 0.2),
      seamWeight: 1.9,
    },
    detail,
  );
}

// ---- Lipstick (finished look) ----

function buildColor(ctx: ArtContext): string {
  const { lipstick, skin } = ctx;
  const map = lipMap(ctx.geo);
  const id = (name: string): string => sid(ctx, 'lipsColor', name);
  const { upperH, lowerH } = ctx.geo.mouth;
  // Deep shades need stronger lights to keep their shape. Darks are pushed away from white so a rose
  // shadow turns raspberry, not grey, and very pale nudes shade into her own flush, not brown.
  const lum = Math.min(1, luminance(lipstick) / 0.45);
  const nude = Math.max(0, Math.min(1, (luminance(lipstick) - 0.3) / 0.3));
  const rich = (t: number): string => lighten(darken(lipstick, t * (0.5 + 0.1 * lum)), -t * 0.7 * lum);
  const rosy = (t: number): string => mix(mix(lipstick, skin.blush, Math.min(0.7, t * 1.3)), skin.lipDeep, t * 0.5);
  const dark = (t: number): string => mix(rich(t), rosy(t), nude);
  const vivid = darken(lipstick, -0.55 * (1 - lum));
  const glow = lighten(vivid, 0.24 + 0.08 * (1 - lum) + 0.2 * nude);

  // Satin volume: two pillows on the lower lip and one soft light on each bow peak.
  const pillow = (u: number, v: number, side: Side, rx: number, ry: number, o: number, turn: number): string => {
    const p = map.at(u, v, side);
    return `<ellipse cx="${n(p.x)}" cy="${n(p.y)}" rx="${n(rx)}" ry="${n(ry)}" transform="rotate(${turn} ${n(p.x)} ${n(p.y)})" fill="${url(id('glow'))}" fill-opacity="${o}"/>`;
  };
  const volume =
    `<defs>${radial(id('glow'), [{ o: 0, c: glow, a: 1 }, { o: 0.45, c: glow, a: 0.6 }, { o: 1, c: glow, a: 0 }])}</defs>` +
    pillow(-0.27, 0.48, 'lower', map.half * 0.36, lowerH * 0.32, 0.85, 6) +
    pillow(0.27, 0.48, 'lower', map.half * 0.36, lowerH * 0.32, 0.7, -6) +
    pillow(-0.24, 0.66, 'upper', map.half * 0.26, upperH * 0.24, 0.7, -14) +
    pillow(0.24, 0.66, 'upper', map.half * 0.26, upperH * 0.24, 0.6, 14);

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
      upper: [dark(0.02), dark(0.12), dark(0.42)],
      lower: [dark(0.36), dark(0.03), mix(lipstick, glow, 0.3), lipstick, dark(0.24)],
      shadow: dark(0.8),
      shadowAlpha: 0.38,
      corner: dark(0.8),
      cornerAlpha: 0.38,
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
  const white = '#FFFFFF';

  const tint = lighten(darken(ctx.lipstick, -0.4 * (1 - Math.min(1, luminance(ctx.lipstick) / 0.45))), 0.55);

  // A round-ended gloss streak that follows the smile of the lower lip between u0 and u1, a little
  // fatter toward its left end so it looks poured on, not stamped.
  const streak = (u0: number, u1: number, y0: number, arc: number, thick: number): string => {
    const edge = (sign: number): Point[] =>
      Array.from({ length: 17 }, (_, i) => {
        const a = (i / 16) * Math.PI;
        const u = (u0 + u1) / 2 - ((u1 - u0) / 2) * Math.cos(a);
        const t = mouth.lowerH * thick * 0.5 * Math.sin(a) ** 0.75 * (1 + 0.3 * Math.cos(a));
        return { x: mouth.cx + u * map.half, y: mouth.cy + mouth.lowerH * (y0 - arc * u * u) + sign * t };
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
      `Q${n(p.x - k)} ${n(p.y + k)} ${n(p.x - r)} ${n(p.y)}Q${n(p.x - k)} ${n(p.y - k)} ${n(p.x)} ${n(p.y - r)}Z" fill="${white}" fill-opacity="0.95"/>`
    );
  };
  return (
    `<defs>` +
    radial(id('halo'), [{ o: 0, c: tint, a: 0.6 }, { o: 0.5, c: tint, a: 0.25 }, { o: 1, c: tint, a: 0 }]) +
    linear(id('gloss'), [{ o: 0, c: white, a: 0.98 }, { o: 0.55, c: white, a: 0.9 }, { o: 1, c: white, a: 0.55 }]) +
    `</defs>` +
    `<ellipse cx="${n(glowAt.x)}" cy="${n(glowAt.y)}" rx="${n(map.half * 0.56)}" ry="${n(mouth.lowerH * 0.36)}" fill="${url(id('halo'))}" fill-opacity="0.7"/>` +
    `<path d="${streak(-0.46, 0.02, 0.48, 0.5, 0.21)}" fill="${url(id('gloss'))}"/>` +
    `<path d="${streak(0.07, 0.17, 0.485, 0.5, 0.15)}" fill="${url(id('gloss'))}"/>` +
    `<path d="${streak(0.25, 0.44, 0.48, 0.5, 0.11)}" fill="${white}" fill-opacity="0.5"/>` +
    `<path d="${streak(-0.42, 0.42, 0.87, 0.42, 0.07)}" fill="${tint}" fill-opacity="0.42"/>` +
    twinkle(-0.25, 0.58, 4.8) +
    twinkle(0.23, 0.62, 3.4)
  );
}

export const lipLayers: LayerDef[] = [
  { id: 'lipsBare', z: 70, bounds: lipsBounds, build: buildBare },
  { id: 'lipsColor', z: 72, bounds: lipsBounds, build: buildColor },
  { id: 'lipsShine', z: 74, bounds: lipsBounds, build: buildShine },
];
