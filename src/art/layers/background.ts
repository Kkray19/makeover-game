/**
 * Background: a soft spa-bathroom wall. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import { linear, sid, url } from '../svg';
import type { LayerDef } from '../types';
import { FULL_STAGE } from './common';

export const backgroundLayers: LayerDef[] = [
  {
    id: 'bg',
    z: 0,
    bounds: () => FULL_STAGE,
    build: (ctx) => {
      const g = sid(ctx, 'bg', 'wall');
      return `<defs>${linear(g, [{ o: 0, c: '#F6E7EF' }, { o: 1, c: '#D9C4E6' }])}</defs><rect width="900" height="1200" fill="${url(g)}"/>`;
    },
  },
];
