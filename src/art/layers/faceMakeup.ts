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
  const hollowY = geo.cheeks.right.y + 16;
  const jawY = geo.mouth.cy + 18;
  const templeY = geo.brows.right.peak.y + 4;
  const id = sid(ctx, 'contour', 'tone');
  const fair = fairness(ctx);
  const k = 0.72 - fair * 0.04;
  const marks =
    both((d) => puff(id, cx + d * (hw(hollowY) - 22), hollowY, 122, 38, k * 0.78, d * -47)) +
    both((d) => puff(id, cx + d * (hw(jawY) + 6), jawY, 88, 30, k * 0.7, d * -50)) +
    both((d) => puff(id, cx + d * (hw(templeY) + 4), templeY, 50, 100, k * 0.75, d * 3)) +
    both((d) => puff(id, cx + d * nose.wingHalf * 0.66, nose.tipY - 26, 10, 30, k * 0.42, d * -8));
  return onFace(ctx, 'contour', feather(id, mix(skin.shade, skin.deep, 0.5)), marks);
}

/** Blush: brightest on the apples, swept up toward the temples. */
function blush(ctx: ArtContext): string {
  const { geo, makeup } = ctx;
  const { cx, cheeks } = geo;
  const id = sid(ctx, 'blush', 'tone');
  const k = 0.45 - fairness(ctx) * 0.1;
  const x = cheeks.right.x - cx;
  const marks =
    both((d) => puff(id, cx + d * (x + 44), cheeks.right.y - 26, cheeks.rx * 1.45, cheeks.ry * 1.15, k * 0.62, d * -38)) +
    both((d) => puff(id, cx + d * (x - 2), cheeks.right.y - 5, cheeks.rx * 1.35, cheeks.ry * 1.4, k, d * -20));
  return onFace(ctx, 'blush', feather(id, makeup.blush), marks);
}

/** Highlighter: cheekbone tops, brow bone, nose bridge, cupid's bow and chin. */
function highlight(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, brows, faceHalfWidthAt: hw } = geo;
  const boneY = geo.cheeks.right.y - 42;
  const eyeY = geo.eyes.right.cy;
  const id = sid(ctx, 'highlight', 'glow');
  const core = sid(ctx, 'highlight', 'core');
  const fair = fairness(ctx);
  const lipTop = mouth.cy - mouth.upperH;
  const lipBottom = mouth.cy + mouth.lowerH;
  const marks =
    both((d) => puff(id, cx + d * (hw(boneY) - 58), boneY, 92, 40, 0.52, d * -30)) +
    both((d) => puff(id, cx + d * (hw(eyeY + 10) - 26), eyeY + 14, 24, 58, 0.34, d * 14)) +
    both((d) => puff(core, cx + d * (hw(boneY) - 50), boneY - 8, 58, 19, 0.38, d * -36)) +
    both((d) => puff(id, cx + d * (Math.abs(brows.right.tail.x - cx) - 34), brows.right.tail.y + 13, 46, 18, 0.42, d * 16)) +
    puff(id, cx - 3, (nose.bridgeTop + nose.bridgeBottom) / 2 + 6, 10, 58, 0.55) +
    puff(core, cx - 5, nose.tipY - 15, 12, 9, 0.7, -12) +
    puff(id, cx, lipTop + 1, 26, 11, 0.85) +
    puff(id, cx - 4, lipBottom + 27, 48, 21, 0.24 + fair * 0.08);
  return onFace(ctx, 'highlight', feather(id, skin.highlight) + feather(core, lighten(skin.highlight, 0.15 + fair * 0.6)), marks);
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
