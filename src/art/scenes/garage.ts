/**
 * The garage and her car: a cosy lit garage behind a roll-up door, and a glossy little car in two
 * halves so she can sit between them (far side, seats and wheel behind her; doors and wheels in front).
 *
 * The car is seen from the side, a touch from the front and above, facing right. Paint, seats and
 * trim take their colours from `ctx.car`, which comes with the outfit. Light falls from the upper
 * left; glossy paint is built from stacked gradients and shapes, never from blur filters.
 *
 * @author Krish Kowli
 */
import { darken, hexToRgb, lighten, mix, rgbToHex } from '../color';
import { softLine } from '../layers/body';
import { FULL_STAGE } from '../layers/common';
import { linear, n, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, CarLook, LayerDef, Point, Rect } from '../types';

/** How the driver sits: her chin, her size as a multiple of the full figure, the top of the door, and the steering wheel she holds. */
export interface Seating {
  chin: Point;
  scale: number;
  sill: number;
  wheel: { x: number; y: number; rx: number; ry: number; deg: number };
}

export const SEATING: Record<CarLook['style'], Seating> = {
  convertible: { chin: { x: 418, y: 620 }, scale: 0.76, sill: 764, wheel: { x: 570, y: 716, rx: 13, ry: 46, deg: 24 } },
  bubble: { chin: { x: 428, y: 616 }, scale: 0.66, sill: 754, wheel: { x: 556, y: 706, rx: 12, ry: 42, deg: 24 } },
};

/** Where the wheels touch the ground. */
const GROUND = 960;
/** The car's box on the stage, with room for its shadow under the wheels. */
export const CAR_BOX: Rect = { x: 70, y: 336, w: 760, h: GROUND + 26 - 336 };

/* Drawing helpers --------------------------------------------------------------------------- */

type Id = (name: string) => string;

/** One decimal is plenty for leaves and petals. */
export const f1 = (v: number): string => String(Math.round(v * 10) / 10);

export const fill = (d: string, color: string, a = 1): string => `<path d="${d}" fill="${color}"${a === 1 ? '' : ` fill-opacity="${n(a)}"`}/>`;
export const line = (d: string, color: string, w: number, a = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(w)}"${a === 1 ? '' : ` stroke-opacity="${n(a)}"`} stroke-linecap="round" stroke-linejoin="round"/>`;
export const oval = (cx: number, cy: number, rx: number, ry: number, color: string, a = 1, turn = 0): string =>
  `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${color}"${a === 1 ? '' : ` fill-opacity="${n(a)}"`}${turn ? ` transform="rotate(${turn} ${n(cx)} ${n(cy)})"` : ''}/>`;

/** Bell-shaped falloff for glows and soft shadows: no visible core, no visible edge. */
export const fade = (c: string, a: number): Stop[] => [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => ({ o: t, c, a: a * (1 - t * t) ** 2 }));

/** A plump heart, `s` wide, centred on (x, y). */
export function heart(x: number, y: number, s: number): string {
  const q = (dx: number, dy: number): string => `${n(x + dx * s)} ${n(y + dy * s)}`;
  return `M${q(0, 0.46)}C${q(-0.16, 0.3)} ${q(-0.5, 0.12)} ${q(-0.5, -0.16)}C${q(-0.5, -0.36)} ${q(-0.36, -0.46)} ${q(-0.24, -0.46)}C${q(-0.12, -0.46)} ${q(-0.03, -0.38)} ${q(0, -0.25)}C${q(0.03, -0.38)} ${q(0.12, -0.46)} ${q(0.24, -0.46)}C${q(0.36, -0.46)} ${q(0.5, -0.36)} ${q(0.5, -0.16)}C${q(0.5, 0.12)} ${q(0.16, 0.3)} ${q(0, 0.46)}Z`;
}

/** A daisy with rounded petals. */
function daisy(x: number, y: number, r: number, petal: string, eye: string, turn = 0, petals = 9): string {
  let out = '';
  for (let i = 0; i < petals; i++) {
    const deg = turn + (i * 360) / petals;
    out += `<ellipse cx="${n(x)}" cy="${n(y - r * 0.64)}" rx="${n(r * 0.24)}" ry="${n(r * 0.38)}" transform="rotate(${n(deg)} ${n(x)} ${n(y)})"/>`;
  }
  return (
    `<g fill="${petal}">${out}</g>` +
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.33)}" fill="${eye}"/>` +
    oval(x - r * 0.08, y - r * 0.1, r * 0.16, r * 0.12, '#FFFFFF', 0.45)
  );
}

/** A four-pointed glint. */
export const twinkle = (x: number, y: number, r: number, a = 1): string =>
  fill(`M${n(x)} ${n(y - r)}Q${n(x + r * 0.1)} ${n(y - r * 0.1)} ${n(x + r)} ${n(y)}Q${n(x + r * 0.1)} ${n(y + r * 0.1)} ${n(x)} ${n(y + r)}Q${n(x - r * 0.1)} ${n(y + r * 0.1)} ${n(x - r)} ${n(y)}Q${n(x - r * 0.1)} ${n(y - r * 0.1)} ${n(x)} ${n(y - r)}Z`, '#FFFFFF', a);

/* Paint and metal --------------------------------------------------------------------------- */

interface Paint {
  glint: string;
  light: string;
  base: string;
  shade: string;
  deep: string;
}

/** Glaze a colour with another, as a shadow does: darker, but never greyer. */
function glaze(c: string, over: string): string {
  const a = hexToRgb(c);
  const b = hexToRgb(over);
  return rgbToHex([(a[0] * b[0]) / 255, (a[1] * b[1]) / 255, (a[2] * b[2]) / 255]);
}

/** Five values of one lacquer: sky in the top, violet in the shade. */
const lacquer = (c: string): Paint => ({
  glint: mix(c, '#FFF6F0', 0.74),
  light: mix(c, '#FFEDE4', 0.34),
  base: c,
  shade: glaze(c, '#D9A6CE'),
  deep: glaze(c, '#8E609C'),
});

/** The same for cloth and cream paint, whose shadows are tan and lilac rather than pink. */
const cloth = (c: string): Paint => ({ ...lacquer(c), shade: glaze(c, '#DCCBD6'), deep: glaze(c, '#A78BA6') });

const INK = '#3A2C4C';
const GOLD: Paint = { glint: '#FFF9E4', light: '#FBE3A4', base: '#EDBC62', shade: '#C98A3E', deep: '#93592F' };
const SILVER: Paint = { glint: '#FFFFFF', light: '#F1ECF7', base: '#CFC7DF', shade: '#9D93BA', deep: '#6D6190' };

/** Polished metal, lit from above, with the dark horizon line that makes it look like metal. */
const metalStops = (m: Paint): Stop[] => [
  { o: 0, c: m.light },
  { o: 0.22, c: m.glint },
  { o: 0.48, c: m.base },
  { o: 0.56, c: m.shade },
  { o: 0.74, c: m.light },
  { o: 1, c: m.shade },
];

interface Car {
  id: Id;
  paint: Paint;
  /** The second fabric or paint: seats, soft top, roof. */
  soft: Paint;
  accent: Paint;
  metal: Paint;
  /** Gradient references shared by every part of one layer. */
  fills: { metal: string; paint: string; soft: string };
}

function makeCar(ctx: ArtContext, layer: string): Car {
  const id: Id = (name) => sid(ctx, layer, name);
  return {
    id,
    paint: lacquer(ctx.car.body),
    soft: cloth(ctx.car.second),
    accent: lacquer(ctx.car.accent),
    metal: ctx.car.style === 'convertible' ? GOLD : SILVER,
    fills: { metal: url(id('metal')), paint: url(id('paint')), soft: url(id('soft')) },
  };
}

/** Gradients every car layer needs. `top` and `sill` are the heights the paint shades between. */
function carDefs({ id, paint, soft, metal }: Car, top: number, sill: number): string {
  return (
    linear(id('metal'), metalStops(metal)) +
    linear(id('paint'), [{ o: 0, c: paint.glint }, { o: 0.09, c: paint.light }, { o: 0.32, c: paint.base }, { o: 0.62, c: mix(paint.base, paint.shade, 0.55) }, { o: 0.86, c: paint.shade }, { o: 1, c: mix(paint.shade, paint.light, 0.4) }], 0, top, 0, sill, true) +
    linear(id('soft'), [{ o: 0, c: lighten(soft.base, 0.6) }, { o: 0.4, c: soft.base }, { o: 1, c: mix(soft.shade, soft.base, 0.45) }]) +
    linear(id('gloss'), [{ o: 0, c: '#FFFBF2', a: 0.72 }, { o: 0.7, c: '#FFF3E6', a: 0.12 }, { o: 1, c: '#FFF3E6', a: 0 }]) +
    linear(id('dim'), [{ o: 0, c: paint.deep, a: 0.62 }, { o: 1, c: paint.deep, a: 0 }])
  );
}

/* Wheels ------------------------------------------------------------------------------------ */

/** Wheel centres and radius. */
const WHEELS: Record<CarLook['style'], { r: number; at: readonly Point[] }> = {
  convertible: { r: 64, at: [{ x: 222, y: GROUND - 64 }, { x: 676, y: GROUND - 64 }] },
  bubble: { r: 60, at: [{ x: 214, y: GROUND - 60 }, { x: 676, y: GROUND - 60 }] },
};

/** The disc in the middle of a wheel: a heart for the convertible, a daisy for the bubble car. */
function hub({ id, paint, soft, accent, metal }: Car, style: CarLook['style'], { x, y }: Point, r: number): string {
  const disc = `<circle cx="${x}" cy="${y}" r="${n(r * 0.54)}" fill="${url(id('disc'))}"/>`;
  if (style === 'bubble') return disc + daisy(x, y + 1.5, r * 0.5, paint.deep, paint.deep, 0, 10) + daisy(x, y, r * 0.5, lighten(soft.base, 0.55), accent.base, 0, 10);
  return (
    disc +
    fill(heart(x, y + 4, r * 0.66), paint.deep, 0.5) +
    fill(heart(x, y + 1, r * 0.66), url(id('metal'))) +
    fill(heart(x, y + 0.5, r * 0.42), mix(paint.base, metal.glint, 0.12)) +
    oval(x - r * 0.11, y - r * 0.08, r * 0.07, r * 0.045, '#FFFFFF', 0.85, -35)
  );
}

function wheelDefs({ id, paint }: Car): string {
  return (
    radial(id('tyre'), [{ o: 0, c: '#5B4A70' }, { o: 0.78, c: '#44355A' }, { o: 0.93, c: '#33264A' }, { o: 1, c: '#241A38' }], 0.5, 0.5, 0.5, 0.42, 0.3) +
    linear(id('white'), [{ o: 0, c: '#E9DCEB' }, { o: 0.35, c: '#FFFBF6' }, { o: 1, c: '#E3D3E6' }]) +
    radial(id('disc'), [{ o: 0, c: paint.light }, { o: 0.6, c: paint.base }, { o: 1, c: paint.shade }], 0.5, 0.5, 0.55, 0.4, 0.28) +
    linear(id('well'), [{ o: 0, c: '#241737', a: 0.8 }, { o: 0.42, c: '#241737', a: 0.12 }, { o: 0.6, c: '#241737', a: 0 }])
  );
}

function wheel(car: Car, style: CarLook['style'], at: Point, r: number): string {
  const { x, y } = at;
  const disc = (k: number, f: string): string => `<circle cx="${x}" cy="${y}" r="${n(r * k)}" fill="${f}"/>`;
  return (
    disc(1, url(car.id('tyre'))) +
    line(`M${n(x - r * 0.8)} ${n(y + r * 0.44)}A${n(r * 0.915)} ${n(r * 0.915)} 0 0 0 ${n(x + r * 0.7)} ${n(y + r * 0.59)}`, '#8A78A6', 2.4, 0.55) +
    disc(0.81, '#2C2041') +
    disc(0.79, url(car.id('white'))) +
    disc(0.645, mix(car.metal.deep, INK, 0.4)) +
    disc(0.625, car.fills.metal) +
    hub(car, style, at, r) +
    disc(1, url(car.id('well')))
  );
}

/* Shared details ---------------------------------------------------------------------------- */

/** A round headlight made up like an eye: painted lid, liner and curled lashes. */
function headlight(car: Car, x: number, y: number, rx: number, ry: number): string {
  const { id, metal, paint, fills } = car;
  const lidY = 0.12;
  const ex = Math.sqrt(1 - lidY * lidY) * rx;
  const ey = y - lidY * ry;
  const lid = `M${n(x - ex)} ${n(ey)}A${rx} ${ry} 0 0 1 ${n(x + ex)} ${n(ey)}Q${n(x + rx * 0.1)} ${n(ey + ry * 0.24)} ${n(x - ex)} ${n(ey)}Z`;
  // Lashes leave the rim straight out, then curl up.
  const lash = (deg: number, len: number): string => {
    const a = (deg * Math.PI) / 180;
    const bx = x + Math.cos(a) * (rx + 3);
    const by = y + Math.sin(a) * (ry + 3);
    return `M${n(bx)} ${n(by)}Q${n(bx + Math.cos(a) * len * 0.8)} ${n(by + Math.sin(a) * len * 0.5)} ${n(bx + Math.cos(a) * len + 3)} ${n(by + Math.sin(a) * len * 0.8 - len * 0.42)}`;
  };
  return (
    `<defs>` +
    radial(id('lens'), [{ o: 0, c: '#FFFFFF' }, { o: 0.35, c: '#FFF6D2' }, { o: 0.75, c: '#FFDF94' }, { o: 1, c: '#E7A65C' }], 0.5, 0.5, 0.55, 0.55, 0.62) +
    linear(id('lid'), [{ o: 0, c: paint.glint }, { o: 0.4, c: paint.light }, { o: 1, c: paint.base }]) +
    `</defs>` +
    line([[-122, 17], [-92, 21], [-62, 23], [-32, 22]].map(([d = 0, l = 0]) => lash(d, l)).join(''), INK, 6) +
    oval(x, y, rx + 6, ry + 6, metal.deep, 0.55) +
    oval(x - 1, y - 1, rx + 5, ry + 5, fills.metal) +
    oval(x, y, rx, ry, url(id('lens'))) +
    line(`M${n(x - rx * 0.4)} ${n(y + ry * 0.2)}V${n(y + ry * 0.78)}M${x} ${n(y + ry * 0.24)}V${n(y + ry * 0.86)}M${n(x + rx * 0.4)} ${n(y + ry * 0.2)}V${n(y + ry * 0.78)}`, '#F2B765', 1.6, 0.6) +
    fill(lid, url(id('lid'))) +
    line(`M${n(x - ex)} ${n(ey)}Q${n(x + rx * 0.1)} ${n(ey + ry * 0.24)} ${n(x + ex)} ${n(ey)}`, INK, 3.4) +
    oval(x - rx * 0.35, y + ry * 0.38, rx * 0.17, ry * 0.15, '#FFFFFF', 0.95)
  );
}

/** The car's own shadow: wide and soft on the ground, dark where the body is low, darkest under each tyre. */
const floorShadow = (id: Id, wheels: readonly Point[]): string =>
  `<defs>${radial(id('floor'), fade('#3B2358', 0.62))}${radial(id('contact'), fade('#241238', 0.95))}</defs>` +
  oval(456, GROUND - 6, 372, 30, url(id('floor'))) + oval(450, GROUND - 14, 330, 22, url(id('floor'))) +
  wheels.map((q) => oval(q.x + 34, GROUND - 8, 66, 9, url(id('contact')), 0.7) + oval(q.x + 4, GROUND - 1, 54, 10, url(id('contact')))).join('');

/** One soft dab on the bodywork: centre, radii, strength and lean. */
type Dab = readonly [x: number, y: number, rx: number, ry: number, a: number, deg: number];

interface Bodywork {
  outline: string;
  /** The top edge, where the low sun catches it. */
  crown: string;
  /** Foot of the paint, and the wheels it folds around. */
  sill: number;
  wheels: readonly Point[];
  lights: readonly Dab[];
  shades: readonly Dab[];
}

/** What makes lacquer look painted instead of cut out: soft light on every swell, shade in every hollow, dusk coming up off the road and a warm rim along the crown. */
function modelled({ id, paint }: Car, b: Bodywork): string {
  const dab = (name: string) => ([x, y, rx, ry, a, deg]: Dab): string => oval(x, y, rx, ry, url(id(name)), a, deg);
  const road = mix(paint.light, '#FFC9A6', 0.45);
  return (
    `<defs><clipPath id="${id('body')}"><path d="${b.outline}"/></clipPath>` +
    radial(id('swell'), fade(mix(paint.glint, paint.light, 0.4), 1)) + radial(id('hollow'), fade(paint.deep, 1)) +
    radial(id('arch'), [{ o: 0, c: paint.deep, a: 0.75 }, { o: 0.72, c: paint.deep, a: 0.75 }, { o: 0.86, c: paint.deep, a: 0.24 }, { o: 1, c: paint.deep, a: 0 }]) +
    linear(id('bounce'), [{ o: 0, c: road, a: 0 }, { o: 0.45, c: road, a: 0.1 }, { o: 1, c: road, a: 0.6 }], 0, b.sill - 74, 0, b.sill, true) +
    `</defs><g clip-path="${url(id('body'))}">` +
    b.shades.map(dab('hollow')).join('') + b.wheels.map((q) => oval(q.x, q.y + 8, 112, 106, url(id('arch')))).join('') +
    b.lights.map(dab('swell')).join('') +
    `<rect x="${CAR_BOX.x}" y="${b.sill - 74}" width="${CAR_BOX.w}" height="80" fill="${url(id('bounce'))}"/>` +
    softLine(id('rim'), b.crown, '#FFE9BF', 5, 0.85, 1.6, 5) +
    `</g>`
  );
}

/** A big satin bow on the bonnet: the car is a present, until she drives it. */
function giftBow(id: Id, accent: Paint, x: number, y: number, k: number): string {
  const loop = 'M0 2C-12 -30 -50 -50 -66 -34C-80 -16 -52 16 0 8Z';
  const hollow = 'M-12 -3C-24 -22 -46 -34 -55 -26C-60 -14 -40 -1 -12 1Z';
  const tail = 'M-6 4C-14 22 -36 28 -46 54L-31 49L-22 60C-16 38 4 26 8 6Z';
  const half = (flip: 1 | -1, tone: string): string =>
    `<g transform="scale(${flip} 1)">` +
    fill(tail, url(id('satin'))) + line('M-4 12C-14 28 -26 34 -34 50', accent.glint, 3, 0.55) + line('M2 14C-4 30 -18 38 -25 54', accent.deep, 2.4, 0.4) +
    fill(loop, url(id(tone))) + fill(hollow, accent.deep, 0.7) + line('M-10 -9C-24 -32 -48 -43 -60 -32', accent.glint, 4, 0.75) + line('M-10 4C-30 8 -50 0 -61 -14', accent.deep, 2.4, 0.4) +
    `</g>`;
  return (
    `<defs>${linear(id('satin'), [{ o: 0, c: accent.light }, { o: 0.4, c: accent.base }, { o: 1, c: accent.shade }])}` +
    radial(id('puffed'), [{ o: 0, c: accent.glint }, { o: 0.5, c: accent.light }, { o: 1, c: accent.base }], 0.5, 0.5, 0.62, 0.4, 0.24) +
    radial(id('puffedDim'), [{ o: 0, c: accent.light }, { o: 0.55, c: accent.base }, { o: 1, c: accent.shade }], 0.5, 0.5, 0.62, 0.42, 0.24) + radial(id('bowFall'), fade('#6A2A5C', 0.55)) + `</defs>` +
    `<g transform="translate(${x} ${y}) scale(${k})">` +
    oval(6, 18, 82, 34, url(id('bowFall'))) + half(-1, 'puffedDim') + half(1, 'puffed') +
    fill('M-13 -8C-17 2 -15 12 -9 15C-2 18 8 17 13 12C17 3 15 -7 10 -11C3 -14 -7 -13 -13 -8Z', url(id('puffed'))) + line('M-5 -9C-7 0 -6 7 -3 13M5 -10C7 -2 7 6 4 13', accent.shade, 2, 0.8) +
    `</g>`
  );
}

/** The steering wheel on its column, seen almost edge on. */
const steering = ({ soft }: Car, { x, y, rx, ry, deg }: Seating['wheel']): string =>
  line(`M${x + 2} ${y + 2}L${x + 46} ${y + 34}`, INK, 9) +
  `<g transform="rotate(${deg} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${soft.deep}" stroke-width="10"/><ellipse cx="${x - 1}" cy="${y - 1}" rx="${rx}" ry="${ry}" fill="none" stroke="${lighten(soft.base, 0.3)}" stroke-width="6.5"/>${line(`M${x - 1} ${y}V${y + ry}M${x - 1} ${y}L${x - rx + 2} ${y - ry * 0.5}`, lighten(soft.base, 0.1), 5)}</g>`;

/* The convertible --------------------------------------------------------------------------- */

const CONV = {
  /** Whole body: a kicked-up tail, a dipped door, a long bonnet. */
  body:
    'M106 882C92 858 90 812 102 778C108 762 114 750 128 741C156 732 194 727 238 727C280 728 306 732 326 742C346 754 356 769 392 772C430 776 492 776 530 772C572 768 592 752 618 738C652 727 694 725 730 738C770 751 796 778 804 814C809 840 808 868 798 888C794 898 788 903 778 903L752 903A76 78 0 0 0 600 903L300 903C296 868 266 851 222 851C178 851 148 868 144 903L122 903C113 901 109 893 106 882Z',
  /** Rear fender: a teardrop hung over the wheel. */
  rear: 'M106 882C92 858 90 812 102 778C108 762 118 752 134 748C176 740 214 740 246 750C306 770 344 830 356 903L300 903C296 868 266 851 222 851C178 851 148 868 144 903L122 903C113 901 109 893 106 882Z',
  /** Front fender: rises over the wheel, then one long sweep down along the door. */
  front:
    'M804 814C796 780 768 756 730 748C694 742 656 748 624 768C584 794 556 832 508 858C466 880 414 892 356 896L356 903L600 903A76 78 0 0 1 752 903L778 903C788 903 794 898 798 888C808 868 809 840 804 814Z',
  /** Its trim line, stopping short of the headlight. */
  sweep: 'M744 752C740 750 735 749 730 748C694 742 656 748 624 768C584 794 556 832 508 858C466 880 414 892 366 896',
  crown: 'M94 812C94 790 98 768 112 752C132 736 194 727 238 727C280 728 306 732 326 742M618 738C652 727 694 725 730 738C770 751 796 778 804 814',
  rearEdge: 'M134 748C176 740 214 740 246 750C306 770 344 830 356 903',
  /** The padded edge of the cockpit, cut down at the door. */
  roll: 'M346 748C358 755 370 764 392 766C432 770 492 770 530 766C572 762 592 747 620 734',
} as const;

function convertibleBack(car: Car): string {
  const { id, paint, soft, metal, fills, accent } = car;
  const seat = (dx: number, dy: number, dim: number): string => {
    const at = (d: string): string => `<g transform="translate(${dx} ${dy})">${d}</g>`;
    const c = (v: string): string => mix(v, '#7A5A8E', dim);
    return at(
      fill('M296 790C290 738 292 688 306 664C318 646 350 644 364 660C380 684 386 740 392 790Z', c(soft.shade)) +
        fill('M300 790C294 738 296 690 309 667C320 651 348 650 360 664C374 688 380 740 384 790Z', dim ? c(soft.base) : fills.soft) +
        line('M322 664C314 700 316 750 320 790M344 663C346 700 350 750 356 790', c(soft.shade), 2.6, 0.65) +
        line('M300 760C294 724 296 690 309 667C320 651 348 650 360 664C370 682 376 712 379 740', c(paint.base), 4.5),
    );
  };
  return (
    `<defs>${carDefs(car, 700, 800)}` +
    linear(id('glass'), [{ o: 0, c: '#FFFFFF', a: 0.62 }, { o: 0.5, c: '#CFEAF6', a: 0.34 }, { o: 1, c: '#E9D7F7', a: 0.46 }], 560, 600, 640, 740, true) +
    linear(id('boot'), [{ o: 0, c: lighten(soft.base, 0.5) }, { o: 0.45, c: soft.base }, { o: 1, c: soft.shade }]) +
    linear(id('cabin'), [{ o: 0, c: mix(soft.shade, soft.base, 0.5) }, { o: 1, c: mix(soft.deep, paint.deep, 0.4) }], 0, 726, 0, 790, true) +
    `</defs>` +
    floorShadow(id, WHEELS.convertible.at) +
    // Far wheels and the underside, almost lost in shadow.
    fill('M170 890H740V920C680 928 230 928 170 920Z', '#33244B') +
    oval(712, 900, 52, 50, '#33244B') + oval(258, 900, 52, 50, '#33244B') +
    // Far side of the cabin.
    fill('M300 742C400 726 540 724 660 728L668 800H300Z', url(id('cabin'))) +
    line('M304 741C400 724 540 722 660 726', paint.base, 9) +
    line('M304 738C400 721 540 719 660 723', paint.glint, 2.4, 0.8) +
    seat(84, -14, 0.24) +
    // Antenna with a heart.
    line('M156 742C152 696 146 652 136 606', metal.shade, 4) + line('M155 742C151 696 145 652 135 606', metal.light, 1.8) +
    fill(heart(134, 588, 40), mix(accent.shade, paint.base, 0.6)) + fill(heart(133, 586, 36), paint.base) + oval(126, 578, 6, 4, '#FFFFFF', 0.8, -35) +
    // Folded soft top.
    fill('M196 748C194 712 222 690 262 684C300 679 334 688 342 706C348 722 344 740 338 750Z', url(id('boot'))) +
    line('M206 730C216 706 250 696 288 694C312 693 330 700 338 712M210 742C226 722 258 714 292 713C314 712 330 718 338 728', soft.deep, 2.6, 0.42) +
    line('M214 716C230 698 262 690 296 690', '#FFFFFF', 4, 0.8) +
    line('M250 687C242 706 242 726 246 746', paint.shade, 9) + line('M249 687C241 706 241 726 245 746', paint.base, 6) +
    `<circle cx="244" cy="713" r="4.6" fill="${metal.base}"/><circle cx="243" cy="712" r="2" fill="${metal.glint}"/>` +
    seat(34, 0, 0) +
    // Dashboard, steering wheel with a heart, and the wraparound windscreen.
    fill('M582 760C590 730 612 716 644 717L666 726L670 776H582Z', paint.shade) + fill('M586 750C594 728 614 718 644 719L664 727C634 722 606 730 592 752Z', paint.light) +
    steering(car, SEATING.convertible.wheel) + fill(heart(570, 716, 24), fills.metal) +
    fill('M628 742C618 688 601 624 579 560C590 552 612 549 622 553C644 614 660 678 672 736Z', url(id('glass'))) +
    fill('M604 634L628 566L637 594L614 668Z', '#FFFFFF', 0.55) + fill('M618 688L642 612L647 630L625 706Z', '#FFFFFF', 0.4) +
    line('M622 553C644 614 660 678 672 736', metal.shade, 6) + line('M621 553C643 614 659 678 671 736', metal.light, 2.6) +
    // Mirror with two felt hearts swinging from it.
    line('M596 576L590 608M598 576L606 604', metal.shade, 2) +
    fill(heart(589, 617, 20), paint.base) + fill(heart(607, 613, 18), accent.base) +
    fill('M576 570C576 562 612 558 616 564C620 572 614 580 602 582C588 584 576 580 576 570Z', fills.metal) + fill('M581 570C584 565 608 562 612 566C608 570 590 574 581 570Z', '#EAF6FB')
  );
}

function convertibleFront(car: Car): string {
  const { id, paint, soft, metal, fills } = car;
  const { r, at } = WHEELS.convertible;
  return (
    `<defs>${carDefs(car, 726, 903)}${wheelDefs(car)}` +
    linear(id('fender'), [{ o: 0, c: paint.glint }, { o: 0.1, c: paint.light }, { o: 0.36, c: paint.base }, { o: 0.6, c: paint.base }, { o: 0.72, c: mix(paint.base, paint.shade, 0.7) }, { o: 0.9, c: paint.shade }, { o: 1, c: mix(paint.shade, paint.light, 0.45) }], 0, 742, 0, 903, true) +
    linear(id('door'), [{ o: 0, c: paint.light }, { o: 0.25, c: paint.base }, { o: 0.75, c: paint.shade }, { o: 1, c: paint.deep }], 0, 744, 0, 896, true) +
    linear(id('roll'), [{ o: 0, c: lighten(soft.base, 0.6) }, { o: 0.6, c: soft.base }, { o: 1, c: mix(soft.base, soft.shade, 0.6) }], 320, 734, 560, 776, true) +
    `</defs>` +
    // Wheel arches, then the wheels, then the body over them.
    fill('M594 902A82 82 0 0 1 758 902ZM138 902C142 862 176 846 222 846C268 846 302 862 306 902Z', '#2B1D42') +
    at.map((q) => wheel(car, 'convertible', q, r)).join('') +
    fill('M286 896H610V912C560 918 340 918 286 912Z', mix(paint.deep, '#2B1D42', 0.5)) +
    fill(CONV.body, url(id('door'))) +
    // Bonnet and rear deck catch the sky.
    fill('M618 738C652 727 694 725 730 738C746 743 760 751 771 762C730 742 676 738 632 758C618 766 608 776 598 786C600 768 606 752 618 738Z', fills.paint) +
    fill('M128 741C156 732 194 727 238 727C280 728 306 732 326 742C334 747 340 752 346 757C316 754 284 750 250 750C210 738 160 742 128 741Z', fills.paint) +
    // Door seams and handle.
    line('M362 768C370 800 372 840 360 880M584 762C578 790 566 812 546 832', paint.deep, 2.6, 0.6) +
    line('M365 769C373 800 375 840 364 876M587 762C581 790 569 812 550 830', paint.glint, 1.4, 0.45) +
    // Shadow the fenders cast on the door, then the fenders.
    line(CONV.sweep, paint.deep, 13, 0.14) + line(CONV.sweep, paint.deep, 8, 0.22) +
    fill(CONV.rear, url(id('fender'))) + fill(CONV.front, url(id('fender'))) +
    modelled(car, {
      outline: CONV.body,
      crown: CONV.crown,
      sill: 903,
      wheels: at,
      lights: [[196, 768, 96, 24, 0.7, -4], [690, 766, 92, 24, 0.7, 6], [452, 806, 110, 26, 0.4, 0], [590, 834, 64, 14, 0.45, -38], [300, 830, 16, 60, 0.35, -24]],
      shades: [[98, 850, 34, 70, 0.55, 0], [350, 872, 60, 40, 0.4, 0], [566, 806, 60, 22, 0.35, -40], [804, 850, 30, 60, 0.55, 0]],
    }) +
    line(CONV.rearEdge, paint.deep, 2.4, 0.45) +
    line(CONV.sweep, metal.deep, 6.5, 0.75) + line(CONV.sweep, metal.base, 4.6) + line('M716 744C686 741 654 748 624 767C584 793 556 831 508 857C478 873 440 883 402 889', metal.glint, 1.8) +
    // Gloss.
    fill('M122 770C140 752 196 746 238 757C262 764 282 778 296 798C264 772 204 758 150 772C128 780 116 796 112 814C110 796 112 780 122 770Z', url(id('gloss'))) +
    fill('M640 772C666 754 706 748 742 762C756 768 766 776 772 786C744 768 694 764 656 784C620 806 596 838 556 858C586 830 610 796 640 772Z', url(id('gloss'))) +
    line('M366 895H596M306 895C300 862 268 844 222 844C190 844 164 852 150 870M757 896A81 83 0 0 0 595 896', paint.light, 2.6, 0.55) +
    line('M124 806C140 790 186 778 230 788C262 796 286 814 302 838', paint.glint, 4, 0.42) + line('M652 798C678 782 712 780 742 794', paint.glint, 4, 0.42) +
    // Cockpit roll, cream piping round the opening.
    `<g transform="translate(0 7)">${line(CONV.roll, paint.deep, 13, 0.32)}</g>` +
    line(CONV.roll, soft.shade, 15) + `<g transform="translate(0 -1)">${line(CONV.roll, url(id('roll')), 12.5)}</g>` + `<g transform="translate(-0.5 -4)">${line(CONV.roll, '#FFFFFF', 2.8, 0.75)}</g>` +
    // Handle, heart mirror, near windscreen post.
    fill('M388 811C388 804 394 801 404 801H432C440 801 444 805 444 810C444 816 438 819 428 819H402C392 819 388 817 388 811Z', paint.deep, 0.45) +
    fill('M386 807C386 801 392 798 402 798H430C438 798 442 802 442 807C442 812 436 815 426 815H400C390 815 386 812 386 807Z', fills.metal) +
    line('M629 742C619 688 602 624 580 560', metal.deep, 9.5) + line('M628 742C618 688 601 624 579 560', metal.base, 7) + line('M626 738C616 686 599 623 578 561', metal.glint, 2.4) +
    line('M579 560C590 552 610 549 622 553', metal.base, 6) + line('M580 558C591 551 610 548 621 551', metal.glint, 2) +
    line('M622 742L642 714', metal.shade, 6) +
    fill(heart(648, 704, 38), metal.deep) + fill(heart(647, 702, 36), fills.metal) + fill(heart(647, 702, 25), '#EAF6FB') + fill('M638 698L648 692L652 700L642 708Z', '#FFFFFF', 0.9) +
    // Nose: grille edge, headlight, bumpers, heart tail light.
    fill('M797 812C811 826 812 852 804 872C793 856 790 830 797 812Z', metal.deep) + line('M799 822H802M798 832H804.5M798 842H805.5M799 852H804.5M802 861H803', metal.light, 4) +
    headlight(car, 772, 796, 21, 27) +
    fill('M756 878C782 884 800 878 812 862C820 864 822 872 818 880C806 898 782 904 756 898C750 892 750 884 756 878Z', metal.deep) + fill('M756 875C782 881 800 875 812 859C820 861 822 869 818 877C806 895 782 900 756 894C750 889 750 881 756 875Z', fills.metal) +
    fill('M142 878C120 884 104 878 92 862C84 864 82 872 86 880C98 898 118 904 142 898C148 892 148 884 142 878Z', metal.deep) + fill('M142 875C120 881 104 875 92 859C84 861 82 869 86 877C98 895 118 900 142 894C148 889 148 881 142 875Z', fills.metal) +
    fill(heart(117, 812, 30), metal.deep) + fill(heart(116, 811, 28), fills.metal) + fill(heart(116, 811, 19), '#FF5A5F') + oval(112, 806, 3.4, 2.4, '#FFFFFF', 0.9, -35) +
    twinkle(166, 762, 17) + twinkle(690, 764, 20) + twinkle(720, 790, 8, 0.9)
  );
}

/* The bubble car ---------------------------------------------------------------------------- */

const BUB = {
  /** Everything below the windows: an egg with a stubby bonnet. */
  body:
    'M106 898C88 884 80 846 86 804C90 772 102 752 122 742L656 738C708 736 758 750 786 790C808 822 816 862 804 890C800 899 790 905 778 905L750 905A76 78 0 0 0 602 905L288 905A76 78 0 0 0 140 905L122 905Q112 904 106 898Z',
  /** Roof, pillars and window frames, windows left open. */
  dome: 'M122 746C128 656 150 560 200 496C244 440 316 420 390 420C474 420 540 440 578 494C620 558 646 648 662 744Z',
  doorWindow: 'M322 742V500C322 472 334 459 360 457H470C512 457 540 478 558 514C590 578 610 660 624 742Z',
  rearWindow: 'M292 742V506C292 478 276 471 252 488C204 524 174 622 162 742Z',
} as const;

function bubbleBack(car: Car): string {
  const { id, paint, soft, metal, accent, fills } = car;
  const lining = mix(soft.shade, '#B892CC', 0.32);
  return (
    `<defs>${carDefs(car, 700, 800)}` +
    linear(id('lining'), [{ o: 0, c: mix(lining, '#7F5FA6', 0.4) }, { o: 1, c: lining }], 0, 432, 0, 744, true) +
    linear(id('glass'), [{ o: 0, c: '#FFFFFF', a: 0.42 }, { o: 0.5, c: '#CFEAF6', a: 0.2 }, { o: 1, c: '#E9D7F7', a: 0.32 }], 300, 450, 560, 740, true) +
    linear(id('seat'), [{ o: 0, c: paint.light }, { o: 0.5, c: paint.base }, { o: 1, c: paint.shade }]) +
    `</defs>` +
    floorShadow(id, WHEELS.bubble.at) +
    fill('M170 890H740V920C680 928 230 928 170 920Z', '#33244B') +
    oval(710, 902, 48, 48, '#33244B') + oval(248, 902, 48, 48, '#33244B') +
    // Far side of the cabin, its windows showing the world beyond.
    `<path fill-rule="evenodd" d="M150 748C158 660 174 564 214 504C254 446 322 432 392 432C470 432 532 446 568 498C610 562 636 648 654 748ZM346 728V500C346 480 356 473 374 473H474C512 473 536 490 552 522C580 580 598 654 610 728ZM310 728V506C310 490 296 485 280 496C240 526 208 616 198 728Z" fill="${url(id('lining'))}"/>` +
    fill('M346 728V500C346 480 356 473 374 473H474C512 473 536 490 552 522C580 580 598 654 610 728ZM310 728V506C310 490 296 485 280 496C240 526 208 616 198 728Z', url(id('glass'))) +
    // The windscreen, wrapping round to the far pillar.
    fill('M536 450C608 484 658 606 686 742H640Z', url(id('glass'))) + fill('M612 540L624 550L654 636L650 654Z', '#FFFFFF', 0.6) + line('M536 450C608 484 658 606 686 742', soft.shade, 10) + line('M535 449C607 483 657 605 685 742', lighten(soft.base, 0.3), 6) +
    // Back seat, driver's seat, dashboard and steering wheel.
    fill('M176 760C172 714 178 690 198 680C230 668 272 672 288 684C298 694 300 720 300 760Z', url(id('seat'))) + line('M214 682C208 706 208 730 212 752M248 678C246 704 248 730 250 752', paint.deep, 2.4, 0.4) +
    fill('M296 766C290 712 292 662 306 638C318 620 352 618 366 634C382 658 388 716 392 766Z', paint.deep) +
    fill('M300 766C294 712 296 664 309 641C320 625 350 624 362 638C376 662 382 716 386 766Z', url(id('seat'))) +
    line('M300 736C294 700 296 664 309 641C320 625 350 624 362 638C372 654 378 686 381 716', lighten(soft.base, 0.3), 4.5) +
    fill('M578 756C584 726 606 712 640 716L660 756Z', paint.shade) + fill('M582 740C590 722 610 714 640 718L646 728C620 720 598 726 586 744Z', paint.light) +
    steering(car, SEATING.bubble.wheel) + `<circle cx="557" cy="706" r="9" fill="${accent.base}"/>` +
    // Mirror with a daisy on a string.
    line('M562 530L558 566', metal.shade, 2) + daisy(557, 578, 15, '#FFFFFF', accent.base, 10, 8) +
    fill('M540 522C540 514 572 510 578 516C582 524 576 532 564 534C552 536 540 532 540 522Z', fills.metal) + fill('M545 522C548 517 570 514 574 518C570 522 554 526 545 522Z', '#EAF6FB')
  );
}

/** A picnic for the roof: a wicker basket under a checked cloth, a rolled blanket, a few daisies. */
function picnic(car: Car): string {
  const { id, paint, soft, accent, metal, fills } = car;
  const straw = '#E2B36C';
  const strawDark = '#B57D3C';
  let weave = '';
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 9; k++) {
      const x = 338 + k * 13.4 + (row % 2) * 6.7;
      const y = 446 + row * 9;
      weave += `M${n(x)} ${y}q3.4 4.4 6.8 0`;
    }
  }
  return (
    `<defs>` +
    linear(id('straw'), [{ o: 0, c: lighten(straw, 0.35) }, { o: 0.45, c: straw }, { o: 1, c: mix(straw, strawDark, 0.75) }]) +
    linear(id('roll'), [{ o: 0, c: lighten(accent.base, 0.45) }, { o: 0.45, c: accent.base }, { o: 1, c: accent.shade }]) +
    `</defs>` +
    // Flowers standing up behind the basket.
    line('M352 442C346 428 342 420 336 414M442 442C450 430 456 424 464 420M452 446C464 440 472 440 482 442', '#5E9E72', 3.4) +
    daisy(334, 420, 19, '#FFFFFF', accent.base, 12) + daisy(466, 422, 17, '#FFFFFF', accent.base, 30) + daisy(484, 446, 13, '#FFE3E8', accent.base, 0, 8) +
    // Rolled blanket.
    fill('M238 448H320V482H238C224 482 220 474 220 465C220 456 226 448 238 448Z', url(id('roll'))) + line('M270 449V481M284 449V481', '#FFFFFF', 4, 0.75) + line('M256 449V481M298 449V481', paint.base, 3.4, 0.9) +
    `<circle cx="236" cy="465" r="16.5" fill="${accent.light}"/>` + line('M236 465C236 460 243 460 243 466C243 474 230 474 229 465C229 455 242 452 247 459', accent.shade, 2.6) +
    // Basket, cloth and handle.
    line('M352 440C358 408 440 408 446 440', strawDark, 9) + line('M352 439C358 407 440 407 446 439', lighten(straw, 0.25), 5) +
    fill('M330 440H468L456 484C454 488 450 489 446 489H352C348 489 344 488 342 484Z', url(id('straw'))) + line(weave, strawDark, 2.4, 0.7) +
    fill('M322 432C322 428 326 426 332 426H466C472 426 476 428 476 432L470 444L450 468L430 446L399 474L368 446L348 468L328 444Z', lighten(soft.base, 0.4)) +
    line('M328 436H470M349 429V460M399 429V466M449 429V460', paint.base, 5, 0.45) + line('M374 429V448M424 429V448M334 445H464', paint.base, 5, 0.3) +
    // Rack.
    line('M258 508V494M524 512V494', metal.shade, 6) + line('M258 506V494M524 510V494', metal.light, 2.6) +
    fill('M222 489C222 485 224 484 228 484H534C539 484 541 486 541 489C541 493 539 495 534 495H228C224 495 222 493 222 489Z', fills.metal)
  );
}

function bubbleFront(car: Car): string {
  const { id, paint, soft, accent, metal, fills } = car;
  const { r, at } = WHEELS.bubble;
  const arch = (x: number): string => `M${x - 86} 905C${x - 90} 846 ${x - 52} 808 ${x} 808C${x + 52} 808 ${x + 90} 846 ${x + 86} 905`;
  return (
    `<defs>${carDefs(car, 738, 905)}${wheelDefs(car)}` +
    linear(id('dome'), [{ o: 0, c: '#FFFFFF' }, { o: 0.22, c: lighten(soft.base, 0.35) }, { o: 0.6, c: soft.base }, { o: 1, c: mix(soft.shade, soft.base, 0.35) }], 0, 418, 0, 746, true) +
    linear(id('pane'), [{ o: 0, c: '#FFFFFF', a: 0.5 }, { o: 0.55, c: '#CDEBF2', a: 0.3 }, { o: 1, c: '#DCCBF0', a: 0.46 }], 160, 480, 300, 742, true) +
    linear(id('flare'), [{ o: 0, c: paint.light }, { o: 0.25, c: paint.base }, { o: 0.75, c: mix(paint.base, paint.shade, 0.7) }, { o: 1, c: paint.shade }], 0, 806, 0, 905, true) +
    `</defs>` +
    `<g transform="translate(53 3.5) scale(0.86)">${picnic(car)}</g>` +
    fill('M594 904A82 82 0 0 1 758 904ZM132 904A82 82 0 0 1 296 904Z', '#2B1D42') +
    at.map((q) => wheel(car, 'bubble', q, r)).join('') +
    fill('M286 898H610V912C560 918 340 918 286 912Z', mix(paint.deep, '#2B1D42', 0.5)) +
    // Roof and window frames.
    fill(BUB.rearWindow, url(id('pane'))) + fill('M174 716L230 526L252 504L194 730Z', '#FFFFFF', 0.5) + fill('M206 734L266 500L277 498L220 736Z', '#FFFFFF', 0.34) +
    `<path fill-rule="evenodd" d="${BUB.dome}${BUB.doorWindow}${BUB.rearWindow}" fill="${url(id('dome'))}"/>` +
    // The roof is an egg: lit on the crown, dusk on its far shoulder, a last bit of sun along the edge.
    `<defs><clipPath id="${id('shell')}"><path clip-rule="evenodd" d="${BUB.dome}${BUB.doorWindow}${BUB.rearWindow}"/></clipPath>${radial(id('lit'), fade('#FFFFFF', 1))}${radial(id('shy'), fade(soft.deep, 1))}</defs>` +
    `<g clip-path="${url(id('shell'))}">${oval(640, 640, 70, 170, url(id('shy')), 0.75, -18)}${oval(140, 690, 40, 110, url(id('shy')), 0.4, 14)}${oval(307, 610, 34, 150, url(id('shy')), 0.3)}${oval(330, 446, 170, 30, url(id('lit')), 0.9, -4)}${softLine(id('shellRim'), 'M480 430C520 438 556 462 578 494C620 558 646 648 662 744', '#FFD9A0', 6, 0.9, 2, 5)}</g>` +
    line(`${BUB.doorWindow}${BUB.rearWindow}`, mix(paint.deep, INK, 0.3), 4.5, 0.85) + line(`${BUB.doorWindow}${BUB.rearWindow}`, metal.light, 1.8) +
    fill('M212 498C252 446 320 431 390 431C464 431 524 446 556 488C518 456 460 443 390 443C322 443 260 456 212 498Z', '#FFFFFF', 0.95) +
    line('M126 736C133 652 156 560 203 503', '#FFFFFF', 3, 0.7) + line('M580 506C618 568 642 648 656 734', soft.deep, 3, 0.35) +
    line('M307 460V742', soft.deep, 2, 0.45) +
    // Body.
    fill(BUB.body, fills.paint) +
    line('M320 748C318 800 320 850 332 896M618 748C612 786 604 812 596 836', paint.deep, 2.6, 0.6) + line('M323 750C321 800 323 850 335 894M621 750C615 786 607 812 599 834', paint.glint, 1.4, 0.45) +
    fill(`${arch(676)}L752 905A76 78 0 0 0 602 905Z`, url(id('flare'))) + fill(`${arch(214)}L288 905A76 78 0 0 0 140 905Z`, url(id('flare'))) +
    line(arch(676), paint.deep, 2.4, 0.32) + line(arch(214), paint.deep, 2.4, 0.32) +
    modelled(car, {
      outline: BUB.body,
      crown: 'M90 800C92 772 104 752 122 742M656 738C708 736 758 750 786 790C798 806 804 824 806 842',
      sill: 905,
      wheels: at,
      lights: [[204, 830, 66, 13, 0.55, -5], [668, 830, 62, 13, 0.55, -3], [470, 780, 150, 22, 0.5, 0], [180, 776, 90, 20, 0.6, -6], [712, 764, 74, 18, 0.65, 14]],
      shades: [[88, 860, 30, 66, 0.5, 0], [330, 880, 70, 34, 0.4, 0], [570, 880, 60, 34, 0.4, 0], [810, 858, 26, 60, 0.5, 0]],
    }) +
    // Gloss.
    fill('M104 790C112 768 130 761 160 759C214 757 262 757 304 758C250 764 176 772 138 790C116 800 106 816 104 836C98 820 98 804 104 790Z', url(id('gloss'))) + fill('M328 758C420 755 520 754 610 755C606 764 603 770 598 776C510 766 420 764 328 768Z', url(id('gloss')), 0.85) + fill('M628 754C680 750 728 758 758 782C728 772 676 768 620 776C624 768 626 760 628 754Z', url(id('gloss'))) +
    // Pinstripe and chrome belt.
    line('M94 806C200 796 460 794 604 798', accent.base, 5) + line('M94 804C200 794 460 792 604 796', accent.glint, 1.6, 0.9) +
    line('M122 746C300 742 520 740 664 742', metal.deep, 9.5, 0.7) + line('M122 744C300 740 520 738 664 740', metal.base, 7) + line('M122 742.5C300 738.5 520 736.5 664 738.5', metal.glint, 2.6) +
    // Daisies drifting back along the door.
    daisy(470, 846, 40, darken(paint.shade, 0.1), paint.shade, 6) + daisy(469, 843, 40, '#FFFFFF', accent.base, 6) + daisy(536, 868, 20, '#FFFFFF', accent.base, 20) + daisy(404, 872, 23, '#FFFFFF', accent.base, -10) + daisy(376, 832, 14, '#FFFFFF', accent.base, 0, 8) +
    // Handle, mirror.
    fill('M340 786C340 780 345 777 353 777H384C391 777 395 781 395 786C395 791 390 794 382 794H354C345 794 340 791 340 786Z', fills.metal) +
    line('M610 742L634 720', metal.shade, 6) + oval(642, 706, 21, 23, metal.deep) + oval(641, 705, 20, 22, fills.metal) + oval(641, 705, 14, 16, '#EAF6FB') + fill('M632 704L644 692L650 698L636 714Z', '#FFFFFF', 0.9) +
    headlight(car, 774, 812, 22, 26) +
    // Bumpers, indicator, tail light.
    fill('M752 884C780 890 800 884 814 868C822 870 824 878 820 886C808 902 782 908 752 902C746 897 746 889 752 884Z', metal.deep) + fill('M752 881C780 887 800 881 814 865C822 867 824 875 820 883C808 899 782 904 752 898C746 894 746 886 752 881Z', fills.metal) +
    fill('M138 884C114 890 96 884 82 868C74 870 72 878 76 886C88 902 112 908 138 902C144 897 144 889 138 884Z', metal.deep) + fill('M138 881C114 887 96 881 82 865C74 867 72 875 76 883C88 899 112 904 138 898C144 894 144 886 138 881Z', fills.metal) +
    oval(101, 834, 13, 17, metal.deep) + oval(100, 833, 12, 16, fills.metal) + oval(100, 833, 8, 12, '#FF6B5E') + oval(97, 828, 3, 4, '#FFFFFF', 0.85) +
    twinkle(134, 776, 15) + twinkle(724, 764, 16)
  );
}

/* The garage -------------------------------------------------------------------------------- */

/** The opening in the front wall. The door is a little larger and slides up behind the wall. */
const OPENING = { l: 56, r: 844, t: 330, b: 985 } as const;
const DOOR: Rect = { x: OPENING.l - 6, y: OPENING.t - 6, w: OPENING.r - OPENING.l + 12, h: OPENING.b - OPENING.t + 6 };

const HUE = {
  // Indoors: dusky lilac walls with lamplight in the middle.
  lamp: '#FFE7C2',
  glow: '#FFC9A6',
  wall: '#C79AC4',
  dusk: '#8468AE',
  tileLight: '#FFF0E4',
  tileRose: '#F0A6C2',
  wood: '#D9A27C',
  woodDark: '#A46E62',
  // Outdoors: the lilac house at golden hour.
  house: '#DCCDEE',
  houseShade: '#B9A5D8',
  trim: '#FFF6EA',
  trimShade: '#DCC8DC',
  mint: '#A9DDCF',
  mintDeep: '#5FA79C',
  leafLight: '#B7D8A4',
  leaf: '#84B98C',
  leafDark: '#578F79',
  rose: '#F58FA8',
  roseDeep: '#D65C86',
  roseLight: '#FFD0D6',
  gold: '#F4C56C',
  shadow: '#5A4488',
} as const;

const GARAGE_VP = { x: 450, y: 560 } as const;

/** Small seeded generator, so leaves land in the same place on every build. */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bulbs on a sagging wire from (x0, y0) to (x1, y1). */
function lights(id: Id, x0: number, y0: number, x1: number, y1: number, sag: number, count: number): string {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2 + sag * 2;
  let glow = '';
  let bulbs = '';
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const u = 1 - t;
    const x = u * u * x0 + 2 * u * t * mx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * my + t * t * y1;
    glow += oval(x, y + 11, 34, 34, url(id('bulbGlow')));
    bulbs += `<rect x="${n(x - 3)}" y="${n(y - 1)}" width="6" height="7" rx="2" fill="#6E5596"/>` + fill(`M${n(x - 4)} ${n(y + 5)}C${n(x - 10)} ${n(y + 12)} ${n(x - 6)} ${n(y + 21)} ${n(x)} ${n(y + 21)}C${n(x + 6)} ${n(y + 21)} ${n(x + 10)} ${n(y + 12)} ${n(x + 4)} ${n(y + 5)}Z`, '#FFF4CF');
  }
  return glow + line(`M${x0} ${y0}Q${mx} ${my} ${x1} ${y1}`, '#6E5596', 2.6) + bulbs;
}

/** Mirror ball: small bright tiles bent round the sphere, a few of them catching the light. */
function discoBall(id: Id, x: number, y: number, r: number): string {
  const tints = ['#FFFFFF', '#F1E6FB', '#D8C8F0', '#FFE4EC', '#C5B1E6', '#FFF4DC', '#DDF3F2'];
  const paths = tints.map(() => '');
  const rows = 10;
  const cols = 11;
  for (let row = 0; row < rows; row++) {
    const a0 = -Math.PI / 2 + (row * Math.PI) / rows + 0.022;
    const a1 = a0 + Math.PI / rows - 0.044;
    for (let col = 0; col < cols; col++) {
      const b0 = -Math.PI / 2 + (col * Math.PI) / cols + 0.02;
      const b1 = b0 + Math.PI / cols - 0.04;
      const at = (a: number, b: number): string => `${f1(x + r * Math.cos(a) * Math.sin(b))} ${f1(y + r * Math.sin(a))}`;
      paths[(row * 4 + col * 3 + ((row * col) % 5)) % 7] += `M${at(a0, b0)}L${at(a0, b1)}L${at(a1, b1)}L${at(a1, b0)}Z`;
    }
  }
  return (
    `<defs>${radial(id('ballGlow'), fade('#FFF3E0', 0.8))}` +
    radial(id('ballShade'), [{ o: 0, c: '#FFFFFF', a: 0.6 }, { o: 0.35, c: '#FFFFFF', a: 0 }, { o: 0.72, c: '#6A4BA0', a: 0.2 }, { o: 1, c: '#5A3A92', a: 0.62 }], 0.5, 0.5, 0.62, 0.34, 0.28) +
    `</defs>` +
    line(`M${x} 300V${y - r - 6}`, '#6E5596', 2.6) +
    oval(x, y, r * 2.5, r * 2.5, url(id('ballGlow'))) +
    `<rect x="${x - 8}" y="${n(y - r - 9)}" width="16" height="12" rx="4" fill="#E9B65A"/>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="#A996CE"/>` +
    paths.map((d, i) => fill(d, tints[i] ?? '#FFFFFF')).join('') +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${url(id('ballShade'))}"/>` +
    twinkle(x - r * 0.45, y - r * 0.42, 24) + twinkle(x + r * 0.5, y + r * 0.2, 11, 0.9)
  );
}

/** A rubber duck in driving goggles. Nobody has told it which car it is not coming in. */
const racingDuck = (id: Id, x: number, y: number): string =>
  `<defs>${radial(id('duck'), [{ o: 0, c: '#FFF3B4' }, { o: 0.5, c: '#FFDC6C' }, { o: 1, c: '#E59A45' }], 0.5, 0.5, 0.66, 0.34, 0.26)}</defs><g transform="translate(${x} ${y})">` +
  fill('M-27 -20C-28 -6 -18 0 -2 0C16 0 25 -8 22 -20C12 -24 4 -22 -4 -22C-14 -22 -20 -18 -27 -20Z', url(id('duck'))) + oval(9, -30, 15, 14, url(id('duck'))) + fill('M-14 -14C-10 -5 4 -5 7 -13C0 -18 -8 -18 -14 -14Z', '#F0AE45', 0.8) +
  fill('M-7 -33C-8 -52 26 -52 25 -34C16 -39 4 -39 -7 -33Z', HUE.roseDeep) + line('M-6 -31H25', '#5B3A66', 4) + oval(4, -31, 6.6, 6.4, '#F4D27A') + oval(17, -31, 6.6, 6.4, '#F4D27A') + oval(4, -31, 4.4, 4.3, '#5E4A86') + oval(17, -31, 4.4, 4.3, '#5E4A86') + line('M2 -33l2 -1.4M15 -33l2 -1.4', '#FFFFFF', 2) +
  fill('M5 -25C10 -28 18 -27 22 -23C16 -18 8 -19 5 -25Z', '#F6934F') + `</g>`;

/** Shelf with everything a well-loved garage collects. */
function shelves(id: Id): string {
  const board = (x: number, y: number, w: number): string =>
    fill(`M${x + 16} ${y + 14}V${y + 44}Q${x + 18} ${y + 20} ${x + 40} ${y + 14}ZM${x + w - 16} ${y + 14}V${y + 44}Q${x + w - 18} ${y + 20} ${x + w - 40} ${y + 14}Z`, HUE.woodDark) +
    fill(`M${x + 6} ${y + 14}H${x + w - 2}L${x + w - 14} ${y + 28}H${x + 18}Z`, HUE.shadow, 0.24) +
    `<rect x="${x}" y="${y}" width="${w}" height="14" rx="5" fill="${url(id('board'))}"/>` + line(`M${x + 6} ${y + 3}H${x + w - 6}`, '#FFE9D2', 2.2, 0.75);
  const box = (x: number, y: number, w: number, h: number, c: string, stripe: string): string => {
    let s = '';
    for (let i = 1; i < 5; i++) s += `M${n(x + (w * i) / 5)} ${y + 12}V${y + h - 2}`;
    return (
      `<rect x="${x + 3}" y="${y + 6}" width="${w - 6}" height="${h - 6}" rx="5" fill="${c}"/>` + line(s, stripe, 5, 0.75) +
      `<rect x="${n(x + w * 0.66)}" y="${y + 8}" width="${n(w * 0.34 - 3)}" height="${h - 8}" rx="5" fill="${HUE.shadow}" fill-opacity="0.2"/>` +
      `<rect x="${x}" y="${y}" width="${w}" height="14" rx="5" fill="${lighten(c, 0.35)}"/>`
    );
  };
  const can = (x: number, y: number, c: string): string =>
    `<rect x="${x}" y="${y}" width="42" height="40" rx="5" fill="${url(id('tin'))}"/><rect x="${x}" y="${y + 11}" width="42" height="19" fill="${c}"/>` +
    fill(`M${x} ${y + 3}Q${x} ${y - 3} ${x + 6} ${y - 3}H${x + 36}Q${x + 42} ${y - 3} ${x + 42} ${y + 3}V${y + 6}C${x + 40} ${y + 6} ${x + 40} ${y + 16} ${x + 35} ${y + 16}C${x + 30} ${y + 16} ${x + 32} ${y + 7} ${x + 27} ${y + 7}C${x + 22} ${y + 7} ${x + 24} ${y + 23} ${x + 18} ${y + 23}C${x + 12} ${y + 23} ${x + 15} ${y + 7} ${x + 10} ${y + 7}Q${x} ${y + 8} ${x} ${y + 3}Z`, lighten(c, 0.25)) +
    `<rect x="${x + 27}" y="${y + 8}" width="15" height="32" rx="4" fill="${HUE.shadow}" fill-opacity="0.18"/>`;
  return (
    `<defs>${linear(id('board'), [{ o: 0, c: lighten(HUE.wood, 0.25) }, { o: 1, c: mix(HUE.wood, HUE.woodDark, 0.5) }])}` +
    linear(id('tin'), [{ o: 0, c: '#F6EFFB' }, { o: 0.4, c: '#FFFFFF' }, { o: 1, c: '#B9A9D2' }], 0, 0, 1, 0) +
    linear(id('pot'), [{ o: 0, c: '#FFF6EE' }, { o: 1, c: '#E3BFC9' }], 0, 0, 1, 0) + `</defs>` +
    // Top shelf: hat boxes with a bow, a trailing plant.
    board(62, 508, 172) +
    box(68, 456, 78, 52, '#F7A9BB', '#FFE3E8') + box(74, 416, 66, 40, HUE.mint, '#E8FAF3') +
    fill('M107 416C96 402 84 402 84 410C84 418 98 418 107 416C116 402 130 402 130 410C130 418 118 418 107 416Z', HUE.gold) + `<circle cx="107" cy="414" r="5" fill="#E2A548"/>` +
    fill('M160 474H200L195 506Q194 508 191 508H169Q166 508 165 506Z', url(id('pot'))) +
    leaves([[180, 474, 34, -90, 1], [180, 474, 34, -130, 0], [180, 474, 32, -50, 2], [176, 476, 30, -165, 2], [184, 476, 28, -15, 0], [168, 482, 26, 130, 1], [162, 498, 26, 100, 0], [194, 482, 26, 50, 1], [200, 500, 26, 82, 2], [202, 522, 24, 96, 0], [204, 542, 22, 84, 1], [160, 518, 22, 88, 2]]) +
    // Lower shelf: paint tins, a radio.
    board(62, 640, 210) + can(74, 600, HUE.rose) + can(120, 600, '#8FD3C8') +
    `<rect x="176" y="592" width="84" height="48" rx="11" fill="#FFE1B4"/><rect x="176" y="622" width="84" height="18" rx="9" fill="#F2B98C"/>` + `<circle cx="201" cy="614" r="14" fill="#8E77BE"/><circle cx="201" cy="614" r="8" fill="#B9A3DC"/>` + `<rect x="222" y="602" width="30" height="10" rx="4" fill="#FFF9EC"/>` + `<circle cx="229" cy="624" r="5" fill="${HUE.roseDeep}"/><circle cx="246" cy="624" r="5" fill="${HUE.mintDeep}"/>` + line('M250 592L268 556', '#B9A3DC', 3) + racingDuck(id, 210, 593)
  );
}

type Leaf = readonly [x: number, y: number, len: number, deg: number, tone: 0 | 1 | 2];

/** Plump leaves, gathered into one path per tone. */
function leaves(list: readonly Leaf[]): string {
  const tones = [HUE.leafLight, HUE.leaf, HUE.leafDark];
  const out = ['', '', ''];
  let veins = '';
  for (const [x, y, len, deg, tone] of list) {
    const a = (deg * Math.PI) / 180;
    const at = (u: number, v: number): string => `${f1(x + len * (u * Math.cos(a) - v * Math.sin(a)))} ${f1(y + len * (u * Math.sin(a) + v * Math.cos(a)))}`;
    out[tone] += `M${at(0, 0)}C${at(0.16, 0.38)} ${at(0.66, 0.4)} ${at(1, 0)}C${at(0.66, -0.4)} ${at(0.16, -0.38)} ${at(0, 0)}Z`;
    if (len > 27) veins += `M${at(0.1, 0)}L${at(0.8, 0)}`;
  }
  return [2, 1, 0].map((i) => fill(out[i] ?? '', tones[i] ?? HUE.leaf)).join('') + line(veins, '#EAF6DC', 1.4, 0.55);
}

/** A little rose: a ruffled disc with a curl in the middle. */
const rose = (x: number, y: number, r: number, light = false): string =>
  `<circle cx="${f1(x + r * 0.1)}" cy="${f1(y + r * 0.12)}" r="${f1(r)}" fill="${light ? HUE.rose : HUE.roseDeep}"/>` +
  `<circle cx="${f1(x - r * 0.06)}" cy="${f1(y - r * 0.06)}" r="${f1(r * 0.86)}" fill="${light ? HUE.roseLight : HUE.rose}"/>` +
  line(`M${f1(x - r * 0.42)} ${f1(y + r * 0.1)}c${f1(r * 0.02)} ${f1(-r * 0.6)} ${f1(r * 0.84)} ${f1(-r * 0.6)} ${f1(r * 0.78)} ${f1(-r * 0.06)}c${f1(-r * 0.06)} ${f1(r * 0.36)} ${f1(-r * 0.5)} ${f1(r * 0.3)} ${f1(-r * 0.46)} ${f1(-r * 0.04)}`, light ? HUE.rose : HUE.roseDeep, r * 0.17);

function garageBg(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'garageBg', name);
  const { l, r, t, b } = OPENING;
  const wallFoot = 858;
  // Wall boards and a checked floor running to one vanishing point.
  let boards = '';
  for (let x = l + 4; x < r; x += 56) boards += `M${x} ${t - 20}V${wallFoot - 16}`;
  const rows = [wallFoot, 886, 918, 954, 996];
  const colW = 74;
  let tiles = '';
  const px = (k: number, y: number): number => GARAGE_VP.x + k * colW * ((y - GARAGE_VP.y) / (wallFoot - GARAGE_VP.y));
  for (let row = 0; row < rows.length - 1; row++) {
    const y0 = rows[row] ?? 0;
    const y1 = rows[row + 1] ?? 0;
    for (let k = -7; k < 7; k++) if ((k + row) % 2 === 0) tiles += `M${n(px(k, y0))} ${y0}L${n(px(k + 1, y0))} ${y0}L${n(px(k + 1, y1))} ${y1}L${n(px(k, y1))} ${y1}Z`;
  }
  // Flecks of light the mirror ball throws round the room.
  const rng = seeded(11);
  let flecks = '';
  for (let i = 0; i < 40; i++) {
    const a = rng() * Math.PI * 2;
    const d = 110 + rng() * 520;
    const x = 690 + Math.cos(a) * d;
    const y = 446 + Math.sin(a) * d * 0.72;
    if (x < l + 8 || x > r - 8 || y < t || y > wallFoot - 26) continue;
    flecks += `<rect x="${f1(x - 5)}" y="${f1(y - 4)}" width="${f1(8 + d / 90)}" height="8" rx="2.6" fill="${i % 3 ? '#FFF9EA' : '#FFDCE8'}" fill-opacity="${n(0.3 + rng() * 0.32)}" transform="rotate(${Math.round((a * 180) / Math.PI)} ${f1(x)} ${f1(y)})"/>`;
  }
  return (
    `<defs>` +
    linear(id('wall'), [{ o: 0, c: mix(HUE.dusk, HUE.wall, 0.25) }, { o: 0.55, c: HUE.wall }, { o: 1, c: mix(HUE.wall, HUE.glow, 0.35) }], 0, t, 0, wallFoot, true) +
    radial(id('lamp'), [{ o: 0, c: HUE.lamp, a: 0.98 }, { o: 0.3, c: HUE.lamp, a: 0.8 }, { o: 0.6, c: HUE.glow, a: 0.42 }, { o: 1, c: HUE.glow, a: 0 }]) +
    radial(id('bulbGlow'), fade('#FFE9B8', 0.85)) +
    linear(id('floor'), [{ o: 0, c: mix(HUE.tileLight, HUE.wall, 0.25) }, { o: 1, c: HUE.tileLight }], 0, wallFoot, 0, 990, true) +
    linear(id('rose'), [{ o: 0, c: mix(HUE.tileRose, HUE.dusk, 0.22) }, { o: 1, c: HUE.tileRose }], 0, wallFoot, 0, 990, true) +
    radial(id('corner'), [{ o: 0, c: HUE.shadow, a: 0 }, { o: 0.66, c: HUE.shadow, a: 0 }, { o: 1, c: HUE.shadow, a: 0.36 }]) +
    radial(id('neon'), fade('#FF9DBB', 0.5)) + radial(id('pool'), fade('#FFF6DC', 0.85)) +
    `</defs>` +
    `<rect width="900" height="1200" fill="${HUE.wall}"/>` +
    `<rect x="${l - 10}" y="${t - 10}" width="${r - l + 20}" height="${wallFoot - t + 10}" fill="${url(id('wall'))}"/>` +
    line(boards, HUE.dusk, 2.4, 0.28) + `<g transform="translate(2.6 0)">${line(boards, '#FFE9E4', 1.8, 0.22)}</g>` +
    oval(440, 640, 470, 340, url(id('lamp'))) +
    flecks +
    // A neon heart, glowing on the right-hand wall.
    oval(752, 620, 130, 124, url(id('neon'))) + [34, 24, 16].map((w) => line(heart(752, 620, 88), '#FF8FB4', w, 0.2)).join('') + line(heart(752, 620, 88), '#FF7FA8', 8) + line(heart(752, 620, 88), '#FFF6F2', 3.6) +
    shelves(id) +
    // Skirting, floor and a wet-look sheen.
    `<rect x="${l - 10}" y="${wallFoot - 18}" width="${r - l + 20}" height="18" fill="${mix(HUE.trim, HUE.glow, 0.25)}"/>` + line(`M${l - 10} ${wallFoot - 17}H${r + 10}`, '#FFFFFF', 2, 0.8) +
    `<rect x="${l - 10}" y="${wallFoot}" width="${r - l + 20}" height="140" fill="${url(id('floor'))}"/>` + fill(tiles, url(id('rose'))) +
    `<rect x="${l - 10}" y="${wallFoot}" width="${r - l + 20}" height="9" fill="${HUE.shadow}" fill-opacity="0.24"/>` +
    oval(450, 906, 400, 60, url(id('pool'))) + oval(450, 878, 250, 15, url(id('pool'))) +
    // Darker corners, then the lights on top.
    oval(450, 640, 560, 470, url(id('corner'))) +
    lights(id, 36, 344, 470, 336, 44, 9) + lights(id, 470, 336, 880, 352, 36, 8) +
    discoBall(id, 690, 446, 50) +
    `<rect y="${b}" width="900" height="${1200 - b}" fill="${HUE.tileLight}"/>`
  );
}

/** Roll-up door: five panelled sections, frosted windows glowing along the top, a big gold handle. */
function garageDoor(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'garageDoor', name);
  const { x, y, w, h } = DOOR;
  const rows = 5;
  const rh = h / rows;
  const cols = 4;
  const cw = (w - 28) / cols;
  const mint: Paint = { glint: '#F2FFFA', light: '#C6EBDF', base: HUE.mint, shade: '#83C2B6', deep: '#559489' };
  let out = '';
  for (let row = 0; row < rows; row++) {
    const top = y + row * rh;
    out += `<rect x="${x}" y="${n(top)}" width="${w}" height="${n(rh)}" fill="${url(id('section'))}"/>`;
    for (let col = 0; col < cols; col++) {
      // The handle gets one wide panel to itself.
      const wide = row === rows - 1 && col === 1;
      if (row === rows - 1 && col === 2) continue;
      const px = x + 14 + col * cw + 12;
      const py = top + 24;
      const pw = (wide ? cw * 2 : cw) - 24;
      const ph = rh - 46;
      if (row === 0) {
        // Frosted pane with the light on inside, and a heart in the middle.
        out +=
          `<rect x="${n(px - 5)}" y="${n(py - 5)}" width="${n(pw + 10)}" height="${n(ph + 10)}" rx="16" fill="${mint.shade}"/>` +
          `<rect x="${n(px - 4)}" y="${n(py - 2)}" width="${n(pw + 10)}" height="${n(ph + 8)}" rx="15" fill="${mint.glint}"/>` +
          `<rect x="${n(px)}" y="${n(py)}" width="${n(pw)}" height="${n(ph)}" rx="12" fill="${url(id('pane'))}"/>` +
          fill(`M${n(px + 14)} ${n(py + ph)}L${n(px + 52)} ${n(py)}H${n(px + 78)}L${n(px + 40)} ${n(py + ph)}Z`, '#FFFFFF', 0.36) +
          fill(heart(px + pw / 2, py + ph / 2 + 2, 46), mint.base) + line(heart(px + pw / 2, py + ph / 2 + 2, 46), mint.shade, 2.4, 0.8);
      } else {
        out +=
          `<rect x="${n(px)}" y="${n(py)}" width="${n(pw)}" height="${n(ph)}" rx="12" fill="${mint.shade}"/>` +
          `<rect x="${n(px + 3)}" y="${n(py + 4)}" width="${n(pw - 3)}" height="${n(ph - 4)}" rx="10" fill="${mint.glint}" fill-opacity="0.85"/>` +
          `<rect x="${n(px + 4)}" y="${n(py + 5)}" width="${n(pw - 8)}" height="${n(ph - 9)}" rx="9" fill="${url(id('panel'))}"/>`;
      }
    }
    // The hinge line between sections.
    out += `<rect x="${x}" y="${n(top + rh - 5)}" width="${w}" height="5" fill="${mint.deep}" fill-opacity="${row === rows - 1 ? 0 : 0.5}"/>` + `<rect x="${x}" y="${n(top)}" width="${w}" height="4" fill="#FFFFFF" fill-opacity="0.6"/>`;
  }
  const hy = y + h - 66;
  return (
    `<defs>` +
    linear(id('section'), [{ o: 0, c: mint.light }, { o: 0.5, c: mint.base }, { o: 1, c: mix(mint.base, mint.shade, 0.55) }]) +
    linear(id('panel'), [{ o: 0, c: mix(mint.base, mint.shade, 0.35) }, { o: 0.4, c: mint.base }, { o: 1, c: mint.light }], 0, 0, 0.35, 1) +
    radial(id('pane'), [{ o: 0, c: '#FFF8DF' }, { o: 0.55, c: '#FFE3A8' }, { o: 1, c: '#F6B98A' }], 0.5, 0.5, 0.75) +
    linear(id('gold'), metalStops(GOLD)) +
    linear(id('sun'), [{ o: 0, c: '#FFF3D6', a: 0.5 }, { o: 0.5, c: '#FFF3D6', a: 0 }, { o: 1, c: '#3E7FA6', a: 0.2 }], 0, 0, 1, 1) +
    `</defs>` +
    out +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${url(id('sun'))}"/>` +
    // A rubber foot, and a big gold handle with a heart to push against.
    `<rect x="${x}" y="${n(y + h - 12)}" width="${w}" height="12" fill="#6C5B94"/><rect x="${x}" y="${n(y + h - 12)}" width="${w}" height="3" fill="#A898CC"/>` +
    `<rect x="334" y="${n(hy - 2)}" width="240" height="36" rx="18" fill="${mint.deep}" fill-opacity="0.45"/>` +
    [346, 554].map((c) => `<rect x="${c - 20}" y="${n(hy - 27)}" width="40" height="56" rx="13" fill="${GOLD.deep}"/><rect x="${c - 21}" y="${n(hy - 30)}" width="40" height="56" rx="13" fill="${url(id('gold'))}"/>`).join('') +
    `<rect x="331" y="${n(hy - 12)}" width="240" height="32" rx="16" fill="${GOLD.deep}"/><rect x="330" y="${n(hy - 17)}" width="240" height="32" rx="16" fill="${url(id('gold'))}"/>` +
    `<rect x="344" y="${n(hy - 13)}" width="212" height="5.5" rx="2.7" fill="#FFFFFF" fill-opacity="0.8"/>` +
    fill(heart(451, hy + 3, 56), GOLD.deep) + fill(heart(450, hy, 54), url(id('gold'))) + fill(heart(450, hy, 37), HUE.rose) + oval(441, hy - 8, 6, 4, '#FFFFFF', 0.85, -35) + twinkle(540, hy - 14, 18)
  );
}

/** An upstairs window with shutters, curtains and a box of flowers. */
function upstairs(id: Id, cx: number, seed: number): string {
  const rng = seeded(seed);
  const top = 26;
  const foot = 206;
  const hw = 62;
  const shutter = (x: number): string => {
    let slats = '';
    for (let y = top + 16; y < foot - 10; y += 13) slats += `M${x + 8} ${y}H${x + 38}`;
    return `<rect x="${x}" y="${top - 4}" width="46" height="${foot - top + 6}" rx="6" fill="${HUE.mintDeep}"/><rect x="${x}" y="${top - 4}" width="43" height="${foot - top + 3}" rx="6" fill="${HUE.mint}"/>` + line(slats, HUE.mintDeep, 4, 0.55);
  };
  const greens: Leaf[] = [];
  for (let i = 0; i < 34; i++) {
    const x = cx - 98 + rng() * 196;
    greens.push([x, foot + 12 + rng() * 12, 20 + rng() * 12, rng() < 0.55 ? -150 + rng() * 120 : 30 + rng() * 120, (i % 3) as 0 | 1 | 2]);
  }
  let blooms = '';
  for (let i = 0; i < 11; i++) blooms += rose(cx - 92 + i * 18.4 + rng() * 6, foot + (i % 2 ? 2 : 17) + rng() * 8, 9 + rng() * 4, i % 3 === 1);
  return (
    shutter(cx - hw - 56) + shutter(cx + hw + 12) +
    `<rect x="${cx - hw - 8}" y="${top - 12}" width="${hw * 2 + 16}" height="${foot - top + 16}" rx="10" fill="${HUE.trimShade}"/><rect x="${cx - hw - 8}" y="${top - 12}" width="${hw * 2 + 13}" height="${foot - top + 13}" rx="10" fill="${HUE.trim}"/>` +
    `<rect x="${cx - hw}" y="${top}" width="${hw * 2}" height="${foot - top}" rx="5" fill="${url(id('warmPane'))}"/>` +
    fill(`M${cx - hw} ${top}H${cx - 6}C${cx - 10} ${top + 60} ${cx - 30} ${top + 100} ${cx - hw} ${top + 122}Z`, '#FBD3DC', 0.92) + fill(`M${cx + hw} ${top}H${cx + 6}C${cx + 10} ${top + 60} ${cx + 30} ${top + 100} ${cx + hw} ${top + 122}Z`, '#F5BFD0', 0.92) +
    line(`M${cx} ${top}V${foot}M${cx - hw} ${top + 88}H${cx + hw}`, HUE.trim, 7) +
    fill(`M${cx - hw + 6} ${foot - 8}L${cx - hw + 40} ${top + 96}H${cx - hw + 54}L${cx - hw + 20} ${foot - 8}Z`, '#FFFFFF', 0.5) +
    `<rect x="${cx - 104}" y="${foot + 18}" width="208" height="38" rx="9" fill="${HUE.trimShade}"/><rect x="${cx - 104}" y="${foot + 18}" width="208" height="33" rx="9" fill="${HUE.trim}"/>` +
    leaves(greens) + blooms
  );
}

/** Climbing roses: a winding stem, leaves in pairs along it, blooms where it feels like it. */
function climber(points: readonly Point[], seed: number, step: number, blooms: number): string {
  const rng = seeded(seed);
  const list: Leaf[] = [];
  const spots: Point[] = [];
  let stem = '';
  let count = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const dir = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    for (let d = 0; d < len; d += step) {
      const t = d / len;
      const sway = Math.sin(count * 0.62) * 9;
      const x = a.x + (b.x - a.x) * t + (sway * -(b.y - a.y)) / len;
      const y = a.y + (b.y - a.y) * t + (sway * (b.x - a.x)) / len;
      stem += `${stem ? 'L' : 'M'}${f1(x)} ${f1(y)}`;
      const s = count % 2 ? 1 : -1;
      list.push([x, y, 29 + rng() * 10, dir + s * (48 + rng() * 34), 2], [x, y, 24 + rng() * 10, dir - s * (28 + rng() * 50), rng() < 0.5 ? 0 : 1]);
      if (count % blooms === 2) spots.push({ x: x + (rng() - 0.5) * 14, y: y + (rng() - 0.5) * 10 });
      count++;
    }
  }
  return line(stem, HUE.leafDark, 5) + leaves(list) + spots.map((p, i) => rose(p.x, p.y, 11 + rng() * 5, i % 2 === 0) + (i % 3 ? '' : rose(p.x + 15, p.y + 9, 8, i % 2 === 1))).join('');
}

/** A clipped bay tree in a white pot, for either side of the drive. */
function pot(id: Id, x: number, y: number, seed: number): string {
  const rng = seeded(seed);
  const list: Leaf[] = [];
  for (let i = 0; i < 62; i++) {
    const a = i * 2.4;
    const d = Math.sqrt((i + 0.5) / 62) * 42;
    const lit = Math.cos(a + 2.3) * d;
    list.push([x + Math.cos(a) * d * 0.9, y - 122 + Math.sin(a) * d * 0.84, 19 + rng() * 8, (a * 180) / Math.PI + (rng() - 0.5) * 120, lit > 12 ? 0 : lit > -14 ? 1 : 2]);
  }
  return (
    oval(x + 12, y, 76, 12, HUE.shadow, 0.24) +
    line(`M${x} ${y - 60}V${y - 96}`, HUE.woodDark, 8) +
    oval(x, y - 122, 50, 47, mix(HUE.leafDark, HUE.shadow, 0.3)) + leaves(list) +
    rose(x - 20, y - 134, 10, true) + rose(x + 16, y - 146, 9) + rose(x + 22, y - 108, 11, true) + rose(x - 14, y - 98, 9) +
    fill(`M${x - 44} ${y - 62}H${x + 44}L${x + 34} ${y - 4}Q${x + 33} ${y} ${x + 28} ${y}H${x - 28}Q${x - 33} ${y} ${x - 34} ${y - 4}Z`, url(id('pot'))) +
    `<rect x="${x - 50}" y="${y - 74}" width="100" height="19" rx="8" fill="${url(id('pot'))}"/>` + line(`M${x - 42} ${y - 53}H${x + 42}`, HUE.shadow, 5, 0.18) + fill(heart(x, y - 28, 26), HUE.gold)
  );
}

function garageFront(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'garageFront', name);
  const { l, r, t, b } = OPENING;
  // Painted boards.
  let laps = '';
  for (let y = 26; y < b; y += 38) laps += y < t - 40 ? `M0 ${y}H900` : `M0 ${y}H${l - 20}M${r + 20} ${y}H900`;
  // Paving that runs to the same vanishing point as the garage floor.
  const rows = [b + 8, 1024, 1068, 1124, 1200];
  let joints = '';
  rows.forEach((y, i) => {
    if (i > 0 && y < 1200) joints += `M0 ${y}H900`;
    const next = rows[i + 1];
    if (next === undefined) return;
    for (let k = -8; k <= 8; k++) {
      const at = (yy: number): number => GARAGE_VP.x + (k + (i % 2) / 2) * 62 * ((yy - GARAGE_VP.y) / (b - GARAGE_VP.y)) * 1.6;
      joints += `M${n(at(y))} ${y}L${n(at(next))} ${next}`;
    }
  });
  const scallops = Array.from({ length: 27 }, (_, i) => `M${n(36 + i * 30.67)} ${t - 2}a15.33 11 0 0 0 30.67 0Z`).join('');
  return (
    `<defs>` +
    linear(id('house'), [{ o: 0, c: mix(HUE.house, '#FFE6D2', 0.45) }, { o: 0.4, c: HUE.house }, { o: 1, c: mix(HUE.house, HUE.houseShade, 0.55) }], 0, 0, 900, 700, true) +
    linear(id('drive'), [{ o: 0, c: '#D9C6DC' }, { o: 0.35, c: '#EFDDE0' }, { o: 1, c: '#FBEADF' }], 0, b, 0, 1200, true) +
    linear(id('trim'), [{ o: 0, c: '#FFFFFF' }, { o: 0.6, c: HUE.trim }, { o: 1, c: HUE.trimShade }]) +
    linear(id('trimSide'), [{ o: 0, c: '#FFFFFF' }, { o: 0.6, c: HUE.trim }, { o: 1, c: HUE.trimShade }], 0, 0, 1, 0) +
    linear(id('head'), [{ o: 0, c: HUE.shadow, a: 0.5 }, { o: 0.4, c: HUE.shadow, a: 0.18 }, { o: 1, c: HUE.shadow, a: 0 }]) +
    linear(id('side'), [{ o: 0, c: HUE.shadow, a: 0.34 }, { o: 1, c: HUE.shadow, a: 0 }], 0, 0, 1, 0) +
    linear(id('warmPane'), [{ o: 0, c: '#FFD9A0' }, { o: 0.6, c: '#FFEBC0' }, { o: 1, c: '#F9C5A8' }]) +
    linear(id('pot'), [{ o: 0, c: '#FFFFFF' }, { o: 0.45, c: HUE.trim }, { o: 1, c: '#CDB6D6' }], 0, 0, 1, 0) +
    radial(id('lampGlow'), fade('#FFE3A6', 0.8)) +
    linear(id('shade'), [{ o: 0, c: GOLD.glint }, { o: 0.3, c: GOLD.light }, { o: 0.7, c: GOLD.base }, { o: 1, c: GOLD.shade }], 0, 0, 1, 0) +
    `</defs>` +
    // Wall and drive, with the opening left out.
    `<path fill-rule="evenodd" d="M0 0H900V${b + 6}H0ZM${l} ${t}V${b}H${r}V${t}Z" fill="${url(id('house'))}"/>` +
    line(laps, HUE.houseShade, 3, 0.6) + `<g transform="translate(0 3)">${line(laps, '#FFFFFF', 2, 0.5)}</g>` +
    `<rect y="${b}" width="900" height="${1200 - b}" fill="${url(id('drive'))}"/>` + line(joints, '#BFA5C6', 3, 0.5) +
    // Shade under the lintel and down the lit side: the wall has thickness.
    `<rect x="${l}" y="${t}" width="${r - l}" height="46" fill="${url(id('head'))}"/><rect x="${l}" y="${t}" width="20" height="${b - t}" fill="${url(id('side'))}"/>` +
    // Frame, threshold.
    `<rect x="${l - 22}" y="${t - 20}" width="22" height="${b - t + 22}" fill="${url(id('trimSide'))}"/><rect x="${r}" y="${t - 20}" width="22" height="${b - t + 22}" fill="${url(id('trimSide'))}"/>` +
    `<rect x="0" y="${b}" width="900" height="9" fill="#A890BE"/><rect x="0" y="${b}" width="900" height="3" fill="#FFFFFF" fill-opacity="0.65"/>` +
    // Lintel with scallops.
    fill(scallops, HUE.trimShade) + `<g transform="translate(0 -3)">${fill(scallops, HUE.trim)}</g>` +
    `<rect x="${l - 34}" y="${t - 42}" width="${r - l + 68}" height="42" rx="7" fill="${url(id('trim'))}"/>` + line(`M${l - 24} ${t - 28}H${r + 24}`, HUE.trimShade, 2.4, 0.8) +
    upstairs(id, 172, 5) + upstairs(id, 728, 9) +
    // Barn lamp on a swan neck, and a heart on the lintel.
    oval(450, 214, 200, 128, url(id('lampGlow'))) +
    `<rect x="429" y="38" width="42" height="54" rx="14" fill="${GOLD.shade}"/><rect x="428" y="36" width="42" height="53" rx="14" fill="${url(id('shade'))}"/>` +
    line('M449 62C449 16 512 18 508 74C506 96 480 92 466 104', GOLD.deep, 11, 0.55) + line('M449 60C449 14 512 16 508 72C506 94 476 92 458 108', GOLD.base, 9) + line('M449 58C450 16 509 18 506 70', GOLD.glint, 2.8, 0.9) +
    fill('M432 104Q432 98 440 98H460Q468 98 468 104V116H432Z', url(id('shade'))) +
    fill('M432 114H468C494 124 514 144 520 170Q520 177 513 177H387Q380 177 380 170C386 144 406 124 432 114Z', url(id('shade'))) + line('M394 163C402 146 416 134 432 126', '#FFFFFF', 5, 0.75) +
    oval(450, 177, 66, 8, '#FFF7DC') + fill('M432 179C432 196 440 203 450 203C460 203 468 196 468 179Z', '#FFFBEA') +
    fill(heart(451, 312, 50), HUE.shadow, 0.3) + fill(heart(450, 309, 48), GOLD.deep) + fill(heart(449.5, 307, 46), url(id('shade'))) + fill(heart(449.5, 307, 30), HUE.rose) + oval(442, 300, 4.5, 3, '#FFFFFF', 0.85, -35) +
    // Roses climbing the posts and along the lintel.
    climber([{ x: 16, y: 992 }, { x: 12, y: 700 }, { x: 18, y: 470 }, { x: 22, y: 330 }, { x: 56, y: 294 }, { x: 160, y: 298 }, { x: 262, y: 312 }], 21, 21, 5) +
    climber([{ x: 884, y: 992 }, { x: 888, y: 760 }, { x: 880, y: 540 }, { x: 878, y: 330 }, { x: 846, y: 294 }, { x: 730, y: 300 }], 43, 21, 5) +
    pot(id, 74, 1150, 7) + pot(id, 826, 1150, 8)
  );
}

/* Assembly ---------------------------------------------------------------------------------- */

/** The hub as its own picture round (0, 0), and where it goes: the drive can spin it over the painted one. */
export function spinningHub(ctx: ArtContext): { at: readonly Point[]; r: number; box: Rect; markup: string } {
  const { style } = ctx.car;
  const { r, at } = WHEELS[style];
  const car = makeCar(ctx, 'hub');
  const half = Math.ceil(r * 0.54) + 1;
  return { at, r, box: { x: -half, y: -half, w: half * 2, h: half * 2 }, markup: `<defs>${linear(car.id('metal'), metalStops(car.metal))}${wheelDefs(car)}</defs>${hub(car, style, { x: 0, y: 0 }, r)}` };
}

const carLayer = (ctx: ArtContext, layer: string, art: Record<CarLook['style'], (car: Car) => string>): string => art[ctx.car.style](makeCar(ctx, layer));

/** Where the bow sits on each bonnet, and its size. */
const BOW: Record<CarLook['style'], readonly [x: number, y: number, k: number]> = { convertible: [702, 740, 0.96], bubble: [716, 748, 0.8] };

const carFront = (ctx: ArtContext): string => {
  const { id, soft, accent } = makeCar(ctx, 'carFront');
  const bow = (): string => giftBow(id, ctx.car.style === 'convertible' ? { ...soft, base: lighten(soft.base, 0.4), light: '#FFFDF6', glint: '#FFFFFF' } : accent, ...BOW[ctx.car.style]);
  return carLayer(ctx, 'carFront', { convertible: convertibleFront, bubble: bubbleFront }) + (ctx.pose === 'drive' ? '' : bow());
};

export const garageLayers: LayerDef[] = [
  { id: 'garageBg', z: 0, bounds: () => FULL_STAGE, build: garageBg },
  { id: 'carBack', z: 10, bounds: () => CAR_BOX, build: (c) => carLayer(c, 'carBack', { convertible: convertibleBack, bubble: bubbleBack }), uses: (c) => c.car },
  { id: 'carFront', z: 20, bounds: () => CAR_BOX, build: carFront, uses: (c) => [c.car, c.pose] },
  { id: 'garageDoor', z: 30, bounds: () => DOOR, build: garageDoor },
  { id: 'garageFront', z: 40, bounds: () => FULL_STAGE, build: garageFront },
];
