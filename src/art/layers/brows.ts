/**
 * Brows: the comic caterpillar unibrow (messy), the slim pair left after plucking (bare) and a pair
 * of groomed, arched brows (finished). All are built from individual tapered hairs over a soft base, tinted from the hair palette.
 *
 * @author Krish Kowli
 */
import { darken, hexToRgb, luminance, mix } from '../color';
import { linear, sid, url } from '../svg';
import type { ArtContext, Brow, LayerDef, Point, Rect } from '../types';
import { clamp01, ribbon, sampleLine, seeded, shift, smoothstep, softRibbon, strandPath, vivid, type Sample } from './eyes';

const BROWS_AREA: Rect = { x: 230, y: 380, w: 440, h: 130 };

interface BrowTones {
  base: string;
  dark: string;
  light: string;
}

/** Darkens a brow tone towards the skin's own deepest shadow until it stands out from the skin. */
function readable(tone: string, ctx: ArtContext, contrast: number): string {
  const ground = luminance(ctx.skin.base) + 0.05;
  const ink = darken(mix(ctx.skin.deep, ctx.hair.shade, 0.25), 0.62);
  let out = tone;
  for (let k = 0.1; k <= 1 && ground / (luminance(out) + 0.05) < contrast; k += 0.1) out = mix(tone, ink, k);
  return out;
}

/** Brow colours from the hair, eased towards the skin's own shadow so fair skin never gets harsh black. */
function browTones(ctx: ArtContext): BrowTones {
  const { skin } = ctx;
  // Cool black hair still grows dark brown brows: without the warmth they turn grey on light skin.
  const [r, , blue] = hexToRgb(ctx.hair.base);
  const cool = smoothstep(-6, 5, blue - r) * smoothstep(0.1, 0.5, luminance(skin.base));
  const cocoa = vivid(darken(mix(skin.deep, skin.lipDeep, 0.45), 0.7), 0.25);
  const brown = (c: string, k: number): string => mix(c, cocoa, k * cool);
  const hair = { base: brown(ctx.hair.base, 0.85), light: brown(ctx.hair.light, 0.8), line: brown(ctx.hair.line, 0.62) };
  const ease = 0.06 + 0.26 * luminance(skin.base) * (1 - smoothstep(0.02, 0.22, luminance(hair.line))) * (1 - 0.7 * cool);
  return {
    base: readable(mix(mix(hair.line, hair.base, 0.35), skin.deep, ease), ctx, 2.2),
    dark: readable(mix(darken(hair.line, 0.12), skin.deep, ease * 0.75), ctx, 2.6),
    light: readable(mix(mix(hair.base, hair.light, 0.6), skin.deep, ease * 0.6), ctx, 1.65),
  };
}

const heading = (s: Sample): number => Math.atan2(s.dir.y, s.dir.x);

// ---------------------------------------------------------------------------------------------
// Groomed brows
// ---------------------------------------------------------------------------------------------

/** How high her brow arches, read back from the anchors: 0.6 = flat, 1 = default, 1.4 = high. */
const archOf = (b: Brow): number => 1 + (b.inner.y - b.peak.y - 32) / 22;

/**
 * The groomed centre line. A lifted, level front (a low one frowns), a rise set by her own arch, and
 * a short tail that comes to rest near the height of the front instead of diving past it. Fine brows
 * curve softly; fuller or higher ones get a crisper peak. The tail follows the lift of the eye.
 */
function groomedLine(b: Brow, tilt: number): Sample[] {
  const lift = archOf(b);
  const full = b.thickness / 18;
  const rise = 5 + 18 * Math.max(0, lift - 0.6);
  const crisp = clamp01(0.7 * smoothstep(0.88, 1.12, full) * smoothstep(0.75, 1.05, lift) + 0.5 * smoothstep(1.2, 1.45, lift));
  const reach = (b.tail.x - b.inner.x) * (0.86 + 0.02 * tilt);
  const front = b.inner.y - 14.5 - 0.32 * rise;
  const peakAt = 0.6 + 0.05 * crisp;
  const pts = Array.from({ length: 41 }, (_, i): Point => {
    const u = i / 40;
    let y: number;
    if (u < peakAt) {
      const v = u / peakAt;
      const soft = Math.sin((Math.PI / 2) * v) ** 1.25;
      const sharp = 0.75 * v ** 1.2 + 0.25 * soft;
      y = -rise * (soft + (sharp - soft) * crisp);
    } else {
      const w = (u - peakAt) / (1 - peakAt);
      y = -rise + (rise * 0.95 + 3 - 0.5 * tilt) * w ** (1.9 - 0.45 * crisp);
    }
    return { x: b.inner.x + reach * u, y: front + y };
  });
  return sampleLine(pts, 60, b.side);
}

/** Half thickness above and below the centre line: soft rounded front, full arch, a full tail that closes late. */
function browShape(b: Brow): { above: (t: number) => number; below: (t: number) => number } {
  // The spread between fine and full brows is widened, so it still shows at phone size.
  const h = 9.2 * (b.thickness / 18) ** 1.3;
  const taper = (t: number): number => (1 - 0.52 * smoothstep(0.5, 0.96, t)) * Math.sqrt(clamp01((1.004 - t) / 0.13));
  const front = (t: number): number => 0.46 + 0.54 * Math.sqrt(clamp01(t / 0.13)) * (1 - 0.1 * (1 - smoothstep(0.1, 0.3, t)));
  return {
    above: (t) => h * front(t) * taper(t) * (0.92 + 0.14 * smoothstep(0.3, 0.55, t)),
    below: (t) => h * front(t) * taper(t) * (1.02 - 0.1 * smoothstep(0.4, 0.65, t)),
  };
}

type HairPaths = Record<'base' | 'dark' | 'light', string>;

function cleanBrow(ctx: ArtContext, b: Brow, tilt: number): string {
  const id = (name: string): string => sid(ctx, 'browsClean', `${name}-${b.side}`);
  const tones = browTones(ctx);
  const line = groomedLine(b, tilt);
  const { above, below } = browShape(b);
  const s = b.side === 'right' ? 1 : -1;
  const rnd = seeded(77);

  // Hairs lean up at the front, then sweep along: bottom ones comb up, top ones comb down.
  const paths: HairPaths = { base: '', dark: '', light: '' };
  const comb = (t: number, d: string): void => {
    const roll = rnd();
    paths[roll < 0.46 * smoothstep(0.1, 0.42, t) ? 'dark' : roll < 0.82 ? 'base' : 'light'] += d;
  };
  const rows = 66;
  for (let i = 0; i < rows; i++) {
    const t = 0.012 + 0.9 * (i / (rows - 1)) + rnd(-0.01, 0.01);
    const at = line[Math.round(clamp01(t) * 60)] as Sample;
    const up = above(t);
    const dn = below(t);
    const stand = 1 - smoothstep(0, 0.36, t);
    const len = b.thickness * (0.78 - 0.18 * stand - 0.32 * smoothstep(0.6, 0.95, t)) * rnd(0.78, 1.14);
    const width = 1.35 - 0.35 * smoothstep(0.6, 1, t) - 0.45 * smoothstep(0.26, 0.03, t);
    const lowAngle = heading(at) - s * (0.2 + 0.46 * stand + rnd(-0.12, 0.12));
    comb(t, strandPath(shift(at, -dn * rnd(0.5, 0.96), rnd(-1.5, 1.5)), lowAngle, len, width, 0.1 * s));
    comb(t, strandPath(shift(at, -dn * rnd(-0.4, 0.4), rnd(-1.5, 1.5)), lowAngle + s * 0.12, len * (0.95 - 0.15 * stand), width, 0.08 * s));
    // Fine fuzz fills the front, so it fades in like a pencil stroke and not like the teeth of a comb.
    if (t < 0.24) for (let k = 0; k < 3; k++) comb(t, strandPath(shift(at, dn * rnd(-0.9, 0.55), rnd(-2.5, 2.5)), lowAngle + s * rnd(-0.1, 0.4), len * rnd(0.45, 0.85), width * 0.85, 0.1 * s));
    if (t > 0.12) {
      const down = heading(at) + s * (0.14 + rnd(-0.08, 0.1));
      comb(t, strandPath(shift(at, up * rnd(0.55, 0.92)), down, len, width, 0.04 * s));
    }
  }

  // Every part fades in from the same soft front.
  const fade = (name: string, front: string, back: string, a: number): string =>
    linear(
      id(name),
      [
        { o: 0, c: front, a: 0 },
        { o: 0.05, c: front, a: 0.1 * a },
        { o: 0.13, c: front, a: 0.42 * a },
        { o: 0.24, c: front, a: 0.76 * a },
        { o: 0.4, c: front, a: 0.96 * a },
        { o: 0.7, c: back, a },
        { o: 1, c: back, a: 0.95 * a },
      ],
      b.inner.x - s,
      0,
      b.inner.x + (b.tail.x - b.inner.x) * 0.92,
      0,
      true,
    );
  const body = line.filter((_, i) => i % 3 === 0);
  const wide = 1.12;
  return (
    `<defs>${fade('tone', tones.base, tones.dark, 0.88)}${fade('base', tones.base, tones.base, 0.85)}${fade('dark', tones.dark, tones.dark, 0.74)}${fade('light', tones.light, tones.light, 0.5)}</defs>` +
    softRibbon(body, (t) => above(t) * wide, (t) => below(t) * wide, url(id('tone')), 0.6, 5) +
    `<path d="${ribbon(body, (t) => above(t) * 0.9, (t) => below(t) * 0.9)}" fill="${url(id('tone'))}" fill-opacity="0.85"/>` +
    `<path d="${paths.base}" fill="${url(id('base'))}"/>` +
    `<path d="${paths.dark}" fill="${url(id('dark'))}"/>` +
    `<path d="${paths.light}" fill="${url(id('light'))}"/>`
  );
}

// ---------------------------------------------------------------------------------------------
// Plucked brows
// ---------------------------------------------------------------------------------------------

/** Fresh from the tweezers: her own arch, but slim, soft and a little see-through, waiting for the pencil. */
function bareBrow(ctx: ArtContext, b: Brow, tilt: number): string {
  const id = (name: string): string => sid(ctx, 'browsBare', `${name}-${b.side}`);
  const tones = browTones(ctx);
  const line = groomedLine(b, tilt);
  const { above, below } = browShape(b);
  const s = b.side === 'right' ? 1 : -1;
  const rnd = seeded(b.side === 'right' ? 23 : 58);
  // Slim brows grow from the lower edge: the arch is trimmed from above.
  const up = (t: number): number => above(t) * (0.66 - 0.08 * smoothstep(0.5, 1, t));
  const dn = (t: number): number => below(t) * 0.8;

  const paths = { base: '', light: '' };
  const rows = 52;
  for (let i = 0; i < rows; i++) {
    const t = clamp01(0.02 + 0.92 * (i / (rows - 1)) + rnd(-0.012, 0.012));
    const at = line[Math.round(t * 60)] as Sample;
    const stand = 1 - smoothstep(0, 0.4, t);
    const len = b.thickness * (0.66 - 0.12 * stand - 0.26 * smoothstep(0.6, 0.95, t)) * rnd(0.75, 1.15);
    const angle = heading(at) - s * (0.16 + 0.5 * stand + rnd(-0.16, 0.16));
    const width = 1.15 - 0.3 * smoothstep(0.6, 1, t);
    // Every so often a hair is missing.
    if (rnd() > 0.14) paths[rnd() < 0.72 ? 'base' : 'light'] += strandPath(shift(at, -dn(t) * rnd(0.35, 1), rnd(-2, 2)), angle, len, width, 0.1 * s);
    if (rnd() > 0.3) paths[rnd() < 0.6 ? 'base' : 'light'] += strandPath(shift(at, up(t) * rnd(-0.5, 0.5), rnd(-2, 2)), angle + s * 0.2, len * 0.85, width * 0.9, 0.07 * s);
  }

  // Thinned with her own warm shadow tone: skin colour alone turns dark hair grey.
  const warm = (tone: string, k: number): string => vivid(mix(tone, ctx.skin.deep, k), 0.2);
  const fade = (name: string, color: string, a: number): string =>
    linear(
      id(name),
      [{ o: 0, c: color, a: 0 }, { o: 0.1, c: color, a: 0.35 * a }, { o: 0.3, c: color, a: 0.85 * a }, { o: 0.65, c: color, a }, { o: 1, c: color, a: 0.7 * a }],
      b.inner.x - s,
      0,
      b.inner.x + (b.tail.x - b.inner.x) * 0.92,
      0,
      true,
    );
  return (
    `<defs>${fade('wash', warm(tones.base, 0.42), 0.7)}${fade('base', warm(tones.base, 0.16), 0.82)}${fade('light', warm(tones.light, 0.2), 0.7)}</defs>` +
    softRibbon(line.filter((_, i) => i % 3 === 0), (t) => up(t) * 1.25, (t) => dn(t) * 1.2, url(id('wash')), 0.86, 5) +
    `<path d="${paths.base}" fill="${url(id('base'))}"/>` +
    `<path d="${paths.light}" fill="${url(id('light'))}"/>`
  );
}

// ---------------------------------------------------------------------------------------------
// The unibrow
// ---------------------------------------------------------------------------------------------

/** One continuous centre line, left tail to right tail, bridging the gap in a gentle wave. */
function caterpillarLine(ctx: ArtContext): Sample[] {
  const { brows, unibrow, cx } = ctx.geo;
  const left = [...brows.left.line.poly].reverse();
  const right = brows.right.line.poly;
  const reach = unibrow.w * 0.62;
  const trim = (pts: readonly Point[]): Point[] => pts.filter((p) => Math.abs(p.x - cx) > reach);
  const bridge = [-0.36, -0.14, 0.14, 0.36].map((k) => ({ x: cx + k * unibrow.w, y: unibrow.y + unibrow.h * (0.4 - 0.05 * Math.cos(k * 8)) }));
  return sampleLine([...trim(left), ...bridge, ...trim(right)], 200, 'right');
}

function unibrow(ctx: ArtContext): string {
  const tones = browTones(ctx);
  const line = caterpillarLine(ctx);
  const h = ctx.geo.brows.right.thickness;
  const rnd = seeded(318);
  const ends = (t: number): number => 0.42 + 0.58 * smoothstep(0, 0.17, Math.min(t, 1 - t));
  const lump = (t: number, ph: number): number => 1 + 0.1 * Math.sin(t * 37 + ph) + 0.07 * Math.sin(t * 71 + ph * 2);
  const middle = (t: number): number => Math.exp(-(((t - 0.5) / 0.075) ** 2));
  const above = (t: number): number => h * 0.68 * ends(t) * lump(t, 0.6) * (1 - 0.14 * middle(t));
  const below = (t: number): number => h * 0.68 * ends(t) * lump(t, 2.1) * (1 - 0.04 * middle(t));

  // Fur grows away from the bridge in overlapping rows, with rebels sticking out everywhere.
  const paths: HairPaths = { base: '', dark: '', light: '' };
  // No hair may poke into a pimple's glow: the pimple tool works right next to the fur.
  const clear = (p: Point): boolean => ctx.geo.pimples.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > q.r * 1.8 + 2);
  const fur = (t: number, lift: number, tone: keyof HairPaths, rebel: number): void => {
    const at = line[Math.round(clamp01(t) * 200)] as Sample;
    const out = t < 0.5 ? -1 : 1;
    const along = heading(at) + (out < 0 ? Math.PI : 0);
    const splay = 0.5 * lift + 0.85 * middle(t) * Math.sign(lift || 1) + rnd(-0.28, 0.28) + rebel;
    const spot = shift(at, (lift > 0 ? above(t) : below(t)) * lift * 0.72);
    const angle = along - out * splay;
    let len = rnd(14, 22) * (0.6 + 0.4 * ends(t)) * (1 - 0.18 * middle(t));
    for (let k = 0; k < 5 && !clear({ x: spot.x + Math.cos(angle) * len, y: spot.y + Math.sin(angle) * len }); k++) len *= 0.78;
    paths[tone] += strandPath(spot, angle, len, rnd(1.5, 2.2), rnd(0.02, 0.2) * out * Math.sign(lift || 1));
  };
  const rows = 86;
  for (let i = 0; i < rows; i++) {
    const t = clamp01((i + rnd(-0.4, 0.4)) / (rows - 1));
    fur(t, rnd(0.65, 1.05), 'dark', 0.25);
    fur(t, -rnd(0.65, 1.05), 'dark', -0.2);
    fur(t, rnd(0.25, 0.9), 'base', rnd(-0.1, 0.5));
    fur(t, -rnd(0.25, 0.9), 'base', -rnd(-0.1, 0.4));
    fur(t, rnd(-0.75, 0.9), i % 3 === 0 ? 'light' : 'base', rnd(-0.35, 0.35));
    fur(t, rnd(-0.6, 0.6), i % 2 ? 'dark' : 'light', rnd(-0.35, 0.35));
    if (i % 4 === 1) fur(t, rnd() < 0.62 ? 1.05 : -1.05, 'dark', rnd(0.5, 1) * (rnd() < 0.5 ? 1 : -0.4));
    fur(t, rnd(-0.5, 0.95), i % 3 ? 'base' : 'light', rnd(-0.3, 0.3));
  }
  // Lit fur over the bridge, and the proud little tuft on top of it.
  for (let i = 0; i < 26; i++) fur(rnd(0.43, 0.57), rnd(-0.75, 0.3), i % 2 ? 'light' : 'base', rnd(-0.4, 0.4));
  const root = line[100] as Sample;
  for (let i = 0; i < 11; i++) {
    const k = i / 5 - 1;
    paths[i % 3 === 1 ? 'light' : i % 3 ? 'base' : 'dark'] += strandPath(shift(root, h * 0.2, k * 9), heading(root) - Math.PI / 2 + k * 0.6 + 0.12, rnd(15, 20) * (1 - 0.3 * Math.abs(k)), 2.1, 0.12 * Math.sign(k || 1));
  }
  return (
    `<path d="${ribbon(line.filter((_, i) => i % 5 === 0), above, below)}" fill="${tones.dark}" fill-opacity="0.95"/>` +
    `<path d="${paths.dark}" fill="${tones.dark}"/>` +
    `<path d="${paths.base}" fill="${mix(tones.base, tones.light, 0.18)}"/>` +
    `<path d="${paths.light}" fill="${tones.light}" fill-opacity="0.9"/>`
  );
}

export const browLayers: LayerDef[] = [
  {
    id: 'browsBare',
    z: 64,
    detail: 2,
    bounds: () => BROWS_AREA,
    build: (ctx) => bareBrow(ctx, ctx.geo.brows.left, ctx.geo.eyes.left.tilt) + bareBrow(ctx, ctx.geo.brows.right, ctx.geo.eyes.right.tilt),
    uses: ({ hair }) => [hair.base, hair.shade, hair.light, hair.line],
  },
  {
    id: 'browsMessy',
    z: 62,
    detail: 2,
    bounds: () => BROWS_AREA,
    build: unibrow,
    uses: ({ hair }) => [hair.base, hair.shade, hair.light, hair.line],
  },
  {
    id: 'browsClean',
    z: 63,
    detail: 2,
    bounds: () => BROWS_AREA,
    build: (ctx) => cleanBrow(ctx, ctx.geo.brows.left, ctx.geo.eyes.left.tilt) + cleanBrow(ctx, ctx.geo.brows.right, ctx.geo.eyes.right.tilt),
    uses: ({ hair }) => [hair.base, hair.shade, hair.light, hair.line],
  },
];
