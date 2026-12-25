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
import { FULL_STAGE } from '../layers/common';
import { linear, n, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, CarLook, LayerDef, Point, Rect } from '../types';

/** Where the driver's chin goes, and how big her head is, as a multiple of the face rig. */
export const DRIVER: Record<CarLook['style'], { chin: Point; scale: number }> = {
  convertible: { chin: { x: 428, y: 728 }, scale: 0.27 },
  bubble: { chin: { x: 424, y: 712 }, scale: 0.24 },
};

/** The car's box on the stage, wheels on the ground at the bottom edge. */
export const CAR_BOX: Rect = { x: 70, y: 400, w: 760, h: 560 };

const GROUND = CAR_BOX.y + CAR_BOX.h;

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
    linear(id('gloss'), [{ o: 0, c: '#FFFFFF', a: 0.85 }, { o: 1, c: '#FFFFFF', a: 0.05 }]) +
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

/** Contact shadow, kept inside the car's box so nothing is cut off when the car drives away. */
const floorShadow = (id: Id, cx: number, rx: number, wheels: readonly Point[]): string =>
  `<defs>${radial(id('floor'), fade('#3B2358', 0.7))}</defs>` +
  oval(cx, GROUND - 13, rx, 13, url(id('floor'))) + oval(cx, GROUND - 13, rx * 0.84, 12, url(id('floor'))) +
  wheels.map((q) => oval(q.x + 12, GROUND - 8, 74, 8, url(id('floor')))).join('');

/* The convertible --------------------------------------------------------------------------- */

const CONV = {
  /** Whole body: a kicked-up tail, a dipped door, a long bonnet. */
  body:
    'M106 882C92 858 90 812 102 778C108 762 114 750 128 741C156 732 194 727 238 727C288 728 318 734 346 744C382 757 430 762 476 762C528 762 566 752 602 740C642 728 692 725 730 738C770 751 796 778 804 814C809 840 808 868 798 888C794 898 788 903 778 903L752 903A76 78 0 0 0 600 903L300 903C296 868 266 851 222 851C178 851 148 868 144 903L122 903C113 901 109 893 106 882Z',
  /** Rear fender: a teardrop hung over the wheel. */
  rear: 'M106 882C92 858 90 812 102 778C108 762 118 752 134 748C176 740 214 740 246 750C306 770 344 830 356 903L300 903C296 868 266 851 222 851C178 851 148 868 144 903L122 903C113 901 109 893 106 882Z',
  /** Front fender: rises over the wheel, then one long sweep down along the door. */
  front:
    'M804 814C796 780 768 756 730 748C694 742 656 748 624 768C584 794 556 832 508 858C466 880 414 892 356 896L356 903L600 903A76 78 0 0 1 752 903L778 903C788 903 794 898 798 888C808 868 809 840 804 814Z',
  /** Its trim line, stopping short of the headlight. */
  sweep: 'M744 752C740 750 735 749 730 748C694 742 656 748 624 768C584 794 556 832 508 858C466 880 414 892 366 896',
  rearEdge: 'M134 748C176 740 214 740 246 750C306 770 344 830 356 903',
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
    floorShadow(id, 450, 376, WHEELS.convertible.at) +
    // Far wheels and the underside, almost lost in shadow.
    fill('M170 890H740V920C680 928 230 928 170 920Z', '#33244B') +
    oval(712, 900, 52, 50, '#33244B') + oval(258, 900, 52, 50, '#33244B') +
    // Far side of the cabin.
    fill('M300 742C400 726 540 724 640 728L650 800H300Z', url(id('cabin'))) +
    line('M304 741C400 724 540 722 640 726', paint.base, 9) +
    line('M304 738C400 721 540 719 640 723', paint.glint, 2.4, 0.8) +
    seat(44, -14, 0.24) +
    // Antenna with a heart.
    line('M156 742C152 696 146 652 136 606', metal.shade, 4) + line('M155 742C151 696 145 652 135 606', metal.light, 1.8) +
    fill(heart(134, 588, 40), mix(accent.shade, paint.base, 0.6)) + fill(heart(133, 586, 36), paint.base) + oval(126, 578, 6, 4, '#FFFFFF', 0.8, -35) +
    // Folded soft top.
    fill('M196 748C194 712 222 690 262 684C300 679 334 688 342 706C348 722 344 740 338 750Z', url(id('boot'))) +
    line('M206 730C216 706 250 696 288 694C312 693 330 700 338 712M210 742C226 722 258 714 292 713C314 712 330 718 338 728', soft.deep, 2.6, 0.42) +
    line('M214 716C230 698 262 690 296 690', '#FFFFFF', 4, 0.8) +
    line('M250 687C242 706 242 726 246 746', paint.shade, 9) + line('M249 687C241 706 241 726 245 746', paint.base, 6) +
    `<circle cx="244" cy="713" r="4.6" fill="${metal.base}"/><circle cx="243" cy="712" r="2" fill="${metal.glint}"/>` +
    seat(0, 0, 0) +
    // Dashboard, steering wheel with a heart, and the wraparound windscreen.
    fill('M556 752C566 728 590 716 622 718L644 726L648 760H556Z', paint.shade) + fill('M560 744C570 726 592 718 622 720L642 727C612 722 582 728 566 746Z', paint.light) +
    line('M540 724L588 752', INK, 9) +
    `<g transform="rotate(24 538 722)"><ellipse cx="538" cy="722" rx="13" ry="46" fill="none" stroke="${soft.deep}" stroke-width="10"/><ellipse cx="537" cy="721" rx="13" ry="46" fill="none" stroke="${lighten(soft.base, 0.3)}" stroke-width="6.5"/></g>` +
    fill(heart(538, 722, 24), fills.metal) +
    fill('M604 742C594 692 576 642 556 602C566 594 588 592 598 596C618 638 636 690 646 736Z', url(id('glass'))) +
    fill('M582 660L602 602L610 618L590 680Z', '#FFFFFF', 0.55) + fill('M594 696L618 640L622 650L599 710Z', '#FFFFFF', 0.4) +
    line('M598 597C618 638 636 690 646 736', metal.shade, 6) + line('M597 597C617 638 635 690 645 736', metal.light, 2.6) +
    // Mirror with two felt hearts swinging from it.
    line('M572 618L566 650M574 618L582 646', metal.shade, 2) +
    fill(heart(565, 659, 20), paint.base) + fill(heart(583, 655, 18), accent.base) +
    fill('M552 612C552 604 588 600 592 606C596 614 590 622 578 624C564 626 552 622 552 612Z', fills.metal) + fill('M557 612C560 607 584 604 588 608C584 612 566 616 557 612Z', '#EAF6FB')
  );
}

function convertibleFront(car: Car): string {
  const { id, paint, soft, metal, fills } = car;
  const { r, at } = WHEELS.convertible;
  return (
    `<defs>${carDefs(car, 726, 903)}${wheelDefs(car)}` +
    linear(id('fender'), [{ o: 0, c: paint.glint }, { o: 0.1, c: paint.light }, { o: 0.36, c: paint.base }, { o: 0.6, c: paint.base }, { o: 0.72, c: mix(paint.base, paint.shade, 0.7) }, { o: 0.9, c: paint.shade }, { o: 1, c: mix(paint.shade, paint.light, 0.45) }], 0, 742, 0, 903, true) +
    linear(id('door'), [{ o: 0, c: paint.light }, { o: 0.25, c: paint.base }, { o: 0.75, c: paint.shade }, { o: 1, c: paint.deep }], 0, 744, 0, 896, true) +
    linear(id('roll'), [{ o: 0, c: '#FFFFFF' }, { o: 0.45, c: soft.base }, { o: 1, c: soft.shade }], 0, 742, 0, 772, true) +
    `</defs>` +
    // Wheel arches, then the wheels, then the body over them.
    fill('M594 902A82 82 0 0 1 758 902ZM138 902C142 862 176 846 222 846C268 846 302 862 306 902Z', '#2B1D42') +
    at.map((q) => wheel(car, 'convertible', q, r)).join('') +
    fill('M286 896H610V912C560 918 340 918 286 912Z', mix(paint.deep, '#2B1D42', 0.5)) +
    fill(CONV.body, url(id('door'))) +
    // Bonnet and rear deck catch the sky.
    fill('M602 740C642 728 692 725 730 738C746 743 760 751 771 762C730 742 668 738 620 760C606 768 596 778 586 788C590 770 596 754 602 740Z', fills.paint) +
    fill('M128 741C156 732 194 727 238 727C288 728 318 734 346 744C352 747 358 749 364 751C330 752 290 748 250 750C210 738 160 742 128 741Z', fills.paint) +
    // Door seams and handle.
    line('M364 752C370 790 372 836 360 880M574 750C570 784 562 808 544 830', paint.deep, 2.6, 0.6) +
    line('M367 753C373 790 375 836 364 876M577 750C573 784 565 808 548 828', paint.glint, 1.4, 0.45) +
    // Shadow the fenders cast on the door, then the fenders.
    line(CONV.sweep, paint.deep, 13, 0.14) + line(CONV.sweep, paint.deep, 8, 0.22) +
    fill(CONV.rear, url(id('fender'))) + fill(CONV.front, url(id('fender'))) +
    line(CONV.rearEdge, paint.deep, 2.4, 0.45) +
    line(CONV.sweep, metal.deep, 6.5, 0.75) + line(CONV.sweep, metal.base, 4.6) + line('M716 744C686 741 654 748 624 767C584 793 556 831 508 857C478 873 440 883 402 889', metal.glint, 1.8) +
    // Gloss.
    fill('M122 770C140 752 196 746 238 757C262 764 282 778 296 798C264 772 204 758 150 772C128 780 116 796 112 814C110 796 112 780 122 770Z', url(id('gloss'))) +
    fill('M640 772C666 754 706 748 742 762C756 768 766 776 772 786C744 768 694 764 656 784C620 806 596 838 556 858C586 830 610 796 640 772Z', url(id('gloss'))) +
    line('M366 895H596M306 895C300 862 268 844 222 844C190 844 164 852 150 870M757 896A81 83 0 0 0 595 896', paint.light, 2.6, 0.55) +
    line('M124 806C140 790 186 778 230 788C262 796 286 814 302 838', paint.glint, 4, 0.42) + line('M652 798C678 782 712 780 742 794', paint.glint, 4, 0.42) +
    // Cockpit roll, cream piping round the opening.
    line('M330 748C376 762 428 770 476 770C530 770 570 760 604 748', paint.deep, 9, 0.35) +
    fill('M316 736C372 750 426 756 476 756C528 756 570 746 610 733C612 737 611 741 607 744C570 761 528 770 476 770C424 770 368 760 322 744C318 742 315 739 316 736Z', url(id('roll'))) +
    line('M328 743C378 756 428 761 476 761C528 761 568 752 602 741', '#FFFFFF', 2.6, 0.8) +
    // Handle, heart mirror, near windscreen post.
    fill('M392 797C392 790 398 787 408 787H436C444 787 448 791 448 796C448 802 442 805 432 805H406C396 805 392 803 392 797Z', paint.deep, 0.45) +
    fill('M390 793C390 787 396 784 406 784H434C442 784 446 788 446 793C446 798 440 801 430 801H404C394 801 390 798 390 793Z', fills.metal) +
    line('M605 742C594 692 576 642 556 602', metal.deep, 9.5) + line('M604 742C593 692 575 642 555 602', metal.base, 7) + line('M602 738C591 690 573 641 554 603', metal.glint, 2.4) +
    line('M555 602C566 595 586 593 598 597', metal.base, 6) + line('M556 600C567 594 586 592 597 595', metal.glint, 2) +
    line('M598 742L618 716', metal.shade, 6) +
    fill(heart(624, 706, 38), metal.deep) + fill(heart(623, 704, 36), fills.metal) + fill(heart(623, 704, 25), '#EAF6FB') + fill('M614 700L624 694L628 702L618 710Z', '#FFFFFF', 0.9) +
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
  dome: 'M122 746C130 676 156 598 204 548C246 504 316 490 390 490C474 490 538 506 574 552C616 606 642 668 662 744Z',
  doorWindow: 'M322 742V566C322 540 334 528 360 526H466C508 526 534 544 552 574C584 626 606 680 622 742Z',
  rearWindow: 'M292 742V572C292 546 276 540 254 554C208 586 176 656 162 742Z',
} as const;

function bubbleBack(car: Car): string {
  const { id, paint, soft, metal, accent, fills } = car;
  const lining = mix(soft.shade, '#B892CC', 0.32);
  return (
    `<defs>${carDefs(car, 700, 800)}` +
    linear(id('lining'), [{ o: 0, c: mix(lining, '#7F5FA6', 0.4) }, { o: 1, c: lining }], 0, 500, 0, 744, true) +
    linear(id('glass'), [{ o: 0, c: '#FFFFFF', a: 0.42 }, { o: 0.5, c: '#CFEAF6', a: 0.2 }, { o: 1, c: '#E9D7F7', a: 0.32 }], 300, 520, 560, 740, true) +
    linear(id('seat'), [{ o: 0, c: paint.light }, { o: 0.5, c: paint.base }, { o: 1, c: paint.shade }]) +
    `</defs>` +
    floorShadow(id, 450, 376, WHEELS.bubble.at) +
    fill('M170 890H740V920C680 928 230 928 170 920Z', '#33244B') +
    oval(710, 902, 48, 48, '#33244B') + oval(248, 902, 48, 48, '#33244B') +
    // Far side of the cabin, its windows showing the world beyond.
    `<path fill-rule="evenodd" d="M150 748C160 680 178 610 216 560C256 512 322 500 392 500C470 500 530 514 566 558C606 610 632 670 654 748ZM346 728V566C346 546 356 540 374 540H470C508 540 530 556 546 582C574 626 594 676 608 728ZM310 728V572C310 556 296 552 280 562C240 590 210 652 198 728Z" fill="${url(id('lining'))}"/>` +
    fill('M346 728V566C346 546 356 540 374 540H470C508 540 530 556 546 582C574 626 594 676 608 728ZM310 728V572C310 556 296 552 280 562C240 590 210 652 198 728Z', url(id('glass'))) +
    // The windscreen, wrapping round to the far pillar.
    fill('M528 516C600 542 650 636 684 742H640Z', url(id('glass'))) + fill('M606 584L618 590L650 660L646 676Z', '#FFFFFF', 0.6) + line('M528 516C600 542 650 636 684 742', soft.shade, 10) + line('M527 515C599 541 649 635 683 742', lighten(soft.base, 0.3), 6) +
    // Back seat, driver's seat, dashboard and steering wheel.
    fill('M176 760C172 714 178 690 198 680C230 668 272 672 288 684C298 694 300 720 300 760Z', url(id('seat'))) + line('M214 682C208 706 208 730 212 752M248 678C246 704 248 730 250 752', paint.deep, 2.4, 0.4) +
    fill('M296 766C290 712 292 662 306 638C318 620 352 618 366 634C382 658 388 716 392 766Z', paint.deep) +
    fill('M300 766C294 712 296 664 309 641C320 625 350 624 362 638C376 662 382 716 386 766Z', url(id('seat'))) +
    line('M300 736C294 700 296 664 309 641C320 625 350 624 362 638C372 654 378 686 381 716', lighten(soft.base, 0.3), 4.5) +
    fill('M566 756C572 726 596 712 632 716L652 756Z', paint.shade) + fill('M570 740C578 722 600 714 632 718L638 728C612 720 588 726 574 744Z', paint.light) +
    line('M536 716L588 750', INK, 9) +
    `<g transform="rotate(24 534 712)"><ellipse cx="534" cy="712" rx="12" ry="42" fill="none" stroke="${soft.deep}" stroke-width="10"/><ellipse cx="533" cy="711" rx="12" ry="42" fill="none" stroke="${lighten(soft.base, 0.3)}" stroke-width="6.5"/></g>` +
    `<circle cx="535" cy="712" r="9" fill="${accent.base}"/>` +
    // Mirror with a daisy on a string.
    line('M556 588L552 622', metal.shade, 2) + daisy(551, 634, 15, '#FFFFFF', accent.base, 10, 8) +
    fill('M534 580C534 572 566 568 572 574C576 582 570 590 558 592C546 594 534 590 534 580Z', fills.metal) + fill('M539 580C542 575 564 572 568 576C564 580 548 584 539 580Z', '#EAF6FB')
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
    linear(id('dome'), [{ o: 0, c: '#FFFFFF' }, { o: 0.22, c: lighten(soft.base, 0.35) }, { o: 0.6, c: soft.base }, { o: 1, c: mix(soft.shade, soft.base, 0.35) }], 0, 488, 0, 746, true) +
    linear(id('pane'), [{ o: 0, c: '#FFFFFF', a: 0.5 }, { o: 0.55, c: '#CDEBF2', a: 0.3 }, { o: 1, c: '#DCCBF0', a: 0.46 }], 160, 540, 300, 742, true) +
    linear(id('flare'), [{ o: 0, c: paint.light }, { o: 0.25, c: paint.base }, { o: 0.75, c: mix(paint.base, paint.shade, 0.7) }, { o: 1, c: paint.shade }], 0, 806, 0, 905, true) +
    `</defs>` +
    picnic(car) +
    fill('M594 904A82 82 0 0 1 758 904ZM132 904A82 82 0 0 1 296 904Z', '#2B1D42') +
    at.map((q) => wheel(car, 'bubble', q, r)).join('') +
    fill('M286 898H610V912C560 918 340 918 286 912Z', mix(paint.deep, '#2B1D42', 0.5)) +
    // Roof and window frames.
    fill(BUB.rearWindow, url(id('pane'))) + fill('M176 716L232 584L252 566L194 730Z', '#FFFFFF', 0.5) + fill('M206 734L266 562L276 562L220 736Z', '#FFFFFF', 0.34) +
    `<path fill-rule="evenodd" d="${BUB.dome}${BUB.doorWindow}${BUB.rearWindow}" fill="${url(id('dome'))}"/>` +
    line(`${BUB.doorWindow}${BUB.rearWindow}`, mix(paint.deep, INK, 0.3), 4.5, 0.85) + line(`${BUB.doorWindow}${BUB.rearWindow}`, metal.light, 1.8) +
    fill('M214 552C254 512 320 500 390 500C462 500 520 512 552 544C516 520 460 511 390 511C322 511 262 522 214 552Z', '#FFFFFF', 0.95) +
    line('M126 736C136 670 160 602 206 554', '#FFFFFF', 3, 0.7) + line('M576 562C614 614 638 672 656 734', soft.deep, 3, 0.35) +
    line('M307 528V742', soft.deep, 2, 0.45) +
    // Body.
    fill(BUB.body, fills.paint) +
    line('M320 748C318 800 320 850 332 896M618 748C612 786 604 812 596 836', paint.deep, 2.6, 0.6) + line('M323 750C321 800 323 850 335 894M621 750C615 786 607 812 599 834', paint.glint, 1.4, 0.45) +
    fill(`${arch(676)}L752 905A76 78 0 0 0 602 905Z`, url(id('flare'))) + fill(`${arch(214)}L288 905A76 78 0 0 0 140 905Z`, url(id('flare'))) +
    line(arch(676), paint.deep, 2.4, 0.32) + line(arch(214), paint.deep, 2.4, 0.32) +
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
    `<rect x="176" y="592" width="84" height="48" rx="11" fill="#FFE1B4"/><rect x="176" y="622" width="84" height="18" rx="9" fill="#F2B98C"/>` + `<circle cx="201" cy="614" r="14" fill="#8E77BE"/><circle cx="201" cy="614" r="8" fill="#B9A3DC"/>` + `<rect x="222" y="602" width="30" height="10" rx="4" fill="#FFF9EC"/>` + `<circle cx="229" cy="624" r="5" fill="${HUE.roseDeep}"/><circle cx="246" cy="624" r="5" fill="${HUE.mintDeep}"/>` + line('M250 592L268 556', '#B9A3DC', 3)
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
    radial(id('neon'), fade('#FF9DBB', 0.5)) +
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
    oval(450, 900, 300, 26, '#FFFFFF', 0.2) +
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

export const garageLayers: LayerDef[] = [
  { id: 'garageBg', z: 0, bounds: () => FULL_STAGE, build: garageBg },
  { id: 'carBack', z: 10, bounds: () => CAR_BOX, build: (c) => carLayer(c, 'carBack', { convertible: convertibleBack, bubble: bubbleBack }), uses: (c) => c.car },
  { id: 'carFront', z: 20, bounds: () => CAR_BOX, build: (c) => carLayer(c, 'carFront', { convertible: convertibleFront, bubble: bubbleFront }), uses: (c) => c.car },
  { id: 'garageDoor', z: 30, bounds: () => DOOR, build: garageDoor },
  { id: 'garageFront', z: 40, bounds: () => FULL_STAGE, build: garageFront },
];
