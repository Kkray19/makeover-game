/**
 * Pimples for the messy look. The positions come from `geo.pimples`: the pimple remover tool
 * targets exactly these circles. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import { n } from '../svg';
import type { LayerDef } from '../types';
import { FACE_AREA } from './common';

export const pimpleLayers: LayerDef[] = [
  {
    id: 'pimples',
    z: 45,
    bounds: () => FACE_AREA,
    build: ({ geo, skin }) =>
      geo.pimples
        .map(
          (p) =>
            `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${p.r}" fill="${skin.pimple}"/>` +
            `<circle cx="${n(p.x - p.r * 0.2)}" cy="${n(p.y - p.r * 0.25)}" r="${n(p.r * 0.35)}" fill="${skin.pimpleHead}"/>`,
        )
        .join(''),
  },
];
