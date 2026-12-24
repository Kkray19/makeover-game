/**
 * Nose: minimal and soft. A short shadow beside the bridge, a rounded tip, two nostril hints and a
 * small glint. No outline; everything melts into the skin underneath.
 *
 * One drawing, five noses: `noseForm` reads how broad, how chiselled and how high-bridged the nose
 * is off the girl's own geometry, and every radius and curve below follows from those three numbers.
 *
 * @author Krish Kowli
 */
import { darken, mix } from '../color';
import { linear, n, sid, url } from '../svg';
import type { Geometry, LayerDef } from '../types';
import { feather, puff } from './skin';

type Side = 1 | -1;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

interface NoseForm {
  /** Half-width of the bridge. */
  bridge: number;
  /** 0 = low, soft bridge; 1 = high, clearly lit bridge. */
  height: number;
  /** 0 = narrow with fine nostrils, 1 = broad with a round tip and open nostrils. */
  broad: number;
  /** 0 = soft button, 1 = straight and defined. */
  chisel: number;
  /** Tip ball radii and how far the tip turns up. */
  ballX: number;
  ballY: number;
  lift: number;
}

function noseForm(geo: Geometry): NoseForm {
  const wh = geo.nose.wingHalf;
  const broad = clamp01((wh / 34 - 0.86) / 0.32);
  const chisel = clamp01((geo.faceHalfWidthAt(geo.mouth.cy + 4) - 142) / 10.5);
  const height = clamp01(0.25 + geo.eyes.right.lid * 0.75);
  return {
    broad,
    chisel,
    height,
    bridge: 8 + 8 * broad + 5 * (1 - height) - 1.5 * chisel,
    ballX: wh * (0.55 + 0.08 * broad - 0.16 * chisel + 0.2 * (1 - height)),
    ballY: 15 + 5 * broad - 2 * chisel,
    lift: 8 * (1 - broad) * (1 - chisel) * (height - 0.2),
  };
}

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
      const { cx, wingHalf: wh, bridgeTop, bridgeBottom, nostrilGap: gap } = geo.nose;
      const { broad, chisel, height, bridge: bh, ballX, ballY, lift } = noseForm(geo);
      const tipY = geo.nose.tipY - lift;
      const ny = geo.nose.nostrilY - lift * 0.7;
      const id = (name: string): string => sid(ctx, 'nose', name);
      const crease = mix(skin.shade, skin.deep, 0.8);
      const pit = darken(mix(skin.deep, skin.lipDeep, 0.35), 0.24);
      const defs =
        feather(id('shade'), skin.shade) +
        feather(id('warm'), mix(skin.shade, skin.deep, 0.65)) +
        feather(id('light'), skin.light) +
        feather(id('glint'), skin.highlight) +
        linear(id('wing'), [
          { o: 0, c: crease, a: 0 },
          { o: 0.45, c: crease, a: 0.85 },
          { o: 0.8, c: crease, a: 0.7 },
          { o: 1, c: crease, a: 0 },
        ]) +
        linear(id('nostril'), [
          { o: 0, c: pit },
          { o: 0.45, c: pit, a: 0.92 },
          { o: 1, c: skin.deep, a: 0.25 },
        ]);

      // Bridge: a short shadow on the far side that is gone just below the eye corner, and a much
      // fainter plane on the near side so the two halves agree.
      const wall = (d: Side, a: number): string =>
        puff(id('shade'), cx + d * (bh + 19), bridgeTop + 12, 20 + 3 * broad, 50, a * (0.45 + 0.55 * height), d * 7) +
        puff(id('shade'), cx + d * (ballX + 5), tipY - 17, 10 + 2 * broad, 21, a * 0.75, d * -10);
      const ridgeY = (bridgeTop + bridgeBottom) / 2 + 12 + 20 * (1 - height);
      const ridge = puff(id('light'), cx - 2, ridgeY, bh * 0.75 + 5 - 2.5 * chisel, 74 - 34 * (1 - height), 0.58 + 0.12 * chisel);
      const bridge = wall(1, 0.42) + wall(-1, 0.2) + ridge;

      // Tip: a soft ball that turns under into the shadow it casts on the lip.
      const under =
        puff(id('warm'), cx + 3, ny + 6 + chisel * 2, wh * (0.84 + 0.12 * broad), 11 + 2 * broad, 0.52) +
        `<path d="M${n(cx - gap * 0.62)} ${n(ny + 1)}Q${n(cx)} ${n(ny + 8 + 5 * chisel)} ${n(cx + gap * 0.62)} ${n(ny + 1)}Q${n(cx)} ${n(ny + 3.5 + 5 * chisel)} ${n(cx - gap * 0.62)} ${n(ny + 1)}Z" fill="${crease}" fill-opacity="0.55"/>`;
      const ball = puff(id('light'), cx - 1, tipY - 12, ballX * 1.15, ballY * 1.25, 0.72);

      // Wings: a tapered crease hugging a small lit lobe. Broad noses flare, narrow ones tuck in.
      const wing = (d: Side): string => {
        const x = (k: number): number => n(cx + d * wh * k);
        const far = d > 0 ? 1 : 0.78;
        const out = 1.1 + 0.08 * broad;
        const top = ny - 17 - 5 * broad;
        const w = 0.07 + 0.05 * broad;
        return (
          puff(id('warm'), cx + d * wh * (1 + 0.04 * broad), ny - 3, 9 + 4 * broad, 15 + 3 * broad, (0.34 + 0.16 * broad) * far, d * -10) +
          puff(id('light'), cx + d * wh * 0.8, ny - 8, wh * 0.2 + 1, 9 + 2 * broad, 0.5) +
          `<path d="M${x(0.82)} ${n(top)}C${x(out)} ${n(top + 3)} ${x(out + 0.04)} ${n(ny + 3)} ${x(0.76)} ${n(ny + 6)}C${x(out - w)} ${n(ny + 1)} ${x(out - w * 1.6)} ${n(top + 6)} ${x(0.82)} ${n(top)}Z" fill="${url(id('wing'))}" fill-opacity="${n((0.42 + 0.34 * broad + 0.12 * height) * far)}"/>`
        );
      };

      // Nostrils: soft arches, dark at the rim and open below. Finer and steeper on narrow noses.
      const nostril = (d: Side): string => {
        const l = wh * 0.215 + 2.2 * broad - 1.2 * chisel;
        const h = 3 + 1.9 * broad - 0.6 * chisel + 0.28 * lift;
        const c = { x: gap + 0.5, y: ny + 0.5 };
        const p = (u: number, v: number): string => `${n(cx + d * (c.x + u * l))} ${n(c.y + v * h + u * (2.2 - 1.2 * broad))}`;
        return `<path d="M${p(-1, 0.6)}C${p(-0.85, -0.9)} ${p(0.2, -1.5)} ${p(0.92, -0.3)}C${p(1.12, 0.35)} ${p(0.6, 0.7)} ${p(0.05, 0.62)}C${p(-0.4, 0.55)} ${p(-0.75, 0.95)} ${p(-1, 0.6)}Z" fill="${url(id('nostril'))}"/>`;
      };

      const glints =
        puff(id('glint'), cx - 3, ridgeY + 2, 3.5 + bh * 0.22, 44 - 22 * (1 - height), 0.3 + 0.32 * height) +
        puff(id('glint'), cx - 1 - ballX * 0.25, tipY - 14, 7 + 4 * broad - 1.5 * chisel + 5 * (1 - height), 6 + 2 * broad, 0.62 + 0.33 * height, -14);

      return `<defs>${defs}</defs>${bridge}${under}${ball}${wing(-1)}${wing(1)}${nostril(-1)}${nostril(1)}${glints}`;
    },
  },
];
