/**
 * Nose: soft shading and nostrils. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import { n } from '../svg';
import type { LayerDef } from '../types';

export const noseLayers: LayerDef[] = [
  {
    id: 'nose',
    z: 22,
    bounds: () => ({ x: 380, y: 470, w: 140, h: 180 }),
    build: ({ geo, skin }) => {
      const { nose } = geo;
      return (
        `<path d="M${n(nose.cx)} ${nose.bridgeTop} L${n(nose.cx - 6)} ${nose.bridgeBottom}" stroke="${skin.shade}" stroke-width="6" stroke-linecap="round" fill="none"/>` +
        `<ellipse cx="${n(nose.cx - nose.nostrilGap)}" cy="${nose.nostrilY}" rx="8" ry="5" fill="${skin.deep}"/>` +
        `<ellipse cx="${n(nose.cx + nose.nostrilGap)}" cy="${nose.nostrilY}" rx="8" ry="5" fill="${skin.deep}"/>`
      );
    },
  },
];
