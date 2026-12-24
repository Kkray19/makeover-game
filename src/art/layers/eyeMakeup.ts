/**
 * Eye makeup for the finished look: eyeshadow, eyeliner and lashes. (Blockout: replace.)
 *
 * @author Krish Kowli
 */
import { n } from '../svg';
import type { LayerDef } from '../types';
import { EYES_AREA } from './eyes';

export const eyeMakeupLayers: LayerDef[] = [
  {
    id: 'eyeshadow',
    z: 50,
    bounds: () => EYES_AREA,
    build: ({ geo, makeup }) =>
      [geo.eyes.left, geo.eyes.right]
        .map((e) => `<ellipse cx="${n(e.cx)}" cy="${n(e.cy - e.h * 0.55)}" rx="${n(e.w * 0.55)}" ry="${n(e.h * 0.32)}" fill="${makeup.shadow}" fill-opacity="0.6"/>`)
        .join(''),
  },
  {
    id: 'eyeliner',
    z: 58,
    bounds: () => EYES_AREA,
    build: ({ geo, makeup }) =>
      [geo.eyes.left, geo.eyes.right]
        .map((e) => `<path d="${e.lashLine.d}" fill="none" stroke="${makeup.liner}" stroke-width="7" stroke-linecap="round"/>`)
        .join(''),
  },
  {
    id: 'lashes',
    z: 60,
    bounds: () => EYES_AREA,
    build: ({ geo, makeup }) =>
      [geo.eyes.left, geo.eyes.right]
        .map((e) => `<path d="${e.lashLine.d}" fill="none" stroke="${makeup.liner}" stroke-width="3" stroke-dasharray="2 9" transform="translate(0 -6)"/>`)
        .join(''),
  },
];
