/**
 * Nose: minimal and soft, no outline. A shadow plane beside the bridge, a lit tip that turns under,
 * two nostril hints and a cast shadow on the lip.
 *
 * One drawing, five noses. `noseForm` reads the girl's own geometry and blends between a few
 * qualities: small and upturned, straight and strong, soft and round, long and defined, broad and
 * full. Each quality has its own mark (a tip glint, a lit ridge, an under-curve, full wings), so
 * noses differ in what is drawn, not only in size.
 *
 * @author Krish Kowli
 */
import { darken, mix } from '../color';
import { linear, n, sid, url } from '../svg';
import type { ArtContext, Geometry, LayerDef } from '../types';
import { faceForm, feather, puff } from './skin';

type Side = 1 | -1;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export interface NoseForm {
  /** 0 = narrow with fine nostrils, 1 = full wings and a round, broad tip. */
  broad: number;
  /** 0 = low, soft bridge with no line; 1 = high, clearly lit bridge. */
  bridge: number;
  /** 1 = short nose whose tip turns up. */
  pert: number;
  /** 1 = straight, strong and squared at the tip. */
  strong: number;
  /** 1 = long nose with a defined, slightly lowered tip. */
  long: number;
  /** 1 = soft round tip that sits low. */
  button: number;
}

/** Reads the qualities of one girl's nose off her geometry. */
export function noseForm(geo: Geometry): NoseForm {
  const { wingHalf, tipY, bridgeBottom } = geo.nose;
  const length = tipY - bridgeBottom - 37;
  const broad = clamp01((wingHalf / 34 - 0.94) / 0.26);
  const bridge = clamp01((geo.eyes.right.lid - 0.3) / 0.55);
  const slim = 1 - broad;
  return {
    broad,
    bridge: bridge * (1 - 0.35 * broad),
    pert: clamp01(-length / 8) * bridge * slim,
    strong: faceForm(geo).square * bridge * slim,
    long: clamp01(length / 7) * bridge,
    button: (1 - bridge) * slim,
  };
}

function build(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, wingHalf: wh, bridgeTop, nostrilGap } = geo.nose;
  const { broad, bridge, pert, strong, long, button } = noseForm(geo);
  const id = (name: string): string => sid(ctx, 'nose', name);
  const both = (fn: (d: Side) => string): string => fn(-1) + fn(1);
  const crease = mix(skin.shade, skin.deep, 0.85);
  const pit = darken(mix(skin.deep, skin.lipDeep, 0.35), 0.26);

  // Tip ball: high on an upturned nose, low and round on a soft one, squarer on a strong one.
  const ballX = wh * (0.56 + 0.12 * broad + 0.2 * button - 0.06 * pert - 0.04 * strong);
  const ballY = 15 + 5 * broad + 6 * button + 1.5 * long;
  const tipY = geo.nose.tipY - 11 - 5 * pert + 5 * button + 2 * long;
  const ny = geo.nose.nostrilY - 5 * pert + 2 * button;
  const gap = nostrilGap * (1 - 0.06 * strong);
  const ridgeW = 6.5 + 5 * broad + 2.5 * strong + 5 * button - 1.5 * pert;

  const defs =
    feather(id('shade'), mix(skin.shade, skin.deep, 0.12)) +
    feather(id('warm'), mix(skin.shade, skin.deep, 0.62)) +
    feather(id('light'), mix(skin.light, skin.highlight, 0.2)) +
    feather(id('glint'), skin.highlight) +
    linear(id('plane'), [
      { o: 0, c: skin.shade, a: 0 },
      { o: 0.3, c: mix(skin.shade, skin.deep, 0.1), a: 0.7 },
      { o: 0.72, c: mix(skin.shade, skin.deep, 0.2), a: 0.6 },
      { o: 1, c: mix(skin.shade, skin.deep, 0.3), a: 0 },
    ]) +
    linear(id('line'), [
      { o: 0, c: skin.highlight, a: 0 },
      { o: 0.22, c: skin.highlight, a: 0.75 },
      { o: 0.7, c: skin.highlight, a: 0.9 },
      { o: 1, c: skin.highlight, a: 0 },
    ]) +
    linear(id('wing'), [
      { o: 0, c: crease, a: 0 },
      { o: 0.45, c: crease, a: 0.9 },
      { o: 0.8, c: crease, a: 0.75 },
      { o: 1, c: crease, a: 0 },
    ]) +
    linear(id('nostril'), [
      { o: 0, c: pit },
      { o: 0.5, c: pit, a: 0.92 },
      { o: 1, c: skin.deep, a: 0.3 },
    ]);

  // Bridge walls: a shadow that starts at the inner brow and slides down the side of the nose. A
  // low bridge has almost none, so nothing draws a line where there is no edge.
  const top = bridgeTop - 20;
  const wall = (d: Side): string => {
    const near = d < 0 ? 0.5 : 1;
    const x = (v: number): number => n(cx + d * v);
    const foot = tipY - 6 + 4 * long;
    const midY = (top + foot) / 2;
    const at = ridgeW + 3;
    const k = (0.12 + 0.24 * bridge + 0.16 * strong + 0.12 * long) * near;
    // Slim airbrushed shadows carry the wall; only a strong or long nose adds a faint plane with an edge.
    const slab = (reach: number, a: number): string =>
      `<path d="M${x(at + 12)} ${n(top)}C${x(at - 1)} ${n(top + 40)} ${x(at)} ${n(foot - 40)} ${x(ballX * 0.8)} ${n(foot)}` +
      `C${x(at + reach * 0.8)} ${n(foot - 26)} ${x(at + reach * 0.8)} ${n(top + 52)} ${x(at + 14 + reach)} ${n(top)}Z" fill="${url(id('plane'))}" fill-opacity="${n(a)}"/>`;
    return (
      puff(id('shade'), cx + d * (at + 13 + 2 * broad), bridgeTop + 22, 15 + 3 * broad, 62 + 10 * long, k * 1.05, d * 6) +
      puff(id('shade'), cx + d * (at + 9), midY, 13, (foot - top) * 0.52, k * 0.9, d * 3) +
      puff(id('shade'), cx + d * (at + 5), midY + 10, 7.5, (foot - top) * 0.44, k * 0.7, d * 2) +
      slab(8, k * (0.22 * strong + 0.12 * long)) +
      puff(id('shade'), cx + d * (ballX + 4), tipY - 5, 10 + 3 * broad, 20 + 2 * long, (0.34 + 0.12 * broad) * near + 0.08, d * -12)
    );
  };

  // Ridge light. Only a defined bridge earns a line; a straight strong one is wide and crisp, a long
  // one runs slim right down to the tip.
  const lineTop = bridgeTop - 14 - 8 * long;
  const lineEnd = tipY - 6 - 16 * pert + 8 * long + 4 * strong;
  const lw = 2.4 + 2.6 * strong + 0.7 * long + 1.6 * broad;
  const lineShape = (w: number): string =>
    `M${n(cx - 2 - w * 0.5)} ${n(lineTop)}C${n(cx - 2 - w * 1.1)} ${n(lineTop + 40)} ${n(cx - 2 - w)} ${n(lineEnd - 24)} ${n(cx - 2)} ${n(lineEnd)}C${n(cx - 2 + w)} ${n(lineEnd - 24)} ${n(cx - 2 + w * 1.1)} ${n(lineTop + 40)} ${n(cx - 2 + w * 0.5)} ${n(lineTop)}Z`;
  const lineA = clamp01(0.12 * bridge + 0.42 * strong + 0.4 * long) * (1 - pert);
  const midY = (bridgeTop + tipY) / 2;
  const ridge =
    puff(id('light'), cx - 1, midY + 14 * button, ridgeW + 7, 58 - 16 * button - 10 * pert, 0.5 + 0.2 * bridge) +
    [2.1, 1.4, 0.8].map((w) => `<path d="${lineShape(lw * w)}" fill="${url(id('line'))}" fill-opacity="${n(lineA * 0.55)}"/>`).join('');

  // Under the tip: the nose casts a soft shadow, and the ball turns under into it.
  const under =
    puff(id('warm'), cx + 3, ny + 7 + 2 * long, wh * (0.78 + 0.2 * broad), 11 + 3 * broad + 2 * long, 0.56 + 0.1 * long) +
    puff(id('warm'), cx + 2, tipY + ballY * 0.8, ballX * 1.02, 8 + 2 * broad, 0.34 + 0.3 * button + 0.12 * broad);
  // The curve below the tip: a wide smile under a soft round tip, a small tight one under a pert one.
  const uw = gap * (0.6 + 0.34 * button + 0.1 * broad);
  const ub = 7 + 6 * button + 3.5 * long + 1.5 * strong - 2 * pert;
  const uy = ny + 1 - 1.5 * button;
  const underLine = `<path d="M${n(cx - uw)} ${n(uy)}C${n(cx - uw * 0.6)} ${n(uy + ub)} ${n(cx + uw * 0.6)} ${n(uy + ub)} ${n(cx + uw)} ${n(uy)}C${n(cx + uw * 0.6)} ${n(uy + ub * 0.6)} ${n(cx - uw * 0.6)} ${n(uy + ub * 0.6)} ${n(cx - uw)} ${n(uy)}Z" fill="${crease}" fill-opacity="${n(0.5 + 0.12 * long + 0.1 * button)}"/>`;
  const ball = puff(id('light'), cx - 1, tipY, ballX * 1.22, ballY * 1.25, 0.74 + 0.16 * button);

  // Wings: a tapered crease hugging a lit lobe. Full wings are round and softly shaded, fine ones tuck in.
  const wing = (d: Side): string => {
    const x = (k: number): number => n(cx + d * wh * k);
    const far = d > 0 ? 1 : 0.8;
    const out = 1.08 + 0.14 * broad;
    const wt = ny - 15 - 9 * broad + 3 * pert;
    const w = 0.06 + 0.05 * broad;
    return (
      puff(id('warm'), cx + d * wh * (1.02 + 0.1 * broad), ny - 3, 9 + 7 * broad, 14 + 6 * broad, (0.3 + 0.12 * broad) * far, d * -10) +
      puff(id('light'), cx + d * wh * (0.8 + 0.02 * broad), ny - 7 - 2 * broad, wh * (0.2 + 0.09 * broad) + 1, 9 + 4 * broad, 0.44 + 0.24 * broad) +
      `<path d="M${x(0.84)} ${n(wt)}C${x(out)} ${n(wt + 2)} ${x(out + 0.05)} ${n(ny + 3)} ${x(0.76)} ${n(ny + 6)}C${x(out - w)} ${n(ny + 1)} ${x(out - w * 1.6)} ${n(wt + 6)} ${x(0.84)} ${n(wt)}Z" fill="${url(id('wing'))}" fill-opacity="${n((0.36 + 0.3 * broad + 0.16 * bridge - 0.1 * pert) * far)}"/>`
    );
  };

  // Nostrils: soft arches, dark at the rim. An upturned tip shows more of them, a long one hides them.
  const nostril = (d: Side): string => {
    const l = wh * 0.2 + 3.4 * broad - 0.8 * strong - 0.6 * long;
    const h = 3 + 1.8 * broad + 1.5 * pert - 0.7 * long - 0.4 * button;
    const p = (u: number, v: number): string => `${n(cx + d * (gap + 0.5 + u * l))} ${n(ny + 0.5 + v * h + u * (2.4 - 1.6 * broad + 1.4 * long - 1.4 * pert))}`;
    return `<path d="M${p(-1, 0.6)}C${p(-0.85, -0.9)} ${p(0.2, -1.5)} ${p(0.92, -0.3)}C${p(1.12, 0.35)} ${p(0.6, 0.7)} ${p(0.05, 0.62)}C${p(-0.4, 0.55)} ${p(-0.75, 0.95)} ${p(-1, 0.6)}Z" fill="${url(id('nostril'))}"/>`;
  };

  // Tip glint: small and high on a pert nose, wide and soft on a round or broad one, a slim drop on a long one.
  const gx = 6 + 6 * broad + 6 * button - 1.2 * long + 1.5 * strong;
  const gy = 5.5 + 1.5 * broad + 1.5 * button + 3.5 * long - 0.8 * pert;
  const glint =
    puff(id('glint'), cx - 2 - ballX * 0.12, tipY - 3 - 3 * pert, gx * 1.5, gy * 1.5, 0.42 + 0.12 * broad) +
    puff(id('glint'), cx - 2 - ballX * 0.16, tipY - 4 - 3 * pert, gx, gy, 0.86 - 0.34 * button - 0.28 * broad, -12 * (1 - long));

  return `<defs>${defs}</defs>${both(wall)}${ridge}${under}${ball}${both(wing)}${underLine}${both(nostril)}${glint}`;
}

export const noseLayers: LayerDef[] = [
  {
    id: 'nose',
    detail: 2.2,
    z: 22,
    bounds: ({ geo }) => {
      const half = Math.ceil(geo.nose.wingHalf) + 26;
      return { x: geo.cx - half, y: geo.nose.bridgeTop - 34, w: half * 2, h: Math.ceil(geo.nose.nostrilY - geo.nose.bridgeTop + 70) };
    },
    build,
  },
];
