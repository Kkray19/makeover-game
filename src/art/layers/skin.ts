/**
 * Skin: face, ears and neck with shading. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import type { LayerDef } from '../types';
import { HEAD_AREA } from './common';

export const skinLayers: LayerDef[] = [
  {
    id: 'skin',
    z: 20,
    bounds: () => HEAD_AREA,
    build: ({ geo, skin }) =>
      `<path d="${geo.neck.d}" fill="${skin.shade}"/>` +
      `<path d="${geo.ears.left.d}" fill="${skin.base}"/><path d="${geo.ears.right.d}" fill="${skin.base}"/>` +
      `<path d="${geo.face.d}" fill="${skin.base}"/>`,
  },
];
