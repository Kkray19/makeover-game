/**
 * Lips: bare and chapped (messy), and lipstick plus gloss (finished). `geo.mouth.whole` is the
 * lipstick tool's target. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import type { LayerDef } from '../types';

const LIPS_AREA = { x: 340, y: 630, w: 220, h: 130 };

export const lipLayers: LayerDef[] = [
  {
    id: 'lipsBare',
    z: 70,
    bounds: () => LIPS_AREA,
    build: ({ geo, skin }) => `<path d="${geo.mouth.whole.d}" fill="${skin.lip}"/><path d="${geo.mouth.line.d}" fill="none" stroke="${skin.lipDeep}" stroke-width="4" stroke-linecap="round"/>`,
  },
  {
    id: 'lipsColor',
    z: 72,
    bounds: () => LIPS_AREA,
    build: ({ geo, skin, lipstick }) => `<path d="${geo.mouth.whole.d}" fill="${lipstick}"/><path d="${geo.mouth.line.d}" fill="none" stroke="${skin.lipDeep}" stroke-width="4" stroke-linecap="round"/>`,
  },
  {
    id: 'lipsShine',
    z: 74,
    bounds: () => LIPS_AREA,
    build: ({ geo }) => `<ellipse cx="${geo.mouth.cx}" cy="${geo.mouth.cy + geo.mouth.lowerH * 0.5}" rx="22" ry="5" fill="#FFFFFF" fill-opacity="0.6"/>`,
  },
];
