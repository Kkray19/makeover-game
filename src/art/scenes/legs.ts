/**
 * Placeholder: the legs scene for shaving.
 *
 * @author Krish Kowli
 */
import { FULL_STAGE, slab } from '../layers/common';
import type { TargetShape } from '../../core/coverage';
import type { ArtContext, LayerDef } from '../types';

const L = { x: 190, y: 220, w: 200, h: 800 };
const R = { x: 510, y: 220, w: 200, h: 800 };

/** The skin to foam up and shave: one shape per limb. */
export const legsTargets = (_ctx: ArtContext): TargetShape[] =>
  [L, R].map((r) => ({ type: 'poly', poly: [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }] }));

export const legsLayers: LayerDef[] = [
  { id: 'legsBg', z: 0, bounds: () => FULL_STAGE, build: () => slab(FULL_STAGE, '#CFE9EC') },
  { id: 'legsSkin', z: 10, bounds: () => FULL_STAGE, build: (c) => slab(L, c.skin.base, 1) + slab(R, c.skin.base, 1) },
  { id: 'legsHair', z: 20, bounds: () => FULL_STAGE, build: (c) => slab(L, c.hair.line, 0.3) + slab(R, c.hair.line, 0.3) },
  { id: 'legsFoam', z: 30, bounds: () => FULL_STAGE, build: () => slab(L, '#FFFFFF', 0.9) + slab(R, '#FFFFFF', 0.9) },
];
