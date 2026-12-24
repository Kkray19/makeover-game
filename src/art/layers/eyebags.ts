/**
 * Eye bags for the messy look: puffy, tired crescents under each eye, a slightly pink lower lid and
 * a few tiny crumple lines. Coloured from the tone's own eye-bag ink so they read on every skin.
 *
 * @author Krish Kowli
 */
import { darken, hexToRgb, lighten, luminance, mix, rgbToHex } from '../color';
import { n, sid, url } from '../svg';
import type { ArtContext, Eye, LayerDef, Point, Rect } from '../types';
import { between, clamp01, eyeFrame, lidsOf, ribbon, sampleLine, shift, smoothstep, softFocus, type Sample } from './eyes';

const BAGS_AREA: Rect = { x: 250, y: 432, w: 400, h: 176 };

const bell = (t: number, power = 0.8): number => Math.sin(Math.PI * clamp01(t)) ** power;

/** Turns a shadow colour towards cool plum, so it stands apart from warm deep skin. */
function plum(hex: string, k: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex([r * (1 + 0.12 * k), g, b + (r - b + 14) * k]);
}

interface BagArt {
  soft: string;
  crisp: string;
}

function bag(ctx: ArtContext, e: Eye, area: Rect): BagArt {
  const { skin } = ctx;
  const at = eyeFrame(e);
  const fair = luminance(skin.base);
  const lids = lidsOf(e);
  const lid = sampleLine(lids.lower, 14, e.side);
  const floor = area.y + area.h - e.cy;

  // A slack, full crescent hanging from the two eye corners. `sag` is its lowest point in eye space.
  const hang = (sag: number, x0: number, x1: number, fromY: number): Sample[] => {
    const pts: Point[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const x = x0 + (x1 - x0) * (0.5 - 0.5 * Math.cos(Math.PI * t));
      const y = fromY + (sag - fromY) * Math.sin(Math.PI * t) ** 0.95 - 5 * smoothstep(0.55, 1, t);
      pts.push(at(x * e.w, y));
    }
    return sampleLine(pts, 16, e.side);
  };
  // The bag hangs under the eye without wrapping its corners: wrapped shadow reads as a bruise.
  const deep = hang(floor * 0.8, -0.47, 0.49, e.h * 0.19);
  const mid = hang(floor * 0.6, -0.43, 0.44, e.h * 0.19);
  const over = lid.map((s) => shift(s, 3));

  // A plum a step darker than the skin. Deep tones need a cooler one, a brighter puff and a darker fold.
  const depth = 1 - smoothstep(0.15, 0.6, fair);
  const ink = mix(plum(lighten(skin.eyebag, 0.15 * depth), 0.95 * depth), mix(skin.blush, skin.shade, 0.25), 0.14 * (1 - depth));
  const puff = mix(lighten(skin.light, 0.16), lighten(skin.highlight, 0.14), depth);
  const fold = darken(ink, 0.08 + 0.34 * depth);
  // Heavy upper lid, a soft wash, a fold at the bottom of the bag, and light on the puffy top and below.
  const crease = sampleLine(lids.fold, 14, e.side);
  const lash = sampleLine(lids.upper, 14, e.side);
  const pillow = hang(floor * 0.52, -0.4, 0.42, e.h * 0.2);
  const soft =
    `<path d="${between(lash.map((s) => s.p), crease.map((s) => shift(s, 1)))}" fill="${mix(ink, skin.blush, 0.4)}" fill-opacity="${n(0.27 - 0.1 * lids.smooth)}"/>` +
    `<path d="${between(over, deep.map((s) => s.p))}" fill="${ink}" fill-opacity="${n(0.54 + 0.06 * depth)}"/>` +
    `<path d="${ribbon(deep, (t) => 10 * bell(t, 0.7), (t) => 2 * bell(t))}" fill="${fold}" fill-opacity="${n(0.8 + 0.08 * depth)}"/>` +
    `<path d="${ribbon(lid.filter((s) => s.t < 0.34), () => 0, (t) => 8 * bell(t / 0.34, 0.6))}" fill="${ink}" fill-opacity="0.4"/>` +
    `<path d="${ribbon(pillow, (t) => (8 + 1.5 * depth) * bell(t, 1.1), (t) => 3.5 * bell(t))}" fill="${puff}" fill-opacity="${n(0.74 + 0.14 * depth)}"/>` +
    `<path d="${ribbon(deep, (t) => -4.5 * bell(t), (t) => 10.5 * bell(t))}" fill="${puff}" fill-opacity="${n(0.46 + 0.06 * depth)}"/>`;

  // Crisp details: a sore pink rim, the fold itself and two little crumples.
  const pink = mix(skin.blush, skin.pimple, 0.45);
  const rim = ribbon(lid, () => 1.5, (t) => 4.2 * bell(t, 0.5));
  const crumple = (line: readonly Sample[], from: number, to: number, w: number): string => {
    const part = line.filter((s) => s.t >= from && s.t <= to);
    const k = (t: number): number => w * bell((t - from) / (to - from), 0.9);
    return ribbon(part, k, k);
  };
  const lines = crumple(deep, 0.1, 0.84, 1.25) + crumple(mid, 0.1, 0.44, 0.95) + crumple(mid, 0.6, 0.88, 0.85);
  const crisp =
    `<path d="${rim}" fill="${pink}" fill-opacity="0.48"/>` +
    `<path d="${lines}" fill="${mix(darken(ink, 0.3 + 0.3 * depth), skin.deep, 0.3 * (1 - depth))}" fill-opacity="${n(0.78 + 0.12 * depth)}"/>`;
  return { soft, crisp };
}

function eyebags(ctx: ArtContext): string {
  const { eyes, eyebags: rects } = ctx.geo;
  const blur = sid(ctx, 'eyebags', 'soft');
  const bags = [bag(ctx, eyes.left, rects.left), bag(ctx, eyes.right, rects.right)];
  return (
    `<defs>${softFocus(blur, BAGS_AREA, 2.8)}</defs>` +
    `<g filter="${url(blur)}">${bags.map((b) => b.soft).join('')}</g>` +
    bags.map((b) => b.crisp).join('')
  );
}

export const eyebagLayers: LayerDef[] = [
  {
    id: 'eyebags',
    z: 40,
    bounds: () => BAGS_AREA,
    build: eyebags,
  },
];
