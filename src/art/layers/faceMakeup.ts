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
import type { ArtContext, LayerDef, Point, Rect } from '../types';
import { noseForm } from './nose';
import { faceForm, faceOutline, feather, puff } from './skin';

type Side = 1 | -1;
/** The lilac light of the room, picked up by cool pinks and pearls. */
const ROOM_LIGHT = '#CFC4EC';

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

/** Points along a quadratic curve with the direction at each, in offsets from the centre line. */
const along = (p0: Point, p1: Point, p2: Point, count: number): { t: number; x: number; y: number; deg: number }[] =>
  Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const u = 1 - t;
    const dx = 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
    const dy = 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
    return {
      t,
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
      deg: (Math.atan2(dy, dx) * 180) / Math.PI,
    };
  });

/** A soft glow that follows a curve and fades out at both ends. */
const arcGlow = (id: string, cx: number, d: Side, pts: readonly [Point, Point, Point], rx: number, ry: number, a: number): string =>
  along(...pts, 9)
    .slice(1, -1)
    .map(({ t, x, y, deg }) => {
      const bell = Math.sin(Math.PI * t) ** 1.5;
      return puff(id, cx + d * x, y, rx, ry * (0.6 + 0.4 * bell), a * bell, d * deg);
    })
    .join('');

/** Sculpting: a whisper under the cheekbones, then along her own jaw, temples and the lifted cheeks. */
function contour(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, faceHalfWidthAt: hw } = geo;
  const { jaw, chinY, full, square, round } = faceForm(geo);
  const cheek = apple(ctx);
  const templeY = geo.brows.right.peak.y + 4;
  const id = sid(ctx, 'contour', 'tone');
  const k = 0.5 + fairness(ctx) * 0.08;
  const hollowY = geo.cheeks.right.y + 34;
  // Lean of the outline at `y`, so each dab lies along the edge it shades.
  const lean = (y: number): number => (Math.atan2(hw(y + 14) - hw(y - 14), 28) * 180) / Math.PI;
  const edge = (y: number, rx: number, ry: number, a: number): string =>
    both((d) => puff(id, cx + d * (hw(y) + 8), y, rx, ry, a, d * -lean(y)));
  const under = along({ x: cheek.dx - cheek.rx * 0.62, y: cheek.y + cheek.ry * 0.62 }, { x: cheek.dx + 4, y: cheek.y + cheek.ry * 1.22 }, { x: cheek.dx + cheek.rx * 0.95, y: cheek.y + cheek.ry * 0.3 }, 7);
  const marks =
    both((d) => puff(id, cx + d * (hw(hollowY) + 4), hollowY, 96, 30, k * (0.36 + 0.36 * square + 0.14 * (1 - full)), d * -50)) +
    edge(jaw.y - 26, 26, 62, k * (0.52 + 0.12 * round)) +
    edge(jaw.y + 22, 24, 56, k * (0.6 + 0.2 * full)) +
    edge(chinY - 26, 18, 46, k * 0.44) +
    both((d) => puff(id, cx + d * (hw(templeY) + 16), templeY, 58, 116, k * 0.8, d * 3)) +
    // The underside of the lifted cheek.
    both((d) => under.slice(1, -1).map(({ t, x, y, deg }) => puff(id, cx + d * x, y + 4, 34, 19, 0.1 * Math.sin(Math.PI * t), d * deg)).join(''));
  return onFace(ctx, 'contour', feather(id, mix(skin.shade, skin.deep, 0.5)), marks);
}

/** Blush: one round apple, melting up and out toward the temple. Sheer on fair skin, deeper and lower on deep skin. */
function blush(ctx: ArtContext): string {
  const { geo, makeup, skin } = ctx;
  const { cx } = geo;
  const id = sid(ctx, 'blush', 'tone');
  const fair = fairness(ctx);
  const deep = 1 - fair;
  const deepest = Math.max(0, (deep - 0.72) / 0.28);
  // Medium-deep skin leans to a warm rose, the deepest to a berry-brick taken from her own lip shadow.
  const rose = mix(makeup.blush, ROOM_LIGHT, 0.2 * deep * (1 - deepest));
  const pigment = mix(rose, skin.lipDeep, 0.3 * deepest);
  const k = 0.3 + 0.07 * deep - 0.05 * deepest;
  const { dx, y, rx, ry } = apple(ctx);
  const marks = both(
    (d) =>
      puff(id, cx + d * (dx + rx * 0.98), y - ry * 0.78, rx * 1.1, ry * 0.8, k * 0.7, d * -40) +
      puff(id, cx + d * (dx + rx * 0.4), y - ry * 0.3, rx * 1.44, ry * 1.1, k * 0.7, d * -28) +
      puff(id, cx + d * dx, y + 2, rx * 1.24, ry * 1.18, k * 0.86, d * -14),
  );
  return onFace(ctx, 'blush', feather(id, pigment), marks);
}

/** Highlighter: a curved glow on the cheekbone, then brow bone, bridge, cupid's bow and chin. Cool pearl on fair skin, gold to copper on deep skin. */
function highlight(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, brows, faceHalfWidthAt: hw } = geo;
  const eyeY = geo.eyes.right.cy;
  const id = sid(ctx, 'highlight', 'glow');
  const core = sid(ctx, 'highlight', 'core');
  const fair = fairness(ctx);
  const deep = 1 - fair;
  const mid = Math.max(0, Math.min(1, (deep - 0.3) / 0.35));
  const pearl = Math.max(0, (fair - 0.78) / 0.22);
  // Brighter by stepping away from the shadow tone, richer by stepping away from white and red: gold, not chalk.
  const bright = mix(skin.highlight, skin.deep, -0.4 * deep * deep);
  const metal = mix(mix(bright, '#ffffff', -0.12 * deep), skin.blush, -0.1 * deep);
  const halo = mix(lighten(metal, 0.5 * pearl), ROOM_LIGHT, 0.1 * pearl);
  const spark = mix(lighten(metal, 0.12 + fair * 0.6 + pearl * 0.28), ROOM_LIGHT, 0.08 * pearl);
  const cheek = apple(ctx);
  // From above the apple, dipping under the eye, then up along the bone toward the temple.
  const bone: [Point, Point, Point] = [
    { x: cheek.dx - 4, y: cheek.y - cheek.ry * 0.44 },
    { x: cheek.dx + 50, y: cheek.y - cheek.ry * 0.42 },
    { x: hw(eyeY + 24) - 18, y: eyeY + 8 },
  ];
  const lipTop = mouth.cy - mouth.upperH;
  const { bridge, pert, long } = noseForm(geo);
  const soft = 1 - mid / 3;
  const marks =
    both((d) => arcGlow(id, cx, d, bone, 36 + 4 * mid, 25 + 4 * mid, (0.21 + 0.04 * mid) * soft)) +
    both((d) => arcGlow(core, cx, d, bone, 27 + 4 * mid, 14 + 2 * mid, (0.13 + 0.07 * mid) * soft)) +
    // The top of the lifted apple.
    both((d) => puff(id, cx + d * (cheek.dx - 12), cheek.y - cheek.ry * 0.16, cheek.rx * 0.46, cheek.ry * 0.34, (0.22 + 0.1 * pearl) * soft, d * -10)) +
    both((d) => puff(id, cx + d * (Math.abs(brows.right.tail.x - cx) - 34), brows.right.tail.y + 13, 46, 17, 0.22 + fair * 0.14, d * 16)) +
    puff(id, cx - 3, (nose.bridgeTop + nose.tipY) / 2 - 8, 8 + nose.wingHalf * 0.1, 50 + 8 * long, 0.2 * bridge * (1 - 0.8 * pert)) +
    puff(id, cx, lipTop - 1, 20, 7, 0.36 + fair * 0.2) +
    puff(id, cx - 4, mouth.cy + mouth.lowerH + 28, 34, 16, 0.14 + fair * 0.08);
  return onFace(ctx, 'highlight', feather(id, halo) + feather(core, spark), marks);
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
