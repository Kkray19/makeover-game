/**
 * Placeholder: the hands scene for the manicure.
 *
 * @author Krish Kowli
 */
import { FULL_STAGE, slab } from '../layers/common';
import type { TargetShape } from '../../core/coverage';
import type { ArtContext, LayerDef, Rect } from '../types';

const NAILS: Rect[] = Array.from({ length: 5 }, (_, i) => ({ x: 90 + i * 150, y: 420, w: 100, h: 140 }));

/** One shape per nail, left to right. */
export const nailTargets = (_ctx: ArtContext): TargetShape[] =>
  NAILS.map((r) => ({ type: 'poly', poly: [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }] }));

const all = (fill: string, opacity: number): string => NAILS.map((r) => slab(r, fill, opacity)).join('');

export const handsLayers: LayerDef[] = [
  { id: 'handsBg', z: 0, bounds: () => FULL_STAGE, build: () => slab(FULL_STAGE, '#F4DDE6') },
  { id: 'handsSkin', z: 10, bounds: () => FULL_STAGE, build: (c) => slab({ x: 50, y: 400, w: 800, h: 700 }, c.skin.base) },
  { id: 'nailsBare', z: 20, bounds: () => FULL_STAGE, build: () => all('#F3E3C8', 1) },
  { id: 'nailsShaped', z: 21, bounds: () => FULL_STAGE, build: () => all('#FBE6DE', 1) },
  { id: 'nailsOld', z: 22, bounds: () => FULL_STAGE, build: () => all('#7A8A4A', 0.8) },
  { id: 'nailsCuticles', z: 24, bounds: () => FULL_STAGE, build: () => all('#C98F7A', 0.3) },
  { id: 'nailsBase', z: 26, bounds: () => FULL_STAGE, build: () => all('#FFFFFF', 0.4) },
  { id: 'nailsColor', z: 28, bounds: () => FULL_STAGE, build: (c) => all(c.nails.color, 1), uses: (c) => c.nails.color },
  { id: 'nailsArt', z: 30, bounds: () => FULL_STAGE, build: (c) => all(c.nails.accent, 0.5), uses: (c) => c.nails },
  { id: 'nailsTop', z: 32, bounds: () => FULL_STAGE, build: () => all('#FFFFFF', 0.3) },
];
