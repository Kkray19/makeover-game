/**
 * curly hair: wild (messy) and styled (finished) looks. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import type { HairModule } from '../../types';
import { FULL_STAGE } from '../common';

export const curlyHair: HairModule = {
  backBounds: () => FULL_STAGE,
  frontBounds: () => FULL_STAGE,
  back: ({ hair, geo }, state) =>
    `<ellipse cx="${geo.cx}" cy="470" rx="${state === 'wild' ? 300 + 40 : 300}" ry="${state === 'wild' ? 380 + 40 : 380}" fill="${hair.shade}"/>`,
  front: ({ hair, geo }, state) =>
    `<path d="M${geo.cx - 230} 480 C${geo.cx - 240} 220 ${geo.cx + 240} 220 ${geo.cx + 230} 480 C${geo.cx + 200} 330 ${geo.cx - 200} 330 ${geo.cx - 230} 480 Z" fill="${hair.base}"${state === 'wild' ? ' transform="rotate(-3 450 300)"' : ''}/>`,
};
