/**
 * Placeholder: the dressing room, her body in a robe, and her head carried over from the face.
 *
 * @author Krish Kowli
 */
import { FIGURE, HEAD } from '../figure';
import { FULL_STAGE, slab } from '../layers/common';
import type { ArtContext, LayerDef, LayerId } from '../types';

/** Hair that hangs behind her; the rest of the head goes in front of the clothes. */
const BEHIND: readonly LayerId[] = ['hairBackWild', 'hairBackWet', 'hairBackStyled'];

/**
 * Builds the two head layers from the face rig. `draw` composes face layers into markup; it comes
 * from `rig.ts`, so this file never imports the registry that imports it.
 */
export function headLayers(draw: (ctx: ArtContext, ids: readonly LayerId[]) => string): LayerDef[] {
  const placed = (ctx: ArtContext, ids: readonly LayerId[], uid: string): string =>
    `<g transform="translate(${HEAD.dx} ${HEAD.dy}) scale(${HEAD.scale})">${draw({ ...ctx, uid: `${ctx.uid}-${uid}` }, ids)}</g>`;
  const uses = (c: ArtContext): unknown => [c.headLayers, c.hair, c.lipstick, c.makeup];
  return [
    { id: 'figHairBack', z: 10, bounds: () => ({ x: 300, y: 0, w: 300, h: 420 }), build: (c) => placed(c, c.headLayers.filter((l) => BEHIND.includes(l)), 'hb'), uses, detail: 1.4 },
    { id: 'figHead', z: 60, bounds: () => ({ x: 300, y: 0, w: 300, h: 420 }), build: (c) => placed(c, c.headLayers.filter((l) => !BEHIND.includes(l)), 'hd'), uses, detail: 1.6 },
  ];
}

export const figureLayers: LayerDef[] = [
  { id: 'roomBg', z: 0, bounds: () => FULL_STAGE, build: () => slab(FULL_STAGE, '#EAD9F2') },
  {
    id: 'figBody',
    z: 20,
    bounds: () => ({ x: 290, y: 270, w: 320, h: 890 }),
    build: (c) =>
      [FIGURE.left, FIGURE.right].map((s) => `<path d="${s.leg.d}" fill="${c.skin.base}"/><path d="${s.arm.d}" fill="${c.skin.base}"/>` + slab(s.foot, c.skin.base)).join('') +
      `<path d="${FIGURE.torso.d}" fill="${c.robe.base}"/>`,
    uses: (c) => c.nails,
  },
  { id: 'figSlippers', z: 31, bounds: () => ({ x: 390, y: 1060, w: 120, h: 95 }), build: () => slab(FIGURE.left.foot, '#FFFFFF') + slab(FIGURE.right.foot, '#FFFFFF') },
  { id: 'figRobe', z: 40, bounds: () => ({ x: 290, y: 310, w: 320, h: 660 }), build: (c) => slab({ x: 340, y: 335, w: 220, h: 600 }, c.robe.base) },
];
