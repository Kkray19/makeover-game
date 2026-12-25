/**
 * Placeholder: spa layers on the face (smudges, redness, foam, eye patches).
 *
 * @author Krish Kowli
 */
import type { LayerDef } from '../types';
import { blob } from './common';

export const spaFaceLayers: LayerDef[] = [
  { id: 'unevenSkin', z: 24, bounds: () => ({ x: 200, y: 200, w: 500, h: 620 }), build: (c) => blob({ x: 200, y: 200, w: 500, h: 620 }, c.skin.blush, 0.15) },
  { id: 'smudges', z: 46, bounds: () => ({ x: 280, y: 700, w: 80, h: 50 }), build: () => blob({ x: 280, y: 700, w: 80, h: 50 }, '#9FE3D6', 1) },
  { id: 'patches', z: 66, bounds: () => ({ x: 240, y: 420, w: 420, h: 180 }), build: () => blob({ x: 280, y: 545, w: 130, h: 50 }, '#F7C9D6', 1) + blob({ x: 490, y: 545, w: 130, h: 50 }, '#F7C9D6', 1) },
  { id: 'foamFace', z: 76, bounds: () => ({ x: 200, y: 200, w: 500, h: 620 }), build: () => blob({ x: 200, y: 200, w: 500, h: 620 }, '#FFFFFF', 0.8) },
];
