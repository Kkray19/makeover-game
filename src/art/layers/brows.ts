/**
 * Brows: the comic caterpillar unibrow (messy) and a pair of groomed, arched brows (finished).
 * Both are built from individual tapered hairs over a soft base, tinted from the hair palette.
 *
 * @author Krish Kowli
 */
import { darken, luminance, mix } from '../color';
import { linear, sid, url } from '../svg';
import type { ArtContext, Brow, LayerDef, Point, Rect } from '../types';
import { clamp01, ribbon, sampleLine, seeded, shift, smoothstep, strandPath, type Sample } from './eyes';

const BROWS_AREA: Rect = { x: 230, y: 380, w: 440, h: 130 };

interface BrowTones {
  base: string;
  dark: string;
  light: string;
}

/** Brow colours from the hair, eased towards the skin's own shadow so fair skin never gets harsh black. */
function browTones(ctx: ArtContext): BrowTones {
  const { hair, skin } = ctx;
  const ease = 0.06 + 0.26 * luminance(skin.base) * (1 - smoothstep(0.02, 0.22, luminance(hair.line)));
  const base = mix(mix(hair.line, hair.base, 0.35), skin.deep, ease);
  return {
    base,
    dark: mix(darken(hair.line, 0.12), skin.deep, ease * 0.75),
    light: mix(mix(hair.base, hair.light, 0.6), skin.deep, ease * 0.6),
  };
}

const heading = (s: Sample): number => Math.atan2(s.dir.y, s.dir.x);

// ---------------------------------------------------------------------------------------------
// Groomed brows
// ---------------------------------------------------------------------------------------------

/** The centre line with its front end relaxed upwards, which softens the expression. */
const groomedLine = (b: Brow): Sample[] => {
  const line = sampleLine(b.line.poly, 60, b.side);
  const pts = line.map((s) => ({ x: s.p.x, y: s.p.y - 7 * (1 - smoothstep(0, 0.42, s.t)) + 2.5 * smoothstep(0.35, 0.6, s.t) * (1 - s.t) }));
  return sampleLine(pts, 60, b.side);
};

/** Half thickness above and below the centre line: soft rounded front, full arch, needle tail. */
function browShape(b: Brow): { above: (t: number) => number; below: (t: number) => number } {
  const h = b.thickness * 0.5;
  const taper = (t: number): number => 1 - 0.95 * smoothstep(0.46, 1.02, t);
  const front = (t: number): number => Math.sqrt(clamp01(0.12 + t / 0.09)) * (0.88 + 0.12 * smoothstep(0.05, 0.3, t));
  return {
    above: (t) => h * Math.min(1, front(t)) * taper(t) * (0.94 + 0.16 * smoothstep(0.3, 0.55, t)),
    below: (t) => h * Math.min(1, front(t)) * taper(t) * (1 - 0.1 * smoothstep(0.4, 0.65, t)),
  };
}

type HairPaths = Record<'base' | 'dark' | 'light', string>;

function cleanBrow(ctx: ArtContext, b: Brow): string {
  const id = sid(ctx, 'browsClean', `tone-${b.side}`);
  const tones = browTones(ctx);
  const line = groomedLine(b);
  const { above, below } = browShape(b);
  const s = b.side === 'right' ? 1 : -1;
  const rnd = seeded(77);

  // Hairs stand up at the front, then sweep along: bottom ones comb up, top ones comb down.
  const paths: HairPaths = { base: '', dark: '', light: '' };
  let feather = '';
  const comb = (t: number, d: string): void => {
    const roll = rnd();
    if (t < 0.13) feather += d;
    else paths[roll < 0.46 * smoothstep(0.08, 0.4, t) ? 'dark' : roll < 0.8 ? 'base' : 'light'] += d;
  };
  const rows = 62;
  for (let i = 0; i < rows; i++) {
    const t = 0.02 + 0.89 * (i / (rows - 1)) + rnd(-0.008, 0.008);
    const at = line[Math.round(t * 60)] as Sample;
    const up = above(t);
    const dn = below(t);
    const stand = 1 - smoothstep(0.02, 0.42, t);
    const len = b.thickness * (0.8 + 0.1 * stand - 0.34 * smoothstep(0.6, 0.95, t)) * rnd(0.86, 1.1);
    const width = 1.35 - 0.35 * smoothstep(0.6, 1, t) - 0.3 * smoothstep(0.18, 0.04, t);
    const lowAngle = heading(at) - s * (0.22 + 0.66 * stand + rnd(-0.12, 0.12));
    comb(t, strandPath(shift(at, -dn * rnd(0.62, 0.98)), lowAngle, len, width, 0.08 * s));
    if (t < 0.2) comb(t, strandPath(shift(at, -dn * rnd(0, 0.9), rnd(-2, 2)), lowAngle + rnd(-0.22, 0.12), len * rnd(0.55, 0.9), width, 0.08 * s));
    comb(t, strandPath(shift(at, -dn * rnd(-0.35, 0.4)), lowAngle + s * 0.12, len * (0.95 - 0.3 * stand), width, 0.06 * s));
    if (t > 0.16) {
      const down = heading(at) + s * (0.14 + rnd(-0.08, 0.1));
      comb(t, strandPath(shift(at, up * rnd(0.55, 0.92)), down, len, width, 0.04 * s));
    }
  }

  return (
    `<defs>${linear(
      id,
      [
        { o: 0.01, c: tones.base, a: 0 },
        { o: 0.1, c: tones.base, a: 0.3 },
        { o: 0.24, c: tones.base, a: 0.66 },
        { o: 0.42, c: tones.base, a: 0.92 },
        { o: 0.7, c: tones.dark, a: 0.96 },
        { o: 1, c: tones.dark, a: 0.92 },
      ],
      b.inner.x,
      0,
      b.tail.x,
      0,
      true,
    )}</defs>` +
    `<path d="${ribbon(line.filter((_, i) => i % 3 === 0), above, below)}" fill="${url(id)}"/>` +
    `<path d="${feather}" fill="${tones.base}" fill-opacity="0.5"/>` +
    `<path d="${paths.base}" fill="${tones.base}" fill-opacity="0.85"/>` +
    `<path d="${paths.dark}" fill="${tones.dark}" fill-opacity="0.72"/>` +
    `<path d="${paths.light}" fill="${tones.light}" fill-opacity="0.55"/>`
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
  const bridge = [-0.36, -0.14, 0.14, 0.36].map((k) => ({ x: cx + k * unibrow.w, y: unibrow.y + unibrow.h * (0.3 - 0.05 * Math.cos(k * 8)) }));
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
  const fur = (t: number, lift: number, tone: keyof HairPaths, rebel: number): void => {
    const at = line[Math.round(clamp01(t) * 200)] as Sample;
    const out = t < 0.5 ? -1 : 1;
    const along = heading(at) + (out < 0 ? Math.PI : 0);
    const splay = 0.5 * lift + 0.85 * middle(t) * Math.sign(lift || 1) + rnd(-0.28, 0.28) + rebel;
    const spot = shift(at, (lift > 0 ? above(t) : below(t)) * lift * 0.72);
    const len = rnd(14, 22) * (0.6 + 0.4 * ends(t)) * (1 - 0.18 * middle(t));
    paths[tone] += strandPath(spot, along - out * splay, len, rnd(1.5, 2.2), rnd(0.02, 0.2) * out * Math.sign(lift || 1));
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
  }
  return (
    `<path d="${ribbon(line.filter((_, i) => i % 5 === 0), above, below)}" fill="${tones.dark}" fill-opacity="0.95"/>` +
    `<path d="${paths.dark}" fill="${tones.dark}"/>` +
    `<path d="${paths.base}" fill="${mix(tones.base, tones.light, 0.18)}"/>` +
    `<path d="${paths.light}" fill="${tones.light}" fill-opacity="0.85"/>`
  );
}

export const browLayers: LayerDef[] = [
  {
    id: 'browsMessy',
    z: 62,
    bounds: () => BROWS_AREA,
    build: unibrow,
  },
  {
    id: 'browsClean',
    z: 63,
    bounds: () => BROWS_AREA,
    build: (ctx) => cleanBrow(ctx, ctx.geo.brows.left) + cleanBrow(ctx, ctx.geo.brows.right),
  },
];
