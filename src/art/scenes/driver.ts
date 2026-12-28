/**
 * Her at the wheel: her own head, dress and jewelry from the full figure, seated behind the door,
 * with two arms drawn for driving. One hand holds the wheel, the other elbow rests on the door.
 *
 * Everything she wears comes from the figure layers, so she drives in exactly what the player picked.
 * Her colours lean a little toward the evening, like the town she drives through.
 *
 * @author Krish Kowli
 */
import { darken, mix } from '../color';
import { FIGURE, HEAD } from '../figure';
import { softLine } from '../layers/body';
import { feather, puff } from '../layers/skin';
import { composeInner, getLayerDef } from '../rig';
import { n, sid, url } from '../svg';
import type { ArtContext, HairType, LayerId, Point } from '../types';
import { SEATING, type Seating } from './garage';

export interface Driver {
  /** Behind the door. */
  inside: string;
  /** The arm that rests on the door. */
  outside: string;
  /** The highest she reaches on the stage. */
  top: number;
}

type Id = (name: string) => string;
type Joint = readonly [x: number, y: number, r: number];

const BEHIND: readonly LayerId[] = ['hairBackWild', 'hairBackWet', 'hairBackStyled'];
/** Where her head turns, on the full figure, and how much of her torso can ever show. */
const NECK = { x: FIGURE.cx, y: 304 } as const;
const LAP = 560;
/** How far the wind carries her hair, behind her and in front. Curls fly, straight hair has a back edge to keep hidden. */
const WIND: Record<HairType, readonly [back: number, front: number]> = { straight: [0.13, 0.09], curly: [0.3, 0.1], coily: [0.14, 0.06] };

/* Evening light ----------------------------------------------------------------------------- */

const warm = (c: string, t = 0.1): string => mix(c, '#FFB27E', t);
const dusky = (c: string, t = 0.12): string => mix(c, '#A65A8C', t);

/** The same girl at golden hour: lights lean to peach, shadows to plum. */
function atDusk(ctx: ArtContext): ArtContext {
  const { skin, hair, outfit, makeup } = ctx;
  return {
    ...ctx,
    skin: { ...skin, base: warm(skin.base), light: warm(skin.light, 0.14), highlight: warm(skin.highlight, 0.16), shade: dusky(skin.shade), deep: dusky(skin.deep, 0.08) },
    hair: { ...hair, base: warm(hair.base, 0.08), light: warm(hair.light, 0.14), shine: warm(hair.shine, 0.2), shade: dusky(hair.shade, 0.08) },
    outfit: { ...outfit, main: warm(outfit.main), second: warm(outfit.second), accent: warm(outfit.accent) },
    makeup: { ...makeup, foundation: warm(makeup.foundation), concealer: warm(makeup.concealer, 0.14) },
  };
}

/* Arms and hands ---------------------------------------------------------------------------- */

const at = <T>(list: readonly T[], i: number): T => {
  const v = list[Math.max(0, Math.min(list.length - 1, i))];
  if (v === undefined) throw new Error('Empty list');
  return v;
};

/** A smooth line through points, open or closed. */
function spline(pts: readonly (readonly [number, number])[], closed = false): string {
  const len = pts.length;
  const p = (i: number): readonly [number, number] => (closed ? at(pts, (i + len) % len) : at(pts, i));
  let d = `M${n(p(0)[0])} ${n(p(0)[1])}`;
  for (let i = 0; i < (closed ? len : len - 1); i++) {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/** The spine moved sideways by `k` of its radius: 1 is the edge on the right of travel. */
function offset(spine: readonly Joint[], k: number): [number, number][] {
  return spine.map(([x, y, r], i) => {
    const [a, b] = [at(spine, i - 1), at(spine, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [x - ((b[1] - a[1]) / len) * r * k, y + ((b[0] - a[0]) / len) * r * k];
  });
}

/** A round-ended limb of changing width. */
function tube(spine: readonly Joint[]): string {
  const cap = (i: number, j: number): [number, number][] => {
    const [x, y, r] = at(spine, i);
    const [px, py] = at(spine, j);
    const len = Math.hypot(x - px, y - py) || 1;
    const [ux, uy] = [(x - px) / len, (y - py) / len];
    return [[x + (ux * 0.72 + uy * 0.7) * r, y + (uy * 0.72 - ux * 0.7) * r], [x + ux * r, y + uy * r], [x + (ux * 0.72 - uy * 0.7) * r, y + (uy * 0.72 + ux * 0.7) * r]];
  };
  const last = spine.length - 1;
  return spline([...offset(spine, -1), ...cap(last, last - 1), ...offset(spine, 1).reverse(), ...cap(0, 1)], true);
}

const stroke = (d: string, color: string, w: number, a: number): string => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(w)}" stroke-opacity="${a}" stroke-linecap="round"/>`;

interface Flesh {
  base: string;
  lit: string;
  shade: string;
  line: string;
}

const flesh = ({ skin }: ArtContext): Flesh => ({
  base: mix(skin.base, skin.light, 0.22),
  lit: mix(skin.light, skin.highlight, 0.35),
  shade: mix(skin.shade, skin.deep, 0.3),
  line: mix(skin.deep, skin.shade, 0.15),
});

/** One limb with light along its upper edge and shade along its lower one. `side` is the shaded side of travel. */
function limb(id: Id, name: string, s: Flesh, spine: readonly Joint[], side: 1 | -1): string {
  const d = tube(spine);
  const r = at(spine, 1)[2];
  const edge = (k: number): string => spline(offset(spine, k * side));
  return (
    `<defs><clipPath id="${id(name)}"><path d="${d}"/></clipPath></defs><path d="${d}" fill="${s.base}"/>` +
    `<g clip-path="${url(id(name))}">${softLine(id(`${name}-s`), edge(1.05), s.shade, r * 0.7, 0.85, r * 0.3, 6)}${softLine(id(`${name}-l`), edge(-0.42), s.lit, r * 0.4, 0.8, r * 0.18, 5)}</g>`
  );
}

/** A painted nail at the end of a finger, a touch bigger than life so the colour carries. */
function nail(ctx: ArtContext, spine: readonly Joint[]): string {
  const [x, y, r] = at(spine, spine.length - 1);
  const [px, py] = at(spine, spine.length - 2);
  const deg = (Math.atan2(y - py, x - px) * 180) / Math.PI;
  const [l, w] = [r * 2.3, r * 0.92];
  const d = `M${n(-l * 0.42)} ${n(-w * 0.8)}C${n(l * 0.2)} ${n(-w * 1.15)} ${n(l * 0.62)} ${n(-w * 0.8)} ${n(l * 0.66)} 0C${n(l * 0.62)} ${n(w * 0.8)} ${n(l * 0.2)} ${n(w * 1.15)} ${n(-l * 0.42)} ${n(w * 0.8)}C${n(-l * 0.62)} ${n(w * 0.4)} ${n(-l * 0.62)} ${n(-w * 0.4)} ${n(-l * 0.42)} ${n(-w * 0.8)}Z`;
  const { color } = ctx.nails;
  return (
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)})"><path d="${d}" fill="${darken(color, 0.25)}" transform="translate(0.3 0.6)"/><path d="${d}" fill="${color}"/>` +
    `<path d="M${n(-l * 0.22)} ${n(-w * 0.36)}H${n(l * 0.3)}" stroke="#FFFFFF" stroke-width="${n(w * 0.42)}" stroke-linecap="round" stroke-opacity="0.8"/></g>`
  );
}

/** The arm resting on the door, drawn from the elbow at (0, 0): down out of the sleeve, along the edge, then fingers over the side. */
function restingArm(ctx: ArtContext, id: Id, s: Flesh): string {
  const upper: readonly Joint[] = [[14, -46, 13], [6, -24, 12.6], [1, -4, 11.4]];
  const arm: readonly Joint[] = [[0, 0.6, 11.6], [20, 2.6, 12.4], [54, 6.4, 10], [84, 8.6, 7.6]];
  const fall = '#5A2458';
  const fingers: readonly (readonly Joint[])[] = [
    [[96, 16, 4], [103, 27, 3.8], [106, 38, 3.4], [106, 46, 2.8]],
    [[102, 13, 4.4], [111, 25, 4.2], [115, 39, 3.8], [115.5, 50, 3.1]],
    [[108, 10, 4.5], [119, 20, 4.3], [124.5, 34, 3.9], [125.5, 46, 3.2]],
    [[111, 6, 4.5], [124, 12.5, 4.3], [132, 24, 3.8], [134, 35, 3.1]],
  ];
  const palm = spline([[80, 1.2], [94, -1.6], [108, 0], [117, 6], [116, 15], [106, 20], [95, 22], [84, 16.4]], true);
  const gaps = [[[101, 19], [109, 30], [111, 41]], [[107, 15], [117, 27], [120, 38]], [[113, 11], [124, 21], [128.6, 31]]] as const;
  return (
    // Shadow on the door.
    `<g transform="translate(3 8)">${softLine(id('fall'), spline(arm.map(([x, y]) => [x, y] as const)), fall, 16, 0.32, 3, 5)}${fingers.map((f, i) => softLine(id(`fall${i}`), spline(f.map(([x, y]) => [x, y] as const)), fall, 5, 0.22, 2, 4)).join('')}</g>` +
    limb(id, 'upper', s, upper, 1) + limb(id, 'fore', s, arm, 1) +
    fingers.map((f, i) => limb(id, `f${i}`, s, f, 1)).join('') +
    `<path d="${palm}" fill="${s.base}"/>` + puff(id('lit'), 98, 5, 16, 6, 0.8, 8) + puff(id('dim'), 93, 19, 12, 5, 0.5, 12) +
    // Dimple of the elbow and the wrist bone.
    puff(id('dim'), -2, 6, 9, 6, 0.35) + puff(id('lit'), 84, 3, 5, 3, 0.7) +
    gaps.map((g) => stroke(spline(g), s.line, 1.1, 0.7)).join('') +
    fingers.map((f) => nail(ctx, f)).join('')
  );
}

/** The arm that drives: forearm up from the elbow, fingers closed over the rim. */
function drivingArm(ctx: ArtContext, id: Id, s: Flesh, elbow: Point, wheel: Seating['wheel'], k: number): string {
  // `u` runs up the rim, `v` across it toward the road.
  const a = (wheel.deg * Math.PI) / 180;
  const [ux, uy, vx, vy] = [Math.sin(a), -Math.cos(a), Math.cos(a), Math.sin(a)];
  const grip = { x: wheel.x + ux * wheel.ry * 0.72 - vx * wheel.rx * 0.72, y: wheel.y + uy * wheel.ry * 0.72 - vy * wheel.rx * 0.72 };
  const on = (u: number, v: number, r: number): Joint => [grip.x + (ux * u + vx * v) * k, grip.y + (uy * u + vy * v) * k, r * k];
  const wrist = on(-7, -17, 8);
  const arm: readonly Joint[] = [[elbow.x, elbow.y, 13 * k], [elbow.x + (wrist[0] - elbow.x) * 0.36, elbow.y + (wrist[1] - elbow.y) * 0.3, 12.4 * k], [elbow.x + (wrist[0] - elbow.x) * 0.72, elbow.y + (wrist[1] - elbow.y) * 0.68, 10 * k], wrist];
  const fingers = [-13, -4.6, 3.8, 12].map((u, i) => [on(u, -7, 4.4), on(u + 0.6, 3, 4.6), on(u - 0.2, 11, 4.1), on(u - 1.6, 16.5, 3.2 - (i === 0 ? 0.3 : 0))] as const);
  const thumb: readonly Joint[] = [on(9, -12, 4.6), on(17, -8.5, 4.4), on(23, -2.5, 3.6)];
  const point = (u: number, v: number): readonly [number, number] => [on(u, v, 0)[0], on(u, v, 0)[1]];
  const palm = spline([point(-14, -20), point(2, -21), point(14, -14), point(17, -5), point(8, 1), point(-8, 1), point(-18, -4), point(-19, -13)], true);
  return (
    limb(id, 'reach', s, arm, 1) + limb(id, 'thumb', s, thumb, 1) +
    `<path d="${palm}" fill="${s.base}"/>` + puff(id('lit'), point(6, -11)[0], point(6, -11)[1], 9 * k, 7 * k, 0.8) + puff(id('dim'), point(-15, -8)[0], point(-15, -8)[1], 9 * k, 5 * k, 0.5) +
    fingers.map((f, i) => limb(id, `g${i}`, s, f, 1)).join('') +
    fingers.map((f) => nail(ctx, f)).join('')
  );
}

/* Assembly ---------------------------------------------------------------------------------- */

export function driver(plain: ArtContext): Driver {
  const ctx = atDusk(plain);
  const id: Id = (name) => sid(ctx, 'driver', name);
  const seat = SEATING[ctx.car.style];
  const { chin, scale, sill } = seat;
  const s = flesh(ctx);
  const k = scale / 0.76;
  const { cx, y } = FIGURE;
  // Figure to stage, leaning back into the seat a little; her head tips the other way.
  const body = `translate(${n(chin.x)} ${n(chin.y)}) rotate(-2.5) scale(${scale}) translate(${-cx} ${-y.chin})`;
  const head = `${body} rotate(5 ${NECK.x} ${NECK.y})`;
  const layer = (name: LayerId): string => getLayerDef(name).build(ctx);
  const clip = (name: string, shape: string): string => `<clipPath id="${id(name)}">${shape}</clipPath>`;
  const within = (name: string, inner: string): string => `<g clip-path="${url(id(name))}">${inner}</g>`;
  /** Part of her head, its ends blown back by the wind. */
  const hairline = 380;
  const headPart = (uid: string, ids: readonly LayerId[], wind = 0): string =>
    `<g transform="${head} translate(${HEAD.dx} ${n(HEAD.dy)}) scale(${HEAD.scale})${wind ? ` translate(${n(wind * hairline)} 0) skewX(${n((Math.atan(-wind) * 180) / Math.PI)})` : ''}">${composeInner({ ...ctx, uid: `${ctx.uid}-${uid}` }, ids)}</g>`;
  const isFront = (l: LayerId): boolean => l.startsWith('hairFront');
  const necklace = `<path d="M390 268H510V400H390Z"/>`;
  const earrings = `<path d="M340 150H560V268H340Z"/>`;
  const elbow = { x: chin.x + 96 * k, y: sill + 2 };
  const rest = { x: chin.x - 78 * k, y: sill - 8 };
  return {
    top: Math.floor(chin.y - 250 * scale),
    inside:
      `<defs>${feather(id('lit'), s.lit)}${feather(id('dim'), s.shade)}` +
      clip('lap', `<path d="M240 270H660V${LAP}H240Z"/>`) + `<clipPath id="${id('torso')}" clip-path="${url(id('lap'))}"><path d="${FIGURE.torso.d}"/></clipPath>` + clip('necklace', necklace) + clip('earrings', earrings) +
      `</defs>` +
      headPart('hb', ctx.headLayers.filter((l) => BEHIND.includes(l)), WIND[ctx.hair.type][0]) +
      `<g transform="${body}">${within('torso', layer('figBody'))}</g>` +
      drivingArm(ctx, id, s, elbow, seat.wheel, k) +
      `<g id="${id('outfit')}" transform="${body}">${within('lap', layer('figOutfit'))}</g>` +
      headPart('hd', ctx.headLayers.filter((l) => !BEHIND.includes(l) && !isFront(l))) +
      headPart('hf', ctx.headLayers.filter(isFront), WIND[ctx.hair.type][1]) +
      `<g transform="${body}">${within('necklace', `<g id="${id('jewels')}">${layer('figJewelry')}</g>`)}</g>` + `<g transform="${head}">${within('earrings', `<use href="#${id('jewels')}"/>`)}</g>`,
    // The arm comes out of her sleeve, so the sleeve goes on again over the top of it.
    outside:
      `<g transform="translate(${n(rest.x)} ${n(rest.y)}) scale(${n(k)})">${restingArm(ctx, id, s)}</g>` +
      `<defs>${clip('sleeve', `<path transform="${body}" d="M290 300H396V422L368 432V452H290Z"/>`)}</defs>${within('sleeve', `<use href="#${id('outfit')}"/>`)}`,
  };
}
