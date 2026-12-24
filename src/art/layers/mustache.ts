/**
 * The comic mustache for the messy look. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import { n } from '../svg';
import type { LayerDef } from '../types';

export const mustacheLayers: LayerDef[] = [
  {
    id: 'mustache',
    z: 47,
    bounds: () => ({ x: 360, y: 610, w: 180, h: 80 }),
    build: ({ geo, hair }) => {
      const m = geo.mustache;
      return `<ellipse cx="${n(m.x + m.w / 2)}" cy="${n(m.y + m.h / 2)}" rx="${n(m.w / 2)}" ry="${n(m.h / 2)}" fill="${hair.base}" fill-opacity="0.7"/>`;
    },
  },
];
