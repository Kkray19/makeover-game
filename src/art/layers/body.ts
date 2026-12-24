/**
 * Body: shoulders, chest and the spa robe. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import type { LayerDef } from '../types';

export const bodyLayers: LayerDef[] = [
  {
    id: 'body',
    z: 25,
    bounds: () => ({ x: 0, y: 860, w: 900, h: 340 }),
    build: ({ skin, robe }) =>
      `<path d="M40 1200 C40 1030 190 940 340 905 L450 1010 L560 905 C710 940 860 1030 860 1200 Z" fill="${robe.base}"/>` +
      `<path d="M340 905 L450 1010 L560 905 L520 900 L450 960 L380 900 Z" fill="${skin.base}"/>` +
      `<path d="M340 905 L450 1010 L560 905" fill="none" stroke="${robe.trim}" stroke-width="14" stroke-linejoin="round"/>`,
  },
];
