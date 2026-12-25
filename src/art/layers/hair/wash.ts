/**
 * Placeholder: hair being washed (wet hair, shampoo foam, conditioner).
 *
 * @author Krish Kowli
 */
import type { LayerDef } from '../../types';
import { blob } from '../common';

export const hairWashLayers: LayerDef[] = [
  { id: 'hairBackWet', z: 12, bounds: () => ({ x: 120, y: 90, w: 660, h: 900 }), build: (c) => blob({ x: 120, y: 90, w: 660, h: 900 }, c.hair.shade, 1), uses: (c) => [c.hair] },
  { id: 'hairFrontWet', z: 82, bounds: () => ({ x: 180, y: 90, w: 540, h: 260 }), build: (c) => blob({ x: 180, y: 90, w: 540, h: 260 }, c.hair.shade, 1), uses: (c) => [c.hair] },
  { id: 'hairFoam', z: 84, bounds: () => ({ x: 60, y: 60, w: 780, h: 560 }), build: () => blob({ x: 180, y: 60, w: 540, h: 260 }, '#FFFFFF', 0.9) },
  { id: 'hairCream', z: 85, bounds: () => ({ x: 60, y: 60, w: 780, h: 560 }), build: () => blob({ x: 180, y: 60, w: 540, h: 260 }, '#FFE3EC', 0.9) },
];
