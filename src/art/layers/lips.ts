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

/** How the parting line sits inside the shared outline: it lifts for the smile and sags on a bad day. */
type Mood = 'smile' | 'glum';

/** Lip-relative coordinates: `u` runs corner to corner (-1..1), `v` from the parting line (0) to the edge (1). */
interface LipMap {
  box: Rect;
  half: number;
  mood: Mood;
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

function lipMap({ mouth }: Geometry, mood: Mood): LipMap {
  const half = mouth.w / 2;
  const x = (u: number): number => mouth.cx + Math.max(-0.995, Math.min(0.995, u)) * half;
  const bell = (u: number, at: number, width: number): number => Math.exp(-(((Math.abs(u) - at) / width) ** 2));
  // The smile keeps the lifted corners and gets a soft centre dip under the bow. The glum line is
  // flatter: its middle rides up and its ends sag, inside the very same outline.
  const dip = (u: number): number => {
    if (mood === 'smile') return mouth.upperH * (0.07 * bell(u, 0, 0.2) - 0.07 * bell(u, 0.42, 0.22));
    const sag = Math.max(0, (Math.abs(u) - 0.42) / 0.58);
    return mouth.upperH * (0.32 * sag * sag * (3 - 2 * sag) - 0.12 * bell(u, 0.3, 0.26));
  };
  const part = (u: number): Point => ({ x: x(u), y: lineYAt(mouth.line.poly, x(u)) + dip(u) });
  return {
    box: polyBounds(mouth.whole.poly),
    half,
    mood,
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

/** Cracks as [u, v start, v end, side, width]. */
const CRACKS: ReadonlyArray<readonly [number, number, number, Side, number]> = [
  [-0.44, 0.14, 0.62, 'lower', 0.75],
  [-0.24, 0.08, 0.46, 'lower', 0.65],
  [-0.06, 0.05, 0.86, 'lower', 1.35],
  [0.13, 0.12, 0.54, 'lower', 0.65],
  [0.3, 0.07, 0.8, 'lower', 1.05],
  [0.5, 0.16, 0.58, 'lower', 0.65],
  [-0.33, 0.16, 0.7, 'upper', 0.7],
  [-0.13, 0.2, 0.56, 'upper', 0.55],
  [0.18, 0.14, 0.72, 'upper', 0.8],
  [0.4, 0.18, 0.6, 'upper', 0.55],
];

/** Lifted edges of dry skin as [u, v, side, length, degrees]. */
const PEELS: ReadonlyArray<readonly [number, number, Side, number, number]> = [
  [-0.36, 0.4, 'lower', 7, 24],
  [-0.17, 0.66, 'lower', 8.5, -12],
  [0.21, 0.58, 'lower', 6.5, 16],
  [-0.22, 0.46, 'upper', 5.5, -26],
  [0.29, 0.4, 'upper', 5, 20],
];

function buildBare(ctx: ArtContext): string {
  const { skin } = ctx;
  const { lowerH } = ctx.geo.mouth;
  const map = lipMap(ctx.geo, 'glum');
  const id = (name: string): string => sid(ctx, 'lipsBare', name);
  // Drained of colour: her own lip tone pulled halfway to her skin shadow, with a tired ashy cast.
  const dull = mix(mix(skin.lip, skin.shade, 0.5), skin.eyebag, 0.16);
  const pale = mix(dull, skin.pimpleHead, 0.6);

  // Cracks: a dark sliver with a pale lifted edge beside it.
  const crack = (dx: number): string =>
    CRACKS.map(([u, a, b, side, w], i) => {
      const from = map.at(u * 0.95, a, side);
      const to = map.at(u * 1.05, b, side);
      return sliver({ x: from.x + dx, y: from.y }, { x: to.x + dx, y: to.y }, (i % 2 ? 0.9 : -0.9) + u * 1.6, w);
    }).join('');

  // One dry pale patch on the lower lip, feathered so it reads as texture and not as shine.
  const patchAt = (u: number, v: number, rx: number, ry: number, o: number): string => {
    const c = map.at(u, v, 'lower');
    return `<ellipse cx="${n(c.x)}" cy="${n(c.y)}" rx="${n(map.half * rx)}" ry="${n(lowerH * ry)}" fill="${url(id('patch'))}" fill-opacity="${o}"/>`;
  };
  const patch =
    `<defs>${radial(id('patch'), [{ o: 0, c: pale, a: 0.9 }, { o: 0.5, c: pale, a: 0.62 }, { o: 1, c: pale, a: 0 }])}</defs>` +
    patchAt(-0.28, 0.5, 0.3, 0.3, 0.95) +
    patchAt(-0.12, 0.7, 0.2, 0.18, 0.7) +
    patchAt(0.26, 0.62, 0.2, 0.2, 0.5);

  // Peeling edges: a pale crescent curling up off its own little shadow.
  const peel = (dy: number, bend: number, w: number): string =>
    PEELS.map(([u, v, side, len, turn]) => {
      const p = map.at(u, v, side);
      const a = (turn * Math.PI) / 180;
      const dx = (Math.cos(a) * len) / 2;
      const ry = (Math.sin(a) * len) / 2;
      return sliver({ x: p.x - dx, y: p.y - ry + dy }, { x: p.x + dx, y: p.y + ry + dy }, bend, w);
    }).join('');

  const detail =
    patch +
    `<path d="${crack(1.1)}" fill="${pale}" fill-opacity="0.5"/>` +
    `<path d="${crack(0)}" fill="${skin.lipDeep}" fill-opacity="0.8"/>` +
    `<path d="${peel(1, -1.7, 0.9)}" fill="${skin.lipDeep}" fill-opacity="0.5"/>` +
    `<path d="${peel(0, -1.9, 1)}" fill="${pale}" fill-opacity="0.85"/>`;

  return paintLips(
    ctx,
    'lipsBare',
    map,
    {
      upper: [mix(dull, skin.lipDeep, 0.08), mix(dull, skin.lipDeep, 0.2), mix(dull, skin.lipDeep, 0.42)],
      lower: [mix(dull, skin.lipDeep, 0.26), mix(dull, skin.lipDeep, 0.06), dull, dull, mix(dull, skin.lipDeep, 0.2)],
      shadow: skin.lipDeep,
      shadowAlpha: 0.42,
      corner: darken(skin.lipDeep, 0.12),
      cornerAlpha: 0.78,
      rim: skin.lipDeep,
      rimAlpha: 0.3,
      seam: darken(skin.lipDeep, 0.22),
      seamWeight: 1.7,
    },
    detail,
  );
}

// ---- Lipstick (finished look) ----

function buildColor(ctx: ArtContext): string {
  const { lipstick, skin } = ctx;
  const map = lipMap(ctx.geo, 'smile');
  const id = (name: string): string => sid(ctx, 'lipsColor', name);
  const { mouth } = ctx.geo;
  const { upperH, lowerH } = mouth;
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
    pillow(0, 0.6, 'lower', map.half * 0.74, lowerH * 0.36, 0.42, 0) +
    pillow(-0.3, 0.5, 'lower', map.half * 0.36, lowerH * 0.32, 0.8, 13) +
    pillow(0.3, 0.5, 'lower', map.half * 0.36, lowerH * 0.32, 0.66, -13) +
    pillow(-0.26, 0.62, 'upper', map.half * 0.32, upperH * 0.26, 0.74, -10) +
    pillow(0.26, 0.62, 'upper', map.half * 0.32, upperH * 0.26, 0.62, 10);

  // The smile carries a touch past the lips: a soft dimple and a fine crease that flicks upward.
  const corners = ([-1, 1] as const)
    .map((dir) => {
      const c = { x: mouth.cx + dir * map.half, y: map.part(1).y };
      const tick = sliver({ x: c.x - dir * 6, y: c.y + 2.6 }, { x: c.x + dir * 3.8, y: c.y - 2.7 }, dir * 0.9, 1.5);
      return (
        `<ellipse cx="${n(c.x + dir * 2)}" cy="${n(c.y)}" rx="7.5" ry="6.5" fill="${url(id('dimple'))}"/>` +
        `<path d="${tick}" fill="${mix(skin.deep, skin.lipDeep, 0.6)}" fill-opacity="0.8"/>`
      );
    })
    .join('');
  const smile = `<defs>${radial(id('dimple'), [{ o: 0, c: skin.deep, a: 0.42 }, { o: 0.45, c: skin.deep, a: 0.2 }, { o: 1, c: skin.deep, a: 0 }])}</defs>${corners}`;

  // Barely-there lip creases keep it satin rather than plastic.
  const creases = [-0.62, -0.46, -0.32, -0.18, -0.05, 0.08, 0.21, 0.35, 0.49, 0.64]
    .map((u, i) => {
      const lower = sliver(map.at(u * 0.94, 0.06, 'lower'), map.at(u * 1.05, 0.62 + (i % 3) * 0.12, 'lower'), u * 2.4, 0.75);
      const upper = sliver(map.at(u * 0.94, 0.08, 'upper'), map.at(u * 1.04, 0.6 + (i % 2) * 0.16, 'upper'), -u * 1.6, 0.55);
      return lower + upper;
    })
    .join('');

  return smile + paintLips(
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
  const map = lipMap(ctx.geo, 'smile');
  const id = (name: string): string => sid(ctx, 'lipsShine', name);
  const { mouth } = ctx.geo;
  const white = '#FFFFFF';

  const tint = lighten(darken(ctx.lipstick, -0.4 * (1 - Math.min(1, luminance(ctx.lipstick) / 0.45))), 0.55);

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
      `Q${n(p.x - k)} ${n(p.y + k)} ${n(p.x - r)} ${n(p.y)}Q${n(p.x - k)} ${n(p.y - k)} ${n(p.x)} ${n(p.y - r)}Z" fill="${white}" fill-opacity="0.95"/>`
    );
  };
  return (
    `<defs>` +
    radial(id('halo'), [{ o: 0, c: tint, a: 0.6 }, { o: 0.5, c: tint, a: 0.25 }, { o: 1, c: tint, a: 0 }]) +
    linear(id('gloss'), [{ o: 0, c: white, a: 0.98 }, { o: 0.55, c: white, a: 0.9 }, { o: 1, c: white, a: 0.55 }]) +
    `</defs>` +
    `<ellipse cx="${n(glowAt.x)}" cy="${n(glowAt.y)}" rx="${n(map.half * 0.56)}" ry="${n(mouth.lowerH * 0.36)}" fill="${url(id('halo'))}" fill-opacity="0.7"/>` +
    `<path d="${streak(-0.52, -0.03, 0.42, 0.17)}" fill="${url(id('gloss'))}"/>` +
    `<path d="${streak(0.05, 0.15, 0.42, 0.15)}" fill="${url(id('gloss'))}"/>` +
    `<path d="${streak(0.24, 0.5, 0.42, 0.11)}" fill="${white}" fill-opacity="0.55"/>` +
    `<path d="${streak(-0.4, 0.4, 0.87, 0.07)}" fill="${tint}" fill-opacity="0.42"/>` +
    twinkle(-0.27, 0.6, 4.6) +
    twinkle(0.25, 0.64, 3.2)
  );
}

export const lipLayers: LayerDef[] = [
  { id: 'lipsBare', z: 70, bounds: lipsBounds, build: buildBare },
  { id: 'lipsColor', z: 72, bounds: lipsBounds, build: buildColor },
  { id: 'lipsShine', z: 74, bounds: lipsBounds, build: buildShine },
  { id: 'lipsSmile', z: 75, bounds: lipsBounds, build: (ctx) => buildColor(ctx) + buildShine(ctx) },
];
