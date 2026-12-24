/**
 * Skin: head, ears and neck as one softly shaded surface, lit from the upper left. The makeup and
 * the mess are separate layers, so this stays smooth and plain, but the cheekbones, jaw and neck
 * are modelled here so she reads as an adult even with nothing on her face.
 *
 * Shading is a few strong gradients rather than many faint ones: stacking faint layers shifts the
 * hue in 8-bit textures. The feathering helpers here are shared with the nose and face makeup.
 *
 * @author Krish Kowli
 */
import { mix } from '../color';
import { padRect, polyBounds } from '../shapes';
import { linear, mirrored, n, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, Geometry, LayerDef } from '../types';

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

/** The outline everything on the face is clipped to. */
export const faceOutline = (geo: Geometry): string => geo.face.d;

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

/** Neck: a soft cylinder with the head's shadow falling across the top of it. */
function neck(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const id = (name: string): string => sid(ctx, 'skin', name);
  const face = polyBounds(geo.face.poly);
  const chinY = face.y + face.h;
  const shadow = mix(skin.shade, skin.deep, 0.6);
  const side = mix(skin.shade, skin.deep, 0.1);

  const defs =
    linear(id('neck'), [
      { o: 0, c: mix(skin.base, skin.shade, 0.9) },
      { o: 0.22, c: mix(skin.base, skin.shade, 0.35) },
      { o: 0.42, c: mix(skin.base, skin.light, 0.2) },
      { o: 0.62, c: mix(skin.base, skin.shade, 0.12) },
      { o: 0.84, c: mix(skin.base, skin.shade, 0.7) },
      { o: 1, c: side },
    ], 0, 0, 1, 0) +
    radial(id('cast'), [
      { o: 0, c: mix(skin.shade, skin.deep, 0.72) },
      { o: 0.5, c: mix(skin.shade, skin.deep, 0.72) },
      { o: 0.66, c: shadow, a: 0.96 },
      { o: 0.75, c: shadow, a: 0.78 },
      { o: 0.83, c: mix(skin.shade, skin.deep, 0.45), a: 0.48 },
      { o: 0.92, c: mix(skin.shade, skin.deep, 0.35), a: 0.16 },
      { o: 1, c: skin.shade, a: 0 },
    ]) +
    `<clipPath id="${id('neck-clip')}"><path d="${geo.neck.d}"/></clipPath>`;

  const tendon = (dir: 1 | -1): string => puff(id('f-shade'), geo.cx + dir * 40, chinY + 122, 19, 84, 0.25, dir * 15);
  return (
    `<defs>${defs}</defs><path d="${geo.neck.d}" fill="${url(id('neck'))}"/>` +
    `<g clip-path="${url(id('neck-clip'))}">` +
    tendon(1) +
    tendon(-1) +
    `<ellipse cx="${n(geo.cx + 6)}" cy="${n(chinY - 66)}" rx="204" ry="152" fill="${url(id('cast'))}"/>` +
    `</g>`
  );
}

/** The face: base form and rim, then anatomy (sockets, cheekbones, chin), then a healthy flush. */
function face(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const id = (name: string): string => sid(ctx, 'skin', name);
  const { cx, cheeks, eyes, brows, mouth, nose } = geo;
  const hw = geo.faceHalfWidthAt;
  const both = (fn: (dir: 1 | -1) => string): string => fn(-1) + fn(1);
  const box = polyBounds(geo.face.poly);
  const chinY = box.y + box.h;
  const eyeDx = eyes.right.cx - cx;
  const eyeY = eyes.right.cy;
  const browY = brows.right.peak.y;
  const cheekY = cheeks.right.y;
  const widestY = geo.face.poly.reduce((a, b) => (b.x > a.x ? b : a)).y;
  const outline = faceOutline(geo);

  const rim = mix(skin.shade, skin.deep, 0.12);
  const crease = mix(skin.shade, skin.deep, 0.75);
  const defs =
    radial(
      id('form'),
      [
        { o: 0, c: skin.light },
        { o: 0.35, c: mix(skin.light, skin.base, 0.45) },
        { o: 0.7, c: skin.base },
        { o: 1, c: mix(skin.base, skin.shade, 0.35) },
      ],
      cx - 24,
      browY - 10,
      box.h * 0.66,
      undefined,
      undefined,
      true,
    ) +
    // The lower face is almost exactly half an ellipse, so one radial can hug the whole jawline.
    oval(id('rim'), cx - 5, widestY, box.w / 2 + 6, chinY - widestY + 8, [
      { o: 0, c: rim, a: 0 },
      { o: 0.62, c: rim, a: 0 },
      { o: 0.74, c: rim, a: 0.08 },
      { o: 0.84, c: rim, a: 0.25 },
      { o: 0.92, c: rim, a: 0.48 },
      { o: 1, c: rim, a: 0.78 },
    ]) +
    `<clipPath id="${id('face-clip')}"><path d="${outline}"/></clipPath>`;

  const jawRim = `<path d="${outline}" fill="${url(id('rim'))}"/>`;
  const sockets = both(
    (d) =>
      puff(id('f-shade'), cx + d * eyeDx, (browY + eyeY) / 2 + 18, 92, 52, 0.44, d * 5) +
      puff(id('f-shade'), cx + d * (eyeDx - 58), eyeY - 30, 36, 50, 0.32, d * -12),
  );
  // Under the cheekbone: from the ear, fading out well short of the mouth so nothing drags down.
  const hollows = both((d) => puff(id('f-shade'), cx + d * (hw(cheekY + 24) - 24), cheekY + 20, 96, 28, 0.54, d * -46));
  const cheekbones = both((d) => puff(id('f-light'), cx + d * (hw(cheekY - 32) - 80), cheekY - 38, 96, 48, d < 0 ? 0.58 : 0.46, d * -28));
  // The apples, lifted by the smile: lit on top, flushed in the middle, turning under softly.
  const apple = cheeks.right.x - cx;
  const apples = both(
    (d) =>
      puff(id('f-shade'), cx + d * (apple - 20), cheekY + 36, 62, 22, 0.24, d * -28) +
      puff(id('f-blush'), cx + d * (apple + 2), cheekY - 2, 78, 48, 0.2, d * -28) +
      puff(id('f-light'), cx + d * (apple - 12), cheekY - 16, 46, 24, d < 0 ? 0.62 : 0.5, d * -20),
  );
  const flush = puff(id('f-blush'), cx, nose.tipY - 4, nose.wingHalf * 1.2, 26, 0.16);
  const lipTop = mouth.cy - mouth.upperH;
  const lipBottom = mouth.cy + mouth.lowerH;
  const mouthArea =
    puff(id('f-shade'), cx, (nose.nostrilY + lipTop) / 2 + 10, 14, 20, 0.2) +
    puff(id('f-shade'), cx, lipBottom + 9, 44, 13, 0.55) +
    puff(id('f-light'), cx - 6, (lipBottom + chinY) / 2 + 4, 58, 28, 0.42);

  // Smile ticks: a soft dimple just outside each mouth corner, with the cheek rolling over it.
  const corner = mouth.line.poly[mouth.line.poly.length - 1] ?? { x: cx + mouth.w / 2, y: mouth.cy };
  const dimples = both((d) => {
    const at = (dx: number, dy: number): string => `${n(cx + d * (corner.x - cx + dx))} ${n(corner.y + dy)}`;
    const tick = (bulge: number, w: number, a: number): string =>
      `<path d="M${at(6, -13)}Q${at(bulge + w, -3)} ${at(4, 11)}Q${at(bulge - w, -2)} ${at(6, -13)}Z" fill="${crease}" fill-opacity="${a}"/>`;
    return (
      puff(id('f-shade'), cx + d * (corner.x - cx + 7), corner.y, 18, 20, 0.5, d * -14) +
      puff(id('f-light'), cx + d * (corner.x - cx + 32), corner.y - 20, 34, 30, 0.22, d * -14) +
      tick(14, 4.2, 0.16) +
      tick(14, 2.2, 0.34)
    );
  });

  return (
    `<defs>${defs}</defs><path d="${outline}" fill="${url(id('form'))}"/>` +
    `<g clip-path="${url(id('face-clip'))}">` +
    jawRim +
    hollows +
    sockets +
    cheekbones +
    apples +
    flush +
    mouthArea +
    dimples +
    `</g>`
  );
}

export const skinLayers: LayerDef[] = [
  {
    id: 'skin',
    z: 20,
    bounds: ({ geo }) => {
      const { x, w } = polyBounds([...geo.ears.left.poly, ...geo.ears.right.poly]);
      const { y, h } = polyBounds([...geo.face.poly, ...geo.neck.poly]);
      return padRect({ x: Math.floor(x), y: Math.floor(y), w: Math.ceil(w), h: Math.ceil(h) }, 4);
    },
    build: (ctx) => {
      const id = (name: string): string => sid(ctx, 'skin', name);
      const { skin } = ctx;
      const dabs = feather(id('f-light'), skin.light) + feather(id('f-shade'), skin.shade) + feather(id('f-blush'), skin.blush);
      return `<defs>${dabs}</defs>${neck(ctx)}${ears(ctx)}${face(ctx)}`;
    },
  },
];
