/**
 * Placeholder: base makeup layers, one per step.
 *
 * @author Krish Kowli
 */
import type { LayerDef } from '../types';
import { blob } from './common';

export const complexionLayers: LayerDef[] = [
  { id: 'primerSheen', z: 26, bounds: () => ({ x: 200, y: 200, w: 500, h: 620 }), build: () => blob({ x: 200, y: 200, w: 500, h: 620 }, '#FFFFFF', 0.12) },
  { id: 'corrector', z: 27, bounds: () => ({ x: 200, y: 200, w: 500, h: 620 }), build: () => blob({ x: 200, y: 200, w: 500, h: 620 }, '#9FD8A8', 0.3) },
  { id: 'foundation', z: 28, bounds: () => ({ x: 200, y: 200, w: 500, h: 620 }), build: (c) => blob({ x: 200, y: 200, w: 500, h: 620 }, c.makeup.foundation, 0.4), uses: (c) => c.makeup.foundation },
  { id: 'concealer', z: 29, bounds: () => ({ x: 200, y: 200, w: 500, h: 620 }), build: (c) => blob({ x: 200, y: 200, w: 500, h: 620 }, c.makeup.concealer, 0.3), uses: (c) => c.makeup.concealer },
  { id: 'bronzer', z: 31, bounds: () => ({ x: 200, y: 200, w: 500, h: 620 }), build: (c) => blob({ x: 200, y: 200, w: 500, h: 620 }, c.makeup.bronzer, 0.2), uses: (c) => c.makeup.bronzer },
  { id: 'powder', z: 36, bounds: () => ({ x: 200, y: 200, w: 500, h: 620 }), build: () => blob({ x: 200, y: 200, w: 500, h: 620 }, '#FFF2E6', 0.1) },
  { id: 'dew', z: 78, bounds: () => ({ x: 200, y: 200, w: 500, h: 620 }), build: () => blob({ x: 200, y: 200, w: 500, h: 620 }, '#FFFFFF', 0.1) },
];
