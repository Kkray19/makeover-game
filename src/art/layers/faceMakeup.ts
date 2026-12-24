/**
 * Face makeup for the finished look: contour, blush and highlighter. Every mark is a feathered
 * gradient clipped to the face, so nothing has an edge. Strength adapts to how light the skin is:
 * pigment needs more body on deep skin, and glow needs more on very fair skin.
 *
 * @author Krish Kowli
 */
import { lighten, luminance, mix } from '../color';
import { polyBounds } from '../shapes';
import { sid, url } from '../svg';
import type { ArtContext, LayerDef, Rect } from '../types';
import { faceOutline, feather, puff } from './skin';

type Side = 1 | -1;
const both = (fn: (d: Side) => string): string => fn(-1) + fn(1);

/** 0 on the deepest skin, 1 on the fairest. */
const fairness = (ctx: ArtContext): number => Math.max(0, Math.min(1, (luminance(ctx.skin.base) - 0.12) / 0.62));

/** Wrap marks in this layer's own face clip. */
const onFace = (ctx: ArtContext, layer: string, defs: string, marks: string): string => {
  const clip = sid(ctx, layer, 'clip');
  return `<defs>${defs}<clipPath id="${clip}"><path d="${faceOutline(ctx.geo)}"/></clipPath></defs><g clip-path="${url(clip)}">${marks}</g>`;
};

/** Sculpting: under the cheekbones, along the jaw, temples, sides of the nose. */
function contour(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, faceHalfWidthAt: hw } = geo;
  const hollowY = geo.cheeks.right.y + 14;
  const jawY = geo.mouth.cy + 18;
  const templeY = geo.brows.right.peak.y + 4;
  const id = sid(ctx, 'contour', 'tone');
  const k = 0.5 + fairness(ctx) * 0.1;
  // Every dab is centred on or past the face outline, so it is strongest where hair or air begins
  // and has melted away before it reaches open cheek.
  const marks =
    both((d) => puff(id, cx + d * (hw(hollowY) + 2), hollowY, 118, 40, k * 0.85, d * -48)) +
    both((d) => puff(id, cx + d * (hw(jawY) + 16), jawY, 104, 36, k * 0.8, d * -50)) +
    both((d) => puff(id, cx + d * (hw(templeY) + 16), templeY, 62, 120, k * 0.85, d * 3)) +
    both((d) => puff(id, cx + d * nose.wingHalf * 0.72, nose.tipY - 24, 9, 24, k * (d > 0 ? 0.36 : 0.26), d * -8));
  return onFace(ctx, 'contour', feather(id, mix(skin.shade, skin.deep, 0.5)), marks);
}

/** Blush: small apples, swept up toward the temples. Sheer on fair skin, brighter on deep skin. */
function blush(ctx: ArtContext): string {
  const { geo, makeup, skin } = ctx;
  const { cx, cheeks } = geo;
  const id = sid(ctx, 'blush', 'tone');
  const deep = 1 - fairness(ctx);
  // Pushing the pigment away from the skin colour keeps it a clear coral or berry, never brick.
  const pigment = mix(makeup.blush, skin.base, -0.2 * deep);
  const k = 0.24 + deep * 0.07;
  const x = cheeks.right.x - cx;
  const marks =
    both((d) => puff(id, cx + d * (x + 46), cheeks.right.y - 42, cheeks.rx * 1.35, cheeks.ry * 0.8, k * 0.7, d * -42)) +
    both((d) => puff(id, cx + d * (x + 4), cheeks.right.y - 12, cheeks.rx * 1.12, cheeks.ry * (1.08 + 0.22 * deep), k, d * -28));
  return onFace(ctx, 'blush', feather(id, pigment), marks);
}

/** Highlighter: cheekbone tops, brow bone, nose bridge, cupid's bow and chin. Pearl on fair skin, gold to copper on deep skin. */
function highlight(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, brows, faceHalfWidthAt: hw } = geo;
  const boneY = geo.cheeks.right.y - 46;
  const eyeY = geo.eyes.right.cy;
  const id = sid(ctx, 'highlight', 'glow');
  const core = sid(ctx, 'highlight', 'core');
  const fair = fairness(ctx);
  const deep = 1 - fair;
  // Brighter by stepping away from the shadow tone, richer by stepping away from white and red: gold, not chalk.
  const bright = mix(skin.highlight, skin.deep, -0.45 * deep * deep);
  const metal = mix(mix(bright, '#ffffff', -0.15 * deep), skin.blush, -0.15 * deep);
  const spark = lighten(metal, 0.22 + fair * 0.5);
  const lipTop = mouth.cy - mouth.upperH;
  const lipBottom = mouth.cy + mouth.lowerH;
  const marks =
    both((d) => puff(id, cx + d * (hw(boneY) - 58), boneY, 88, 34, 0.34 + fair * 0.12, d * -31)) +
    both((d) => puff(id, cx + d * (hw(eyeY + 10) - 26), eyeY + 14, 24, 54, 0.26, d * 14)) +
    both((d) => puff(core, cx + d * (hw(boneY) - 56), boneY - 4, 48, 14, 0.4, d * -35)) +
    both((d) => puff(id, cx + d * (Math.abs(brows.right.tail.x - cx) - 34), brows.right.tail.y + 13, 46, 18, 0.2 + fair * 0.12, d * 16)) +
    puff(id, cx - 3, (nose.bridgeTop + nose.bridgeBottom) / 2 + 12, 7 + nose.wingHalf * 0.16, 46, 0.3) +
    puff(core, cx - 5, nose.tipY - 15, 10, 7, 0.7, -12) +
    puff(id, cx, lipTop - 1, 22, 8, 0.4 + fair * 0.2) +
    puff(id, cx - 4, lipBottom + 27, 46, 19, 0.2 + fair * 0.08);
  return onFace(ctx, 'highlight', feather(id, metal) + feather(core, spark), marks);
}

/** The face's full width between two heights: each layer only covers the band it paints. */
const band = (ctx: ArtContext, top: number, bottom: number): Rect => {
  const face = polyBounds(ctx.geo.face.poly);
  const y = Math.floor(top);
  return { x: Math.floor(face.x) - 4, y, w: Math.ceil(face.w) + 8, h: Math.ceil(Math.min(bottom, face.y + face.h + 4)) - y };
};

export const faceMakeupLayers: LayerDef[] = [
  { id: 'contour', z: 30, bounds: (ctx) => band(ctx, ctx.geo.hairlineY - 12, Infinity), build: contour },
  { id: 'blush', z: 32, bounds: (ctx) => band(ctx, ctx.geo.cheeks.left.y - 104, ctx.geo.cheeks.left.y + 72), build: blush },
  { id: 'highlight', z: 34, bounds: (ctx) => band(ctx, ctx.geo.brows.left.peak.y, Infinity), build: highlight },
];
