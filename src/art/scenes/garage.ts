/**
 * Placeholder: the garage and her car.
 *
 * @author Krish Kowli
 */
import { FULL_STAGE, slab } from '../layers/common';
import type { LayerDef, Point } from '../types';

/** Where the driver's chin goes, and how big her head is, as a multiple of the face rig. */
export const DRIVER: Record<'convertible' | 'bubble', { chin: Point; scale: number }> = {
  convertible: { chin: { x: 430, y: 720 }, scale: 0.24 },
  bubble: { chin: { x: 430, y: 720 }, scale: 0.22 },
};

/** The car's box on the stage, wheels on the ground at the bottom edge. */
export const CAR_BOX = { x: 90, y: 560, w: 720, h: 400 };

export const garageLayers: LayerDef[] = [
  { id: 'garageBg', z: 0, bounds: () => FULL_STAGE, build: () => slab(FULL_STAGE, '#F3E4D4') },
  { id: 'carBack', z: 10, bounds: () => CAR_BOX, build: (c) => slab({ x: 250, y: 600, w: 400, h: 200 }, c.car.second), uses: (c) => c.car },
  { id: 'carFront', z: 20, bounds: () => CAR_BOX, build: (c) => slab({ x: 100, y: 720, w: 700, h: 180 }, c.car.body), uses: (c) => c.car },
  { id: 'garageDoor', z: 30, bounds: () => ({ x: 60, y: 330, w: 780, h: 680 }), build: () => slab({ x: 60, y: 330, w: 780, h: 680 }, '#B9A6D6') },
  { id: 'garageFront', z: 40, bounds: () => FULL_STAGE, build: () => slab({ x: 0, y: 0, w: 900, h: 330 }, '#D8C6E8') + slab({ x: 0, y: 330, w: 60, h: 870 }, '#D8C6E8') + slab({ x: 840, y: 330, w: 60, h: 870 }, '#D8C6E8') + slab({ x: 0, y: 1010, w: 900, h: 190 }, '#C6B4D4') },
];
