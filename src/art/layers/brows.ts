/**
 * Brows: the comic unibrow (messy) and the groomed brows (finished). (Blockout: replace.)
 *
 * @author Krish Kowli
 */
import { n } from '../svg';
import type { LayerDef } from '../types';

const BROWS_AREA = { x: 230, y: 380, w: 440, h: 130 };

export const browLayers: LayerDef[] = [
  {
    id: 'browsMessy',
    z: 62,
    bounds: () => BROWS_AREA,
    build: ({ geo, hair }) => {
      const u = geo.unibrow;
      return (
        [geo.brows.left, geo.brows.right]
          .map((b) => `<path d="${b.line.d}" fill="none" stroke="${hair.line}" stroke-width="${n(b.thickness * 1.7)}" stroke-linecap="round"/>`)
          .join('') + `<rect x="${u.x}" y="${u.y + 6}" width="${u.w}" height="${u.h - 12}" rx="14" fill="${hair.line}"/>`
      );
    },
  },
  {
    id: 'browsClean',
    z: 63,
    bounds: () => BROWS_AREA,
    build: ({ geo, hair }) =>
      [geo.brows.left, geo.brows.right]
        .map((b) => `<path d="${b.line.d}" fill="none" stroke="${hair.line}" stroke-width="${n(b.thickness * 0.9)}" stroke-linecap="round"/>`)
        .join(''),
  },
];
