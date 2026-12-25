/**
 * Placeholder: the meeting place and the love of her life.
 *
 * @author Krish Kowli
 */
import { FULL_STAGE, slab } from '../layers/common';
import type { LayerDef, Rect } from '../types';

/** Where her full figure (the 900 x 1200 figure stage) is placed in this scene. */
export const HER_SPOT: { x: number; y: number; scale: number } = { x: -120, y: 250, scale: 0.78 };

const LOVE: Rect = { x: 470, y: 330, w: 400, h: 850 };

export const meetLayers: LayerDef[] = [
  { id: 'meetBg', z: 0, bounds: () => FULL_STAGE, build: () => slab(FULL_STAGE, '#5B4B8A') },
  { id: 'loveWaiting', z: 20, bounds: () => LOVE, build: () => slab({ x: 580, y: 420, w: 160, h: 740 }, '#F4D7A8') },
  { id: 'loveSmitten', z: 21, bounds: () => LOVE, build: () => slab({ x: 580, y: 400, w: 160, h: 760 }, '#FFB9C6') },
  { id: 'meetFront', z: 90, bounds: () => FULL_STAGE, build: () => slab({ x: 0, y: 1120, w: 900, h: 80 }, '#3E6B4F') },
];
