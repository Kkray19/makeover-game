/**
 * Placeholder: the feet scene for the manicure.
 *
 * @author Krish Kowli
 */
import { FULL_STAGE, slab } from '../layers/common';
import type { TargetShape } from '../../core/coverage';
import type { ArtContext, LayerDef, Rect } from '../types';

const NAILS: Rect[] = Array.from({ length: 10 }, (_, i) => ({ x: 60 + i * 80, y: 420, w: 56, h: 70 }));

/** One shape per nail, left to right. */
export const toeTargets = (_ctx: ArtContext): TargetShape[] =>
  NAILS.map((r) => ({ type: 'poly', poly: [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }] }));

const all = (fill: string, opacity: number): string => NAILS.map((r) => slab(r, fill, opacity)).join('');

export const feetLayers: LayerDef[] = [
  { id: 'feetBg', z: 0, bounds: () => FULL_STAGE, build: () => slab(FULL_STAGE, '#DDEBF4') },
  { id: 'feetSkin', z: 10, bounds: () => FULL_STAGE, build: (c) => slab({ x: 50, y: 400, w: 800, h: 700 }, c.skin.base) },
  { id: 'toesBare', z: 20, bounds: () => FULL_STAGE, build: () => all('#F3E3C8', 1) },
  { id: 'toesShaped', z: 21, bounds: () => FULL_STAGE, build: () => all('#FBE6DE', 1) },
  { id: 'toesOld', z: 22, bounds: () => FULL_STAGE, build: () => all('#7A8A4A', 0.8) },
  { id: 'toesCuticles', z: 24, bounds: () => FULL_STAGE, build: () => all('#C98F7A', 0.3) },
  { id: 'toesBase', z: 26, bounds: () => FULL_STAGE, build: () => all('#FFFFFF', 0.4) },
  { id: 'toesColor', z: 28, bounds: () => FULL_STAGE, build: (c) => all(c.nails.color, 1), uses: (c) => c.nails.color },
  { id: 'toesArt', z: 30, bounds: () => FULL_STAGE, build: (c) => all(c.nails.accent, 0.5), uses: (c) => c.nails },
  { id: 'toesTop', z: 32, bounds: () => FULL_STAGE, build: () => all('#FFFFFF', 0.3) },
];
