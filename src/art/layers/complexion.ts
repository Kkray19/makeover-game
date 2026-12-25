/**
 * The base of her makeup, one layer per step: primer sheen, green corrector dabs, foundation,
 * concealer, bronzer, setting powder, and the setting-spray glow at the very end.
 *
 * All of it lives inside her own face outline and melts away before the edge, so there is never a
 * mask line at the hairline or the jaw. Each step changes one thing you can see on a phone: shine,
 * colour, evenness, brightness, warmth, softness, sparkle.
 *
 * @author Krish Kowli
 */
import { targets } from '../../data/targets';
import { lighten, luminance, mix } from '../color';
import { pointInPoly, polyBounds } from '../shapes';
import { n, radial, sid, url } from '../svg';
import type { ArtContext, Eye, LayerDef, Point, Rect, SkinPalette } from '../types';
import { noseLayers } from './nose';
import { faceForm, faceOutline, falloff, feather, puff } from './skin';

type Side = 1 | -1;

/** The lilac light of the room, picked up by pearls and water. */
const ROOM_LIGHT = '#CFC4EC';
const WHITE = '#FFFFFF';

const both = (fn: (d: Side) => string): string => fn(-1) + fn(1);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** 0 on the deepest skin, 1 on the fairest. */
const fairness = (ctx: ArtContext): number => clamp01((luminance(ctx.skin.base) - 0.12) / 0.62);

/** Wrap marks in this layer's own face clip. */
function onFace(ctx: ArtContext, layer: string, defs: string, marks: string): string {
  const clip = sid(ctx, layer, 'clip');
  return `<defs>${defs}<clipPath id="${clip}"><path d="${faceOutline(ctx.geo)}"/></clipPath></defs><g clip-path="${url(clip)}">${marks}</g>`;
}

/** The face from the hairline (hidden under the hair) down to the chin. */
function faceBounds({ geo }: ArtContext): Rect {
  const b = polyBounds(geo.face.poly);
  const x = Math.floor(b.x) - 2;
  const y = Math.floor(b.y) - 2;
  return { x, y, w: Math.ceil(b.w) + 4, h: Math.ceil(b.h) + 4 };
}

/** The box around some points, grown by `pad`. */
const around = (pts: readonly Point[], pad: number): Rect => {
  const b = polyBounds(pts);
  return { x: Math.floor(b.x - pad), y: Math.floor(b.y - pad), w: Math.ceil(b.w + pad * 2) + 1, h: Math.ceil(b.h + pad * 2) + 1 };
};

/** A shape stacked in shrinking copies: solid in the middle, nothing at its edge. */
function melted(d: string, id: string, fill: string, at: Point, a: number, steps: number, kx: number, ky: number): string {
  const copies = falloff(a, steps)
    .map((o, i) => {
      const t = i / (steps - 1);
      const sx = 1 - (1 - kx) * t;
      const sy = 1 - (1 - ky) * t;
      return `<use href="#${id}" transform="translate(${n(at.x * (1 - sx))} ${n(at.y * (1 - sy))}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})" fill-opacity="${o.toFixed(3)}"/>`;
    })
    .join('');
  return `<defs><path id="${id}" d="${d}"/></defs><g fill="${fill}">${copies}</g>`;
}

/* Primer ------------------------------------------------------------------------------------- */

/** A glazed, pearly film: wide soft light, then the crisp wet catch on every high point. */
function primerSheen(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, eyes, faceHalfWidthAt: hw } = geo;
  const fair = fairness(ctx);
  const id = (name: string): string => sid(ctx, 'primerSheen', name);
  const glow = mix(lighten(skin.highlight, 0.25 + 0.5 * fair), '#FFE6EC', 0.35);
  const wet = lighten(skin.highlight, 0.55 + 0.45 * fair);
  // Cool lilac pearl on fair skin, rose gold on deep skin, where lilac would turn to ash.
  const pearl = mix(mix(skin.highlight, '#FF9E8E', 0.35), ROOM_LIGHT, 0.75 * fair);
  const k = 0.74 + 0.2 * fair;
  const eyeDx = eyes.right.cx - cx;
  const boneY = eyes.right.cy + 74;
  const lipTop = mouth.cy - mouth.upperH;
  const padY = mouth.cy + mouth.lowerH + 34;

  const defs = feather(id('glow'), glow) + feather(id('wet'), wet) + feather(id('pearl'), pearl);
  const marks =
    // Lilac pearl at the turning edges, warm pearl in the middle.
    both((d) => puff(id('pearl'), cx + d * hw(470) * 0.86, 470, 60, 140, 0.4 * k, d * 4)) +
    both((d) => puff(id('pearl'), cx + d * hw(640) * 0.74, 666, 50, 74, 0.22 * k, d * 34)) +
    puff(id('glow'), cx, 386, hw(386) * 0.82, 62, 0.8 * k) +
    both((d) => puff(id('glow'), cx + d * (eyeDx + 28), boneY - 4, 92, 42, 0.8 * k, d * -22)) +
    puff(id('glow'), cx, (nose.bridgeTop + nose.tipY) / 2, 26, 96, 0.6 * k) +
    puff(id('glow'), cx, padY, 60, 34, 0.75 * k) +
    // Crisp wet light.
    puff(id('wet'), cx - 26, 378, 104, 20, 0.85 * k, -3) +
    puff(id('wet'), cx + 74, 384, 34, 10, 0.6 * k, 7) +
    both((d) => puff(id('wet'), cx + d * (eyeDx + 40), boneY - 8, 50, 13, 0.95 * k, d * -26)) +
    puff(id('wet'), cx - 3, nose.tipY - 58, 6, 42, 0.85 * k) +
    puff(id('wet'), cx - 4, nose.tipY - 14, 12, 9, 0.95 * k) +
    puff(id('wet'), cx, lipTop - 4, 17, 5, 0.7 * k) +
    puff(id('wet'), cx - 7, padY - 3, 26, 9, 0.9 * k);
  return onFace(ctx, 'primerSheen', defs, marks);
}

/* Corrector ---------------------------------------------------------------------------------- */

/** One dot of cream in units of its spot's radius: [x, y, radius, turn in degrees]. */
type Dot = readonly [number, number, number, number];
const TRIO: readonly Dot[] = [[-0.46, 0.2, 0.42, -12], [0.14, -0.52, 0.36, 24], [0.5, 0.34, 0.34, -30]];
/** A low row, so the fringe never hides a dot. */
const ROW: readonly Dot[] = [[-0.76, 0.26, 0.33, -12], [0.02, 0.36, 0.4, 24], [0.78, 0.2, 0.31, -30]];
const PAIR: readonly Dot[] = [[-0.42, 0.06, 0.48, -12], [0.54, -0.1, 0.38, 24]];
const ONE: readonly Dot[] = [[0, 0, 0.6, -12]];

/** Cheeks, chin, nose, forehead: the order of `targets.redSpots`. */
const PATTERNS = [TRIO, TRIO, PAIR, ONE, ROW] as const;

/** Exactly the circles the player dabs, each with its own few dots. */
const redSpots = (ctx: ArtContext): { at: Point; r: number; dots: readonly Dot[]; side: Side }[] =>
  targets.redSpots(ctx).flatMap((s, i) => (s.type === 'circle' ? [{ at: { x: s.x, y: s.y }, r: s.r, dots: PATTERNS[i] ?? ONE, side: s.x < ctx.geo.cx - 1 ? (-1 as const) : (1 as const) }] : []));

/** Minty green cream, dotted on and not yet blended: soft round dabs with the little peak a wand leaves. */
function corrector(ctx: ArtContext): string {
  const { skin } = ctx;
  const id = (name: string): string => sid(ctx, 'corrector', name);
  // Drawn once at radius 10, a touch lopsided.
  const dab = 'M-10.4 0.6C-10.8 -5.6 -5.6 -9.8 0.4 -9.6C6.8 -9.4 10.6 -5 10.2 1C9.8 6.8 5.4 10 -0.6 9.8C-6.2 9.6 -10 6.4 -10.4 0.6Z';
  const defs =
    radial(id('cream'), [{ o: 0, c: '#CDF3D6' }, { o: 0.45, c: '#B2E7C1' }, { o: 0.8, c: '#98D9AD' }, { o: 1, c: '#74C294' }], 0.5, 0.5, 0.62, 0.36, 0.32) +
    feather(id('shade'), mix(skin.deep, '#2F5A44', 0.2)) +
    feather(id('film'), '#A3E0B6') +
    `<g id="${id('dab')}"><ellipse cx="1.2" cy="3.4" rx="14" ry="12.6" fill="${url(id('shade'))}" fill-opacity="0.9"/><path d="${dab}" fill="${url(id('cream'))}"/>` +
    `<path d="M-4.6 3.4C-1.6 6.4 4.4 5 5 0.4C5.4 -3 1.6 -4.8 -0.6 -2.4" fill="none" stroke="#66B98B" stroke-opacity="0.7" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M-3.4 2.4C-1 4.6 3 3.6 3.4 0.4" fill="none" stroke="#E9FBEC" stroke-opacity="0.9" stroke-width="1.3" stroke-linecap="round"/>` +
    `<path d="M-7.6 -1.6C-7.2 -4.8 -4.6 -7 -1.4 -7.2" fill="none" stroke="${WHITE}" stroke-opacity="0.95" stroke-width="2" stroke-linecap="round"/></g>`;
  const marks = redSpots(ctx)
    .map(
      ({ at, r, dots, side }) =>
        puff(id('film'), at.x, at.y, r * 1.15, r * 1.15, 0.4) +
        dots.map(([x, y, k, turn]) => `<use href="#${id('dab')}" transform="translate(${n(at.x + x * r * side)} ${n(at.y + y * r)}) rotate(${turn}) scale(${n((k * r) / 10)})"/>`).join(''),
    )
    .join('');
  return `<defs>${defs}</defs>${marks}`;
}

/* Foundation --------------------------------------------------------------------------------- */

/** Her skin ramp seen through the foundation: same depth, one calm hue. */
function basedSkin({ skin, makeup }: ArtContext): SkinPalette {
  const f = makeup.foundation;
  return { ...skin, base: f, light: mix(skin.light, f, 0.2), highlight: mix(skin.highlight, f, 0.12), shade: mix(skin.shade, f, 0.14) };
}

/** Airbrushed skin: one even tone, then soft studio light and her own nose modelled back on top. */
function foundation(ctx: ArtContext): string {
  const { geo, makeup, skin } = ctx;
  const { cx, mouth, eyes, brows, faceHalfWidthAt: hw } = geo;
  const id = (name: string): string => sid(ctx, 'foundation', name);
  const tone = basedSkin(ctx);
  const form = faceForm(geo);
  // A drop of her own flush, so even skin still looks alive next to her neck.
  const even = mix(mix(makeup.foundation, tone.light, 0.3), skin.blush, 0.07);
  const eyeDx = eyes.right.cx - cx;
  const lipBottom = mouth.cy + mouth.lowerH;
  const defs = feather(id('light'), mix(mix(tone.light, tone.highlight, 0.4), skin.blush, 0.05)) + feather(id('shade'), tone.shade);
  const nose = noseLayers.map((l) => l.build({ ...ctx, uid: id('nose'), skin: tone })).join('');
  const marks =
    melted(faceOutline(geo), id('face'), even, { x: cx, y: 520 }, 0.56, 14, 0.74, 0.82) +
    // Form: light across the middle, a breath of shade in the sockets and under the lip.
    puff(id('light'), cx - 8, 396, hw(392) * 0.8, 74, 0.5) +
    both((d) => puff(id('light'), cx + d * form.half * 0.52, geo.cheeks.right.y - 10, form.half * 0.46, 62, d < 0 ? 0.6 : 0.46, d * -16)) +
    puff(id('light'), cx - 4, lipBottom + (form.chinY - lipBottom) * 0.46, 66, 34, 0.42) +
    both((d) => puff(id('shade'), cx + d * eyeDx, (brows.right.peak.y + eyes.right.cy) / 2 + 20, 84, 40, 0.3, d * 5)) +
    puff(id('shade'), cx, lipBottom + 8, 40, 11, 0.36) +
    `<g opacity="0.72">${nose}</g>`;
  return onFace(ctx, 'foundation', defs, marks);
}

/* Concealer ---------------------------------------------------------------------------------- */

/** An upside-down triangle hanging from the lower lid, leaning out along the cheekbone, its corners well rounded. */
function underEye(e: Eye, dir: Side): { d: string; at: Point } {
  const p = (u: number, v: number): string => `${n(e.cx + dir * u * e.w)} ${n(e.cy + v * e.h)}`;
  const d =
    `M${p(-0.58, 0.16)}C${p(-0.3, 0.34)} ${p(0.3, 0.36)} ${p(0.62, 0.02)}C${p(0.8, -0.06)} ${p(0.86, 0.2)} ${p(0.7, 0.46)}` +
    `C${p(0.52, 0.76)} ${p(0.34, 1.02)} ${p(0.2, 1.2)}C${p(0.1, 1.33)} ${p(-0.06, 1.33)} ${p(-0.16, 1.18)}` +
    `C${p(-0.3, 0.96)} ${p(-0.48, 0.74)} ${p(-0.62, 0.5)}C${p(-0.74, 0.28)} ${p(-0.72, 0.08)} ${p(-0.58, 0.16)}Z`;
  return { d, at: { x: e.cx + dir * 0.06 * e.w, y: e.cy + 0.46 * e.h } };
}

function concealer(ctx: ArtContext): string {
  const { geo, makeup, skin } = ctx;
  const fair = fairness(ctx);
  const id = (name: string): string => sid(ctx, 'concealer', name);
  // Brighter by reaching for her own warm highlight, so it glows instead of turning to chalk.
  const cream = lighten(mix(makeup.concealer, skin.highlight, 0.74 - 0.3 * fair), 0.14 + 0.3 * fair * fair);
  const marks = both((d) => {
    const { d: path, at } = underEye(d < 0 ? geo.eyes.left : geo.eyes.right, d);
    return melted(path, id(d < 0 ? 'l' : 'r'), cream, at, 0.94, 12, 0.5, 0.46);
  });
  return onFace(ctx, 'concealer', '', marks);
}

/* Bronzer ------------------------------------------------------------------------------------ */

/** Sun: warm colour where it would land first, laid wide and thin with a little more at the bone. */
function bronzer(ctx: ArtContext): string {
  const { geo, makeup } = ctx;
  const { cx, cheeks, nose, faceHalfWidthAt: hw } = geo;
  const { jaw } = faceForm(geo);
  const fair = fairness(ctx);
  const deep = 1 - fair;
  const id = sid(ctx, 'bronzer', 'sun');
  // Honey on fair skin, copper on deep skin, where the sun shows as warmth instead of depth.
  const sun = mix(makeup.bronzer, mix('#CF6630', '#F0A05C', fair), 0.34 + 0.1 * deep);
  const k = 0.6 - 0.02 * deep;
  const boneY = cheeks.right.y - 8;
  const marks =
    both((d) => puff(id, cx + d * hw(372) * 0.76, 372, 96, 66, k * 0.95, d * 40)) +
    both((d) => puff(id, cx + d * hw(450) * 0.95, 452, 44, 100, k * 0.8, d * 6)) +
    both((d) => puff(id, cx + d * hw(boneY) * 0.84, boneY, 104, 48, k * 0.72, d * -34)) +
    both((d) => puff(id, cx + d * hw(boneY + 6) * 0.8, boneY + 8, 78, 24, k * 0.5, d * -38)) +
    both((d) => puff(id, cx + d * (jaw.dx - 8), jaw.y - 6, 30, 78, k * 0.8, d * 38)) +
    puff(id, cx, nose.bridgeBottom, 100, 24, k * 0.32);
  return onFace(ctx, 'bronzer', feather(id, sun), marks);
}

/* Powder ------------------------------------------------------------------------------------- */

/** Loose powder: a velvet veil over the middle of the face that turns wet light into soft light. */
function powder(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, eyes, faceHalfWidthAt: hw } = geo;
  const fair = fairness(ctx);
  const id = (name: string): string => sid(ctx, 'powder', name);
  // Paler than deep skin, but a shade creamier than the shine on fair skin, so matte reads on both.
  const velvet = mix(mix(skin.light, skin.highlight, 0.75 - 0.45 * fair), mix('#EE9A66', '#FFCDB4', fair), 0.14 + 0.04 * fair);
  const eyeDx = eyes.right.cx - cx;
  const chinY = mouth.cy + mouth.lowerH + 34;
  const defs = feather(id('velvet'), velvet) + feather(id('soft'), lighten(velvet, 0.12 + 0.3 * fair));
  const marks =
    puff(id('velvet'), cx, 384, hw(386) * 0.86, 84, 0.8) +
    puff(id('velvet'), cx, nose.tipY - 50, 40, 104, 0.62) +
    both((d) => puff(id('velvet'), cx + d * (eyeDx - 8), eyes.right.cy + 62, 78, 40, 0.72, d * -12)) +
    both((d) => puff(id('velvet'), cx + d * (mouth.w / 2 + 14), mouth.cy - 28, 40, 50, 0.4 * fair, d * 14)) +
    puff(id('velvet'), cx, chinY, 72, 38, 0.6 + 0.26 * fair) +
    // The pat of the puff: a second, softer bloom where it lands.
    puff(id('soft'), cx, 388, hw(386) * 0.56, 46, 0.5) +
    both((d) => puff(id('soft'), cx + d * (eyeDx - 6), eyes.right.cy + 56, 54, 24, 0.5, d * -12)) +
    puff(id('soft'), cx, chinY, 44, 22, 0.42);
  return onFace(ctx, 'powder', defs, marks);
}

/* Setting spray ------------------------------------------------------------------------------ */

/** A small steady random: the same droplets every time. */
function steady(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** A four-point star with pinched sides. */
const star = (x: number, y: number, r: number): string => {
  const q = r * 0.13;
  return (
    `M${n(x)} ${n(y - r)}Q${n(x + q)} ${n(y - q)} ${n(x + r * 0.72)} ${n(y)}Q${n(x + q)} ${n(y + q)} ${n(x)} ${n(y + r)}` +
    `Q${n(x - q)} ${n(y + q)} ${n(x - r * 0.72)} ${n(y)}Q${n(x - q)} ${n(y - q)} ${n(x)} ${n(y - r)}Z`
  );
};

function dew(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, eyes, brows, faceHalfWidthAt: hw } = geo;
  const fair = fairness(ctx);
  const id = (name: string): string => sid(ctx, 'dew', name);
  const eyeDx = eyes.right.cx - cx;
  const eyeY = eyes.right.cy;
  const boneX = eyeDx + 54;
  const boneY = eyeY + 66;
  const chinY = mouth.cy + mouth.lowerH + 34;
  const rim = mix(skin.shade, skin.deep, 0.35 + 0.3 * fair);

  const defs =
    feather(id('glow'), lighten(skin.highlight, 0.3 + 0.6 * fair)) +
    // White sparkles need something to shine against: rose light on fair skin, plain glow on deep skin.
    feather(id('halo'), mix(WHITE, '#EE8FB6', 0.75 * fair * fair)) +
    radial(id('drop'), [{ o: 0, c: WHITE, a: 0.25 }, { o: 0.62, c: WHITE, a: 0.18 }, { o: 0.84, c: rim, a: 0.3 }, { o: 1, c: rim, a: 0.7 }], 0.5, 0.5, 0.5, 0.42, 0.62);

  // Keep eyes, brows and lips dry, with room for the big smile that comes next.
  const dry = (x: number, y: number): boolean => {
    const eye = Math.abs(x - cx) < eyeDx + eyes.right.w * 0.72 && y > brows.right.peak.y - 22 && y < eyeY + 40;
    const lips = Math.hypot((x - cx) / (geo.smile.w / 2 + 16), (y - mouth.cy - 6) / (mouth.lowerH + 26)) < 1;
    const nostrils = Math.abs(x - cx) < nose.wingHalf + 10 && y > nose.tipY - 4 && y < nose.nostrilY + 18;
    return !eye && !lips && !nostrils;
  };
  const rnd = steady(20261);
  const drops: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < 700 && drops.length < 44; i++) {
    const x = cx + (rnd() * 2 - 1) * hw(520);
    const y = 352 + rnd() * 410;
    const r = 1.6 + rnd() ** 2 * 2.6;
    const inside = pointInPoly(geo.face.poly, cx + (x - cx) * 1.09, 540 + (y - 540) * 1.06);
    if (inside && dry(x, y) && drops.every((p) => Math.hypot(p.x - x, p.y - y) > 24)) drops.push({ x, y, r });
  }
  const droplet = ({ x, y, r }: { x: number; y: number; r: number }): string =>
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${url(id('drop'))}"/>` +
    `<circle cx="${n(x - r * 0.3)}" cy="${n(y - r * 0.34)}" r="${n(r * 0.36)}" fill="${WHITE}"/>`;

  const stars: readonly (readonly [number, number, number])[] = [
    [cx - boneX - 6, boneY - 6, 20],
    [cx - boneX + 24, boneY + 16, 8],
    [cx + boneX, boneY - 10, 16],
    [cx + boneX - 26, boneY + 14, 8],
    [cx - 72, 394, 12],
    [cx + 6, nose.tipY - 22, 9],
    [cx + 20, chinY + 4, 9],
  ];
  const sparkles = stars
    .map(
      ([x, y, r]) =>
        puff(id('halo'), x, y, r * 1.3, r * 1.3, 0.75) +
        `<path d="${star(x, y, r)}" fill="${WHITE}" stroke="#E889AE" stroke-opacity="${n(0.75 * fair * fair)}" stroke-width="1.4" stroke-linejoin="round"/>`,
    )
    .join('');
  const glow =
    puff(id('glow'), cx - 6, 384, 116, 34, 0.42) +
    both((d) => puff(id('glow'), cx + d * boneX, boneY, 62, 24, 0.7, d * -24)) +
    puff(id('glow'), cx - 2, nose.tipY - 40, 10, 56, 0.5) +
    puff(id('glow'), cx - 4, chinY, 34, 16, 0.5);
  return onFace(ctx, 'dew', defs, glow + drops.map(droplet).join('') + sparkles);
}

/* ---------------------------------------------------------------------------------------------- */

export const complexionLayers: LayerDef[] = [
  { id: 'primerSheen', z: 26, bounds: faceBounds, build: primerSheen },
  { id: 'corrector', z: 27, bounds: (c) => around(redSpots(c).map((s) => s.at), 48), build: corrector },
  { id: 'foundation', z: 28, bounds: faceBounds, build: foundation, uses: (c) => c.makeup.foundation },
  {
    id: 'concealer',
    z: 29,
    bounds: ({ geo: { eyes } }) => around([eyes.left, eyes.right].flatMap((e) => [{ x: e.cx - e.w * 0.9, y: e.cy - e.h * 0.1 }, { x: e.cx + e.w * 0.9, y: e.cy + e.h * 1.4 }]), 2),
    build: concealer,
    uses: (c) => c.makeup.concealer,
  },
  { id: 'bronzer', z: 31, bounds: faceBounds, build: bronzer, uses: (c) => c.makeup.bronzer },
  { id: 'powder', z: 36, bounds: faceBounds, build: powder },
  { id: 'dew', z: 78, bounds: faceBounds, build: dew },
];
