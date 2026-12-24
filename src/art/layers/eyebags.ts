/**
 * Eye bags for the messy look: puffy, tired crescents under each eye, a slightly pink lower lid and
 * a few tiny crumple lines. Coloured from the tone's own eye-bag ink so they read on every skin.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { n, sid, url } from '../svg';
import type { ArtContext, Eye, LayerDef, Point, Rect } from '../types';
import { between, clamp01, eyeFrame, lowerLid, ribbon, sampleLine, shift, smoothstep, softFocus, type Sample } from './eyes';

const BAGS_AREA: Rect = { x: 250, y: 432, w: 400, h: 176 };

const bell = (t: number, power = 0.8): number => Math.sin(Math.PI * clamp01(t)) ** power;

interface BagArt {
  soft: string;
  crisp: string;
}

function bag(ctx: ArtContext, e: Eye, area: Rect): BagArt {
  const { skin } = ctx;
  const at = eyeFrame(e);
  const fair = luminance(skin.base);
  const lid = sampleLine(lowerLid(e), 14, e.side);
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
  const deep = hang(floor * 0.8, -0.53, 0.55, e.h * 0.16);
  const mid = hang(floor * 0.62, -0.5, 0.5, e.h * 0.16);
  const over = lid.map((s) => shift(s, 3));

  const ink = skin.eyebag;
  const puff = lighten(skin.light, 0.15);
  const strength = 0.6;
  const fold = darken(ink, 0.04 + 0.1 * (1 - smoothstep(0.6, 0.78, fair)));
  // Heavy upper lid, hollow under the eye, a dark fold, and light catching the puffy part and below it.
  const crease = sampleLine(e.crease.poly, 14, e.side);
  const lash = sampleLine(e.lashLine.poly, 14, e.side);
  const soft =
    `<path d="${between(lash.map((s) => s.p), crease.map((s) => shift(s, 1)))}" fill="${mix(ink, skin.blush, 0.4)}" fill-opacity="${n(strength * 0.42)}"/>` +
    `<path d="${between(over, deep.map((s) => s.p))}" fill="${ink}" fill-opacity="${n(strength)}"/>` +
    `<path d="${ribbon(deep, (t) => 9 * bell(t, 0.5) * (1.2 - 0.45 * t), (t) => 2 * bell(t))}" fill="${fold}" fill-opacity="0.88"/>` +
    `<path d="${ribbon(lid.filter((s) => s.t < 0.36), () => 0, (t) => 11 * bell(t / 0.36, 0.6))}" fill="${ink}" fill-opacity="0.55"/>` +
    `<path d="${ribbon(mid, (t) => 5.5 * bell(t, 1.2), (t) => 1.5 * bell(t))}" fill="${puff}" fill-opacity="0.62"/>` +
    `<path d="${ribbon(deep, (t) => -5 * bell(t), (t) => 10 * bell(t))}" fill="${puff}" fill-opacity="0.4"/>`;

  // Crisp details: a sore pink rim and three little crumples.
  const pink = mix(skin.blush, skin.pimple, 0.45);
  const rim = ribbon(lid, () => 1.5, (t) => 4.8 * bell(t, 0.5));
  const crumple = (line: readonly Sample[], from: number, to: number, w: number): string => {
    const part = line.filter((s) => s.t >= from && s.t <= to);
    const k = (t: number): number => w * bell((t - from) / (to - from), 0.9);
    return ribbon(part, k, k);
  };
  const lines = crumple(deep, 0.16, 0.7, 1.15) + crumple(mid, 0.12, 0.44, 0.95) + crumple(mid, 0.62, 0.84, 0.8);
  const crisp =
    `<path d="${rim}" fill="${pink}" fill-opacity="0.52"/>` +
    `<path d="${lines}" fill="${mix(darken(ink, 0.32), skin.deep, 0.25)}" fill-opacity="0.8"/>`;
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
