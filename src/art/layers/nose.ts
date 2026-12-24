/**
 * Nose: minimal and soft. One shaded side of the bridge, a rounded tip, two nostril hints and a
 * small glint. No outline; everything melts into the skin underneath.
 *
 * @author Krish Kowli
 */
import { darken, mix } from '../color';
import { linear, n, radial, sid, url } from '../svg';
import type { LayerDef } from '../types';
import { feather, puff } from './skin';

export const noseLayers: LayerDef[] = [
  {
    id: 'nose',
    z: 22,
    bounds: ({ geo }) => {
      const half = Math.ceil(geo.nose.wingHalf) + 22;
      return { x: geo.cx - half, y: geo.nose.bridgeTop - 34, w: half * 2, h: geo.nose.nostrilY - geo.nose.bridgeTop + 66 };
    },
    build: (ctx) => {
      const { geo, skin } = ctx;
      const { cx, wingHalf: wh, bridgeTop, bridgeBottom, tipY, nostrilY, nostrilGap: gap } = geo.nose;
      const id = (name: string): string => sid(ctx, 'nose', name);
      const crease = mix(skin.shade, skin.deep, 0.7);
      const defs =
        feather(id('shade'), skin.shade) +
        feather(id('warm'), mix(skin.shade, skin.deep, 0.72)) +
        feather(id('light'), skin.light) +
        feather(id('glint'), skin.highlight) +
        linear(id('crease'), [
          { o: 0, c: crease, a: 0 },
          { o: 0.6, c: crease, a: 0.8 },
          { o: 1, c: crease, a: 0.5 },
        ]) +
        radial(id('nostril'), [
          { o: 0, c: darken(mix(skin.deep, skin.lipDeep, 0.3), 0.14) },
          { o: 0.6, c: darken(skin.deep, 0.08), a: 0.95 },
          { o: 1, c: skin.deep, a: 0.35 },
        ]);

      // Bridge: the far side falls into shadow, the near side only hints at an edge.
      const midY = (bridgeTop + bridgeBottom) / 2;
      const bridge =
        puff(id('shade'), cx + 25, midY - 14, 17, 60, 0.6, 7) +
        puff(id('shade'), cx + 19, midY + 34, 14, 46, 0.42, -6) +
        puff(id('shade'), cx - 27, midY - 22, 13, 46, 0.22, -8) +
        puff(id('light'), cx - 4, midY + 6, 14, 70, 0.7);

      // Tip: a soft ball, shaded underneath, with the wings tucked either side.
      const wing = (d: 1 | -1): string => {
        const x = (k: number): number => n(cx + d * wh * k);
        return (
          puff(id('warm'), cx + d * wh * 0.86, tipY - 1, 15, 21, d > 0 ? 0.55 : 0.36, d * 14) +
          puff(id('warm'), cx + d * wh * 1.1, tipY + 1, 8, 15, d > 0 ? 0.44 : 0.3, d * -8) +
          `<path d="M${x(0.98)} ${n(tipY - 13)} C${x(1.17)} ${n(tipY - 6)} ${x(1.14)} ${n(tipY + 8)} ${x(0.86)} ${n(tipY + 10)} C${x(1.03)} ${n(tipY + 4)} ${x(1.08)} ${n(tipY - 5)} ${x(0.98)} ${n(tipY - 13)} Z" fill="${url(id('crease'))}" fill-opacity="${d > 0 ? 0.55 : 0.4}"/>`
        );
      };
      const under = puff(id('warm'), cx + 2, nostrilY + 8, wh * 1.1, 14, 0.88);
      const ball = puff(id('light'), cx - 1, tipY - 14, wh * 0.72, 22, 0.6);

      // Nostrils: little tilted commas, wider toward the wings.
      const nostril = (d: 1 | -1): string => {
        const x = (dx: number): number => n(cx + d * (gap + dx));
        const y = nostrilY;
        return `<path d="M${x(-9.5)} ${n(y + 3.4)} C${x(-8.5)} ${n(y - 2)} ${x(-2)} ${n(y - 5)} ${x(4)} ${n(y - 4)} C${x(9.5)} ${n(y - 3)} ${x(10.5)} ${n(y + 2)} ${x(5.5)} ${n(y + 3.2)} C${x(0)} ${n(y + 4.2)} ${x(-5)} ${n(y + 2.6)} ${x(-9.5)} ${n(y + 3.4)} Z" fill="${url(id('nostril'))}"/>`;
      };

      const glints =
        puff(id('glint'), cx - 5, midY + 16, 7, 42, 0.6) + puff(id('glint'), cx - 6, tipY - 15, 11, 8, 0.95, -12);

      return `<defs>${defs}</defs>${bridge}${ball}${wing(-1)}${wing(1)}${under}${nostril(-1)}${nostril(1)}${glints}`;
    },
  },
];
