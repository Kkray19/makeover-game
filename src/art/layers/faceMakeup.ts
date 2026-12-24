/**
 * Face makeup for the finished look: contour, blush and highlighter. (Blockout: replace.)
 *
 * @author Krish Kowli
 */
import { n } from '../svg';
import type { LayerDef } from '../types';
import { FACE_AREA } from './common';

export const faceMakeupLayers: LayerDef[] = [
  {
    id: 'contour',
    z: 30,
    bounds: () => FACE_AREA,
    build: ({ geo, skin }) =>
      [geo.cheeks.left, geo.cheeks.right]
        .map((c) => `<ellipse cx="${n(c.x)}" cy="${n(c.y + 40)}" rx="30" ry="60" fill="${skin.shade}" fill-opacity="0.35"/>`)
        .join(''),
  },
  {
    id: 'blush',
    z: 32,
    bounds: () => FACE_AREA,
    build: ({ geo, makeup }) =>
      [geo.cheeks.left, geo.cheeks.right]
        .map((c) => `<ellipse cx="${n(c.x)}" cy="${n(c.y)}" rx="${geo.cheeks.rx}" ry="${geo.cheeks.ry}" fill="${makeup.blush}" fill-opacity="0.45"/>`)
        .join(''),
  },
  {
    id: 'highlight',
    z: 34,
    bounds: () => FACE_AREA,
    build: ({ geo, skin }) =>
      [geo.cheeks.left, geo.cheeks.right]
        .map((c) => `<ellipse cx="${n(c.x)}" cy="${n(c.y - 50)}" rx="34" ry="14" fill="${skin.highlight}" fill-opacity="0.7"/>`)
        .join(''),
  },
];
