/**
 * The legs scene: her legs stretched out over a foamy bath, heels up on a folded towel at the far
 * rim, seen from where she sits. A rubber duck floats alongside and judges every stroke. Built from
 * the limb kit in `arms.ts`, so skin, fuzz and foam behave exactly like they do on her arms.
 *
 * @author Krish Kowli
 */
import type { TargetShape } from '../../core/coverage';
import { lighten, mix } from '../color';
import { softLine } from '../layers/body';
import { FULL_STAGE } from '../layers/common';
import { feather, puff } from '../layers/skin';
import { mirrorPoint, rotateAbout } from '../shapes';
import { linear, radial, sid, url } from '../svg';
import type { ArtContext, LayerDef, Point, Rect, Shape } from '../types';
import {
  beam, bowTail, bubble, candle, clip, crease, cuff, curve, dollops, fluffy, foamDefs, fuzz, fuzzUses, gleam, halo, lather, leaf, limbBounds, limbTargets,
  lockDefs, makeDigit, makeLimb, meltLine, paintDigit, pile, pileTile, ROOM, roomDefs, rooted, roundLimb, seeded, skinTones, steam, suds, tiles, whorl, wisp,
  type Digit, type DigitPlan, type Limb, type Pt,
} from './arms';

type Id = (name: string) => string;
type Tf = (p: Point) => Point;
const P = (x: number, y: number): Point => ({ x, y });

/* Her legs ---------------------------------------------------------------------------------- */

interface Leg {
  limb: Limb;
  toes: Digit[];
  tf: Tf;
}

/** Little toe to big toe, for the viewer's left foot. */
const TOES: readonly DigitPlan[] = [
  { base: [220, 296], tip: [203, 214], bow: -2, w: [14.5, 15.5, 14.8, 14.6, 15.8, 13], round: 1.02, nail: { d: -2, w: 9.6, h: 9 }, folds: [0.62] },
  { base: [238, 286], tip: [224, 189], bow: -2, w: [15, 16, 15, 14.8, 16.2, 13.8], round: 1.04, nail: { d: -2, w: 10.4, h: 10.4 }, folds: [0.62] },
  { base: [262, 276], tip: [252, 168], bow: -1, w: [15.5, 16.5, 15.4, 15, 16.6, 14.2], round: 1.04, nail: { d: -2, w: 11, h: 11.4 }, folds: [0.64] },
  { base: [287, 270], tip: [283, 152], bow: 0, w: [16, 17, 15.8, 15.4, 17.2, 15], round: 1.06, nail: { d: -2, w: 11.6, h: 12.4 }, folds: [0.64] },
  { base: [321, 282], tip: [324, 166], bow: 1, w: [23, 25.4, 24, 23.6, 26.4, 23], round: 1.02, nail: { d: -3, w: 18, h: 17.4 }, folds: [0.6] },
];
const CAP: readonly Pt[] = [[208, 226], [244, 202], [284, 192], [326, 204]];
const OUTER: readonly Pt[] = [[197, 246], [199, 286], [213, 330], [231, 372], [240, 408], [241, 432], [247, 466], [242, 524], [228, 604], [208, 690], [191, 776], [183, 856], [186, 950], [192, 1040], [194, 1230]];
const INNER: readonly Pt[] = [[349, 232], [354, 266], [349, 308], [343, 346], [346, 380], [352, 404], [347, 440], [346, 478], [355, 556], [371, 644], [384, 732], [389, 808], [386, 896], [378, 984], [372, 1060], [372, 1230]];

/** The right leg is the left one mirrored, a little higher, with the foot fallen outwards. */
function legs(): [Leg, Leg] {
  const make = (mirrored: boolean): Leg => {
    const turn = rotateAbout(P(620, 1100), 1.2, mirrorPoint(450));
    const tf: Tf = mirrored ? (p) => { const q = turn(p); return P(q.x - 6, q.y - 8); } : rotateAbout(P(280, 1100), -0.6);
    return { limb: makeLimb({ outer: OUTER, inner: INNER, cap: CAP, from: 474, to: 1052, shine: -0.28, tf, mirrored }), toes: TOES.map((t) => makeDigit(t, tf, mirrored)), tf };
  };
  return [make(false), make(true)];
}

function paintFoot(ctx: ArtContext, id: Id, k: string, g: Leg): string {
  const { skin } = ctx;
  const t = skinTones(skin);
  const s = g.toes[0]?.mirrored ? -1 : 1;
  const at = (x: number, y: number): Point => g.tf(P(x, y));
  const dab = (tone: string, x: number, y: number, rx: number, ry: number, a: number, deg = 0): string => {
    const p = at(x, y);
    return puff(id(tone), p.x, p.y, rx, ry, a, deg * s);
  };
  const roots: readonly (readonly [number, number, number])[] = [[217, 276, 20], [236, 264, 20], [260, 254, 21], [286, 249, 22], [322, 260, 34]];
  const tendons: readonly (readonly [number, number, number])[] = [[254, 330, -20], [271, 322, -10], [289, 318, 0], [310, 326, 12]];
  return (
    rooted(id(`${k}-to`), at(277, 266), at(266, 214), g.toes.map((d, i) => paintDigit(ctx, id, `${k}f${i}`, d, i + (s < 0 ? 1 : 0))).join('')) +
    `<g clip-path="${url(id(`${k}-all`))}">` +
    `<path d="${([[221, 244, 229, 274], [245, 226, 250, 262], [271, 214, 273, 252], [302, 210, 303, 256]] as const).map(([x0, y0, x1, y1]) => crease(at(x0, y0), at((x0 + x1) / 2, (y0 + y1) / 2), at(x1, y1), 2.6)).join('')}" fill="${t.fold}" fill-opacity="0.5"/>` +
    tendons.map(([x, y, deg]) => dab('dim', x + 7 * s, y, 7, 46, 0.15, deg) + dab('glow', x - s, y, 6, 42, 0.22, deg)).join('') +
    roots.map(([x, y, r]) => dab('blush', x, y - 4, r * 1.1, 20, 0.1) + dab('dim', x + 4 * s, y + 13, r, 10, 0.2) + dab('glow', x - 3 * s, y - 4, r * 0.7, 14, 0.32)).join('') +
    // Ankle bones: the inner one sits higher.
    dab('dim', 334 + 6 * s, 424, 28, 24, 0.24) + dab('glow', 334 - 3 * s, 402, 22, 26, 0.32) +
    dab('dim', 254 + 6 * s, 448, 25, 22, 0.24) + dab('glow', 254 - 3 * s, 428, 20, 23, 0.28) +
    `</g>`
  );
}

/** Where the robe ends: a fold of towelling over each knee, the left one lapping over the right. */
const hemEdge = (g: Leg, dy = 0): Point[] => ([[-1.94, 66], [-1.5, 22], [-0.8, -10], [0, -22], [0.8, -10], [1.5, 22], [1.94, 66]] as const).map(([u, y]) => {
  const c = g.limb.at(0, 1100);
  return P(c.x + u * g.limb.half(1080), c.y + 10 + y + dy);
});

function legsSkin(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'legsSkin', name);
  const { skin } = ctx;
  const t = skinTones(skin);
  const both = legs();
  const use = (name: string): string => `<use href="#${id(name)}"/>`;
  const outline = (name: string, q: Shape): string => `<path id="${id(name)}" d="${q.d}"/>`;
  const shadow = (g: Leg, k: string): string =>
    `<g transform="translate(24 20)">${softLine(id(`${k}-as`), g.limb.along(0.72, 400, 1090).d, '#24557A', 66, 0.42, 16, 20)}</g>` +
    puff(id('cast'), g.tf(P(276, 280)).x + 24, g.tf(P(276, 280)).y + 22, 118, 170, 0.7);
  return (
    `<defs>` +
    feather(id('glow'), skin.highlight) + feather(id('dim'), t.core) + feather(id('blush'), skin.blush) + feather(id('cast'), '#4B4380') +
    pileTile(id) +
    `</defs>` +
    both.map((g, i) => shadow(g, `${i}`)).join('') +
    [...both.entries()]
      .reverse()
      .map(([i, g]) => {
        const k = `${i}`;
        const l = g.limb;
        const names = [`${k}l`, ...g.toes.map((_, j) => `${k}f${j}-o`)];
        return (
          `<defs>${outline(`${k}l`, l.skin)}${g.toes.map((d, j) => outline(`${k}f${j}-o`, d.shape)).join('')}<clipPath id="${id(`${k}-c`)}">${use(`${k}l`)}</clipPath><clipPath id="${id(`${k}-all`)}">${names.map(use).join('')}</clipPath></defs>` +
          // Solid skin behind the toes, for where their roots fade out.
          `<g fill="${mix(skin.base, skin.shade, 0.45)}">${names.slice(1).map(use).join('')}</g>` +
          `<g clip-path="${url(id(`${k}-c`))}">${roundLimb(ctx, l, [190, 290, 375, 430, 500, 640, 800, 960, 1240])}</g>` +
          paintFoot(ctx, id, k, g) +
          `<g clip-path="${url(id(`${k}-all`))}">` +
          // The shin bone: a soft plane change just right of the light.
          meltLine(id(`${k}-sb`), l.along(0.16, 500, 980).poly.filter((_, j) => j % 8 === 0), t.turn, 26, 0.34, 11, 0.3, 7) +
          gleam(ctx, l, 13) +
          softLine(id(`${k}-cs`), curve(hemEdge(g, -4)).d, mix(skin.shade, skin.deep, 0.7), 28, 0.75, 10, 9) +
          `</g>` +
          cuff(ctx, id, `${k}s`, hemEdge(g), 74, 30, 71 + i)
        );
      })
      .join('')
  );
}

/** The skin to foam up and shave: one shape per limb. */
export const legsTargets = (_ctx: ArtContext): TargetShape[] => limbTargets(legs().map((g) => g.limb));

function legsHair(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'legsHair', name);
  const [a, b] = legs();
  const bow = a.limb.at(-0.02, 800);
  const swirl = b.limb.at(0.05, 850);
  return (
    `<defs>${lockDefs(id)}</defs>` +
    fuzz(ctx, id, 'a', a.limb, 21, hemEdge(a), [{ p: P(bow.x, bow.y - 40), r: 30 }]) +
    bowTail(ctx, bow, -7, 1.4, '#FF9FB9') +
    fuzz(ctx, id, 'b', b.limb, 22, hemEdge(b), [{ p: swirl, r: 42 }]) +
    whorl(ctx, id, swirl, 52, 200) +
    // The toes have a little something too.
    [a, b].map((g) => [[4, 0.5, 0.86], [3, 0.52, 0.56]].map(([i = 0, t = 0, sc = 1]) => { const d = g.toes[i]; return d ? wisp(ctx, d.at(t, 0), (d.mirrored ? -1 : 1) * 4, sc) : ''; }).join('')).join('')
  );
}

function legsFoam(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'legsFoam', name);
  return `<defs>${foamDefs(id)}</defs>${legs().map((g, i) => lather(id, `${i}`, g.limb, 41 + i)).join('')}`;
}

/* The bath ---------------------------------------------------------------------------------- */

export const DUCK = { lit: '#FFEFA0', body: '#FFD95C', shade: '#F2B13C', deep: '#D98A2B', beak: '#FF9A4D', beakDark: '#DE6B2E' } as const;

/** A rubber duck with very high standards: heavy lids, one eyebrow up, a closed and rather smug little smile. Drawn facing left around its waterline. */
function duck(id: Id, x: number, y: number, sc: number): string {
  // A big eye looking down its beak at the legs, half covered by the lid.
  const eye = (k: string, cx: number, r: number): string => {
    const lid = `M${cx - r - 3} -62Q${cx - r * 0.2} ${-66 - r * 0.1} ${cx + r + 3} -64V-86H${cx - r - 3}Z`;
    return (
      `<defs>${clip(id(k), `M${cx - r} -66A${r} ${r * 1.12} 0 1 1 ${cx + r} -66A${r} ${r * 1.12} 0 1 1 ${cx - r} -66Z`)}</defs>` +
      `<g clip-path="${url(id(k))}"><rect x="${cx - r}" y="-82" width="${r * 2}" height="32" fill="#FFFFFF"/><circle cx="${cx - r * 0.3}" cy="-61.5" r="${r * 0.56}" fill="#3A2430"/><circle cx="${cx - r * 0.02}" cy="-60.5" r="${r * 0.17}" fill="#FFFFFF"/>` +
      `<path d="${lid}" fill="${mix(DUCK.body, DUCK.shade, 0.45)}"/></g>` +
      `<path d="M${cx - r - 2} -62Q${cx - r * 0.2} ${-66 - r * 0.1} ${cx + r + 2} -64.5" fill="none" stroke="#8A5320" stroke-width="3" stroke-linecap="round"/>`
    );
  };
  return (
    `<defs>${radial(id('duck'), [{ o: 0, c: DUCK.lit }, { o: 0.45, c: DUCK.body }, { o: 0.85, c: DUCK.shade }, { o: 1, c: DUCK.deep }], 0.36, 0.26, 0.86)}${linear(id('beak'), [{ o: 0, c: lighten(DUCK.beak, 0.4) }, { o: 0.5, c: DUCK.beak }, { o: 1, c: DUCK.beakDark }])}</defs>` +
    `<g transform="translate(${x} ${y}) scale(${sc})">` +
    `<ellipse cx="8" cy="8" rx="78" ry="15" fill="#2F7F98" fill-opacity="0.35"/>` +
    `<path d="M-56 -14C-58 -38 -34 -44 -14 -40C10 -34 34 -34 52 -46C62 -54 74 -48 72 -34C70 -6 48 12 6 13C-36 14 -54 4 -56 -14Z" fill="${url(id('duck'))}"/>` +
    `<path d="M-4 -16C6 -30 34 -30 46 -22C42 -4 16 2 2 -4C-4 -7 -6 -11 -4 -16Z" fill="${DUCK.shade}" fill-opacity="0.75"/><path d="M-1 -17C10 -28 32 -28 43 -21C36 -9 14 -6 4 -10C0 -12 -2 -14 -1 -17Z" fill="${DUCK.lit}" fill-opacity="0.85"/>` +
    `<ellipse cx="-22" cy="-62" rx="38" ry="36" fill="${url(id('duck'))}"/>` +
    `<path d="M-28 -96C-30 -108 -18 -112 -15 -104C-10 -112 0 -106 -6 -98C-12 -94 -22 -92 -28 -96Z" fill="${DUCK.body}"/>` +
    // One brow stays down, the other has opinions.
    `<path d="M-53 -78Q-45 -82 -36 -79M-20 -84Q-9 -94 3 -84" fill="none" stroke="#8A5320" stroke-width="3.2" stroke-linecap="round"/>` +
    eye('e1', -42, 10.5) + eye('e2', -10, 12.5) +
    `<ellipse cx="4" cy="-44" rx="9" ry="6" fill="#FF9A8A" fill-opacity="0.7"/>` +
    // The bill is shut, and one corner runs up into the cheek.
    `<path d="M-60 -45C-59 -53 -48 -57 -37 -56C-28 -55 -22 -49 -9 -49C-8 -41 -21 -33 -37 -33C-51 -34 -60 -38 -60 -45Z" fill="${url(id('beak'))}"/>` +
    `<path d="M-57 -44C-47 -38 -24 -37 -9 -49" fill="none" stroke="#A8481C" stroke-width="2.8" stroke-linecap="round"/><path d="M-10 -53Q-4 -50 -5 -44" fill="none" stroke="${DUCK.deep}" stroke-width="2.8" stroke-linecap="round"/>` +
    `<path d="M-52 -50C-47 -53 -40 -53.5 -35 -53" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-opacity="0.75" stroke-linecap="round"/>` +
    `<path d="M-55 -78C-51 -88 -43 -93 -35 -95" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-opacity="0.8" stroke-linecap="round"/>` +
    `</g>` +
    // A dab of foam on its head.
    dollops(id, [{ x: x - 32 * sc, y: y - 98 * sc, r: 11 * sc, tone: 0 }, { x: x - 16 * sc, y: y - 101 * sc, r: 13 * sc, tone: 0 }, { x: x - 23 * sc, y: y - 110 * sc, r: 9 * sc, tone: 0 }])
  );
}

function legsBg(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'legsBg', name);
  const M = ROOM;
  const rng = seeded(9);
  const pink = mix(M.blush, '#FFB3C6', 0.35);
  const pinkDeep = mix(pink, M.shadow, 0.42);
  // Suds: banks along both sides of the bath and at the far end, clear water under her legs.
  const far = suds([[22, 480, 40], [78, 484, 30], [452, 490, 26], [822, 484, 28], [876, 480, 40]], seeded(4));
  const near = suds([[2, 590, 32], [6, 660, 38], [0, 740, 34], [8, 830, 46], [36, 910, 56], [26, 1000, 60], [62, 1080, 58], [28, 1170, 66], [896, 560, 34], [902, 640, 26], [900, 850, 46], [872, 930, 54], [884, 1020, 60], [852, 1100, 56], [886, 1180, 66], [452, 1060, 34], [440, 1120, 44]], seeded(6));
  const ripple = (x: number, y: number, w: number): string => `M${x} ${y}q${w / 4} -7 ${w / 2} 0t${w / 2} 0`;
  const top = curve([P(120, 392), P(122, 366), P(150, 356), P(300, 352), P(450, 354), P(600, 352), P(752, 356), P(780, 366), P(782, 392)]).poly;
  const low = curve([P(782, 392), P(784, 450), P(778, 520), P(700, 528), P(450, 532), P(200, 528), P(124, 520), P(118, 450), P(120, 392)]).poly;
  const cloth = `M120 392${fluffy(top, 11, 3, rng)}${fluffy(low, 11, 3, rng)}Z`;
  const fold = (name: string, x: number, w: number, a: number): string => meltLine(id(name), [P(x, 390), P(x + 5, 460), P(x - 4, 550)], pinkDeep, w, a, w * 0.42, 0.3, 7);
  const bottle = (x: number, w: number, h: number, c: string, name: string): string =>
    halo(id, 'foot', x + w / 2 + 6, 372, w * 0.9, 9, 0.9) +
    `<defs>${linear(id(name), [{ o: 0, c: mix(c, M.shadow, 0.2) }, { o: 0.3, c: lighten(c, 0.55) }, { o: 0.6, c }, { o: 1, c: mix(c, M.shadow, 0.45) }], 0, 0, 1, 0)}</defs>` +
    `<rect x="${x + w * 0.3}" y="${372 - h - 26}" width="${w * 0.4}" height="30" rx="5" fill="#EDC27A"/><rect x="${x + w * 0.38}" y="${372 - h - 24}" width="${w * 0.1}" height="22" rx="2" fill="#FFF3D6" fill-opacity="0.9"/>` +
    `<rect x="${x}" y="${372 - h}" width="${w}" height="${h}" rx="${w * 0.28}" fill="${url(id(name))}"/>` +
    `<rect x="${x + w * 0.14}" y="${372 - h * 0.66}" width="${w * 0.72}" height="${h * 0.36}" rx="6" fill="#FFFFFF" fill-opacity="0.72"/>` +
    `<path d="M${x + w / 2} ${372 - h * 0.37}c-14 -8 -12 -19 -5 -19c3 0 4 2 5 4c1 -2 2 -4 5 -4c7 0 9 11 -5 19Z" fill="${mix(c, '#D9689A', 0.45)}"/>`;
  return (
    `<defs>${roomDefs(id)}${foamDefs(id)}${pileTile(id)}${clip(id('cloth'), cloth)}` +
    linear(id('rim'), [{ o: 0, c: '#FFFFFF' }, { o: 0.45, c: M.porcelain }, { o: 1, c: mix(M.wall, M.dusk, 0.35) }]) +
    linear(id('inner'), [{ o: 0, c: mix(M.dusk, M.shadow, 0.35) }, { o: 0.3, c: mix(M.wall, M.dusk, 0.4) }, { o: 1, c: M.wall }]) +
    linear(id('water'), [{ o: 0, c: '#BCE4EA' }, { o: 0.25, c: '#93CFDB' }, { o: 1, c: '#74B8CC' }]) +
    linear(id('towel'), [{ o: 0, c: lighten(pink, 0.55) }, { o: 0.16, c: lighten(pink, 0.4) }, { o: 0.3, c: pink }, { o: 1, c: mix(pink, pinkDeep, 0.55) }]) +
    `</defs>` +
    tiles(id, 372) +
    beam(id, 170, 100, 0.85) +
    beam(id, 330, 44, 0.75) +
    // Greenery hanging into the corner.
    `<path d="M742 -10C800 20 852 60 880 150" fill="none" stroke="${M.leafDark}" stroke-width="4.5" stroke-linecap="round"/>` +
    leaf(760, 0, 66, 118, 1) + leaf(790, 14, 74, 140, 0) + leaf(812, 28, 72, 70, 1) + leaf(838, 52, 78, 142, 1) + leaf(850, 66, 70, 62, 0) + leaf(866, 100, 72, 138, 0) + leaf(876, 128, 62, 72, 1) + leaf(880, 146, 66, 104, 0) +
    steam(id, 's1', 446, 330, 1.05, 0.85) + steam(id, 's2', 478, 280, 0.7, 0.75) +
    // The far rim, the inside of the tub, the water.
    `<rect y="350" width="900" height="50" fill="${url(id('rim'))}"/><rect y="354" width="900" height="6" fill="#FFFFFF"/>` +
    `<rect y="400" width="900" height="100" fill="${url(id('inner'))}"/>` +
    `<path d="M0 486Q450 474 900 486V1200H0Z" fill="${url(id('water'))}"/>` +
    `<path d="M0 487Q450 475 900 487" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-opacity="0.85"/>` +
    `<path d="${ripple(404, 580, 90)}${ripple(56, 560, 90)}${ripple(420, 690, 70)}${ripple(66, 690, 70)}${ripple(700, 560, 110)}${ripple(412, 800, 84)}${ripple(716, 820, 100)}${ripple(420, 930, 70)}" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-opacity="0.6" stroke-linecap="round"/>` +
    dollops(id, far) +
    // On the rim: candles on the left, bottles on the right.
    candle(id, 14, 376, 58, 104) + candle(id, 78, 380, 46, 52) +
    bottle(800, 42, 74, '#C9B2F2', 'b1') + bottle(850, 40, 52, '#A8E0D3', 'b2') +
    // A thick folded towel for her heels.
    `<path d="${cloth}" fill="#2F6C8C" fill-opacity="0.25" transform="translate(10 12)"/>` +
    `<path d="${cloth}" fill="${url(id('towel'))}"/><g clip-path="${url(id('cloth'))}">` +
    pile(id, { x: 110, y: 340, w: 690, h: 200 }, pinkDeep, lighten(pink, 0.6)) +
    fold('f1', 172, 22, 0.75) + fold('f2', 450, 30, 0.8) + fold('f3', 706, 24, 0.85) +
    softLine(id('lip'), 'M110 398Q450 392 790 398', pinkDeep, 14, 0.5, 7, 7) +
    `<path d="M110 494Q450 500 790 494" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-opacity="0.75"/><path d="M110 508Q450 514 790 508" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-opacity="0.7"/>` +
    `</g>` +
    dollops(id, near) +
    duck(id, 802, 740, 1.14) +
    dollops(id, suds([[738, 764, 20], [780, 772, 17], [834, 772, 18], [884, 764, 28]], seeded(8))) +
    bubble(id, 60, 66, 34) + bubble(id, 128, 26, 16) + bubble(id, 26, 150, 12) + bubble(id, 128, 170, 20) + bubble(id, 400, 74, 11) + bubble(id, 720, 210, 17) + bubble(id, 92, 760, 22) + bubble(id, 128, 640, 12) + bubble(id, 452, 640, 13) + bubble(id, 470, 870, 17) + bubble(id, 716, 616, 11)
  );
}

/** From the hair on her toes down to the robe. */
const hairBounds = (): Rect => {
  const b = limbBounds(legs().map((g) => g.limb), 64);
  return { ...b, y: 130, h: b.y + b.h - 130 };
};

export const legsLayers: LayerDef[] = [
  { id: 'legsBg', z: 0, bounds: () => FULL_STAGE, build: legsBg },
  { id: 'legsSkin', z: 10, bounds: () => FULL_STAGE, build: legsSkin },
  { id: 'legsHair', z: 20, bounds: hairBounds, build: legsHair, uses: fuzzUses },
  { id: 'legsFoam', z: 30, bounds: () => limbBounds(legs().map((g) => g.limb), 56), build: legsFoam },
];
