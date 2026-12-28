/**
 * The base of her makeup, one layer per step: primer sheen, green corrector dabs, foundation,
 * concealer, bronzer, setting powder, and the setting-spray glow at the very end.
 *
 * All of it lives inside her own face outline, and the foundation repaints her own face in its shade,
 * so there is never a mask line at the hairline or the jaw. Each step changes one thing you can see
 * on a phone: shine, colour, evenness, brightness, warmth, softness, freshness.
 *
 * @author Krish Kowli
 */
import { targets } from '../../data/targets';
import { hexToRgb, lighten, luminance, mix } from '../color';
import { pointInPoly, polyBounds } from '../shapes';
import { n, radial, sid, url } from '../svg';
import type { ArtContext, LayerDef, Point, Rect, SkinPalette } from '../types';
import { noseLayers } from './nose';
import { faceForm, faceOutline, feather, melted, paintFace, puff } from './skin';

type Side = 1 | -1;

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

/* Primer ------------------------------------------------------------------------------------- */

/** A dewy film: her whole face turns glassy, with one wide wet light on each high point. */
function primerSheen(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, eyes, faceHalfWidthAt: hw } = geo;
  const fair = fairness(ctx);
  const id = (name: string): string => sid(ctx, 'primerSheen', name);
  // Rose pearl, so the film shows on fair skin and never turns deep skin to ash.
  const film = mix(lighten(skin.highlight, 0.2 + 0.4 * fair), mix('#FF9E8E', '#F7A8CE', fair), 0.3 + 0.12 * fair);
  const wet = mix(lighten(skin.highlight, 0.4 + 0.6 * fair), '#FFD3A0', 0.3 * (1 - fair));
  const eyeDx = eyes.right.cx - cx;
  const boneY = eyes.right.cy + 78;
  const lipBottom = mouth.cy + mouth.lowerH;
  const padY = lipBottom + (faceForm(geo).chinY - lipBottom) * 0.5;

  const defs = feather(id('wet'), wet);
  const marks =
    melted(id('film'), faceOutline(geo), film, { x: cx, y: 520 }, 0.2 + 0.14 * fair, 12, 0.72, 0.78) +
    // Broad liquid light, then a smaller, brighter pool inside it.
    puff(id('wet'), cx - 10, 384, hw(386) * 0.76, 54, 0.78, -2) +
    puff(id('wet'), cx - 34, 382, 84, 18, 0.7, -3) +
    both((d) => puff(id('wet'), cx + d * (eyeDx + 12), boneY + 10, 84, 40, 0.42, d * -20)) +
    both((d) => puff(id('wet'), cx + d * (eyeDx + 26), boneY, 46, 15, d < 0 ? 0.5 : 0.4, d * -24)) +
    puff(id('wet'), cx - 2, nose.tipY - 66, 14, 78, 0.85) +
    puff(id('wet'), cx - 3, nose.tipY - 13, 13, 10, 0.85) +
    puff(id('wet'), cx, mouth.cy - mouth.upperH - 5, 18, 6, 0.5) +
    puff(id('wet'), cx - 4, padY, 54, 26, 0.72) +
    puff(id('wet'), cx - 8, padY - 3, 22, 8, 0.5);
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
  // A fingertip of cream, drawn once at radius 10: a lopsided dollop pulled up into a soft little peak.
  const dab = 'M-10.2 2.6C-11 -3 -7.4 -6.6 -3.4 -7.8C-0.6 -8.8 0.8 -11.6 4.2 -12.6C4.6 -9.6 6 -8 8 -5.4C11.4 -1 10.6 5 6.4 8C1.6 11.2 -9 10.4 -10.2 2.6Z';
  const defs =
    radial(id('cream'), [{ o: 0, c: '#DDF8E3' }, { o: 0.5, c: '#BDECCA' }, { o: 0.82, c: '#9FDDB2' }, { o: 1, c: '#7FCB9C' }], 0.46, 0.48, 0.66, 0.34, 0.3) +
    feather(id('shade'), mix(skin.deep, '#2F5A44', 0.2)) +
    feather(id('film'), '#A3E0B6') +
    `<g id="${id('dab')}"><ellipse cx="1.2" cy="3.6" rx="14" ry="12" fill="${url(id('shade'))}" fill-opacity="0.8"/><path d="${dab}" fill="${url(id('cream'))}"/>` +
    `<path d="M3 -9.6C3 -5 1.8 -2.4 5.6 1.4C8 4 5.4 7.6 1.4 8.4C7 8 10.4 3.4 8.4 -1.6C7 -5 4 -6 3 -9.6Z" fill="#74C294" fill-opacity="0.45"/>` +
    `<path d="M-7.4 0.4C-6.8 -3.2 -3.8 -5 -0.6 -5.8C-3 -4 -5 -2 -5.2 0.8C-5.4 2.8 -7.6 2.6 -7.4 0.4Z" fill="${WHITE}" fill-opacity="0.95"/></g>`;
  const marks = redSpots(ctx)
    .map(
      ({ at, r, dots, side }) =>
        puff(id('film'), at.x, at.y, r * 1.3, r * 1.25, 0.55) +
        dots.map(([x, y, k, turn]) => `<use href="#${id('dab')}" transform="translate(${n(at.x + x * r * side)} ${n(at.y + y * r)}) rotate(${turn}) scale(${n((k * r) / 10)})"/>`).join(''),
    )
    .join('');
  return `<defs>${defs}</defs>${marks}`;
}

/* Foundation --------------------------------------------------------------------------------- */

/**
 * Airbrushed skin. It repaints her own face and nose, plane by plane, in the shade she picked: the
 * tone stays exactly as deep as her ears and neck, only the patches go. The golden shade is sheer and
 * lets the primer's glow through; the rosy one covers it like velvet.
 */
function foundation(ctx: ArtContext): string {
  const { makeup, skin } = ctx;
  const tone: SkinPalette = { ...skin, base: makeup.foundation, light: mix(skin.light, makeup.foundation, 0.12) };
  const nose = noseLayers.map((l) => l.build({ ...ctx, uid: sid(ctx, 'foundation', 'nose'), skin: tone })).join('');
  const dewy = hexToRgb(makeup.foundation)[2] < hexToRgb(skin.base)[2];
  return `<g opacity="${dewy ? 0.6 : 0.86}">${paintFace(ctx, 'foundation', tone, 0.45)}${nose}</g>`;
}

/* Concealer ---------------------------------------------------------------------------------- */

/** Light under each eye: a soft triangle that hugs the lower lid, points down the cheek and melts into it. */
function concealer(ctx: ArtContext): string {
  const { geo, makeup, skin } = ctx;
  const fair = fairness(ctx);
  const id = sid(ctx, 'concealer', 'cream');
  // Brighter by reaching for her own warm highlight, so it glows instead of turning to chalk.
  const cream = lighten(mix(makeup.concealer, skin.highlight, 0.55 - 0.1 * fair), 0.12 + 0.36 * fair * fair);
  const marks = both((d) => {
    const e = d < 0 ? geo.eyes.left : geo.eyes.right;
    const dab = (u: number, v: number, rx: number, ry: number, a: number, deg: number): string =>
      puff(id, e.cx + d * u * e.w, e.cy + v * e.h, rx * e.w, ry * e.h, a, d * deg);
    return dab(-0.02, 0.42, 0.74, 0.32, 0.95, -3) + dab(0.02, 0.62, 0.62, 0.46, 0.9, -8) + dab(0.08, 0.9, 0.42, 0.44, 0.6, -14) + dab(-0.5, 0.42, 0.26, 0.24, 0.6, 34) + dab(0.58, 0.22, 0.4, 0.2, 0.7, -30);
  });
  return onFace(ctx, 'concealer', feather(id, cream), marks);
}

/* Bronzer ------------------------------------------------------------------------------------ */

/** Sun: warm gold where it would land first, over the cheeks, the nose and the top of her forehead. */
function bronzer(ctx: ArtContext): string {
  const { geo, makeup } = ctx;
  const { cx, cheeks, nose, faceHalfWidthAt: hw } = geo;
  const fair = fairness(ctx);
  const id = (name: string): string => sid(ctx, 'bronzer', name);
  // Honey on fair skin, copper on deep skin, where the sun shows as warmth instead of depth.
  const sun = mix(makeup.bronzer, mix('#D07A38', '#E8954A', fair), 0.55);
  const gold = mix(sun, '#FFCB74', 0.44);
  const k = 0.55 - 0.08 * fair;
  const boneY = cheeks.right.y - 18;
  const marks =
    both((d) => puff(id('sun'), cx + d * hw(362) * 0.66, 356, 104, 62, k, d * 26)) +
    both((d) => puff(id('sun'), cx + d * hw(440) * 0.98, 440, 40, 92, k * 0.7, d * 4)) +
    both((d) => puff(id('sun'), cx + d * hw(boneY) * 0.78, boneY, 100, 50, k, d * -26)) +
    both((d) => puff(id('gold'), cx + d * hw(boneY) * 0.72, boneY - 14, 70, 28, k * 0.8, d * -26)) +
    puff(id('sun'), cx, nose.bridgeBottom + 4, 130, 26, k * 0.5) +
    puff(id('gold'), cx - 2, nose.bridgeBottom, 26, 20, k * 0.5) +
    both((d) => puff(id('sun'), cx + d * hw(724) * 0.92, 720, 28, 66, k * 0.6, d * 42));
  return onFace(ctx, 'bronzer', feather(id('sun'), sun) + feather(id('gold'), gold), marks);
}

/* Powder ------------------------------------------------------------------------------------- */

/** Loose powder: a velvet veil over the middle of her face. The primer's wet shine goes in the same step. */
function powder(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, eyes, faceHalfWidthAt: hw } = geo;
  const fair = fairness(ctx);
  const id = sid(ctx, 'powder', 'velvet');
  // A shade paler and pinker than her skin: enough to read as matte, never as flour.
  const velvet = mix(mix(skin.light, skin.highlight, 0.34 - 0.1 * fair), mix('#F2A98C', '#FFCDBF', fair), 0.12);
  const eyeDx = eyes.right.cx - cx;
  const lipBottom = mouth.cy + mouth.lowerH;
  const padY = lipBottom + (faceForm(geo).chinY - lipBottom) * 0.5;
  const marks =
    puff(id, cx, 380, hw(386) * 0.92, 92, 0.72) +
    puff(id, cx, 392, hw(386) * 0.6, 50, 0.4) +
    both((d) => puff(id, cx + d * 24, nose.tipY - 58, 26, 92, 0.42, d * -4)) +
    puff(id, cx, nose.tipY - 6, 40, 26, 0.42) +
    both((d) => puff(id, cx + d * (eyeDx - 26), eyes.right.cy + 66, 72, 38, 0.46, d * -10)) +
    both((d) => puff(id, cx + d * (mouth.w / 2 + 8), mouth.cy - 26, 44, 52, 0.4, d * 14)) +
    puff(id, cx, padY, 70, 36, 0.62);
  return onFace(ctx, 'powder', feather(id, velvet), marks);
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

/** Fresh mist: a soft light on the high points and a scatter of pinprick beads that catch it. */
function dew(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, nose, mouth, eyes, brows, faceHalfWidthAt: hw } = geo;
  const fair = fairness(ctx);
  const id = (name: string): string => sid(ctx, 'dew', name);
  const eyeDx = eyes.right.cx - cx;
  const eyeY = eyes.right.cy;
  const boneX = eyeDx + 50;
  const boneY = eyeY + 62;
  const rim = mix(skin.shade, skin.deep, 0.2 + 0.4 * fair);

  // Keep eyes, brows, nose and lips dry.
  const dry = (x: number, y: number): boolean => {
    const eye = Math.abs(x - cx) < eyeDx + eyes.right.w * 0.72 && y > brows.right.peak.y - 22 && y < eyeY + 42;
    const lips = Math.hypot((x - cx) / (mouth.w / 2 + 24), (y - mouth.cy) / (mouth.lowerH + 24)) < 1;
    const middle = Math.abs(x - cx) < nose.wingHalf + 16 && y > 420 && y < mouth.cy;
    return !eye && !lips && !middle;
  };
  const rnd = steady(20261);
  const beads: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < 900 && beads.length < 74; i++) {
    const x = cx + (rnd() * 2 - 1) * hw(520);
    const y = 344 + rnd() * 420;
    const r = 0.9 + rnd() ** 3 * 1.5;
    const inside = pointInPoly(geo.face.poly, cx + (x - cx) * 1.08, 540 + (y - 540) * 1.05);
    if (inside && dry(x, y) && beads.every((p) => Math.hypot(p.x - x, p.y - y) > 14)) beads.push({ x, y, r });
  }
  const dots = (dx: number, dy: number, k: number): string => beads.map(({ x, y, r }) => `M${n(x + dx * r - r * k)} ${n(y + dy * r)}a${n(r * k)} ${n(r * k)} 0 1 0 ${n(r * k * 2)} 0a${n(r * k)} ${n(r * k)} 0 1 0 ${n(-r * k * 2)} 0Z`).join('');
  const marks =
    puff(id('glow'), cx - 6, 382, 124, 34, 0.34) +
    both((d) => puff(id('glow'), cx + d * boneX, boneY, 66, 26, 0.6, d * -24)) +
    puff(id('glow'), cx - 2, nose.tipY - 40, 10, 56, 0.34) +
    `<path d="${dots(0.25, 0.5, 1.05)}" fill="${rim}" fill-opacity="0.34"/>` +
    `<path d="${dots(0, 0, 0.9)}" fill="${lighten(skin.highlight, 0.5 + 0.4 * fair)}" fill-opacity="0.85"/>` +
    `<path d="${dots(-0.25, -0.25, 0.42)}" fill="${WHITE}"/>`;
  return onFace(ctx, 'dew', feather(id('glow'), lighten(skin.highlight, 0.3 + 0.6 * fair)), marks);
}

/* ---------------------------------------------------------------------------------------------- */

export const complexionLayers: LayerDef[] = [
  { id: 'primerSheen', z: 26, bounds: faceBounds, build: primerSheen },
  { id: 'corrector', z: 27, bounds: (c) => around(redSpots(c).map((s) => s.at), 48), build: corrector },
  { id: 'foundation', z: 28, bounds: faceBounds, build: foundation, uses: (c) => c.makeup.foundation },
  {
    id: 'concealer',
    z: 29,
    bounds: ({ geo: { eyes } }) => around([eyes.left, eyes.right].flatMap((e) => [{ x: e.cx - e.w * 0.95, y: e.cy - e.h * 0.1 }, { x: e.cx + e.w * 0.95, y: e.cy + e.h * 1.32 }]), 2),
    build: concealer,
    uses: (c) => c.makeup.concealer,
  },
  { id: 'bronzer', z: 31, bounds: faceBounds, build: bronzer, uses: (c) => c.makeup.bronzer },
  { id: 'powder', z: 36, bounds: faceBounds, build: powder },
  { id: 'dew', z: 78, bounds: faceBounds, build: dew },
];
