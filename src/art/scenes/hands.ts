/**
 * The manicure: her hand from above, resting on a satin cushion, and the whole nail kit (overgrown,
 * filed, chipped, cuticles, base, colour, art, top coat). One table of nail placements drives it all:
 * the fingers grow back from their nails, every nail layer is drawn in the nail's own space, and the
 * paint targets are the filed outlines. The feet scene uses the same nail kit with a squarer cut.
 *
 * @author Krish Kowli
 */
import type { TargetShape } from '../../core/coverage';
import { darken, lighten, luminance, mix } from '../color';
import { softLine } from '../layers/body';
import { FULL_STAGE } from '../layers/common';
import { falloff, feather, puff } from '../layers/skin';
import { padRect, PathBuilder, polyBounds } from '../shapes';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, LayerDef, LayerId, NailLook, Point, Rect, SkinPalette } from '../types';

export type Id = (name: string) => string;
export type Rng = () => number;

const WHITE = '#FFFFFF';
/** The room's lilac, bounced into the shadows. */
const ROOM_SHADE = '#A99CC8';
export const GOLD = '#EDC27A';
export const GOLD_DARK = '#A8683A';

/* Path helpers ------------------------------------------------------------------------------ */

export const f1 = (v: number): string => String(Math.round(v * 10) / 10);

/** Small seeded generator, so chips and tufts land in the same place on every build. */
export function seeded(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A smooth curve through every point (Catmull-Rom as cubics). */
export function curve(pts: readonly Point[], closed = false, tension = 1): string {
  const count = pts.length;
  const at = (i: number): Point => (closed ? pts[(i + count) % count] : pts[Math.max(0, Math.min(count - 1, i))]) ?? { x: 0, y: 0 };
  const first = at(0);
  let d = `M${f1(first.x)} ${f1(first.y)}`;
  const k = tension / 6;
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f1(p1.x + (p2.x - p0.x) * k)} ${f1(p1.y + (p2.y - p0.y) * k)} ${f1(p2.x - (p3.x - p1.x) * k)} ${f1(p2.y - (p3.y - p1.y) * k)} ${f1(p2.x)} ${f1(p2.y)}`;
  }
  return closed ? `${d}Z` : d;
}

export const stroke = (d: string, color: string, w: number, a = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(w)}" stroke-opacity="${n(a)}" stroke-linecap="round" stroke-linejoin="round"/>`;

export const fill = (d: string, color: string, a = 1): string => `<path d="${d}" fill="${color}"${a === 1 ? '' : ` fill-opacity="${n(a)}"`}/>`;

export const clipped = (id: string, inner: string): string => `<g clip-path="${url(id)}">${inner}</g>`;

/** Rounded towelling loops along a line, as path commands after a move. */
export function fluffy(pts: readonly Point[], step: number, amp: number, rng: Rng): string {
  const wave: Point[] = [];
  let next = step;
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1] as Point, pts[i] as Point];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    while (next <= run + len) {
      const t = (next - run) / len;
      const h = wave.length % 2 === 0 ? amp * (0.8 + rng() * 0.6) : -amp * 0.4;
      wave.push({ x: a.x + (b.x - a.x) * t + ((b.y - a.y) / len) * h, y: a.y + (b.y - a.y) * t - ((b.x - a.x) / len) * h });
      next += step * (0.8 + rng() * 0.5);
    }
    run += len;
  }
  let d = '';
  for (let i = 0; i < wave.length - 1; i++) {
    const [a, b] = [wave[i] as Point, wave[i + 1] as Point];
    d += `Q${f1(a.x)} ${f1(a.y)} ${f1((a.x + b.x) / 2)} ${f1((a.y + b.y) / 2)}`;
  }
  const last = pts[pts.length - 1];
  return last ? `${d}L${f1(last.x)} ${f1(last.y)}` : d;
}

/** A quadratic flattened to points, for edges that get loops. */
export const bow = (a: Point, c: Point, b: Point, count = 24): Point[] =>
  Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    return { x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y };
  });

const TILE = 150;

/** One square of towelling pile: short tufts, each leaning its own way. Define it once, then lay it with `pile`. */
export function tuftTile(id: string, rng: Rng, gap = 10, size = 1): string {
  let d = '';
  for (let y = 0, row = 0; y < TILE; y += gap, row++) {
    for (let x = (row % 2) * gap * 0.5; x < TILE; x += gap) {
      if (rng() < 0.12) continue;
      const lean = (rng() - 0.5) * 2.6;
      const len = (1.4 + rng() * 2.6) * size;
      d += `M${Math.round(x + (rng() - 0.5) * gap)} ${Math.round(y + (rng() - 0.5) * gap)}l${f1(Math.cos(lean) * len)} ${f1(Math.sin(lean) * len)}`;
    }
  }
  return `<path id="${id}" d="${d}"/>`;
}

/** Pile over a box (clip it): each tuft is a shaded stroke with a lit one on its upper-left shoulder. */
export function pile(id: string, area: Rect, dark: string, light: string, strength = 1): string {
  let tiles = '';
  for (let y = area.y, row = 0; y < area.y + area.h; y += TILE, row++) {
    for (let x = area.x - (row % 2) * TILE * 0.42; x < area.x + area.w; x += TILE) tiles += `<use href="#${id}" x="${f1(x)}" y="${f1(y)}"/>`;
  }
  const coat = (color: string, a: number, dx: number, dy: number): string =>
    `<g fill="none" stroke="${color}" stroke-width="3.400" stroke-opacity="${n(a * strength)}" stroke-linecap="round" transform="translate(${dx} ${dy})">${tiles}</g>`;
  return coat(dark, 0.15, 1, 2) + coat(light, 0.45, 0, 0);
}

/** Robe cloth: cream in the light, the room's lilac in the shade. */
export function robeTones({ robe }: ArtContext): Record<'lit' | 'base' | 'half' | 'shade' | 'deep', string> {
  const cool = mix(robe.shade, ROOM_SHADE, 0.55);
  return { lit: lighten(robe.base, 0.85), base: mix(robe.base, lighten(ROOM_SHADE, 0.8), 0.25), half: mix(robe.base, cool, 0.42), shade: lighten(cool, 0.12), deep: mix(cool, ROOM_SHADE, 0.45) };
}

/* The nail kit ------------------------------------------------------------------------------ */

/** One nail: centre and size of the filed shape, its lean, and how the overgrown one sticks out past it. */
export interface NailSpot {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees; positive leans the tip to the right. */
  deg: number;
  /** How far the overgrown nail reaches past the filed tip. */
  grow: number;
  /** How far its tip has drifted sideways. */
  lean: number;
  cut: 'almond' | 'square';
}

const BASE: readonly (readonly [number, number])[] = [[0.58, 0], [0.92, 0.09], [0.97, 0.29]];

/** The filed outline in the nail's own space: centre at the origin, tip up. `inset` shrinks it evenly. */
function trace(b: PathBuilder, s: NailSpot, inset = 0): PathBuilder {
  const hw = s.w / 2 - inset;
  const top = -s.h / 2 + inset;
  const H = s.h - inset * 2;
  const y = (v: number): number => s.h / 2 - inset - v * H;
  const [a, c, e] = BASE as [readonly [number, number], readonly [number, number], readonly [number, number]];
  b.moveTo(0, y(0)).cubicTo(-hw * a[0], y(a[1]), -hw * c[0], y(c[1]), -hw * e[0], y(e[1]));
  if (s.cut === 'almond') {
    b.cubicTo(-hw * 1.01, y(0.46), -hw, y(0.6), -hw * 0.86, y(0.75))
      .cubicTo(-hw * 0.71, y(0.9), -hw * 0.34, top, 0, top)
      .cubicTo(hw * 0.34, top, hw * 0.71, y(0.9), hw * 0.86, y(0.75))
      .cubicTo(hw, y(0.6), hw * 1.01, y(0.46), hw * e[0], y(e[1]));
  } else {
    b.cubicTo(-hw * 1.01, y(0.46), -hw * 1.01, y(0.64), -hw * 0.99, y(0.8))
      .cubicTo(-hw * 0.97, y(0.96), -hw * 0.84, y(0.985), -hw * 0.52, y(0.995))
      .cubicTo(-hw * 0.2, y(1.004), hw * 0.2, y(1.004), hw * 0.52, y(0.995))
      .cubicTo(hw * 0.84, y(0.985), hw * 0.97, y(0.96), hw * 0.99, y(0.8))
      .cubicTo(hw * 1.01, y(0.64), hw * 1.01, y(0.46), hw * e[0], y(e[1]));
  }
  return b.cubicTo(hw * c[0], y(c[1]), hw * a[0], y(a[1]), 0, y(0)).close();
}

export const filed = (s: NailSpot, inset = 0): string => trace(new PathBuilder(), s, inset).build().d;

/** Broken tips: `u` runs edge to edge (-1..1), `v` is how far below the longest point (0..1). */
const TIPS: readonly (readonly (readonly [number, number])[])[] = [
  [[-0.98, 0.34], [-0.72, 0.1], [-0.4, 0.02], [-0.24, 0.3], [-0.02, 0.12], [0.3, 0], [0.62, 0.1], [0.72, 0.42], [0.98, 0.5]],
  [[-0.96, 0.12], [-0.66, 0], [-0.36, 0.16], [-0.16, 0.1], [0.12, 0.42], [0.34, 0.28], [0.66, 0.34], [0.96, 0.66]],
  [[-0.98, 0.6], [-0.7, 0.36], [-0.5, 0.44], [-0.24, 0.1], [0.1, 0], [0.36, 0.2], [0.52, 0.08], [0.8, 0.2], [0.98, 0.4]],
  [[-0.98, 0.24], [-0.74, 0.04], [-0.42, 0], [-0.1, 0.1], [0.06, 0.4], [0.24, 0.16], [0.56, 0.24], [0.76, 0.54], [0.98, 0.62]],
  [[-0.97, 0.5], [-0.76, 0.2], [-0.52, 0.34], [-0.3, 0.06], [0.04, 0], [0.34, 0.08], [0.6, 0.38], [0.78, 0.22], [0.97, 0.46]],
];

/** The overgrown outline: same bed and sides as the filed nail, then a long ragged end. */
function traceBare(b: PathBuilder, s: NailSpot, i: number): PathBuilder {
  const hw = s.w / 2;
  const y = (v: number): number => s.h / 2 - v * s.h;
  const [a, c, e] = BASE as [readonly [number, number], readonly [number, number], readonly [number, number]];
  const tips = (TIPS[i % TIPS.length] ?? []).map(([u, v]) => ({ x: u * hw + s.lean, y: -s.h / 2 - s.grow * (1 - v) }));
  const first = tips[0] ?? { x: 0, y: 0 };
  const last = tips[tips.length - 1] ?? first;
  b.moveTo(0, y(0)).cubicTo(-hw * a[0], y(a[1]), -hw * c[0], y(c[1]), -hw * e[0], y(e[1])).cubicTo(-hw * 1.01, y(0.46), -hw * 1.02, y(0.62), -hw * 1.01, y(0.8));
  b.cubicTo(-hw, y(0.95), first.x, first.y + s.grow * 0.3, first.x, first.y);
  tips.slice(1).forEach((p, k) => {
    const q = tips[k] ?? p;
    // Every bite is a little scoop, so the peaks stay sharp.
    b.quadTo((p.x + q.x) / 2, (p.y + q.y) / 2 + s.grow * 0.07, p.x, p.y);
  });
  b.cubicTo(last.x, last.y + s.grow * 0.3, hw, y(0.95), hw * 1.01, y(0.8));
  return b.cubicTo(hw * 1.02, y(0.62), hw * 1.01, y(0.46), hw * e[0], y(e[1])).cubicTo(hw * c[0], y(c[1]), hw * a[0], y(a[1]), 0, y(0)).close();
}

const overgrown = (s: NailSpot, i: number): string => traceBare(new PathBuilder(), s, i).build().d;

/** Shade that hugs the inside of an outline already defined under `id` (clip it to that outline). */
export const softEdge = (id: string, color: string, w: number, a: number): string =>
  `<g fill="none" stroke="${color}" stroke-linejoin="round">${falloff(a, 9)
    .map((alpha, i) => `<use href="#${id}" stroke-width="${f1(w * (1 - i / 9.5))}" stroke-opacity="${alpha.toFixed(3)}"/>`)
    .join('')}</g>`;

/** From the nail's own space to the stage. */
const toStage =
  (s: NailSpot) =>
  (p: Point): Point => {
    const a = (s.deg * Math.PI) / 180;
    return { x: s.x + p.x * Math.cos(a) - p.y * Math.sin(a), y: s.y + p.x * Math.sin(a) + p.y * Math.cos(a) };
  };

const filedOnStage = (s: NailSpot): Point[] => trace(new PathBuilder(toStage(s), 8), s).build().poly;
const bareOnStage = (s: NailSpot, i: number): Point[] => traceBare(new PathBuilder(toStage(s), 6), s, i).build().poly;

export const filedTargets = (spots: readonly NailSpot[]): TargetShape[] => spots.map((s) => ({ type: 'poly', poly: filedOnStage(s) }));
export const bareTargets = (spots: readonly NailSpot[]): TargetShape[] => spots.map((s, i) => ({ type: 'poly', poly: bareOnStage(s, i) }));

const local = (s: NailSpot, inner: string): string => `<g transform="translate(${n(s.x)} ${n(s.y)}) rotate(${n(s.deg)})">${inner}</g>`;

/** Healthy and neglected nail colours, always a step away from her own skin. */
function nailTones(skin: SkinPalette): Record<'bed' | 'bedDeep' | 'free' | 'line' | 'dullBed' | 'dullFree' | 'dullTip' | 'grime', string> {
  return {
    bed: mix('#F9B4B6', skin.light, 0.22),
    bedDeep: mix('#EE8F98', skin.base, 0.24),
    free: mix('#FFFAF3', skin.light, 0.08),
    line: mix(skin.deep, '#B4545C', 0.3),
    dullBed: mix('#D3A597', skin.base, 0.22),
    dullFree: '#EDE3BE',
    dullTip: '#DCCB92',
    grime: '#85694A',
  };
}

/** The line where the nail leaves the finger: the pink bed arches up toward the tip. */
const smileLine = (s: NailSpot, k = 0): string => {
  const hw = s.w / 2 + 2;
  const side = -s.h * (s.cut === 'almond' ? 0.09 : 0.2) + k;
  const mid = -s.h * (s.cut === 'almond' ? 0.27 : 0.33) + k;
  return `M${n(-hw)} ${n(side)}C${n(-hw * 0.7)} ${n(mid)} ${n(-hw * 0.3)} ${n(mid)} 0 ${n(mid)}C${n(hw * 0.3)} ${n(mid)} ${n(hw * 0.7)} ${n(mid)} ${n(hw)} ${n(side)}`;
};

type Painter = (s: NailSpot, i: number, id: Id) => string;

/** Shared gradient defs, then one painted group per nail. */
const eachNail = (spots: readonly NailSpot[], id: Id, defs: string, paint: Painter): string =>
  `<defs>${defs}</defs>${spots.map((s, i) => local(s, paint(s, i, (name) => id(`${name}${i}`)))).join('')}`;

const clipDef = (id: string, d: string): string => `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`;

/** Side-to-side roundness: a soft light a third of the way in, shade at both edges. `shine` 0.75 is glossy, 0.3 is dry. */
const roundness = (id: string, dark: string, a: number, shine = 0.75): string =>
  linear(id, [{ o: 0, c: dark, a: a * 0.55 }, { o: 0.16, c: dark, a: 0 }, { o: 0.3, c: WHITE, a: a * shine }, { o: 0.5, c: WHITE, a: 0 }, { o: 0.68, c: dark, a: 0 }, { o: 1, c: dark, a }], 0, 0, 1, 0);

/** Long, uneven, dull and a bit grubby under the ends. */
function paintBare(spots: readonly NailSpot[], id: Id, skin: SkinPalette): string {
  const t = nailTones(skin);
  const defs =
    linear(id('horn'), [{ o: 0, c: t.dullTip }, { o: 0.3, c: t.dullFree }, { o: 1, c: t.dullFree }]) +
    linear(id('bed'), [{ o: 0, c: t.dullBed }, { o: 1, c: mix(t.dullBed, skin.shade, 0.35) }]) +
    roundness(id('round'), t.grime, 0.42);
  return eachNail(spots, id, defs, (s, i, my) => {
    const d = overgrown(s, i);
    const rng = seeded(31 + i * 7);
    const k = s.w / 90;
    const top = -s.h / 2 - s.grow;
    const ridges = [-0.56, -0.2, 0.16, 0.54].map((u) => `M${n(u * s.w * 0.5 + s.lean * 0.7)} ${n(top + s.grow * (0.3 + rng() * 0.4))}Q${n(u * s.w * 0.5 + rng() * 3)} ${n(-s.h * 0.1)} ${n(u * s.w * 0.46)} ${n(s.h * (0.26 + rng() * 0.14))}`).join('');
    const cx = s.w * (i % 2 === 0 ? 0.2 : -0.24) + s.lean;
    const split = `M${n(cx)} ${n(top + s.grow * 0.2)}l${n(-4 * k)} ${n(15 * k)}l${n(6 * k)} ${n(11 * k)}l${n(-5 * k)} ${n(15 * k)}l${n(3 * k)} ${n(9 * k)}`;
    return (
      clipDef(my('c'), d) +
      `<g transform="translate(${n(3 * k)} ${n(5 * k)})">${fill(d, mix(skin.deep, ROOM_SHADE, 0.3), 0.26)}</g>` +
      fill(d, url(id('horn'))) +
      clipped(
        my('c'),
        fill(`${smileLine(s)}L${n(s.w)} ${n(s.h)}L${n(-s.w)} ${n(s.h)}Z`, url(id('bed'))) +
          stroke(smileLine(s, -4 * k), t.grime, 11 * k, 0.2) +
          stroke(smileLine(s, -3 * k), t.grime, 5 * k, 0.4) +
          stroke(ridges, t.grime, 2.6 * k, 0.13) +
          (i % 3 !== 0 ? '' : stroke(split, t.grime, 2.2 * k, 0.65) + `<g transform="translate(${n(2 * k)} 0)">${stroke(split, WHITE, 1.2 * k, 0.6)}</g>`) +
          fill(d, url(id('round'))),
      ) +
      stroke(d, mix(t.grime, skin.deep, 0.4), 2 * k, 0.75)
    );
  });
}

/** Filed and clean, but naked: a chalky pink bed, a little moon, a pale tip, and no shine at all. */
function paintShaped(spots: readonly NailSpot[], id: Id, skin: SkinPalette): string {
  const t = nailTones(skin);
  const bed = mix(t.bed, skin.base, 0.2);
  const defs =
    linear(id('bed'), [{ o: 0, c: lighten(bed, 0.08) }, { o: 0.5, c: bed }, { o: 1, c: mix(t.bedDeep, skin.base, 0.24) }]) +
    linear(id('moon'), [{ o: 0, c: WHITE, a: 0.5 }, { o: 1, c: WHITE, a: 0.16 }]) +
    roundness(id('round'), t.line, 0.34, 0.3);
  return eachNail(spots, id, defs, (s, _i, my) => {
    const d = filed(s);
    const k = s.w / 90;
    const ridges = [-0.5, -0.16, 0.2, 0.52].map((u) => `M${n(u * s.w * 0.5)} ${n(-s.h * 0.34)}Q${n(u * s.w * 0.52)} 0 ${n(u * s.w * 0.46)} ${n(s.h * 0.3)}`).join('');
    return (
      clipDef(my('c'), d) +
      `<g transform="translate(${n(2 * k)} ${n(3.4 * k)})">${fill(d, mix(skin.deep, ROOM_SHADE, 0.2), 0.24)}</g>` +
      fill(d, url(id('bed'))) +
      clipped(
        my('c'),
        fill(`${smileLine(s)}L${n(s.w)} ${n(-s.h)}L${n(-s.w)} ${n(-s.h)}Z`, mix(t.free, skin.light, 0.16), 0.9) +
          stroke(ridges, t.line, 2 * k, 0.1) +
          `<ellipse cx="0" cy="${n(s.h * 0.5)}" rx="${n(s.w * 0.27)}" ry="${n(s.h * 0.17)}" fill="${url(id('moon'))}"/>` +
          fill(d, url(id('round'))),
      ) +
      stroke(d, t.line, 1.7 * k, 0.5)
    );
  });
}

/** Last season's polish. She wears what is left of it from the first spa step on. */
export const MUSTARD = { base: '#C9AE2B', light: '#E8D667', dark: '#7F6A12' } as const;

/** Where the old polish still holds on: `u` across (-1..1), `v` from the cuticle (0) to the ragged tip (1). Sides overshoot and are clipped. */
const HOLDS: readonly { left: readonly (readonly [number, number])[]; top: readonly (readonly [number, number])[]; right: readonly (readonly [number, number])[]; chips: readonly (readonly [number, number, number])[] }[] = [
  { left: [[-1.2, 0.3], [-1.2, 0.46], [-0.5, 0.5], [-0.38, 0.58], [-0.62, 0.68], [-1.2, 0.7]], top: [[-1.2, 0.8], [-0.7, 0.74], [-0.42, 0.88], [-0.1, 0.8], [0.12, 0.92], [0.4, 0.78], [0.62, 0.84], [1.2, 0.68]], right: [[1.2, 0.3]], chips: [[0.34, 0.42, 15]] },
  { left: [[-1.2, 0.3]], top: [[-1.2, 0.72], [-0.74, 0.8], [-0.5, 0.7], [-0.2, 0.74], [0.02, 0.56], [0.26, 0.6], [0.44, 0.78], [0.72, 0.72], [1.2, 0.86]], right: [[1.2, 0.56], [0.62, 0.52], [0.44, 0.42], [0.7, 0.33], [1.2, 0.34]], chips: [[-0.36, 0.44, 14], [0.02, 0.27, 7]] },
  { left: [[-1.2, 0.3], [-1.2, 0.36], [-0.66, 0.4], [-0.58, 0.5], [-1.2, 0.54]], top: [[-1.2, 0.84], [-0.76, 0.9], [-0.5, 0.78], [-0.28, 0.84], [-0.06, 0.7], [0.16, 0.74], [0.34, 0.9], [0.66, 0.8], [1.2, 0.88]], right: [[1.2, 0.68], [0.52, 0.64], [0.32, 0.55], [0.58, 0.45], [1.2, 0.48], [1.2, 0.3]], chips: [[-0.16, 0.48, 14]] },
  { left: [[-1.2, 0.3]], top: [[-1.2, 0.62], [-0.66, 0.58], [-0.44, 0.7], [-0.52, 0.84], [-0.2, 0.9], [0.1, 0.78], [0.4, 0.86], [0.7, 0.74], [1.2, 0.8]], right: [[1.2, 0.3]], chips: [[0.36, 0.52, 17], [-0.24, 0.36, 9]] },
  { left: [[-1.2, 0.3], [-1.2, 0.58], [-0.6, 0.6], [-0.5, 0.7], [-1.2, 0.76]], top: [[-1.2, 0.88], [-0.6, 0.82], [-0.3, 0.9], [0, 0.74], [0.24, 0.84], [0.52, 0.7], [1.2, 0.76]], right: [[1.2, 0.52], [0.58, 0.5], [0.46, 0.4], [1.2, 0.36], [1.2, 0.3]], chips: [[-0.1, 0.42, 16]] },
];

/** Last season's polish: grown out at the base, bitten at the sides and flaking off in chips. */
function paintOld(spots: readonly NailSpot[], id: Id): string {
  const defs =
    linear(id('mustard'), [{ o: 0, c: MUSTARD.light }, { o: 0.4, c: MUSTARD.base }, { o: 1, c: mix(MUSTARD.base, MUSTARD.dark, 0.4) }], 0.1, 0, 0.7, 1) +
    roundness(id('round'), MUSTARD.dark, 0.5);
  return eachNail(spots, id, defs, (s, i, my) => {
    const hold = HOLDS[i % HOLDS.length];
    if (!hold) return '';
    const rng = seeded(90 + i * 13);
    const k = s.w / 90;
    const nail = overgrown(s, i);
    const at = ([u, v]: readonly [number, number]): string => `${n((u * s.w) / 2)} ${n(s.h / 2 - v * (s.h + s.grow))}`;
    const [x0, y0] = [s.w * 0.6, s.h * 0.5 - 0.24 * (s.h + s.grow)];
    const foot = s.h * 0.5 - 0.12 * (s.h + s.grow);
    const chip = ([u, v, r]: readonly [number, number, number]): string => {
      const [cx, cy] = [(u * s.w) / 2, s.h / 2 - v * (s.h + s.grow)];
      const pts = Array.from({ length: 8 }, (_, j) => {
        const a = ((j + rng() * 0.8) / 8) * Math.PI * 2;
        const q = r * k * (0.72 + rng() * 0.55);
        return `${n(cx + Math.cos(a) * q)} ${n(cy + Math.sin(a) * q * 1.25)}`;
      });
      return `M${pts.join('L')}Z`;
    };
    const d =
      `M${n(-x0)} ${n(y0)}L${[...hold.left, ...hold.top, ...hold.right].map(at).join('L')}L${n(x0)} ${n(y0)}` +
      `C${n(x0 * 0.7)} ${n(foot + 2)} ${n(x0 * 0.4)} ${n(foot)} 0 ${n(foot)}C${n(-x0 * 0.4)} ${n(foot)} ${n(-x0 * 0.7)} ${n(foot + 2)} ${n(-x0)} ${n(y0)}Z${hold.chips.map(chip).join('')}`;
    const even = (color: string, a: number): string => `<path d="${d}" fill="${color}" fill-opacity="${a}" fill-rule="evenodd"/>`;
    const gleam = `M${n(-s.w * 0.27)} ${n(-s.h * 0.2)}Q${n(-s.w * 0.33)} ${n(s.h * 0.02)} ${n(-s.w * 0.3)} ${n(s.h * 0.14)}`;
    return (
      clipDef(my('c'), nail) +
      clipped(
        my('c'),
        `<g transform="translate(${n(1.6 * k)} ${n(3 * k)})">${even(MUSTARD.dark, 0.6)}</g>` +
          even(url(id('mustard')), 1) +
          even(url(id('round')), 1) +
          stroke(d, mix(MUSTARD.dark, '#5B4A10', 0.3), 1.6 * k, 0.6) +
          `<g transform="translate(${n(-0.8 * k)} ${n(-1.3 * k)})">${stroke(d, lighten(MUSTARD.light, 0.35), 1.2 * k, 0.5)}</g>` +
          stroke(gleam, WHITE, 4 * k, 0.3),
      )
    );
  });
}

/** Dry, ragged skin creeping over the base of each nail, with a sore rim and a couple of hangnails. */
function paintCuticles(spots: readonly NailSpot[], id: Id, skin: SkinPalette): string {
  // Deeper skin goes ashier when it is dry, so the rough edge reads on every tone.
  const dry = mix(skin.light, '#FFDCC2', 0.14 + 0.44 * (1 - luminance(skin.light)) ** 2);
  const sore = mix(skin.pimple, '#E2505A', 0.4);
  const defs = radial(id('dry'), [{ o: 0, c: lighten(dry, 0.16) }, { o: 0.55, c: dry }, { o: 1, c: mix(skin.base, sore, 0.3) }], 0.5, 0.1, 0.95);
  return eachNail(spots, id, defs, (s, i, my) => {
    const rng = seeded(200 + i * 17);
    const k = s.w / 90;
    const bed = trace(new PathBuilder(undefined, 10), s).build().poly;
    const limit = s.h * 0.5 - s.h * 0.34;
    const half = Math.floor(bed.length / 2);
    const leftSide = bed.slice(0, half).filter((p) => p.y > limit);
    const rightSide = bed.slice(half).filter((p) => p.y > limit);
    // Left shoulder, round the base, up to the right shoulder.
    const rim = [...leftSide.reverse(), ...rightSide.reverse()];
    const hub = { x: 0, y: s.h * 0.12 };
    const move = (p: Point, by: number): Point => {
      const len = Math.hypot(p.x - hub.x, p.y - hub.y) || 1;
      return { x: p.x + ((p.x - hub.x) / len) * by, y: p.y + ((p.y - hub.y) / len) * by };
    };
    const mid = (rim.length - 1) / 2;
    const out = rim.map((p, j) => move(p, 1 + 9 * k * (1 - Math.abs((j - mid) / mid) ** 2.2)));
    // Uneven torn flaps, tall in the middle, never two alike.
    const flaps = 10;
    const at = (t: number): Point => {
      const j = Math.max(0, Math.min(rim.length - 1.001, t * (rim.length - 1)));
      const [p, q] = [rim[Math.floor(j)] ?? hub, rim[Math.ceil(j)] ?? hub];
      const u = j - Math.floor(j);
      return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u };
    };
    const ragged = Array.from({ length: flaps }, (_, j) => {
      const t = (j + (j > 0 && j < flaps - 1 ? (rng() - 0.5) * 0.8 : 0)) / (flaps - 1);
      const tall = 1 - Math.abs(t * 2 - 1) ** 2.4;
      return move(at(t), -(2 + tall * (j % 2 === 0 ? 13 + rng() * 6 : 20 + rng() * 10)) * k);
    });
    const torn = curve([...ragged].reverse(), false, 0.9);
    const d = `${curve(out)}L${torn.slice(1)}Z`;
    const crease = (from: number, to: number, by: number): string => curve(Array.from({ length: 5 }, (_, j) => move(at(from + ((to - from) * j) / 4), by * k)));
    const flake = (t: number, by: number, turn: number, len: number): string => {
      const p = move(at(t), by * k);
      return `<g transform="translate(${n(p.x)} ${n(p.y)}) rotate(${turn}) scale(${n(k)})">${fill(`M${-len} 0Q${n(-len * 0.3)} -6 ${n(len * 0.5)} -4L${len} 1Q${n(len * 0.2)} 0 ${n(-len * 0.4)} 4Z`, lighten(dry, 0.5))}</g>`;
    };
    // A sliver of loose skin curling off each corner.
    const hang = (t: number, q: 1 | -1): string => {
      const p = move(at(t), -2 * k);
      return `<g transform="translate(${n(p.x)} ${n(p.y)}) scale(${n(q * k)} ${n(k)})">${fill('M0 6C5 5 9 1 10 -8C13 0 11 8 4 12Z', dry)}${stroke('M0 6C5 5 9 1 10 -8', lighten(dry, 0.45), 1.4, 0.9)}${stroke('M10 -8C13 0 11 8 4 12', sore, 1.4, 0.5)}</g>`;
    };
    return (
      softLine(my('sore'), curve(rim), sore, 13 * k, 0.8, 4 * k, 7) +
      `<g transform="translate(${n(1.5 * k)} ${n(-3.4 * k)})">${fill(d, skin.deep, 0.42)}</g>` +
      fill(d, url(id('dry'))) +
      stroke(torn, mix(dry, WHITE, 0.5), 2.2 * k, 0.8) +
      stroke(crease(0.18 + rng() * 0.08, 0.5 + rng() * 0.1, -5) + crease(0.62 + rng() * 0.06, 0.84, -3), mix(skin.shade, sore, 0.35), 1.8 * k, 0.5) +
      flake(0.28 + rng() * 0.14, -10 - rng() * 5, -20 + rng() * 14, 6 + rng() * 2) +
      flake(0.56 + rng() * 0.16, -7 - rng() * 6, 8 + rng() * 16, 6 + rng() * 3) +
      flake(0.4 + rng() * 0.2, 1 + rng() * 2, rng() * 10, 5 + rng() * 2) +
      hang(0.06, -1) +
      hang(0.94, 1)
    );
  });
}

/** A thin clear coat: the nail shows straight through it, a touch deeper, under one soft streak of light and a bright wet edge. */
function paintBase(spots: readonly NailSpot[], id: Id, skin: SkinPalette): string {
  const defs =
    linear(id('wet'), [{ o: 0, c: nailTones(skin).bedDeep, a: 0 }, { o: 1, c: nailTones(skin).bedDeep, a: 0.26 }]) +
    linear(id('streak'), [{ o: 0, c: WHITE, a: 0.92 }, { o: 0.55, c: WHITE, a: 0.6 }, { o: 1, c: WHITE, a: 0.1 }]);
  return eachNail(spots, id, defs, (s) => {
    const k = s.w / 90;
    const rim = `M${n(s.w * 0.4)} ${n(-s.h * 0.06)}Q${n(s.w * 0.43)} ${n(s.h * 0.2)} ${n(s.w * 0.27)} ${n(s.h * 0.37)}`;
    return (
      fill(filed(s, 1.5), url(id('wet'))) +
      fill(windowGleam(s, 1.7), WHITE, 0.2) +
      fill(windowGleam(s, 1), url(id('streak'))) +
      stroke(rim, WHITE, 3.4 * k, 0.6)
    );
  });
}

/** The long curved reflection of a window down the lit side of a nail. */
function windowGleam(s: NailSpot, fat: number): string {
  const [w, h] = [s.w, s.h];
  const top = s.cut === 'almond' ? -0.34 : -0.4;
  return `M${n(-w * 0.14)} ${n(h * top)}C${n(-w * 0.3)} ${n(h * (top + 0.08))} ${n(-w * 0.4)} ${n(-h * 0.08)} ${n(-w * 0.38)} ${n(h * 0.16)}C${n(-w * 0.375)} ${n(h * 0.2)} ${n(-w * (0.375 - 0.09 * fat))} ${n(h * 0.2)} ${n(-w * (0.375 - 0.1 * fat))} ${n(h * 0.14)}C${n(-w * (0.375 - 0.11 * fat))} ${n(-h * 0.06)} ${n(-w * 0.16)} ${n(h * (top + 0.16))} ${n(-w * 0.02)} ${n(h * (top + 0.06))}C${n(w * 0.01)} ${n(h * (top + 0.02))} ${n(-w * 0.06)} ${n(h * (top - 0.02))} ${n(-w * 0.14)} ${n(h * top)}Z`;
}

/** Rich polish in the picked shade with a satin finish: velvety, rounded by colour alone. The shine is the top coat's job. */
function paintColor(spots: readonly NailSpot[], id: Id, look: NailLook): string {
  const c = look.color;
  const deep = mix(darken(c, 0.34), '#5A1E5A', 0.16);
  const defs =
    linear(id('body'), [{ o: 0, c: mix(c, deep, 0.42) }, { o: 0.16, c: mix(c, deep, 0.08) }, { o: 0.38, c: lighten(c, 0.17) }, { o: 0.62, c }, { o: 0.86, c: mix(c, deep, 0.42) }, { o: 1, c: mix(c, deep, 0.75) }], 0, 0, 1, 0) +
    linear(id('fall'), [{ o: 0, c: deep, a: 0.1 }, { o: 0.3, c: deep, a: 0 }, { o: 0.66, c: deep, a: 0 }, { o: 1, c: deep, a: 0.42 }]) +
    feather(id('bloom'), lighten(c, 0.5));
  return eachNail(spots, id, defs, (s) => {
    const d = filed(s, 0);
    const k = s.w / 90;
    return (
      `<g transform="translate(${n(0.8 * k)} ${n(2 * k)})">${fill(d, deep, 0.45)}</g>` +
      fill(d, url(id('body'))) +
      fill(d, url(id('fall'))) +
      puff(id('bloom'), -s.w * 0.12, -s.h * 0.14, s.w * 0.32, s.h * 0.3, 0.42)
    );
  });
}

/** A plump heart, `r` px from centre to tip. */
const heartPath = (x: number, y: number, r: number): string =>
  `M${n(x)} ${n(y + r)}C${n(x - r * 1.5)} ${n(y)} ${n(x - r * 1.05)} ${n(y - r * 1.15)} ${n(x)} ${n(y - r * 0.4)}C${n(x + r * 1.05)} ${n(y - r * 1.15)} ${n(x + r * 1.5)} ${n(y)} ${n(x)} ${n(y + r)}Z`;

/** A round stone in a gold claw, with a table facet and a spark. `id` names a gem gradient. */
const gem = (id: string, x: number, y: number, r: number): string => {
  const ray = (deg: number, a: number, b: number): string => {
    const t = (deg * Math.PI) / 180;
    return `M${n(x + Math.cos(t) * r * a)} ${n(y + Math.sin(t) * r * a)}L${n(x + Math.cos(t) * r * b)} ${n(y + Math.sin(t) * r * b)}`;
  };
  return (
    `<circle cx="${n(x + r * 0.16)}" cy="${n(y + r * 0.3)}" r="${n(r * 1.16)}" fill="#4A1E3A" fill-opacity="0.35"/>` +
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 1.14)}" fill="${GOLD}"/>` +
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.92)}" fill="${url(id)}"/>` +
    stroke([15, 75, 135, 195, 255, 315].map((q) => ray(q, 0.42, 0.88)).join(''), '#8FA8DE', r * 0.13, 0.7) +
    `<circle cx="${n(x - r * 0.06)}" cy="${n(y - r * 0.08)}" r="${n(r * 0.4)}" fill="#FFFFFF" fill-opacity="0.85"/>`
  );
};

const gemDef = (id: string): string => radial(id, [{ o: 0, c: '#FFFFFF' }, { o: 0.55, c: '#DDE9FF' }, { o: 1, c: '#A9BEEF' }], 0.5, 0.5, 0.55, 0.35, 0.3);

/** `a` runs side to side (-1..1), `b` tip to base (-1..1), `r` is the size on a 90 px nail. */
type Charm = readonly [a: number, b: number, r: number];
interface Design {
  charms: readonly Charm[];
  gems: readonly Charm[];
}

const HEARTS: readonly Design[] = [
  { charms: [[0, -0.06, 21]], gems: [[0, 0.46, 6.5], [-0.36, 0.38, 5], [0.36, 0.38, 5]] },
  { charms: [[-0.2, -0.4, 13], [0.24, -0.02, 16], [-0.24, 0.36, 13]], gems: [[0.3, 0.46, 6], [-0.34, -0.02, 5]] },
  { charms: [[0, 0, 27]], gems: [[0, -0.52, 6.5], [0, 0.56, 6.5], [-0.42, 0.44, 5], [0.42, 0.44, 5]] },
  { charms: [[0.18, 0.36, 18], [-0.26, 0, 14], [0.18, -0.36, 12]], gems: [[-0.34, 0.46, 6], [0.42, 0.02, 5]] },
  { charms: [[-0.08, 0.02, 25], [0.4, 0.44, 11]], gems: [[0.38, -0.34, 6], [-0.44, 0.56, 5.5], [-0.08, 0.64, 5]] },
];
const DAISIES: readonly Design[] = [
  { charms: [[0, 0.02, 25]], gems: [[0, -0.52, 6], [0, 0.6, 6]] },
  { charms: [[0.22, -0.28, 19], [-0.2, 0.28, 22]], gems: [[-0.36, -0.2, 5.5], [0.4, 0.34, 6]] },
  { charms: [[0, 0.06, 31]], gems: [[0, -0.6, 6.5], [-0.42, 0.62, 5], [0.42, 0.62, 5]] },
  { charms: [[-0.2, -0.3, 19], [0.2, 0.26, 23]], gems: [[0.38, -0.2, 5.5], [-0.4, 0.34, 6]] },
  { charms: [[0, 0, 29]], gems: [[0, -0.6, 6.5], [0, 0.64, 6]] },
];

/** Small toenails get one big charm: anything finer is lost on a phone. */
const SMALL: Record<NailLook['art'], readonly Design[]> = {
  hearts: [
    { charms: [[0.04, -0.04, 29]], gems: [[-0.3, 0.6, 8], [0.36, 0.6, 8]] },
    { charms: [[0.04, 0.12, 29]], gems: [[0.46, -0.52, 8]] },
  ],
  daisies: [
    { charms: [[0, -0.06, 36]], gems: [[0.54, 0.66, 9]] },
    { charms: [[0, 0.04, 36]], gems: [[-0.54, -0.64, 9]] },
  ],
};

/** Hearts or daisies in the accent shade, a different layout on every nail, set with little stones. */
function paintArt(spots: readonly NailSpot[], id: Id, look: NailLook): string {
  const deep = mix(darken(look.color, 0.45), '#4A1E4A', 0.2);
  const petal = lighten(look.accent, 0.35);
  const defs =
    gemDef(id('gem')) +
    linear(id('charm'), [{ o: 0, c: lighten(look.accent, 0.6) }, { o: 1, c: mix(look.accent, look.color, 0.14) }]) +
    radial(id('eye'), [{ o: 0, c: '#FFE08A' }, { o: 0.7, c: '#F7B63E' }, { o: 1, c: '#D98A2B' }], 0.5, 0.5, 0.55, 0.38, 0.35);
  const heart = (x: number, y: number, r: number): string =>
    fill(heartPath(x + r * 0.07, y + r * 0.14, r), deep, 0.5) +
    fill(heartPath(x, y, r), url(id('charm'))) +
    `<ellipse cx="${n(x - r * 0.42)}" cy="${n(y - r * 0.32)}" rx="${n(r * 0.2)}" ry="${n(r * 0.13)}" transform="rotate(-38 ${n(x - r * 0.42)} ${n(y - r * 0.32)})" fill="${WHITE}"/>`;
  const daisy = (x: number, y: number, r: number): string => {
    const leaves = (grow: number, color: string, a: number): string =>
      Array.from({ length: 8 }, (_, j) => `<ellipse cx="0" cy="${n(-r * 0.62)}" rx="${n(r * 0.23 * grow)}" ry="${n(r * 0.4 * grow)}" transform="rotate(${j * 45})" fill="${color}" fill-opacity="${a}"/>`).join('');
    return (
      `<g transform="translate(${n(x)} ${n(y + r * 0.1)})">${leaves(1.1, deep, 0.36)}</g>` +
      `<g transform="translate(${n(x)} ${n(y)})">${leaves(1, petal, 1)}<circle r="${n(r * 0.3)}" fill="${url(id('eye'))}"/><circle cx="${n(-r * 0.08)}" cy="${n(-r * 0.1)}" r="${n(r * 0.09)}" fill="${WHITE}" fill-opacity="0.9"/></g>`
    );
  };
  return eachNail(spots, id, defs, (s, i) => {
    const designs = s.w < 70 ? SMALL[look.art] : look.art === 'hearts' ? HEARTS : DAISIES;
    // Both big toes match.
    const design = designs[s.cut === 'square' && s.w >= 70 ? 4 : i % designs.length];
    if (!design) return '';
    const k = s.w / 90;
    const place = (draw: (x: number, y: number, r: number) => string, list: readonly Charm[]): string => list.map(([a, b, r]) => draw((a * s.w) / 2, (b * s.h) / 2, r * k)).join('');
    return place(look.art === 'hearts' ? heart : daisy, design.charms) + place((x, y, r) => gem(id('gem'), x, y, r), design.gems);
  });
}

/** A four-pointed glint. */
const star = (x: number, y: number, r: number): string => {
  const q = r * 0.13;
  return `M${n(x)} ${n(y - r)}Q${n(x + q)} ${n(y - q)} ${n(x + r)} ${n(y)}Q${n(x + q)} ${n(y + q)} ${n(x)} ${n(y + r)}Q${n(x - q)} ${n(y + q)} ${n(x - r)} ${n(y)}Q${n(x - q)} ${n(y - q)} ${n(x)} ${n(y - r)}Z`;
};

/** Sealed under glass: the sky in the upper half with a crisp horizon, a bright window on the lit side and a light along the far edge. */
function paintTop(spots: readonly NailSpot[], id: Id): string {
  const defs =
    linear(id('sky'), [{ o: 0, c: WHITE, a: 0.5 }, { o: 1, c: WHITE, a: 0.12 }]) +
    linear(id('depth'), [{ o: 0, c: '#3A0F38', a: 0 }, { o: 0.5, c: '#3A0F38', a: 0 }, { o: 1, c: '#3A0F38', a: 0.4 }]) +
    linear(id('pane'), [{ o: 0, c: WHITE }, { o: 1, c: WHITE, a: 0.82 }]);
  return eachNail(spots, id, defs, (s, i, my) => {
    const k = s.w / 90;
    const [w, h] = [s.w, s.h];
    const at = (u: number, v: number): string => `${n(u * w)} ${n(v * h)}`;
    const [top, tuck] = s.cut === 'almond' ? [-0.36, 0.07] : [-0.4, 0];
    // Two panes of a window, bent round the lit side.
    const upper = `M${at(-0.08, top - 0.01)}C${at(-0.24 - tuck * 0.2, top + 0.03)} ${at(-0.37, top + 0.13)} ${at(-0.41, top + 0.27)}L${at(-0.27, top + 0.27)}C${at(-0.23, top + 0.17)} ${at(-0.13, top + 0.11)} ${at(0, top + 0.08)}Z`;
    const lower = `M${at(-0.42, top + 0.315)}C${at(-0.44, top + 0.42)} ${at(-0.44, top + 0.54)} ${at(-0.39, top + 0.64)}L${at(-0.33, top + 0.6)}C${at(-0.35, top + 0.5)} ${at(-0.33, top + 0.4)} ${at(-0.29, top + 0.315)}Z`;
    const far = `M${at(0.4, -0.1)}C${at(0.455, 0.06)} ${at(0.43, 0.2)} ${at(0.35, 0.3)}`;
    const horizon = `M${at(-0.7, -0.02)}C${at(-0.3, -0.16)} ${at(0.2, -0.2)} ${at(0.7, 0.02)}V${n(-h)}H${n(-w * 0.7)}Z`;
    const spark = s.w >= 70 && (s.cut === 'square' || i % 2 === 0) ? fill(star(w * 0.33, h * (top + 0.1), 21 * k), WHITE) : '';
    return (
      clipDef(my('c'), filed(s, 0)) +
      clipped(my('c'), fill(filed(s, 0), url(id('depth'))) + fill(horizon, url(id('sky')))) +
      fill(upper + lower, url(id('pane'))) +
      stroke(far, WHITE, 3.6 * k, 0.8) +
      spark
    );
  });
}

/* Her hand ---------------------------------------------------------------------------------- */

/** Left to right: little finger, ring, middle, index, thumb. Everything else follows from these. */
const NAILS: readonly NailSpot[] = [
  { x: 130, y: 528, w: 80, h: 122, deg: -10, grow: 44, lean: -5, cut: 'almond' },
  { x: 276, y: 346, w: 87, h: 138, deg: -3, grow: 62, lean: 5, cut: 'almond' },
  { x: 434, y: 280, w: 91, h: 146, deg: 1, grow: 50, lean: -3, cut: 'almond' },
  { x: 594, y: 348, w: 88, h: 140, deg: 3, grow: 66, lean: 6, cut: 'almond' },
  { x: 760, y: 690, w: 94, h: 142, deg: 19, grow: 46, lean: 3, cut: 'almond' },
];

/** A finger or a toe. */
export interface Digit {
  nail: NailSpot;
  /** Centre of the finger where it joins the hand. */
  root: Point;
  /** Half its width at the joints. */
  half: number;
  /** Where its left and right edges run into the webbing. */
  web: readonly [number, number];
  /** Extra girth at the root. */
  flare: number;
  /** Toes: how far the flesh reaches past the middle of the nail. Fingers stop short, under the free edge. */
  reach?: number;
}

const FINGERS: readonly Digit[] = [
  { nail: NAILS[0] as NailSpot, root: { x: 208, y: 940 }, half: 51, web: [860, 800], flare: 1.1 },
  { nail: NAILS[1] as NailSpot, root: { x: 320, y: 900 }, half: 56, web: [778, 740], flare: 1.02 },
  { nail: NAILS[2] as NailSpot, root: { x: 436, y: 890 }, half: 58, web: [736, 740], flare: 1 },
  { nail: NAILS[3] as NailSpot, root: { x: 552, y: 900 }, half: 57, web: [744, 850], flare: 1.03 },
  { nail: NAILS[4] as NailSpot, root: { x: 648, y: 1016 }, half: 61, web: [806, 880], flare: 1.18 },
];

/** A finger worked out from its nail: a gently bent centre line and a tapering profile. */
export interface Bone {
  at: (s: number) => Point;
  /** Lean of the finger at `s`, in degrees from upright. */
  lean: (s: number) => number;
  half: (s: number) => number;
  pip: number;
  dip: number;
  cut: number;
  /** Closed outline, root to tip and back. */
  outline: Point[];
  left: Point[];
  cap: Point[];
  right: Point[];
}

export function bone(f: Digit): Bone {
  const a = (f.nail.deg * Math.PI) / 180;
  const up = { x: Math.sin(a), y: -Math.cos(a) };
  const toe = f.reach !== undefined;
  const reach = f.reach ?? f.nail.h * 0.31;
  const tip = { x: f.nail.x + up.x * reach, y: f.nail.y + up.y * reach };
  const len = Math.hypot(tip.x - f.root.x, tip.y - f.root.y);
  const knee = { x: tip.x - up.x * len * 0.5, y: tip.y - up.y * len * 0.5 };
  const at = (s: number): Point => ({
    x: (1 - s) ** 2 * f.root.x + 2 * s * (1 - s) * knee.x + s * s * tip.x,
    y: (1 - s) ** 2 * f.root.y + 2 * s * (1 - s) * knee.y + s * s * tip.y,
  });
  const dir = (s: number): Point => {
    const d = { x: 2 * (1 - s) * (knee.x - f.root.x) + 2 * s * (tip.x - knee.x), y: 2 * (1 - s) * (knee.y - f.root.y) + 2 * s * (tip.y - knee.y) };
    const l = Math.hypot(d.x, d.y) || 1;
    return { x: d.x / l, y: d.y / l };
  };
  // Joints are measured back from the cuticle, so long and short fingers bend in the right places.
  const cut = 1 - (f.nail.h * 0.5 + reach) / len;
  const dip = cut - 46 / len;
  const web = 0.17;
  const pip = web + (dip - web) * 0.52;
  const keys: readonly (readonly [number, number])[] = toe ? [[0, f.flare], [0.3, 0.9], [0.55, 0.92], [0.84, 1], [1, 0.95]] : [[0, f.flare], [web, 1], [(web + pip) / 2, 0.955], [pip, 0.985], [(pip + dip) / 2, 0.905], [dip, 0.915], [cut + 0.02, 0.905], [1, 0.85]];
  const half = (s: number): number => {
    for (let i = 1; i < keys.length; i++) {
      const [s0, h0] = keys[i - 1] ?? [0, 1];
      const [s1, h1] = keys[i] ?? [1, 1];
      if (s <= s1) {
        const t = Math.max(0, (s - s0) / (s1 - s0));
        return f.half * (h0 + (h1 - h0) * t * t * (3 - 2 * t));
      }
    }
    return f.half * (keys[keys.length - 1]?.[1] ?? 1);
  };
  const side = (s: number, dirn: 1 | -1): Point => {
    const p = at(s);
    const d = dir(s);
    return { x: p.x + dirn * -d.y * half(s), y: p.y + dirn * d.x * half(s) };
  };
  const round = half(1) * 1.06;
  const end = 1 - round / len;
  const count = toe ? 7 : 11;
  const steps = Array.from({ length: count }, (_, i) => (i / (count - 1)) * end);
  const left = steps.map((s) => side(s, -1));
  const right = steps.map((s) => side(s, 1)).reverse();
  const e = at(end);
  const caps = toe ? 7 : 9;
  const cap = Array.from({ length: caps }, (_, i) => {
    const t = ((i + 1) / (caps + 1)) * Math.PI;
    const c = Math.cos(t);
    return {
      x: e.x + up.y * half(end) * Math.sign(c) * Math.abs(c) ** 0.86 + up.x * round * Math.sin(t) ** 0.92,
      y: e.y - up.x * half(end) * Math.sign(c) * Math.abs(c) ** 0.86 + up.y * round * Math.sin(t) ** 0.92,
    };
  });
  return { at, half, pip, dip, cut, left, right, cap, lean: (s) => (Math.atan2(dir(s).x, -dir(s).y) * 180) / Math.PI, outline: [...left, ...cap, ...right] };
}

const BONES: readonly Bone[] = FINGERS.map(bone);

/** The whole hand as one line, wrist to wrist, so the webbing and the skin have no seams. */
const HAND: string = (() => {
  const pts: Point[] = [{ x: 268, y: 1194 }, { x: 246, y: 1120 }, { x: 206, y: 1046 }, { x: 170, y: 964 }];
  const webs: readonly (readonly Point[])[] = [
    [{ x: 249, y: 846 }],
    [{ x: 374, y: 790 }],
    [{ x: 497, y: 790 }],
    [{ x: 616, y: 880 }, { x: 632, y: 888 }],
    [{ x: 734, y: 968 }, { x: 700, y: 1042 }, { x: 640, y: 1104 }, { x: 596, y: 1194 }],
  ];
  FINGERS.forEach((f, i) => {
    const b = BONES[i] as Bone;
    pts.push(...b.left.filter((p) => p.y < f.web[0]), ...b.cap, ...b.right.filter((p) => p.y < f.web[1]), ...(webs[i] ?? []));
  });
  return curve(pts, true);
})();

/** Everything on the thumb's side of the webbing. */
const THUMB_SIDE = 'M632 888L640 560L900 560L900 1200L560 1200L590 980Z';

function hand(ctx: ArtContext): string {
  const { skin } = ctx;
  const id: Id = (name) => sid(ctx, 'handsSkin', name);
  const shade = mix(skin.shade, skin.deep, 0.35);
  const core = mix(skin.shade, skin.deep, 0.7);

  const defs =
    `<path id="${id('hand')}" d="${HAND}"/>` +
    `<clipPath id="${id('all')}"><use href="#${id('hand')}"/></clipPath>` +
    feather(id('f-shade'), shade) +
    feather(id('f-deep'), core) +
    feather(id('f-light'), skin.light) +
    feather(id('f-glow'), skin.highlight) +
    feather(id('f-rose'), skin.blush) +
    BONES.map((b, i) => {
      const mid = b.at(0.6);
      const a = (b.lean(0.6) * Math.PI) / 180;
      const h = b.half(0.6) * 1.04;
      const across = { x: Math.cos(a) * h, y: Math.sin(a) * h };
      return (
        `<clipPath id="${id(`c${i}`)}"><path d="${i === 4 ? THUMB_SIDE : curve(b.outline, true)}"/></clipPath>` +
        linear(
          id(`tube${i}`),
          [
            { o: 0, c: mix(skin.base, shade, 0.7) },
            { o: 0.09, c: mix(skin.base, skin.shade, 0.15) },
            { o: 0.3, c: skin.light },
            { o: 0.48, c: mix(skin.base, skin.light, 0.4) },
            { o: 0.68, c: skin.base },
            { o: 0.88, c: mix(skin.base, skin.shade, 0.75) },
            { o: 1, c: shade },
          ],
          mid.x - across.x,
          mid.y - across.y,
          mid.x + across.x,
          mid.y + across.y,
          true,
        )
      );
    }).join('') +
    linear(id('crease'), [{ o: 0, c: shade, a: 0 }, { o: 0.4, c: shade, a: 0.8 }, { o: 1, c: shade, a: 0.8 }]) +
    linear(id('melt'), [{ o: 0, c: skin.base, a: 0 }, { o: 0.4, c: skin.base, a: 0.5 }, { o: 1, c: skin.base }], 0, 770, 0, 905, true) +
    linear(id('turn'), [{ o: 0, c: skin.light, a: 0.6 }, { o: 0.4, c: skin.light, a: 0.2 }, { o: 0.55, c: skin.shade, a: 0 }, { o: 1, c: skin.shade, a: 0.5 }], 180, 820, 720, 1080, true) +
    linear(id('melt-t'), [{ o: 0, c: skin.base, a: 0 }, { o: 0.5, c: skin.base, a: 0.6 }, { o: 1, c: skin.base }], BONES[4]?.at(0.5).x, BONES[4]?.at(0.5).y, BONES[4]?.at(0.12).x, BONES[4]?.at(0.12).y, true);

  // Fingers: a lit tube each, creases on the joints, a rosy tip.
  const finger = (b: Bone, i: number): string => {
    const f = FINGERS[i] as Digit;
    const k = f.half / 56;
    const joint = (s: number, big: boolean): string => {
      const p = b.at(s);
      const w = b.half(s);
      const arc = (y: number, r: number, sag: number, a: number): string => stroke(`M${n(-r)} ${n(y + sag * 0.4)}Q0 ${n(y - sag)} ${n(r)} ${n(y + sag * 0.4)}`, core, 2.1 * k, a);
      return `<g transform="translate(${n(p.x)} ${n(p.y)}) rotate(${n(b.lean(s))})">${
        big
          ? puff(id('f-rose'), 2 * k, 0, w * 0.9, 36 * k, 0.13) +
            puff(id('f-shade'), w * 0.2, 17 * k, w * 0.8, 15 * k, 0.4) +
            puff(id('f-glow'), -w * 0.24, -5 * k, w * 0.42, 19 * k, 0.55) +
            arc(-9 * k, w * 0.36, 5 * k, 0.24) +
            arc(1 * k, w * 0.5, 4 * k, 0.34) +
            arc(11 * k, w * 0.38, 3 * k, 0.24)
          : puff(id('f-shade'), w * 0.1, 8 * k, w * 0.75, 11 * k, 0.26) + arc(-3 * k, w * 0.4, 3 * k, 0.24) + arc(5 * k, w * 0.32, 2 * k, 0.18)
      }</g>`;
    };
    const nail = f.nail;
    const nk = nail.w / 90;
    return clipped(
      id(`c${i}`),
      `<rect width="900" height="1200" fill="${url(id(`tube${i}`))}"/>` +
        joint(b.pip, true) +
        (i === 4 ? '' : joint(b.dip, false)) +
        local(
          nail,
          puff(id('f-rose'), 0, -nail.h * 0.1, nail.w * 0.72, nail.h * 0.6, 0.3) +
            // The skin dips in around the nail and stands up in a soft lip behind it.
            softLine(id(`bed${i}`), filed(nail), core, 7 * nk, 0.62, 3.4 * nk, 7) +
            softLine(id(`lip${i}`), `M${n(-nail.w * 0.5)} ${n(nail.h * 0.36)}Q${n(-nail.w * 0.42)} ${n(nail.h * 0.6)} 0 ${n(nail.h * 0.6)}Q${n(nail.w * 0.36)} ${n(nail.h * 0.6)} ${n(nail.w * 0.48)} ${n(nail.h * 0.42)}`, skin.highlight, 5 * nk, 0.42, 3 * nk, 6),
        ),
    );
  };

  // Back of the hand: soft knuckles, the valleys between them, a hint of tendon.
  const knuckles = [
    [214, 910, 48, -14],
    [320, 868, 54, -5],
    [438, 856, 56, 1],
    [552, 872, 53, 8],
  ] as const;
  const back =
    `<rect width="900" height="1200" fill="${url(id('turn'))}"/>` +
    knuckles
      .map(
        ([x, y, r, deg]) =>
          puff(id('f-rose'), x, y - 6, r * 1.1, r, 0.14) +
          puff(id('f-shade'), x + 12, y + 38, r, r * 0.62, 0.34, deg) +
          puff(id('f-glow'), x - 10, y - 8, r * 0.84, r * 0.7, 0.42, deg) +
          // Tendon, fading toward the wrist.
          puff(id('f-light'), x + (420 - x) * 0.26, y + 104, 16, 92, 0.46, deg * 1.7) +
          puff(id('f-shade'), x + (420 - x) * 0.26 + 24, y + 110, 14, 84, 0.24, deg * 1.7),
      )
      .join('') +
    // The hollows between the knuckles.
    puff(id('f-shade'), 268, 892, 17, 46, 0.4, -12) +
    puff(id('f-shade'), 380, 866, 17, 50, 0.4, -4) +
    puff(id('f-shade'), 496, 870, 17, 50, 0.42, 6);

  return (
    `<defs>${defs}</defs>` +
    sleeveInside(ctx, id) +
    // Her hand presses a soft shadow into the satin.
    `<g fill="none" stroke="#4E3A7A" stroke-linejoin="round" transform="translate(12 18)">${[34, 28, 22, 16, 10, 5].map((w) => `<use href="#${id('hand')}" stroke-width="${w}" stroke-opacity="0.045"/>`).join('')}<use href="#${id('hand')}" fill="#4E3A7A" fill-opacity="0.2" stroke="none"/></g>` +
    `<use href="#${id('hand')}" fill="${skin.base}"/>` +
    clipped(
      id('all'),
      // Whatever shows between two fingers below the webbing is a crease.
      `<rect x="232" y="700" width="380" height="210" fill="${url(id('crease'))}"/>` +
        BONES.slice(0, 4).map(finger).join('') +
        `<path d="M100 760H620V1210H100Z" fill="${url(id('melt'))}"/>` +
        finger(BONES[4] as Bone, 4) +
        fill(THUMB_SIDE, url(id('melt-t'))) +
        back +
        softEdge(id('hand'), shade, 38, 0.5) +
        softLine(id('contact'), 'M142 1080Q440 1034 750 1086', core, 26, 0.85, 11, 10),
    ) +
    cuff(ctx, id)
  );
}

const CUFF_EDGE = bow({ x: 142, y: 1080 }, { x: 440, y: 1034 }, { x: 750, y: 1086 });

/** The far side of the sleeve opening, seen behind her wrist. */
function sleeveInside(ctx: ArtContext, id: Id): string {
  const t = robeTones(ctx);
  const rim = bow({ x: 150, y: 1084 }, { x: 440, y: 962 }, { x: 742, y: 1090 });
  return (
    `<defs>${linear(id('inside'), [{ o: 0, c: t.shade }, { o: 1, c: darken(t.deep, 0.2) }], 0, 1030, 0, 1120, true)}</defs>` +
    fill(`M150 1084${fluffy(rim, 11, 3, seeded(5))}L742 1200L150 1200Z`, url(id('inside'))) +
    softLine(id('inside-lip'), 'M150 1089Q440 967 742 1095', t.base, 7, 0.8, 2.6, 6)
  );
}

/** Her robe sleeve with its turned-back cuff, lying over the wrist. */
function cuff(ctx: ArtContext, id: Id): string {
  const t = robeTones(ctx);
  const trim = ctx.robe.trim;
  const top = CUFF_EDGE;
  const low = (dy: number): string => `M142 ${1080 + dy}Q440 ${1034 + dy} 750 ${1086 + dy}`;
  const edge = `M142 1080${fluffy(top, 12, 3.4, seeded(9))}C764 1120 772 1160 780 1204L108 1204C114 1160 126 1118 142 1080Z`;
  return (
    `<defs><path id="${id('cut')}" d="${edge}"/><clipPath id="${id('cuff')}"><use href="#${id('cut')}"/></clipPath>${tuftTile(id('tufts'), seeded(3))}` +
    linear(id('cloth'), [{ o: 0, c: t.half }, { o: 0.1, c: t.base }, { o: 0.32, c: t.lit }, { o: 0.6, c: t.base }, { o: 0.86, c: t.half }, { o: 1, c: t.shade }], 118, 0, 772, 0, true) +
    `</defs>` +
    `<use href="#${id('cut')}" fill="${url(id('cloth'))}"/>` +
    clipped(
      id('cuff'),
      pile(id('tufts'), { x: 112, y: 1042, w: 664, h: 160 }, t.deep, t.lit) +
        softLine(id('roll'), low(8), t.lit, 12, 0.9, 4, 8) +
        stroke(low(31), darken(mix(trim, ROOM_SHADE, 0.4), 0.16), 11, 0.5) +
        stroke(low(29), trim, 9.5) +
        stroke(low(27), lighten(trim, 0.6), 2.6, 0.8) +
        // The turned-back band ends in a soft step, then the sleeve runs on.
        softLine(id('step'), low(104), t.deep, 15, 0.75, 6, 9) +
        softLine(id('step-lit'), low(88), t.lit, 11, 0.8, 5, 8),
    )
  );
}

/* The table --------------------------------------------------------------------------------- */

const MINT = '#A6DDD0';
const MINT_LIGHT = '#E4FAF3';
const MINT_DEEP = '#5FA9A6';
const LILAC = '#CDBDE4';

/** A flower from above: two rings of petals round a gold heart. */
export function flower(id: Id, x: number, y: number, r: number, deg: number, petals: number, tint: string): string {
  const petal = (len: number, w: number): string => `M0 0C${n(-w)} ${n(-len * 0.35)} ${n(-w * 1.05)} ${n(-len * 0.92)} ${n(-w * 0.2)} ${n(-len)}Q0 ${n(-len * 0.93)} ${n(w * 0.2)} ${n(-len)}C${n(w * 1.05)} ${n(-len * 0.92)} ${n(w)} ${n(-len * 0.35)} 0 0Z`;
  const ring = (len: number, w: number, turn: number, color: string): string =>
    Array.from({ length: petals }, (_, i) => `<g transform="rotate(${n(turn + (i * 360) / petals)})">${fill(petal(len, w), color)}${stroke(`M0 ${n(-len * 0.3)}Q${n(w * 0.12)} ${n(-len * 0.6)} 0 ${n(-len * 0.84)}`, darken(tint, 0.1), 1.8, 0.28)}</g>`).join('');
  return (
    `<defs>${radial(id('petal'), [{ o: 0, c: mix(tint, '#D46A94', 0.55) }, { o: 0.45, c: tint }, { o: 1, c: lighten(tint, 0.6) }], 0, 0, r, undefined, undefined, true)}` +
    `${radial(id('heart'), [{ o: 0, c: '#FFE9A8' }, { o: 0.7, c: GOLD }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.5) }], 0.5, 0.5, 0.55, 0.36, 0.32)}</defs>` +
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)})"><g transform="translate(5 9)" opacity="0.22">${Array.from({ length: petals }, (_, i) => `<g transform="rotate(${n((i * 360) / petals)})">${fill(petal(r * 1.02, r * 0.4), '#4E3A7A')}</g>`).join('')}</g>` +
    ring(r, r * 0.38, 0, url(id('petal'))) +
    ring(r * 0.72, r * 0.3, 180 / petals, url(id('petal'))) +
    `<circle r="${n(r * 0.2)}" fill="${url(id('heart'))}"/>` +
    Array.from({ length: 9 }, (_, i) => `<circle cx="${n(Math.cos(i * 0.698) * r * 0.25)}" cy="${n(Math.sin(i * 0.698) * r * 0.25)}" r="${n(r * 0.045)}" fill="${lighten(GOLD, 0.25)}"/>`).join('') +
    `</g>`
  );
}

/** A leaf lying flat, lit on its upper half. */
export const leaf = (x: number, y: number, len: number, deg: number): string => {
  const w = len * 0.34;
  const half = (q: number): string => `M0 0C${n(len * 0.2)} ${n(q * w)} ${n(len * 0.66)} ${n(q * w)} ${n(len)} 0Q${n(len * 0.5)} ${n(-w * 0.08)} 0 0Z`;
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)})"><g transform="translate(4 7)" opacity="0.18">${fill(half(1) + half(-1), '#4E3A7A')}</g>${fill(half(-1), '#A9D3B4')}${fill(half(1), '#84B99B')}${stroke(`M${n(len * 0.05)} 0Q${n(len * 0.5)} ${n(-w * 0.08)} ${n(len * 0.92)} 0`, '#DDF0DF', 2.2, 0.8)}</g>`;
};

/** A bottle of polish lying on the table: glass, colour, gold neck, tall cap. Drawn upright round its middle. */
export function bottle(id: Id, name: string, x: number, y: number, deg: number, scale: number, color: string, cap: string): string {
  const my: Id = (q) => id(`${name}-${q}`);
  const deep = mix(darken(color, 0.35), '#5A2A6A', 0.2);
  const capDeep = mix(darken(cap, 0.3), '#6A4A8A', 0.35);
  const glass = 'M-34 -12C-44 -6 -48 6 -48 20V74C-48 90 -40 96 -26 96H26C40 96 48 90 48 74V20C48 6 44 -6 34 -12Z';
  const paint = 'M-30 -4C-37 1 -40 10 -40 21V72C-40 81 -35 85 -25 85H25C35 85 40 81 40 72V21C40 10 37 1 30 -4Z';
  const lid = 'M-20 -36L-16 -118C-15.500 -125 -11 -128 0 -128C11 -128 15.500 -125 16 -118L20 -36Z';
  return (
    `<defs>` +
    linear(my('glass'), [{ o: 0, c: mix(color, WHITE, 0.72) }, { o: 0.5, c: mix(color, WHITE, 0.9) }, { o: 1, c: mix(color, '#8E7DB0', 0.35) }], 0, 0, 1, 0) +
    linear(my('paint'), [{ o: 0, c: mix(color, deep, 0.35) }, { o: 0.2, c: color }, { o: 0.36, c: lighten(color, 0.28) }, { o: 0.56, c: color }, { o: 1, c: deep }], 0, 0, 1, 0) +
    linear(my('cap'), [{ o: 0, c: mix(cap, capDeep, 0.6) }, { o: 0.2, c: cap }, { o: 0.36, c: lighten(cap, 0.75) }, { o: 0.56, c: cap }, { o: 1, c: capDeep }], 0, 0, 1, 0) +
    linear(my('gold'), [{ o: 0, c: mix(GOLD, GOLD_DARK, 0.7) }, { o: 0.28, c: lighten(GOLD, 0.8) }, { o: 0.5, c: GOLD }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.75) }], 0, 0, 1, 0) +
    `</defs>` +
    // The shadow falls down and right on the stage, whichever way the bottle points.
    `<g fill="none" stroke="#4E3A7A" stroke-linejoin="round" transform="translate(${n(x + 9 * scale)} ${n(y + 14 * scale)}) rotate(${n(deg)}) scale(${n(scale)})">${[20, 14, 9, 4].map((w) => `<path d="${glass}${lid}" stroke-width="${w}" stroke-opacity="0.06"/>`).join('')}<path d="${glass}${lid}" fill="#4E3A7A" fill-opacity="0.2" stroke="none"/></g>` +
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)}) scale(${n(scale)})">` +
    fill(glass, url(my('glass'))) +
    fill(paint, url(my('paint'))) +
    `<path d="M-40 60V72C-40 81 -35 85 -25 85H25C35 85 40 81 40 72V60Q0 74 -40 60Z" fill="${deep}" fill-opacity="0.3"/>` +
    stroke(glass, WHITE, 2.4, 0.6) +
    stroke('M-30 14C-32 26 -32 46 -30 62', WHITE, 7, 0.75) +
    `<circle cx="-29" cy="74" r="3.600" fill="${WHITE}" fill-opacity="0.8"/>` +
    stroke('M33 18C35 34 35 50 32 66', lighten(color, 0.6), 3.4, 0.55) +
    `<rect x="-25" y="-26" width="50" height="17" rx="4" fill="${url(my('gold'))}"/>` +
    fill(lid, url(my('cap'))) +
    `<rect x="-22" y="-42" width="44" height="10" rx="4" fill="${url(my('gold'))}"/>` +
    stroke('M-9.500 -114L-12 -52', WHITE, 3.6, 0.7) +
    `</g>`
  );
}

/** One loose petal. */
export const petalDrop = (x: number, y: number, r: number, deg: number, color: string): string => {
  const d = `M0 ${n(r)}C${n(-r * 1.1)} ${n(r * 0.3)} ${n(-r * 0.9)} ${n(-r)} 0 ${n(-r * 0.82)}C${n(r * 0.9)} ${n(-r)} ${n(r * 1.1)} ${n(r * 0.3)} 0 ${n(r)}Z`;
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)})"><g transform="translate(3 6)">${fill(d, '#4E3A7A', 0.2)}</g>${fill(d, color)}${fill(`M0 ${n(r)}C${n(-r * 1.1)} ${n(r * 0.3)} ${n(-r * 0.9)} ${n(-r)} 0 ${n(-r * 0.82)}Q${n(-r * 0.36)} ${n(r * 0.1)} 0 ${n(r)}Z`, WHITE, 0.4)}</g>`;
};

/** The satin cushion: pinched corners, a gold cord, and sheen that runs with the pull of the cloth. */
function cushion(id: Id): string {
  const corners = 'M30 452C140 502 300 510 450 508C600 510 760 502 870 452C846 580 846 700 850 860C853 990 858 1110 872 1240';
  const shape = `${corners}L28 1240C42 1110 47 990 50 860C54 700 54 580 30 452Z`;
  const cord = `M28 1240C42 1110 47 990 50 860C54 700 54 580 30 452${corners.slice(corners.indexOf('C'))}`;
  const pull = (name: string, d: string, color: string, w: number, a: number, blur: number): string => softLine(id(name), d, color, w, a, blur, 9);
  const tassel = (x: number, y: number, deg: number): string =>
    `<g transform="translate(${x} ${y}) rotate(${deg})">` +
    Array.from({ length: 9 }, (_, i) => stroke(`M${n((i - 4) * 1.4)} 12Q${n((i - 4) * 3)} 34 ${n((i - 4) * 4.4)} ${n(56 - Math.abs(i - 4) * 1.4)}`, i % 2 ? GOLD : mix(GOLD, GOLD_DARK, 0.42), 4.6)).join('') +
    `<rect x="-9" y="6" width="18" height="9" rx="4" fill="${mix(GOLD, GOLD_DARK, 0.35)}"/><circle cy="0" r="11" fill="${url(id('knob'))}"/></g>`;
  return (
    `<defs><clipPath id="${id('cushion')}"><path d="${shape}"/></clipPath>` +
    linear(id('satin'), [{ o: 0, c: mix(MINT, MINT_LIGHT, 0.55) }, { o: 0.45, c: MINT }, { o: 1, c: mix(MINT, MINT_DEEP, 0.55) }], 60, 460, 860, 1200, true) +
    radial(id('knob'), [{ o: 0, c: lighten(GOLD, 0.8) }, { o: 0.5, c: GOLD }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.7) }], 0.5, 0.5, 0.55, 0.34, 0.3) +
    feather(id('dent'), MINT_DEEP) +
    feather(id('puffy'), MINT_LIGHT) +
    `</defs>` +
    `<g fill="none" stroke="#4E3A7A" stroke-linejoin="round" transform="translate(12 18)">${[52, 42, 32, 22, 12].map((w) => `<path d="${shape}" stroke-width="${w}" stroke-opacity="0.04"/>`).join('')}<path d="${shape}" fill="#4E3A7A" fill-opacity="0.22" stroke="none"/></g>` +
    tassel(28, 446, 142) +
    tassel(872, 446, -142) +
    fill(shape, url(id('satin'))) +
    clipped(
      id('cushion'),
      puff(id('puffy'), 210, 600, 190, 130, 0.9, 12) +
        puff(id('puffy'), 700, 580, 150, 100, 0.6, -14) +
        puff(id('puffy'), 96, 900, 60, 240, 0.7) +
        puff(id('dent'), 450, 860, 400, 330, 0.6) +
        // Satin pulls in from the corners toward the weight of the hand: long lights, each beside a fold.
        puff(id('puffy'), 122, 590, 17, 160, 1, -27) +
        puff(id('dent'), 172, 570, 22, 150, 0.56, -38) +
        puff(id('puffy'), 206, 552, 12, 130, 0.8, -46) +
        puff(id('dent'), 330, 590, 23, 90, 0.37, -14) +
        puff(id('puffy'), 366, 588, 13, 86, 0.8, -10) +
        puff(id('puffy'), 772, 588, 16, 160, 0.95, 28) +
        puff(id('dent'), 726, 572, 22, 150, 0.56, 40) +
        puff(id('puffy'), 690, 560, 12, 120, 0.7, 48) +
        puff(id('dent'), 520, 590, 21, 90, 0.37, 10) +
        puff(id('dent'), 92, 850, 21, 130, 0.56, -14) +
        puff(id('puffy'), 118, 880, 12, 130, 1, -13) +
        puff(id('dent'), 142, 940, 21, 120, 0.5, -10) +
        puff(id('puffy'), 804, 910, 12, 130, 0.95, 12) +
        puff(id('dent'), 782, 960, 21, 130, 0.56, 9) +
        puff(id('dent'), 828, 880, 17, 110, 0.43, 13) +
        pull('edge', shape, MINT_DEEP, 26, 0.55, 10),
    ) +
    // Gold piping round the seam.
    stroke(cord, mix(GOLD, GOLD_DARK, 0.62), 13) +
    stroke(cord, GOLD, 9.5) +
    `<g transform="translate(-1.500 -2)">${stroke(cord, lighten(GOLD, 0.7), 3.4, 0.95)}</g>`
  );
}

function table(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'handsBg', name);
  const vein = (name: string, d: string, w: number, a: number): string => softLine(id(name), d, WHITE, w, a, 4, 6);
  return (
    `<defs>` +
    linear(id('top'), [{ o: 0, c: lighten(LILAC, 0.42) }, { o: 0.5, c: LILAC }, { o: 1, c: darken(mix(LILAC, '#8E7DB0', 0.4), 0.02) }], 60, 0, 760, 1200, true) +
    feather(id('sun'), WHITE) +
    feather(id('dusk'), '#8E7DB0') +
    `</defs>` +
    `<rect width="900" height="1200" fill="${url(id('top'))}"/>` +
    vein('v1', 'M-20 250C120 210 190 300 330 236C450 180 520 60 640 -20', 7, 0.5) +
    vein('v2', 'M330 236C420 300 520 260 640 330C740 390 820 340 920 420', 5, 0.42) +
    vein('v3', 'M-20 60C90 90 150 30 260 70C340 100 400 40 470 -20', 4, 0.36) +
    puff(id('dusk'), 860, 60, 330, 260, 0.35) +
    puff(id('sun'), 210, 90, 380, 260, 0.6, -20) +
    leaf(66, 214, 118, 62) +
    leaf(116, 176, 122, 20) +
    leaf(50, 150, 96, 190) +
    flower(id, 74, 168, 78, 14, 7, '#F6B6CC') +
    petalDrop(196, 74, 17, 70, '#F9C6D6') +
    petalDrop(338, 128, 14, -40, '#F9C6D6') +
    petalDrop(560, 86, 15, 130, '#F9C6D6') +
    bottle(id, 'teal', 838, 336, 24, 0.94, '#2FB5AE', '#F7F1FA') +
    bottle(id, 'pink', 728, 156, -38, 0.94, '#E4366B', '#F7F1FA') +
    cushion(id)
  );
}

/* Layers ------------------------------------------------------------------------------------ */

const nailArea = (spots: readonly NailSpot[], pad: number): Rect => {
  const b = padRect(polyBounds(spots.flatMap((s, i) => bareOnStage(s, i))), pad);
  const x = Math.max(0, Math.floor(b.x));
  const y = Math.max(0, Math.floor(b.y));
  return { x, y, w: Math.min(900, Math.ceil(b.x + b.w)) - x, h: Math.min(1200, Math.ceil(b.y + b.h)) - y };
};

/** The eight nail layers of a scene, all from one table of nails. */
export function nailLayers(spots: readonly NailSpot[], ids: Record<'bare' | 'shaped' | 'old' | 'cuticles' | 'base' | 'color' | 'art' | 'top', LayerId>): LayerDef[] {
  const area = nailArea(spots, 18);
  const layer = (id: LayerId, z: number, paint: (name: Id, ctx: ArtContext) => string, uses?: (ctx: ArtContext) => unknown): LayerDef => ({
    id,
    z,
    bounds: () => area,
    build: (ctx) => paint((name) => sid(ctx, id, name), ctx),
    ...(uses ? { uses } : {}),
  });
  return [
    layer(ids.bare, 20, (id, c) => paintBare(spots, id, c.skin)),
    layer(ids.shaped, 21, (id, c) => paintShaped(spots, id, c.skin)),
    layer(ids.old, 22, (id) => paintOld(spots, id)),
    layer(ids.cuticles, 24, (id, c) => paintCuticles(spots, id, c.skin)),
    layer(ids.base, 26, (id, c) => paintBase(spots, id, c.skin)),
    layer(ids.color, 28, (id, c) => paintColor(spots, id, c.nails), (c) => c.nails.color),
    layer(ids.art, 30, (id, c) => paintArt(spots, id, c.nails), (c) => c.nails),
    layer(ids.top, 32, (id) => paintTop(spots, id)),
  ];
}

/** One shape per nail, left to right. */
export const nailTargets = (_ctx: ArtContext): TargetShape[] => filedTargets(NAILS);
/** The same nails before filing, ragged ends included. */
export const bareNailTargets = (_ctx: ArtContext): TargetShape[] => bareTargets(NAILS);

export const handsLayers: LayerDef[] = [
  { id: 'handsBg', z: 0, bounds: () => FULL_STAGE, build: table },
  { id: 'handsSkin', z: 10, bounds: () => FULL_STAGE, build: hand },
  ...nailLayers(NAILS, { bare: 'nailsBare', shaped: 'nailsShaped', old: 'nailsOld', cuticles: 'nailsCuticles', base: 'nailsBase', color: 'nailsColor', art: 'nailsArt', top: 'nailsTop' }),
];
