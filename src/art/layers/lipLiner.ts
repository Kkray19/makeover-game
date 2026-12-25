/**
 * Placeholder: lip liner.
 *
 * @author Krish Kowli
 */
import type { LayerDef } from '../types';

export const lipLinerLayers: LayerDef[] = [
  { id: 'lipsLiner', z: 71, bounds: () => ({ x: 360, y: 650, w: 180, h: 100 }), build: (c) => `<path d="${c.geo.mouth.whole.d}" fill="none" stroke="${c.lipstick}" stroke-width="4"/>`, uses: (c) => c.lipstick, detail: 2.2 },
];
