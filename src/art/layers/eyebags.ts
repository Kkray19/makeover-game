/**
 * Eye bags for the messy look. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import { n } from '../svg';
import type { LayerDef } from '../types';

export const eyebagLayers: LayerDef[] = [
  {
    id: 'eyebags',
    z: 40,
    bounds: () => ({ x: 250, y: 500, w: 400, h: 120 }),
    build: ({ geo, skin }) =>
      [geo.eyebags.left, geo.eyebags.right]
        .map((r) => `<ellipse cx="${n(r.x + r.w / 2)}" cy="${n(r.y + r.h / 2)}" rx="${n(r.w / 2)}" ry="${n(r.h / 2)}" fill="${skin.eyebag}" fill-opacity="0.55"/>`)
        .join(''),
  },
];
