/**
 * Face makeup for the finished look: contour, blush and highlighter. Each is one bold idea a thumb
 * can see on a phone (a cool shadow under the bone, a rosy lift, a pearly sheen), melted at every
 * edge so the three still blend into one face. Strength adapts to how light the skin is: pigment
 * needs more body on deep skin, and glow needs more on very fair skin.
 *
 * @author Krish Kowli
 */
import { lighten, luminance, mix } from '../color';
import { polyBounds } from '../shapes';
import { n, sid, url } from '../svg';
import type { ArtContext, LayerDef, Point, Rect } from '../types';
import { ribbon, sampleLine } from './eyes';
import { noseForm } from './nose';
import { faceForm, faceOutline, feather, melted, puff } from './skin';

type Side = 1 | -1;

const both = (fn: (d: Side) => string): string => fn(-1) + fn(1);

/** 0 on the deepest skin, 1 on the fairest. */
const fairness = (ctx: ArtContext): number => Math.max(0, Math.min(1, (luminance(ctx.skin.base) - 0.12) / 0.62));

/** Wrap marks in this layer's own face clip. */
const onFace = (ctx: ArtContext, layer: string, defs: string, marks: string): string => {
  const clip = sid(ctx, layer, 'clip');
  return `<defs>${defs}<clipPath id="${clip}"><path d="${faceOutline(ctx.geo)}"/></clipPath></defs><g clip-path="${url(clip)}">${marks}</g>`;
};

/**
 * The apple of the cheek as a broad smile lifts it: centre and radii. Blush, glow and the soft shadow
 * under it all hang off this one shape, so the cheek reads as a single pushed-up volume.
 */
interface Apple {
  dx: number;
  y: number;
  rx: number;
  ry: number;
}

function apple({ geo }: ArtContext): Apple {
  const { round } = faceForm(geo);
  const lift = 8 + geo.smile.lift * 0.45;
  return { dx: geo.cheeks.right.x - geo.cx + 2, y: geo.cheeks.right.y - lift, rx: geo.cheeks.rx * (0.98 + 0.1 * round), ry: geo.cheeks.ry * 1.26 };
}

/** A crescent of light along a quadratic curve given in offsets from the centre line: fattest in the middle, melted at every edge. */
function crescent(id: string, cx: number, d: Side, [p0, p1, p2]: readonly [Point, Point, Point], fat: number, tone: string, a: number): string {
  const curve = Array.from({ length: 17 }, (_, i): Point => {
    const t = i / 16;
    const u = 1 - t;
    return { x: cx + d * (u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x), y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y };
  });
  const bell = (t: number): number => fat * Math.sin(Math.PI * t) ** 0.7;
  return melted(id, ribbon(sampleLine(curve, 12, d > 0 ? 'right' : 'left'), bell, bell), tone, curve[9] as Point, a, 18, 0.16, 0.16);
}

function contour(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, cheeks, faceHalfWidthAt: hw } = geo;
  const { jaw, chinY, full, square } = faceForm(geo);
  const fair = fairness(ctx);
  const id = (name: string): string => sid(ctx, 'contour', name);
  const y = cheeks.right.y;
  // Cocoa with the red taken out: a shadow, never a tan.
  const cool = mix(mix(skin.shade, skin.deep, 0.85 - 0.25 * fair), mix('#5F4440', '#A06A62', fair), 0.14);

  // The hollow: a blade with a firm top edge right under the bone and a long soft fade below it.
  const hollow = (d: Side, drop: number, fat: number): string => {
    const p = (k: number, dy: number): string => `${n(cx + d * hw(y + dy) * k)} ${n(y + dy)}`;
    return `M${p(1.1, -34 + drop)}C${p(0.96, 0 + drop)} ${p(0.78, 18 + drop)} ${p(0.52, 44 + drop)}C${p(0.48, 50 + drop)} ${p(0.52, 58 + drop)} ${p(0.6, 60 + drop)}C${p(0.78, 62 + fat)} ${p(0.96, 48 + fat)} ${p(1.12, 26 + fat)}Z`;
  };
  const at = (d: Side): Point => ({ x: cx + d * hw(y + 20) * 0.98, y: y + 22 });
  const lean = (v: number): number => (Math.atan2(hw(v + 14) - hw(v - 14), 28) * 180) / Math.PI;
  const edge = (v: number, rx: number, ry: number, a: number): string => both((d) => puff(id('tone'), cx + d * (hw(v) + 6), v, rx, ry, a, d * -lean(v)));
  // Fair skin shows shadow sooner, and on the deepest a heavy one would read as a beard.
  const k = 0.66 - 0.2 * fair - 0.7 * Math.max(0, 0.18 - fair);
  const marks =
    both((d) => melted(id(d < 0 ? 'soft-l' : 'soft-r'), hollow(d, -10, 40), cool, at(d), k * 0.6, 16, 0.3, 0.2)) +
    both((d) => melted(id(d < 0 ? 'core-l' : 'core-r'), hollow(d, 0, 12), cool, at(d), k * (0.6 + 0.12 * square), 16, 0.24, 0.2)) +
    edge(jaw.y + 2, 38, 74, k * (0.95 + 0.1 * full)) +
    edge(chinY - 44, 28, 60, k * 0.8) +
    both((d) => puff(id('tone'), cx + d * (hw(388) + 4), 386, 70, 98, k * 1.05, d * 10)) +
    both((d) => puff(id('tone'), cx + d * (nose.wingHalf * 0.62 + 5), (nose.bridgeTop + nose.tipY) / 2 - 4, 8, 72, k * 0.42, d * -2));
  return onFace(ctx, 'contour', feather(id('tone'), cool), marks);
}

/** Blush: a rosy apple high on the cheek, swept up and out to the temple. Higher and pinker than the sore patches it replaces. */
function blush(ctx: ArtContext): string {
  const { geo, makeup, skin } = ctx;
  const { cx } = geo;
  const id = sid(ctx, 'blush', 'tone');
  const fair = fairness(ctx);
  const deep = 1 - fair;
  const deepest = Math.max(0, (deep - 0.72) / 0.28);
  // Medium-deep skin leans to a warm rose, the deepest to a berry taken from her own lip shadow.
  const pigment = mix(mix(makeup.blush, '#FF7F9E', 0.3 * deep), skin.lipDeep, 0.2 * deepest);
  const k = 0.34 + 0.14 * deep;
  const { dx, y, rx, ry } = apple(ctx);
  const marks = both(
    (d) =>
      puff(id, cx + d * (dx + rx * 1.02), y - ry * 0.96, rx * 1.05, ry * 0.66, k * 0.55, d * -42) +
      puff(id, cx + d * (dx + rx * 0.5), y - ry * 0.46, rx * 1.3, ry * 0.92, k * 0.75, d * -32) +
      puff(id, cx + d * (dx + 2), y - ry * 0.12, rx * 1.12, ry * 0.94, k, d * -20),
  );
  return onFace(ctx, 'blush', feather(id, pigment), marks);
}

/** Highlighter: a pearly sheen poured along the cheekbone, down the bridge and onto the cupid's bow. All glow, no glitter. */
function highlight(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, brows, eyes, faceHalfWidthAt: hw } = geo;
  const id = (name: string): string => sid(ctx, 'highlight', name);
  const fair = fairness(ctx);
  const deep = 1 - fair;
  // Champagne on brown skin, copper gold on the deepest, cool pearl on the fairest: brighter than her own light, never chalk.
  const halo = mix(lighten(skin.highlight, 0.12 + 0.6 * fair), mix('#FFC98A', '#F6D8F0', fair), 0.34);
  const pearl = mix(lighten(skin.highlight, 0.46 + 0.5 * fair), '#FFEBCB', 0.3 * deep);
  const { bridge, pert } = noseForm(geo);

  // The bone: a crescent that starts under the outer eye and climbs to the temple, fattest at its middle.
  const eyeY = eyes.right.cy;
  const bone = (reach: number): [Point, Point, Point] => [
    { x: hw(eyeY + 62) * (0.42 - 0.14 * reach), y: eyeY + 72 + 4 * reach },
    { x: hw(eyeY + 62) * 0.8, y: eyeY + 72 },
    { x: hw(eyeY + 10) * (0.95 + 0.07 * reach), y: eyeY + 12 - 16 * reach },
  ];
  const lipTop = mouth.cy - mouth.upperH;
  const ridge = 0.5 + 0.5 * bridge * (1 - 0.5 * pert);
  const marks =
    both((d) => crescent(id(d < 0 ? 'halo-l' : 'halo-r'), cx, d, bone(1), 46, halo, 0.5)) +
    both((d) => crescent(id(d < 0 ? 'pearl-l' : 'pearl-r'), cx, d, bone(0.35), 27, pearl, d < 0 ? 0.5 : 0.42)) +
    both((d) => puff(id('halo'), cx + d * (Math.abs(brows.right.tail.x - cx) - 30), brows.right.tail.y + 12, 50, 17, 0.24, d * 16)) +
    puff(id('halo'), cx - 2, (nose.bridgeTop + nose.tipY) / 2 - 10, 15, 82, 0.62 * ridge) +
    puff(id('pearl'), cx - 2, (nose.bridgeTop + nose.tipY) / 2 - 8, 6.5, 66, 0.72 * ridge) +
    puff(id('pearl'), cx - 3, nose.tipY - 14, 11, 8.5, 0.6) +
    puff(id('halo'), cx, lipTop - 4, 28, 11, 0.42) +
    puff(id('pearl'), cx, lipTop - 3, 18, 5.5, 0.44);
  return onFace(ctx, 'highlight', feather(id('halo'), halo) + feather(id('pearl'), pearl), marks);
}

/** The face's full width between two heights: each layer only covers the band it paints. */
const band = (ctx: ArtContext, top: number, bottom: number): Rect => {
  const face = polyBounds(ctx.geo.face.poly);
  const y = Math.floor(top);
  return { x: Math.floor(face.x) - 4, y, w: Math.ceil(face.w) + 8, h: Math.ceil(Math.min(bottom, face.y + face.h + 4)) - y };
};

export const faceMakeupLayers: LayerDef[] = [
  { id: 'contour', z: 30, bounds: (ctx) => band(ctx, ctx.geo.hairlineY - 12, Infinity), build: contour },
  { id: 'blush', z: 32, bounds: (ctx) => band(ctx, ctx.geo.cheeks.left.y - 116, ctx.geo.cheeks.left.y + 64), build: blush, uses: (c) => c.makeup.blush },
  { id: 'highlight', z: 34, bounds: (ctx) => band(ctx, ctx.geo.brows.left.peak.y, Infinity), build: highlight },
];
