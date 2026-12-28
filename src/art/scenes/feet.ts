/**
 * The pedicure: her two feet from above, side by side on a fluffy lilac towel. The rubber duck has
 * taken over the foot bath: towel turban, cucumber eyes, and its own pedicure in her colour. One foot is drawn as data and mirrored; the light never is, so
 * both are lit from the upper left. The nails are the same kit as the fingers, cut to a soft square.
 *
 * @author Krish Kowli
 */
import type { TargetShape } from '../../core/coverage';
import { darken, lighten, mix } from '../color';
import { softLine } from '../layers/body';
import { FULL_STAGE } from '../layers/common';
import { feather, puff } from '../layers/skin';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, LayerDef, Point } from '../types';
import { bareTargets, bone, bottle, bow, clipped, curve, fill, filed, filedTargets, flower, fluffy, GOLD, GOLD_DARK, leaf, nailLayers, petalDrop, pile, robeTones, seeded, softEdge, stroke, tuftTile, type Bone, type Digit, type Id, type NailSpot } from './hands';
import { DUCK } from './legs';

const WHITE = '#FFFFFF';
const LILAC = '#BFA8E0';
const LILAC_DEEP = '#8B74BC';
const DUSK = '#4E3A7A';

/* Her feet ---------------------------------------------------------------------------------- */

/** The foot on the right, big toe first. The other one is its mirror image. */
const TOES: readonly Digit[] = [
  { nail: { x: 524, y: 442, w: 100, h: 106, deg: 1, grow: 28, lean: 2, cut: 'square' }, root: { x: 520, y: 750 }, half: 58, web: [600, 584], flare: 1.02, reach: 62 },
  { nail: { x: 623, y: 474, w: 67, h: 82, deg: 3, grow: 25, lean: -2, cut: 'square' }, root: { x: 607, y: 734 }, half: 40, web: [584, 598], flare: 0.97, reach: 49 },
  { nail: { x: 703, y: 511, w: 64, h: 78, deg: 6, grow: 27, lean: 2, cut: 'square' }, root: { x: 676, y: 742 }, half: 38.5, web: [598, 626], flare: 0.97, reach: 47 },
  { nail: { x: 776, y: 562, w: 62, h: 74, deg: 9, grow: 23, lean: 2, cut: 'square' }, root: { x: 736, y: 762 }, half: 37.5, web: [626, 668], flare: 0.97, reach: 45 },
  { nail: { x: 840, y: 626, w: 58, h: 68, deg: 12, grow: 20, lean: 1, cut: 'square' }, root: { x: 790, y: 800 }, half: 35.5, web: [668, 690], flare: 0.99, reach: 42 },
];

const flipDigit = (d: Digit): Digit => ({ ...d, nail: { ...d.nail, x: 900 - d.nail.x, deg: -d.nail.deg, lean: -d.nail.lean }, root: { x: 900 - d.root.x, y: d.root.y } });
const LEFT: readonly Digit[] = TOES.map(flipDigit);

/** Left to right across both feet. */
const NAILS: readonly NailSpot[] = [...[...LEFT].reverse(), ...TOES].map((d) => d.nail);

const BONES: readonly Bone[] = TOES.map(bone);

/** One foot as a single line: ankle, instep, round every toe, and down the outer side. */
const FOOT: readonly Point[] = (() => {
  const webs: readonly (readonly Point[])[] = [
    [{ x: 583, y: 610 }],
    [{ x: 656, y: 622 }],
    [{ x: 726, y: 652 }],
    [{ x: 790, y: 696 }],
    [{ x: 856, y: 752 }, { x: 840, y: 832 }, { x: 806, y: 912 }, { x: 774, y: 986 }, { x: 766, y: 1056 }, { x: 770, y: 1130 }],
  ];
  const pts: Point[] = [{ x: 526, y: 1130 }, { x: 530, y: 1056 }, { x: 526, y: 986 }, { x: 514, y: 902 }, { x: 486, y: 812 }, { x: 465, y: 724 }];
  TOES.forEach((f, i) => {
    const b = BONES[i] as Bone;
    pts.push(...b.left.filter((p) => p.y < f.web[0]), ...b.cap, ...b.right.filter((p) => p.y < f.web[1]), ...(webs[i] ?? []));
  });
  return pts;
})();

const mirror = (p: Point): Point => ({ x: 900 - p.x, y: p.y });

function foot(ctx: ArtContext, id: Id, side: 'left' | 'right'): string {
  const { skin } = ctx;
  const flip = side === 'left';
  const my: Id = (name) => id(`${side}-${name}`);
  const x = (v: number): number => (flip ? 900 - v : v);
  const shade = mix(skin.shade, skin.deep, 0.35);
  const core = mix(skin.shade, skin.deep, 0.7);
  const outline = curve(flip ? [...FOOT].reverse().map(mirror) : FOOT, true);
  const toes = flip ? LEFT : TOES;
  const bones = flip ? LEFT.map(bone) : BONES;

  const defs =
    `<path id="${my('foot')}" d="${outline}"/><clipPath id="${my('all')}"><use href="#${my('foot')}"/></clipPath>` +
    linear(my('crease'), [{ o: 0, c: shade, a: 0 }, { o: 0.4, c: shade, a: 0.8 }, { o: 1, c: shade, a: 0.8 }]) +
    linear(my('melt'), [{ o: 0, c: skin.base, a: 0 }, { o: 0.45, c: skin.base, a: 0.55 }, { o: 1, c: skin.base }], x(574), 590, x(606), 736, true) +
    bones
      .map((b, i) => {
        const p = b.at(0.7);
        const a = (b.lean(0.7) * Math.PI) / 180;
        const h = b.half(0.8) * 1.04;
        const across = { x: Math.cos(a) * h, y: Math.sin(a) * h };
        const stops = [
          { o: 0, c: mix(skin.base, shade, 0.75) },
          { o: 0.12, c: mix(skin.base, skin.shade, 0.1) },
          { o: 0.32, c: skin.light },
          { o: 0.52, c: mix(skin.base, skin.light, 0.35) },
          { o: 0.7, c: skin.base },
          { o: 0.88, c: mix(skin.base, skin.shade, 0.8) },
          { o: 1, c: shade },
        ];
        return `<clipPath id="${my(`c${i}`)}"><path d="${curve(b.outline, true)}"/></clipPath>` + linear(my(`tube${i}`), stops, p.x - across.x, p.y - across.y, p.x + across.x, p.y + across.y, true);
      })
      .join('');

  const toe = (b: Bone, i: number): string => {
    const { nail, half } = toes[i] as Digit;
    const k = half / 56;
    const nk = nail.w / 90;
    const j = b.at(0.5);
    const w = b.half(0.5);
    const arc = (y: number, r: number, a: number): string => stroke(`M${n(-r)} ${n(y + 2 * k)}Q0 ${n(y - 5 * k)} ${n(r)} ${n(y + 2 * k)}`, core, 1.2 + 0.9 * k, a);
    return clipped(
      my(`c${i}`),
      `<rect width="900" height="1200" fill="${url(my(`tube${i}`))}"/>` +
        `<g transform="translate(${n(j.x)} ${n(j.y)}) rotate(${n(b.lean(0.5))})">` +
        puff(id('f-shade'), w * 0.16, 20 * k, w * 0.9, 17 * k, 0.36) +
        puff(id('f-glow'), -w * 0.22, -8 * k, w * 0.5, 20 * k, 0.5) +
        arc(-4 * k, w * 0.42, 0.24) +
        arc(8 * k, w * 0.5, 0.28) +
        `</g>` +
        `<g transform="translate(${n(nail.x)} ${n(nail.y)}) rotate(${n(nail.deg)})">` +
        puff(id('f-rose'), 0, -nail.h * 0.16, nail.w * 0.76, nail.h * 0.72, 0.36) +
        // The toe rounds away past the nail.
        puff(id('f-glow'), -nail.w * 0.16, -nail.h * 0.56, nail.w * 0.34, 6 * k, 0.5) +
        softLine(my(`bed${i}`), filed(nail), core, 7 * nk, 0.62, 3.4 * nk, 4) +
        softLine(my(`lip${i}`), `M${n(-nail.w * 0.5)} ${n(nail.h * 0.34)}Q${n(-nail.w * 0.42)} ${n(nail.h * 0.62)} 0 ${n(nail.h * 0.62)}Q${n(nail.w * 0.36)} ${n(nail.h * 0.62)} ${n(nail.w * 0.48)} ${n(nail.h * 0.4)}`, skin.highlight, 5 * nk, 0.42, 3 * nk, 3) +
        `</g>`,
    );
  };

  // The instep is a long ridge from the ankle to the second toe, with tendons fanning out of it.
  const ridge = flip ? -4 : 4;
  const back =
    puff(id('f-light'), x(626) - 14, 850, 96, 260, 0.8, ridge) +
    puff(id('f-glow'), x(630) - 24, 900, 46, 190, 0.38, ridge) +
    puff(id('f-shade'), x(flip ? 506 : 826), 870, 74, 210, flip ? 0.55 : 0.7, flip ? -4 : 12) +
    puff(id('f-shade'), x(flip ? 830 : 504), 870, 50, 190, flip ? 0.3 : 0.4, flip ? -12 : 4) +
    [
      [612, 690, 16, 92, 5],
      [670, 706, 15, 86, 14],
      [722, 730, 14, 78, 22],
    ]
      .map(([px, py, rx, ry, deg]) => puff(id('f-light'), x(px ?? 0) - 3, py ?? 0, rx ?? 0, ry ?? 0, 0.3, (flip ? -1 : 1) * (deg ?? 0)))
      .join('') +
    [
      [592, 656, 17, 62, 3],
      [656, 666, 16, 60, 9],
      [722, 676, 16, 56, 16],
      [785, 694, 15, 44, 20],
    ]
      .map(([px, py, rx, ry, deg]) => puff(id('f-shade'), x(px ?? 0) + 3, py ?? 0, rx ?? 0, ry ?? 0, 0.32, (flip ? -1 : 1) * (deg ?? 0)))
      .join('') +
    // Ankle bones, barely there.
    puff(id('f-shade'), x(756) + 6, 996, 38, 44, 0.3) +
    puff(id('f-glow'), x(752) - 6, 974, 30, 34, 0.28) +
    puff(id('f-shade'), x(538) + 6, 984, 34, 40, 0.24) +
    puff(id('f-glow'), x(542) - 6, 962, 28, 32, 0.26);

  return (
    `<defs>${defs}</defs>` +
    `<g fill="none" stroke="${DUSK}" stroke-linejoin="round" transform="translate(11 17)">${[34, 27, 20, 14, 9, 4].map((w) => `<use href="#${my('foot')}" stroke-width="${w}" stroke-opacity="0.05"/>`).join('')}<use href="#${my('foot')}" fill="${DUSK}" fill-opacity="0.24" stroke="none"/></g>` +
    `<use href="#${my('foot')}" fill="${skin.base}"/>` +
    clipped(
      my('all'),
      // Whatever shows between two toes below the webbing is a crease.
      `<rect x="${flip ? 92 : 566}" y="566" width="242" height="190" fill="${url(my('crease'))}"/>` +
        bones.map(toe).join('') +
        `<path d="M${x(430)} 570H${x(900)}V1200H${x(430)}Z" fill="${url(my('melt'))}"/>` +
        back +
        softEdge(my('foot'), shade, 44, 0.6) +
        softLine(my('hem'), flip ? 'M40 1064Q250 1000 450 1052' : 'M450 1052Q650 1000 860 1064', core, 40, 0.9, 14, 9),
    )
  );
}

const HEM: readonly Point[] = [...bow({ x: 40, y: 1064 }, { x: 250, y: 1000 }, { x: 450, y: 1052 }), ...bow({ x: 450, y: 1052 }, { x: 650, y: 1000 }, { x: 860, y: 1064 }).slice(1)];

/** The robe's hem, draped over both ankles. */
function hem(ctx: ArtContext, id: Id): string {
  const t = robeTones(ctx);
  const trim = ctx.robe.trim;
  const low = (dy: number): string => `M40 ${1064 + dy}Q250 ${1000 + dy} 450 ${1052 + dy}Q650 ${1000 + dy} 860 ${1064 + dy}`;
  const edge = `M40 1064${fluffy(HEM, 12, 3.4, seeded(12))}C872 1110 880 1160 884 1204L16 1204C20 1160 28 1110 40 1064Z`;
  return (
    `<defs><path id="${id('cut')}" d="${edge}"/><clipPath id="${id('hem')}"><use href="#${id('cut')}"/></clipPath>${tuftTile(id('tufts'), seeded(3))}` +
    linear(id('cloth'), [{ o: 0, c: t.half }, { o: 0.08, c: t.base }, { o: 0.26, c: t.lit }, { o: 0.46, c: t.half }, { o: 0.54, c: t.half }, { o: 0.72, c: t.lit }, { o: 0.9, c: t.half }, { o: 1, c: t.shade }], 16, 0, 884, 0, true) +
    `</defs>` +
    softLine(id('fall'), low(6), DUSK, 22, 0.3, 9, 8) +
    `<use href="#${id('cut')}" fill="${url(id('cloth'))}"/>` +
    clipped(
      id('hem'),
      pile(id('tufts'), { x: 14, y: 1016, w: 872, h: 190 }, t.deep, t.lit) +
        softLine(id('roll'), low(8), t.lit, 12, 0.9, 4, 8) +
        stroke(low(31), darken(mix(trim, '#A99CC8', 0.4), 0.16), 11, 0.5) +
        stroke(low(29), trim, 9.5) +
        stroke(low(27), lighten(trim, 0.6), 2.6, 0.8) +
        softLine(id('dip'), 'M450 1046C446 1100 452 1150 448 1210', t.deep, 26, 0.6, 12, 9) +
        softLine(id('fold-l'), 'M150 1080C140 1120 128 1160 122 1210', t.deep, 14, 0.4, 9, 8) +
        softLine(id('fold-r'), 'M736 1080C748 1120 760 1160 764 1210', t.deep, 18, 0.55, 9, 8),
    )
  );
}

function feet(ctx: ArtContext): string {
  const { skin } = ctx;
  const id: Id = (name) => sid(ctx, 'feetSkin', name);
  return (
    `<defs>${feather(id('f-shade'), mix(skin.shade, skin.deep, 0.35))}${feather(id('f-light'), skin.light)}${feather(id('f-glow'), skin.highlight)}${feather(id('f-rose'), skin.blush)}</defs>` +
    foot(ctx, id, 'left') +
    foot(ctx, id, 'right') +
    hem(ctx, id)
  );
}

/* The spa floor ----------------------------------------------------------------------------- */

const TILE_TONES = ['#E6F2EC', '#D9ECE4', '#EDF1EA'] as const;

/** Glazed mint and cream floor tiles, laid square. */
function tiles(): string {
  const size = 150;
  const paths = ['', '', ''];
  let glint = '';
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++) {
      const x = col * size + 3;
      const y = row * size - 60 + 3;
      const s = size - 6;
      const k = (row * 2 + col * 5 + ((row * col) % 3)) % 3;
      paths[k] += `M${x + 10} ${y}h${s - 20}q10 0 10 10v${s - 20}q0 10 -10 10h${20 - s}q-10 0 -10 -10v${20 - s}q0 -10 10 -10Z`;
      glint += `M${x + 8} ${y + 46}v-30q0 -8 8 -8h34`;
    }
  }
  return paths.map((d, i) => fill(d, TILE_TONES[i] ?? WHITE)).join('') + stroke(glint, WHITE, 3.4, 0.75);
}

/** A round foot bath: glazed bowl, warm water, petals adrift. */
function bath(id: Id, x: number, y: number, r: number): string {
  const ripple = (q: number, a0: number, a1: number): string => {
    const at = (deg: number): string => `${n(x + Math.cos((deg * Math.PI) / 180) * r * q)} ${n(y + Math.sin((deg * Math.PI) / 180) * r * q)}`;
    return `M${at(a0)}A${n(r * q)} ${n(r * q)} 0 0 1 ${at(a1)}`;
  };
  return (
    `<defs>` +
    linear(id('bowl'), [{ o: 0, c: '#FFFFFF' }, { o: 0.5, c: '#F4E9F3' }, { o: 1, c: '#CDBBDD' }], 0.1, 0, 0.9, 1) +
    linear(id('well'), [{ o: 0, c: '#8FBFC9' }, { o: 1, c: '#D8F1EF' }], 0.1, 0, 0.9, 1) +
    radial(id('water'), [{ o: 0, c: '#D9F6F2' }, { o: 0.6, c: '#A9E0DC' }, { o: 1, c: '#79C2C8' }], 0.5, 0.5, 0.55, 0.62, 0.66) +
    `</defs>` +
    `<g fill="${DUSK}" transform="translate(12 18)">${[14, 9, 4, 0].map((g) => `<circle cx="${x}" cy="${y}" r="${r + g}" fill-opacity="0.07"/>`).join('')}</g>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${url(id('bowl'))}"/>` +
    `<circle cx="${x}" cy="${y}" r="${n(r * 0.965)}" fill="none" stroke="${GOLD}" stroke-width="4"/>` +
    `<circle cx="${x}" cy="${y}" r="${n(r * 0.86)}" fill="${url(id('well'))}"/>` +
    `<circle cx="${x}" cy="${y}" r="${n(r * 0.8)}" fill="${url(id('water'))}"/>` +
    stroke(ripple(0.7, 200, 250) + ripple(0.56, 96, 160) + ripple(0.7, 20, 58), WHITE, 4, 0.6)
  );
}

/** The duck from the tub, off duty in the foot bath: wings on the rim, feet up, toes done to match hers. */
function spaDuck(id: Id, x: number, y: number, polish: string): string {
  const cucumber = (cx: number, cy: number, deg: number): string =>
    `<g transform="translate(${cx} ${cy}) rotate(${deg})"><circle cx="1.5" cy="3" r="18" fill="${DUCK.deep}" fill-opacity="0.5"/><circle r="18" fill="#4F9E58"/><circle r="15.2" fill="#D8F0B4"/><circle r="10.5" fill="#C0E495"/>` +
    [0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="0" cy="-6.5" rx="1.700" ry="3.2" fill="#F6FBE4" transform="rotate(${a})"/>`).join('') +
    `<path d="M-11 -7A13 13 0 0 1 -2 -13" fill="none" stroke="${WHITE}" stroke-width="3" stroke-linecap="round" stroke-opacity="0.9"/></g>`;
  // Three webbed toes hang over the rim, a painted nail on each.
  const paddle = (cx: number, deg: number): string =>
    `<g transform="translate(${cx} 92) rotate(${deg})">` +
    `<path d="M-9 -26C-10 -8 -24 8 -33 28C-36 40 -22 44 -17 36C-12 46 10 46 15 36C22 44 36 40 33 28C24 8 10 -8 9 -26Z" fill="${DUCK.beakDark}" transform="translate(2 5)" fill-opacity="0.45"/>` +
    `<path d="M-9 -26C-10 -8 -24 8 -33 28C-36 40 -22 44 -17 36C-12 46 10 46 15 36C22 44 36 40 33 28C24 8 10 -8 9 -26Z" fill="${url(id('paddle'))}"/>` +
    `<path d="M-4 -8Q-14 10 -23 24M0 -6V26M4 -8Q14 10 23 24" fill="none" stroke="${DUCK.beakDark}" stroke-width="2.600" stroke-linecap="round" stroke-opacity="0.65"/>` +
    [[-25, 32, 24], [0, 37, 0], [25, 32, -24]]
      .map(([px, py, a]) => `<g transform="translate(${px} ${py}) rotate(${a})"><rect x="-8.5" y="-9" width="17" height="19" rx="8" fill="${polish}" stroke="${darken(polish, 0.35)}" stroke-width="1.600"/><path d="M-4 -3.500V2" stroke="${WHITE}" stroke-width="3" stroke-linecap="round"/></g>`)
      .join('') +
    `</g>`;
  const wing = (s: number): string =>
    `<path d="M${s * 34} 8C${s * 58} -10 ${s * 92} -14 ${s * 122} -2C${s * 134} 4 ${s * 128} 18 ${s * 114} 18C${s * 92} 20 ${s * 66} 34 ${s * 40} 42Z" fill="${url(id('duck'))}"/>` +
    `<path d="M${s * 104} 8Q${s * 116} 7 ${s * 122} 4M${s * 92} 12Q${s * 104} 15 ${s * 112} 13" fill="none" stroke="${DUCK.deep}" stroke-width="2.600" stroke-linecap="round" stroke-opacity="0.7"/>`;
  return (
    `<defs>` +
    radial(id('duck'), [{ o: 0, c: DUCK.lit }, { o: 0.45, c: DUCK.body }, { o: 0.85, c: DUCK.shade }, { o: 1, c: DUCK.deep }], 0.38, 0.28, 0.86) +
    linear(id('belly'), [{ o: 0, c: mix(DUCK.body, '#A9E0DC', 0.25) }, { o: 1, c: mix(DUCK.body, '#79C2C8', 0.72) }]) +
    linear(id('paddle'), [{ o: 0, c: DUCK.beakDark }, { o: 0.5, c: DUCK.beak }, { o: 1, c: lighten(DUCK.beak, 0.3) }]) +
    linear(id('bill'), [{ o: 0, c: lighten(DUCK.beak, 0.4) }, { o: 0.5, c: DUCK.beak }, { o: 1, c: DUCK.beakDark }]) +
    linear(id('wrap'), [{ o: 0, c: '#FFE3EC' }, { o: 0.55, c: '#F9B4C9' }, { o: 1, c: '#E88FAE' }], 0.1, 0, 0.8, 1) +
    `</defs>` +
    `<g transform="translate(${x} ${y})">` +
    // Under water: the belly, paler and bluer.
    `<ellipse cx="0" cy="34" rx="58" ry="50" fill="${url(id('belly'))}"/>` +
    `<path d="M-56 26C-60 -8 -34 -22 0 -22C34 -22 60 -8 56 26C36 36 -36 36 -56 26Z" fill="${url(id('duck'))}"/>` +
    `<path d="M-60 26C-38 38 38 38 60 26" fill="none" stroke="${WHITE}" stroke-width="4.5" stroke-linecap="round" stroke-opacity="0.9"/>` +
    wing(-1) + wing(1) +
    paddle(-37, 9) + paddle(37, -9) +
    `<ellipse cx="2" cy="2" rx="36" ry="10" fill="${DUCK.deep}" fill-opacity="0.45"/>` +
    `<ellipse cx="0" cy="-34" rx="50" ry="42" fill="${url(id('duck'))}"/>` +
    `<ellipse cx="-37" cy="-14" rx="9" ry="6" fill="#FF9A8A" fill-opacity="0.75"/><ellipse cx="38" cy="-14" rx="9" ry="6" fill="#FF9A8A" fill-opacity="0.75"/>` +
    // The turban, twisted up at the front.
    `<path d="M-51 -46C-58 -78 -34 -98 0 -98C34 -98 58 -78 51 -46C34 -62 -34 -62 -51 -46Z" fill="${url(id('wrap'))}"/>` +
    `<path d="M-46 -56C-30 -84 -14 -84 -2 -76M46 -56C32 -82 16 -86 6 -78M-32 -84Q-18 -94 -4 -88" fill="none" stroke="#D67598" stroke-width="3" stroke-linecap="round" stroke-opacity="0.65"/>` +
    `<path d="M-15 -76C-20 -96 -6 -108 6 -104C20 -100 20 -84 14 -74C6 -66 -8 -66 -15 -76Z" fill="${url(id('wrap'))}" stroke="#D67598" stroke-width="2.400" stroke-opacity="0.6"/>` +
    `<path d="M-6 -92Q4 -98 8 -88" fill="none" stroke="#D67598" stroke-width="3" stroke-linecap="round" stroke-opacity="0.65"/>` +
    cucumber(-20, -38, 12) + cucumber(21, -39, -20) +
    // A closed bill with a very satisfied corner on each side.
    `<path d="M-27 -14C-20 -26 -8 -27 0 -24C8 -27 20 -26 27 -14C22 -1 10 3 0 3C-10 3 -22 -1 -27 -14Z" fill="${url(id('bill'))}"/>` +
    `<path d="M-30 -18Q-26 -11 -18 -9Q0 -4 18 -9Q26 -11 30 -18" fill="none" stroke="#A8481C" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M-14 -19Q-6 -22 2 -20" fill="none" stroke="${WHITE}" stroke-width="3" stroke-linecap="round" stroke-opacity="0.8"/>` +
    `</g>`
  );
}

/** A tea light from above: gold cup, melted wax and a small bright flame. */
function teaLight(id: Id, x: number, y: number, r: number): string {
  return (
    `<circle cx="${x}" cy="${y}" r="${n(r * 2.7)}" fill="${url(id('halo'))}"/>` +
    `<circle cx="${x + 5}" cy="${y + 9}" r="${r + 2}" fill="${DUSK}" fill-opacity="0.2"/>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${url(id('cup'))}"/>` +
    `<circle cx="${x}" cy="${y}" r="${n(r * 0.84)}" fill="${url(id('wax'))}"/>` +
    fill(`M${x} ${n(y - r * 0.62)}C${n(x + r * 0.36)} ${n(y - r * 0.1)} ${n(x + r * 0.26)} ${n(y + r * 0.26)} ${x} ${n(y + r * 0.26)}C${n(x - r * 0.26)} ${n(y + r * 0.26)} ${n(x - r * 0.36)} ${n(y - r * 0.1)} ${x} ${n(y - r * 0.62)}Z`, url(id('flame')))
  );
}

/** The fluffy towel: looped edges, a woven satin band, deep soft pile pressed down under her feet. */
function towel(id: Id): string {
  const top = bow({ x: 26, y: 262 }, { x: 450, y: 248 }, { x: 874, y: 264 });
  const right = [{ x: 874, y: 264 }, { x: 884, y: 700 }, { x: 878, y: 1210 }];
  const left = [{ x: 22, y: 1210 }, { x: 16, y: 700 }, { x: 26, y: 262 }];
  const edge = `M26 262${fluffy(top, 13, 4.5, seeded(21))}${fluffy(right, 13, 4.5, seeded(22))}L22 1210${fluffy(left, 13, 4.5, seeded(23))}Z`;
  const band = (y: number): string => `M10 ${y}Q450 ${y - 14} 890 ${y + 2}`;
  return (
    `<defs><path id="${id('towel')}" d="${edge}"/><clipPath id="${id('towel-c')}"><use href="#${id('towel')}"/></clipPath>${tuftTile(id('tufts'), seeded(8), 9)}` +
    linear(id('cloth'), [{ o: 0, c: lighten(LILAC, 0.3) }, { o: 0.5, c: LILAC }, { o: 1, c: mix(LILAC, LILAC_DEEP, 0.4) }], 60, 220, 760, 1200, true) +
    feather(id('press'), LILAC_DEEP) +
    feather(id('loft'), lighten(LILAC, 0.6)) +
    `</defs>` +
    `<g fill="none" stroke="${DUSK}" stroke-linejoin="round" transform="translate(9 15)">${[40, 30, 20, 11].map((w) => `<use href="#${id('towel')}" stroke-width="${w}" stroke-opacity="0.045"/>`).join('')}<use href="#${id('towel')}" fill="${DUSK}" fill-opacity="0.18" stroke="none"/></g>` +
    `<use href="#${id('towel')}" fill="${url(id('cloth'))}"/>` +
    clipped(
      id('towel-c'),
      puff(id('loft'), 180, 400, 230, 120, 0.7) +
        puff(id('loft'), 700, 390, 230, 110, 0.5) +
        puff(id('press'), 250, 700, 260, 440, 0.55) +
        puff(id('press'), 660, 700, 260, 440, 0.6) +
        pile(id('tufts'), { x: 0, y: 240, w: 900, h: 970 }, LILAC_DEEP, lighten(LILAC, 0.5), 1) +
        softEdge(id('towel'), LILAC_DEEP, 34, 0.5) +
        stroke(band(312), mix(LILAC, LILAC_DEEP, 0.55), 30, 0.5) +
        stroke(band(309), '#F7EEFA', 25) +
        stroke(band(309), GOLD, 7, 0.95) +
        stroke(band(307.5), lighten(GOLD, 0.7), 2, 0.9) +
        `<path d="${band(299)}" fill="none" stroke="${LILAC}" stroke-width="3" stroke-dasharray="3 7" stroke-linecap="round"/><path d="${band(319)}" fill="none" stroke="${LILAC}" stroke-width="3" stroke-dasharray="3 7" stroke-linecap="round"/>`,
    )
  );
}

function floor(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'feetBg', name);
  return (
    `<defs>` +
    linear(id('light'), [{ o: 0, c: WHITE, a: 0.55 }, { o: 0.5, c: WHITE, a: 0 }, { o: 1, c: '#8E7DB0', a: 0.28 }], 60, 0, 760, 1200, true) +
    radial(id('cup'), [{ o: 0, c: lighten(GOLD, 0.7) }, { o: 0.7, c: GOLD }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.6) }], 0.5, 0.5, 0.52, 0.34, 0.3) +
    radial(id('wax'), [{ o: 0, c: '#FFF3CF' }, { o: 0.6, c: '#FFE9D6' }, { o: 1, c: '#F3CFC4' }]) +
    linear(id('flame'), [{ o: 0, c: '#F79A5B' }, { o: 0.5, c: '#FFCB7D' }, { o: 1, c: '#FFF7DC' }]) +
    feather(id('halo'), '#FFE4B0') +
    `</defs>` +
    `<rect width="900" height="1200" fill="#C3DCD5"/>` +
    tiles() +
    `<rect width="900" height="1200" fill="${url(id('light'))}"/>` +
    bath(id, 142, 100, 144) +
    petalDrop(56, 66, 18, 30, '#F9B9CD') +
    petalDrop(228, 158, 16, 120, '#FBD0DC') +
    spaDuck(id, 142, 118, ctx.nails.color) +
    leaf(806, 104, 104, 152) +
    leaf(836, 130, 92, 118) +
    flower(id, 834, 98, 70, 20, 7, '#F6B6CC') +
    teaLight(id, 372, 150, 38) +
    teaLight(id, 464, 100, 30) +
    bottle(id, 'mint', 622, 142, 58, 0.8, '#2FB5AE', '#F7F1FA') +
    towel(id) +
    petalDrop(312, 254, 17, 24, '#F9B9CD') +
    petalDrop(552, 282, 15, -60, '#FBD0DC') +
    petalDrop(74, 392, 17, 200, '#FBD0DC') +
    petalDrop(838, 432, 17, 80, '#F9B9CD')
  );
}

/* Layers ------------------------------------------------------------------------------------ */

/** One shape per nail, left to right. */
export const toeTargets = (_ctx: ArtContext): TargetShape[] => filedTargets(NAILS);
/** The same nails before filing, ragged ends included. */
export const bareToeTargets = (_ctx: ArtContext): TargetShape[] => bareTargets(NAILS);

export const feetLayers: LayerDef[] = [
  { id: 'feetBg', z: 0, bounds: () => FULL_STAGE, build: floor, uses: (c) => c.nails.color },
  { id: 'feetSkin', z: 10, bounds: () => FULL_STAGE, build: feet },
  ...nailLayers(NAILS, { bare: 'toesBare', shaped: 'toesShaped', old: 'toesOld', cuticles: 'toesCuticles', base: 'toesBase', color: 'toesColor', art: 'toesArt', top: 'toesTop' }),
];
