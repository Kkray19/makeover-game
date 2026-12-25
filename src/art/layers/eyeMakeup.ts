/**
 * Eye makeup for the finished look: airbrushed eyeshadow with a shimmer, a winged liner and long
 * curled lashes. Everything is drawn from the smiling lids (`lidsOf(eye, 'happy')`), so it fits every eye.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { n, radial, sid, url } from '../svg';
import type { ArtContext, Eye, LayerDef, Point, Rect } from '../types';
import {
  EYES_AREA,
  between,
  clamp01,
  eyeFrame,
  hairPath,
  lashCurl,
  lashLean,
  lidLine,
  lidsOf,
  lowerLid,
  outward,
  ribbon,
  sampleLine,
  seeded,
  shift,
  smoothstep,
  softFocus,
  vivid,
  type Sample,
} from './eyes';

const SHADOW_AREA: Rect = { ...EYES_AREA, y: 414, h: 170 };

const bell = (t: number, power = 0.7): number => Math.sin(Math.PI * clamp01(t)) ** power;

const bothEyes = (ctx: ArtContext, draw: (ctx: ArtContext, e: Eye) => string): string =>
  draw(ctx, ctx.geo.eyes.left) + draw(ctx, ctx.geo.eyes.right);

// ---------------------------------------------------------------------------------------------
// Eyeshadow
// ---------------------------------------------------------------------------------------------

interface Paint {
  /** Goes inside the shared soft-focus group. */
  soft: string;
  /** Stays crisp on top. */
  crisp: string;
}

function shadow(ctx: ArtContext, e: Eye): Paint {
  const id = (name: string): string => sid(ctx, 'eyeshadow', `${name}-${e.side}`);
  const { skin, makeup } = ctx;
  const at = eyeFrame(e);
  const fair = luminance(skin.base);
  const lid = vivid(makeup.shadow, 0.12 + 0.2 * fair);
  const crease = vivid(mix(darken(makeup.shadow, 0.12), makeup.liner, 0.34), 0.3);
  const shimmer = lighten(mix(makeup.shadow, skin.highlight, 0.78 - 0.16 * fair), 0.24 + 0.16 * fair);

  const lids = lidsOf(e, 'happy');
  const { smooth } = lids;
  const lash = sampleLine(lids.upper, 14, e.side);
  const creaseLine = sampleLine(lids.fold, 14, e.side);
  const lower = sampleLine(lids.lower, 14, e.side);
  // A smooth lid wears one soft wash from the lashes up; a creased one a contoured fold.
  const above = 13 + 7 * smooth;
  const sweep = (k: number): Point[] =>
    creaseLine.map((s) => shift(s, (above + 5 * s.t) * bell(s.t, 0.5) * k, 9 * smoothstep(0.75, 1, s.t) * k));
  const base = lash.map((s) => shift(s, -2));

  const soft =
    `<path d="${between(base, sweep(1))}" fill="${lid}" fill-opacity="0.62"/>` +
    `<path d="${between(base, sweep(0.1))}" fill="${lid}" fill-opacity="0.5"/>` +
    `<path d="${ribbon(creaseLine, (t) => 1 + 9 * smoothstep(0.15, 0.85, t), (t) => 1 + 7 * smoothstep(0.25, 0.9, t))}" fill="${crease}" fill-opacity="0.62"/>` +
    `<path d="${ribbon(lash.filter((s) => s.t > 0.62), (t) => 22 * smoothstep(0.62, 1, t), () => 2)}" fill="${crease}" fill-opacity="0.6"/>` +
    `<path d="${ribbon(lower, () => 2, (t) => 6.5 * smoothstep(0.35, 0.85, t))}" fill="${crease}" fill-opacity="0.45"/>`;

  // Shimmer: a soft glow in the middle of the lid with a fine dusting of glitter.
  const mid = 0.52 + 0.03 * smooth;
  const g = at(-0.02 * e.w, -mid * e.h);
  const reach = e.h * (0.15 - 0.03 * smooth);
  const rnd = seeded(e.side === 'left' ? 5 : 9);
  const glitter = Array.from({ length: 14 }, () => {
    const a = rnd(0, Math.PI * 2);
    const k = Math.sqrt(rnd());
    const p = at(-0.02 * e.w + Math.cos(a) * k * e.w * 0.24, -(mid + 0.02) * e.h + Math.sin(a) * k * reach * 0.7);
    return `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(rnd(0.35, 0.8))}"/>`;
  }).join('');
  const inner = at(-e.w * 0.525, e.h * 0.045);
  const crisp =
    `<defs>${radial(id('shimmer'), [
      { o: 0, c: shimmer, a: 0.88 },
      { o: 0.45, c: shimmer, a: 0.62 },
      { o: 1, c: shimmer, a: 0 },
    ])}</defs>` +
    `<ellipse cx="${n(g.x)}" cy="${n(g.y)}" rx="${n(e.w * 0.3)}" ry="${n(reach)}" fill="${url(id('shimmer'))}"/>` +
    `<circle cx="${n(inner.x)}" cy="${n(inner.y)}" r="${n(e.w * 0.06)}" fill="${url(id('shimmer'))}" fill-opacity="0.45"/>` +
    `<g fill="${lighten(shimmer, 0.6)}" fill-opacity="0.8">${glitter}</g>`;
  return { soft, crisp };
}

function eyeshadow(ctx: ArtContext): string {
  const blur = sid(ctx, 'eyeshadow', 'soft');
  const paint = [shadow(ctx, ctx.geo.eyes.left), shadow(ctx, ctx.geo.eyes.right)];
  return (
    `<defs>${softFocus(blur, SHADOW_AREA, 4.2)}</defs>` +
    `<g filter="${url(blur)}">${paint.map((p) => p.soft).join('')}</g>` +
    paint.map((p) => p.crisp).join('')
  );
}

// ---------------------------------------------------------------------------------------------
// Liner and lashes
// ---------------------------------------------------------------------------------------------

const inkTone = (ctx: ArtContext): string => darken(ctx.makeup.liner, 0.34);

function liner(ctx: ArtContext, e: Eye): string {
  const ink = inkTone(ctx);
  const wing = lidLine(e, { inner: 0.8, outer: 4.1, wing: 21 + e.tilt, lift: 37 - 8 * lidsOf(e, 'happy').smooth, join: 0.8, dip: 2.7 }, 'happy');
  const lower = sampleLine(lowerLid(e, 'happy'), 18, e.side);
  const smudge = ribbon(lower, () => 0.4, (t) => 0.1 + 1.4 * smoothstep(0.55, 0.9, t) * (1 - 0.7 * smoothstep(0.92, 1, t)));
  return `<path d="${smudge}" fill="${ink}" fill-opacity="0.7"/><path d="${wing}" fill="${ink}"/>`;
}

function lashes(ctx: ArtContext, e: Eye): string {
  const s = e.side === 'right' ? 1 : -1;
  const rnd = seeded(41);
  const lids = lidsOf(e, 'happy');
  const { smooth } = lids;
  const line = sampleLine(lids.upper, 100, e.side);
  const lowLine = sampleLine(lids.lower, 100, e.side);
  // A fan: short and fine at the inner corner, long and swept towards the outer corner.
  const fan = (t: number, size: number, width: number, lean = 0): string => {
    const root = shift(line[Math.round(t * 100)] as Sample, 0.8 + 1.6 * t);
    const len = (9 + (22 - 2 * smooth) * smoothstep(0.15, 0.82, t)) * size;
    return hairPath(root, outward(e, lashLean(t, smooth) + 7 * smoothstep(0.5, 0.9, t) + lean + rnd(-1.5, 1.5)), len, width * (0.55 + 0.7 * t), lashCurl(e, smooth) * 1.35);
  };
  // Each lash is a little wisp: one long hair with a shorter one leaning into it on either side.
  const count = 8;
  let upper = '';
  for (let i = 0; i < count; i++) {
    const t = 0.18 + (0.68 * i) / (count - 1);
    upper += fan(t, 1, 3.3) + fan(t - 0.024, 0.72, 2.6, -5) + fan(t + 0.026, 0.62, 2.4, 6);
  }
  const lowerSet = Array.from({ length: 6 }, (_, i) => {
    const t = 0.52 + 0.076 * i;
    return hairPath(shift(lowLine[Math.round(t * 100)] as Sample, 0.4), outward(e, -76 + i * 8), 6 + 0.9 * i, 1.35, -0.13 * s);
  }).join('');
  return `<g fill="${inkTone(ctx)}"><path d="${upper}"/><path d="${lowerSet}" fill-opacity="0.6"/></g>`;
}

export const eyeMakeupLayers: LayerDef[] = [
  // Placeholder split: one layer per eyeshadow step.
  { id: 'shadowPrimer', z: 49, bounds: () => SHADOW_AREA, build: () => '', detail: 2 },
  { id: 'shadowBase', z: 50, bounds: () => SHADOW_AREA, build: () => '', uses: (c) => c.makeup, detail: 2 },
  { id: 'shadowCrease', z: 51, bounds: () => SHADOW_AREA, build: () => '', uses: (c) => c.makeup, detail: 2 },
  { id: 'shadowLid', z: 52, bounds: () => SHADOW_AREA, build: eyeshadow, uses: (c) => c.makeup, detail: 2 },
  { id: 'shadowShimmer', z: 53, bounds: () => SHADOW_AREA, build: () => '', uses: (c) => c.makeup, detail: 2 },
  { id: 'lashesCurled', z: 59, bounds: () => EYES_AREA, build: () => '', detail: 2 },
  { id: 'lashesMascara', z: 60, bounds: () => EYES_AREA, build: () => '', detail: 2 },
  {
    id: 'eyeliner',
    z: 58,
    detail: 2,
    bounds: () => EYES_AREA,
    build: (ctx) => bothEyes(ctx, liner),
  },
  {
    id: 'lashes',
    z: 61,
    detail: 2,
    bounds: () => EYES_AREA,
    build: (ctx) => bothEyes(ctx, lashes),
  },
];
