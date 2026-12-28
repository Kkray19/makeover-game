/**
 * Skin: head, ears and neck as one softly shaded surface, lit from the upper left. The makeup and
 * the mess are separate layers, so this stays smooth and plain, but the cheekbones, jaw and neck
 * are modelled here so she reads as an adult even with nothing on her face.
 *
 * Five outlines, five faces: `faceForm` measures the girl's own outline (how full, round or square
 * the jaw is, how broad the chin is) and every plane is placed from it. The shadow that turns the
 * face away is the outline itself, stroked softly, and the shadow on the neck is the outline
 * dropped down, so both follow each jaw and chin exactly.
 *
 * Shading is a few strong gradients rather than many faint ones: stacking faint layers shifts the
 * hue in 8-bit textures. The feathering helpers here are shared with the nose, body and makeup.
 *
 * @author Krish Kowli
 */
import { mix } from '../color';
import { padRect, polyBounds, xRangeAt } from '../shapes';
import { linear, mirrored, n, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, Geometry, LayerDef, Point, SkinPalette } from '../types';

/** Stops for a bell-shaped falloff: no visible core, no visible edge. */
const BELL: readonly number[] = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 1];

/** A radial gradient that melts to nothing at its rim. Paint it with `puff`. */
export const feather = (id: string, color: string): string =>
  radial(id, BELL.map((t): Stop => ({ o: t, c: color, a: (1 - t * t) ** 2 })));

/** One soft dab of a `feather` gradient: centre, radii, strength and lean in degrees. */
export const puff = (id: string, cx: number, cy: number, rx: number, ry: number, opacity: number, deg = 0): string =>
  `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${url(id)}" fill-opacity="${n(opacity)}"` +
  `${deg === 0 ? '' : ` transform="rotate(${n(deg)} ${n(cx)} ${n(cy)})"`}/>`;

/** An elliptical gradient in stage units; past the ellipse the last stop carries on. */
const oval = (id: string, cx: number, cy: number, rx: number, ry: number, stops: readonly Stop[]): string =>
  radial(id, stops, 0, 0, 1, undefined, undefined, true).replace(
    '<radialGradient ',
    `<radialGradient gradientTransform="translate(${n(cx)} ${n(cy)}) scale(${n(rx)} ${n(ry)})" `,
  );

/** Opacity for each of `steps` nested copies so that, stacked, they rise smoothly to `a`. */
export function falloff(a: number, steps: number): number[] {
  let below = 0;
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    const total = a * t * t * (3 - 2 * t);
    const alpha = 1 - (1 - total) / (1 - below);
    below = total;
    return alpha;
  });
}

/** Copies of one shape, each scaled a little less about `at`, from `1 - kx`, `1 - ky` up to its full size. */
const slid = (id: string, alphas: readonly number[], at: Point, kx: number, ky: number): string =>
  alphas
    .map((a, i) => {
      const t = 1 - i / (alphas.length - 1);
      const sx = 1 - kx * t;
      const sy = 1 - ky * t;
      return `<use href="#${id}" transform="translate(${n(at.x * (1 - sx))} ${n(at.y * (1 - sy))}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})" fill-opacity="${a.toFixed(3)}"/>`;
    })
    .join('');

/** A shape that is solid in the middle and gone at its edge, melting towards `at`. */
export const melted = (id: string, d: string, fill: string, at: Point, a: number, steps: number, kx: number, ky: number): string =>
  `<defs><path id="${id}" d="${d}"/></defs><g fill="${fill}">${slid(id, [...falloff(a, steps)].reverse(), at, 1 - kx, 1 - ky)}</g>`;

/** The outline everything on the face is clipped to. */
export const faceOutline = (geo: Geometry): string => geo.face.d;

/* Reading the outline ----------------------------------------------------------------------- */

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export interface FaceForm {
  chinY: number;
  /** Widest point of the face: height and half-width. */
  widestY: number;
  half: number;
  /** Where the cheek turns into the chin, as an offset from the centre line, and the slope there in degrees. */
  jaw: { dx: number; y: number; deg: number };
  /** Half-width of the chin just above its tip. */
  chinHalf: number;
  /** 0 = heart-shaped, 1 = a jaw almost as wide as the cheeks. */
  full: number;
  /** A full jaw on a short face reads round, on a long face it reads square. */
  round: number;
  square: number;
}

/** Measures one girl's outline. Everything that models her face is placed from these numbers. */
export function faceForm(geo: Geometry): FaceForm {
  const box = polyBounds(geo.face.poly);
  const chinY = box.y + box.h;
  const half = box.w / 2;
  const widestY = geo.face.poly.reduce((a, b) => (b.x > a.x ? b : a)).y;
  const hw = geo.faceHalfWidthAt;
  const y = chinY - 92;
  const full = clamp01((hw(y) / half - 0.6) / 0.19);
  const aspect = (chinY - widestY) / half;
  return {
    chinY,
    widestY,
    half,
    jaw: { dx: hw(y), y, deg: (Math.atan2(50, hw(y + 25) - hw(y - 25)) * 180) / Math.PI },
    chinHalf: hw(chinY - 12),
    full,
    round: full * clamp01((1.43 - aspect) / 0.14),
    square: full * clamp01((aspect - 1.3) / 0.1),
  };
}

/** The tone at the edge of the neck. The body layer picks the neck up from exactly here. */
export const neckEdge = (skin: SkinPalette, dir: 1 | -1): string =>
  dir < 0 ? mix(skin.base, skin.shade, 0.72) : mix(skin.shade, skin.deep, 0.12);

/** Both ears: lit helix, folded inner ridge, shaded bowl. The face is drawn over their inner edge. */
function ears(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const id = (name: string): string => sid(ctx, 'skin', name);
  const ear = geo.ears.right;
  const b = polyBounds(ear.poly);
  const at = (u: number, v: number): string => `${n(b.x + u * b.w)} ${n(b.y + v * b.h)}`;

  const defs =
    linear(
      id('ear'),
      [
        { o: 0, c: mix(skin.shade, skin.deep, 0.3) },
        { o: 0.5, c: mix(skin.base, skin.shade, 0.5) },
        { o: 1, c: mix(skin.base, skin.light, 0.2) },
      ],
      b.x - 6,
      b.y + b.h * 0.6,
      b.x + b.w,
      b.y + b.h * 0.35,
      true,
    ) +
    radial(id('lobe'), [
      { o: 0, c: skin.blush, a: 0.4 },
      { o: 0.5, c: skin.blush, a: 0.18 },
      { o: 1, c: skin.blush, a: 0 },
    ], 0.42, 0.95, 0.42) +
    radial(id('bowl'), [
      { o: 0, c: mix(skin.shade, skin.deep, 0.95) },
      { o: 0.5, c: mix(skin.shade, skin.deep, 0.6), a: 0.95 },
      { o: 0.85, c: mix(skin.shade, skin.deep, 0.2), a: 0.8 },
      { o: 1, c: skin.shade, a: 0.45 },
    ], 0.32, 0.6, 0.72) +
    linear(id('ridge'), [
      { o: 0, c: mix(skin.base, skin.shade, 0.1), a: 0.95 },
      { o: 0.6, c: mix(skin.base, skin.shade, 0.35), a: 0.8 },
      { o: 1, c: skin.shade, a: 0 },
    ]) +
    linear(id('helix'), [
      { o: 0, c: skin.light, a: 0.35 },
      { o: 0.3, c: mix(skin.light, skin.highlight, 0.4), a: 0.9 },
      { o: 0.65, c: skin.light, a: 0.55 },
      { o: 1, c: skin.light, a: 0 },
    ]);

  const bowl = `M${at(-0.2, 0.4)} C${at(0.1, 0.12)} ${at(0.72, 0.22)} ${at(0.7, 0.44)} C${at(0.68, 0.6)} ${at(0.48, 0.63)} ${at(0.42, 0.74)} C${at(0.34, 0.86)} ${at(0.06, 0.86)} ${at(-0.2, 0.66)} Z`;
  const ridge = `M${at(0.14, 0.42)} C${at(0.3, 0.22)} ${at(0.62, 0.3)} ${at(0.58, 0.5)} C${at(0.55, 0.62)} ${at(0.4, 0.62)} ${at(0.3, 0.76)} C${at(0.3, 0.6)} ${at(0.44, 0.56)} ${at(0.44, 0.47)} C${at(0.44, 0.35)} ${at(0.3, 0.33)} ${at(0.14, 0.42)} Z`;
  const helix = `M${at(0.26, 0.1)} C${at(0.62, -0.02)} ${at(1.02, 0.24)} ${at(0.93, 0.54)} C${at(0.9, 0.68)} ${at(0.8, 0.8)} ${at(0.68, 0.87)} C${at(0.78, 0.72)} ${at(0.84, 0.62)} ${at(0.82, 0.48)} C${at(0.82, 0.24)} ${at(0.58, 0.08)} ${at(0.26, 0.1)} Z`;

  const one =
    `<path d="${ear.d}" fill="${url(id('ear'))}"/>` +
    `<path d="${bowl}" fill="${url(id('bowl'))}"/>` +
    `<path d="${ridge}" fill="${url(id('ridge'))}"/>` +
    `<path d="${ear.d}" fill="${url(id('lobe'))}"/>` +
    `<path d="${helix}" fill="${url(id('helix'))}"/>`;
  return `<defs>${defs}</defs>${one}${mirrored(geo.cx, one)}`;
}

/** Neck: a soft cylinder under the shadow of her own chin, with the two neck muscles running to the collarbones. */
function neck(ctx: ArtContext, form: FaceForm): string {
  const { geo, skin } = ctx;
  const { cx } = geo;
  const id = (name: string): string => sid(ctx, 'skin', name);
  const { chinY } = form;
  const box = polyBounds(geo.neck.poly);
  const base = box.y + box.h;
  const midY = (chinY + base) / 2;
  const range = xRangeAt(geo.neck.poly, midY) ?? [cx - 80, cx + 80];
  const w = (range[1] - range[0]) / 2;
  const cast = mix(skin.shade, skin.deep, 0.5);

  const defs =
    linear(id('neck'), [
      { o: 0, c: neckEdge(skin, -1) },
      { o: 0.16, c: mix(skin.base, skin.shade, 0.18) },
      { o: 0.36, c: mix(skin.base, skin.light, 0.55) },
      { o: 0.58, c: mix(skin.base, skin.light, 0.26) },
      { o: 0.8, c: mix(skin.base, skin.shade, 0.42) },
      { o: 1, c: neckEdge(skin, 1) },
    ], cx - w - 2, 0, cx + w + 2, 0, true) +
    `<clipPath id="${id('neck-clip')}"><path d="${geo.neck.d}"/></clipPath>` +
    `<path id="${id('chin')}" d="${geo.face.d}"/>`;

  // Each muscle runs from behind the jaw to the notch between the collarbones: a lit cord, with the
  // hollow of the throat shaded beside it.
  const top = { x: w * 0.82, y: chinY + 8 };
  const foot = { x: 16, y: base + 4 };
  const len = Math.hypot(top.x - foot.x, foot.y - top.y);
  const lean = (Math.atan2(top.x - foot.x, foot.y - top.y) * 180) / Math.PI;
  const cord = (d: 1 | -1): string => {
    const mx = (top.x + foot.x) / 2;
    const my = (top.y + foot.y) / 2 + 12;
    return (
      puff(id('n-shade'), cx + d * (mx - 13), my + 4, 15, len * 0.5, 0.42, d * lean) +
      puff(id('n-light'), cx + d * (mx + 5), my + 8, 11, len * 0.46, d < 0 ? 0.42 : 0.22, d * lean) +
      puff(id('n-shade'), cx + d * (mx + 25), my - 4, 14, len * 0.42, 0.26, d * lean)
    );
  };

  // The chin's own outline, dropped onto the neck in fading copies: deep under the jaw, gone by mid-neck.
  const steps = 22;
  const drop = falloff(0.86, steps)
    .map((a, i) => {
      const t = 1 - i / (steps - 1);
      return `<use href="#${id('chin')}" transform="translate(${n(2 + 10 * t)} ${n(8 + 62 * t)})" fill-opacity="${a.toFixed(3)}"/>`;
    })
    .join('');
  return (
    `<defs>${defs}</defs><path d="${geo.neck.d}" fill="${url(id('neck'))}"/>` +
    `<g clip-path="${url(id('neck-clip'))}">${cord(-1)}${cord(1)}<g fill="${cast}">${drop}</g></g>`
  );
}

/**
 * Her face in any palette: a convex form that turns away along her own outline, then sockets, cheeks,
 * jaw and chin. The skin layer paints it in her own colours and the foundation paints the very same
 * planes in its shade, so a covered face can never drift from her ears and neck. `flush` is how much
 * natural pink shows.
 */
export function paintFace(ctx: ArtContext, layer: string, skin: SkinPalette, flush = 1): string {
  const { geo } = ctx;
  const id = (name: string): string => sid(ctx, layer, name);
  const { cx, cheeks, eyes, brows, mouth, nose } = geo;
  const form = faceForm(geo);
  const { chinY, widestY, half, jaw, chinHalf, full, round, square } = form;
  const hw = geo.faceHalfWidthAt;
  const both = (fn: (dir: 1 | -1) => string): string => fn(-1) + fn(1);
  const eyeDx = eyes.right.cx - cx;
  const eyeY = eyes.right.cy;
  const browY = brows.right.peak.y;
  const cheekY = cheeks.right.y;
  const outline = faceOutline(geo);

  const defs =
    feather(id('f-light'), skin.light) +
    feather(id('f-shade'), skin.shade) +
    feather(id('f-deep'), mix(skin.shade, skin.deep, 0.3)) +
    feather(id('f-blush'), skin.blush) +
    // Fullest at the cheekbones: the light sits across the middle of the face and falls off all round.
    oval(id('form'), cx - half * 0.12, widestY + 46, half * 1.22, (chinY - widestY) * 1.16, [
      { o: 0, c: mix(skin.light, skin.highlight, 0.1) },
      { o: 0.34, c: mix(skin.light, skin.base, 0.18) },
      { o: 0.62, c: mix(skin.light, skin.base, 0.72) },
      { o: 0.84, c: skin.base },
      { o: 1, c: mix(skin.base, skin.shade, 0.24) },
    ]) +
    `<path id="${id('around')}" d="M-1800 -1800H2700V3000H-1800Z${outline}" fill-rule="evenodd"/>` +
    `<clipPath id="${id('face-clip')}"><path d="${outline}"/></clipPath>`;

  // The turning edge: everything outside her outline, slid inwards in fading copies. A thin even turn
  // all round, a little wider on the side away from the light, then a deeper one that starts at the
  // cheekbones and grows towards the jaw. Flat fills only: stacked gradients print a woven grid.
  const wide = 0.2 + 0.05 * round - 0.03 * square;
  const turn =
    slid(id('around'), falloff(0.42, 13), { x: cx - 14, y: widestY }, wide, wide * 0.7) +
    slid(id('around'), falloff(0.6, 15), { x: cx - 8, y: widestY + 6 }, 0.05, 0.24 + 0.05 * round - 0.05 * square);

  const sockets = both(
    (d) =>
      puff(id('f-shade'), cx + d * eyeDx, (browY + eyeY) / 2 + 18, 92, 52, 0.4, d * 5) +
      puff(id('f-shade'), cx + d * (eyeDx - 58), eyeY - 30, 36, 50, 0.28, d * -12),
  );
  // Cheeks: one broad round volume, lit on top. Only a long or square jaw gets a plane under the bone.
  const hollow = 0.12 + 0.3 * square + 0.1 * (1 - full);
  const cheekX = half * (0.58 + 0.03 * round);
  const volume = both(
    (d) =>
      puff(id('f-deep'), cx + d * (hw(cheekY + 48) - 6), cheekY + 46, 92, 30, hollow, d * -54) +
      puff(id('f-light'), cx + d * cheekX, cheekY - 18 + 10 * round, half * (0.42 + 0.05 * round), 62 + 14 * round, d < 0 ? 0.8 : 0.62, d * -16) +
      puff(id('f-blush'), cx + d * (cheekX + 6), cheekY + 2, half * 0.4, 52, 0.17 * flush, d * -20),
  );
  // Jaw: a corner that catches a shadow on a square face, a soft pad on a round one.
  const corner = both(
    (d) =>
      (square > 0 ? puff(id('f-deep'), cx + d * (jaw.dx + 6), jaw.y + 4, 66, 30, 0.5 * square, d * (180 - jaw.deg) * -1) : '') +
      (round > 0 ? puff(id('f-light'), cx + d * jaw.dx * 0.74, jaw.y - 12, 54, 38, 0.46 * round, d * -32) : ''),
  );

  const pink = puff(id('f-blush'), cx, nose.tipY - 4, nose.wingHalf * 1.2, 26, 0.16 * flush);
  const lipTop = mouth.cy - mouth.upperH;
  const lipBottom = mouth.cy + mouth.lowerH;
  // Chin: a pad as broad as her own chin, sitting between the lip and the edge, with its sides turning under.
  const pad = 13 + chinHalf * 0.62;
  const padY = lipBottom + (chinY - lipBottom) * 0.5;
  const chin =
    both((d) => puff(id('f-shade'), cx + d * (pad + 26), padY + 4, 30, 26, 0.18 + 0.24 * (1 - full), d * -44)) +
    puff(id('f-shade'), cx, lipBottom + 8, 26 + pad * 0.5, 13, 0.55) +
    puff(id('f-light'), cx - 5, padY, pad * 1.6, (chinY - lipBottom) * 0.44, 0.44);
  const philtrum = puff(id('f-shade'), cx, (nose.nostrilY + lipTop) / 2 + 6, 11, 30, 0.16);

  return (
    `<defs>${defs}</defs><path d="${outline}" fill="${url(id('form'))}"/>` +
    `<g clip-path="${url(id('face-clip'))}"><g fill="${mix(skin.shade, skin.deep, 0.16)}">${turn}</g>${sockets}${volume}${corner}${pink}${philtrum}${chin}</g>`
  );
}

export const skinLayers: LayerDef[] = [
  {
    id: 'skin',
    detail: 1.6,
    z: 20,
    bounds: ({ geo }) => {
      const { x, w } = polyBounds([...geo.ears.left.poly, ...geo.ears.right.poly]);
      const { y, h } = polyBounds([...geo.face.poly, ...geo.neck.poly]);
      return padRect({ x: Math.floor(x), y: Math.floor(y), w: Math.ceil(w), h: Math.ceil(h) }, 4);
    },
    build: (ctx) => {
      const { skin } = ctx;
      const dabs = feather(sid(ctx, 'skin', 'n-light'), skin.light) + feather(sid(ctx, 'skin', 'n-shade'), skin.shade);
      return `<defs>${dabs}</defs>${neck(ctx, faceForm(ctx.geo))}${ears(ctx)}${paintFace(ctx, 'skin', skin)}`;
    },
  },
];
