/**
 * Background: a steamy pastel spa bathroom. Everything worth looking at (hanging greenery, candles,
 * towels) lives in the corners and along the edges; the middle melts into plain, softly lit wall so
 * any hair and any skin tone separates from it.
 *
 * @author Krish Kowli
 */
import { darken, lighten, mix } from '../color';
import { linear, n, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, LayerDef } from '../types';
import { softLine } from './body';
import { FULL_STAGE } from './common';

/** Decorative room colours. Towel and ribbon accents come from the robe trim instead. */
const ROOM = {
  glow: '#EFE6F3',
  wall: '#DDD2EA',
  dusk: '#C7BADD',
  ledge: '#F1E9F3',
  front: '#BFB3D6',
  shadow: '#8E7DB0',
  leafLight: '#C4DCC3',
  leaf: '#9CC3A6',
  leafDark: '#76A38C',
  wax: '#FBF0E6',
  waxShade: '#E6CDC9',
  ember: '#F79A5B',
  flame: '#FFCB7D',
  flameCore: '#FFF7DC',
  warmth: '#FFE4C4',
  blush: '#F3CBD3',
} as const;

const { w: W, h: H } = FULL_STAGE;
const LEDGE_Y = 898;

type Id = (name: string) => string;

/** Bell-shaped falloff: no visible core and no visible edge. */
const fade = (c: string, a: number, plateau = 0): Stop[] =>
  [0, 0.12, 0.25, 0.38, 0.5, 0.62, 0.74, 0.86, 1].map((t) => ({ o: plateau + (1 - plateau) * t, c, a: a * (1 - t * t) ** 2 }));

const oval = (id: string, cx: number, cy: number, rx: number, ry: number, a = 1): string =>
  `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${url(id)}" fill-opacity="${a}"/>`;

/* The room ---------------------------------------------------------------------------------- */

/** Wall gradient, square glazed tiles, and a soft veil that wipes the tiles out behind the head. */
function wall(ctx: ArtContext, id: Id): string {
  const { cx, eyes } = ctx.geo;
  const midY = eyes.right.cy - 10;
  const size = 100;
  const gap = 5;
  const r = 9;
  const x0 = cx - size * 5;
  const y0 = LEDGE_Y - size * 9;
  const tints: [string, string, string] = ['', '', ''];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 10; col++) {
      const x = x0 + col * size + gap / 2;
      const y = y0 + row * size + gap / 2;
      const s = size - gap;
      const k = (row * 5 + col * 3 + ((row * col) % 4)) % 3;
      tints[k as 0 | 1 | 2] += `M${x + r} ${y}h${s - 2 * r}q${r} 0 ${r} ${r}v${s - 2 * r}q0 ${r} ${-r} ${r}h${-(s - 2 * r)}q${-r} 0 ${-r} ${-r}v${-(s - 2 * r)}q0 ${-r} ${r} ${-r}Z`;
    }
  }
  let bevel = '';
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 10; col++) {
      // Glaze highlights stop where the veil begins.
      if (Math.hypot((x0 + (col + 0.5) * size - cx) / 400, (y0 + (row + 0.5) * size - midY) / 520) < 0.86) continue;
      bevel += `M${x0 + col * size + 5.5} ${y0 + row * size + 70}v-54q0 -10 10 -10h54`;
    }
  }
  return (
    `<defs>` +
    linear(id('wall'), [{ o: 0, c: ROOM.glow }, { o: 0.45, c: ROOM.wall }, { o: 1, c: ROOM.dusk }], 80, 0, 420, LEDGE_Y, true) +
    radial(id('veil'), [{ o: 0, c: ROOM.glow }, ...fade(mix(ROOM.glow, ROOM.wall, 0.3), 0.97, 0.3).map((q) => ({ ...q, c: mix(ROOM.glow, ROOM.wall, q.o * 0.75) }))]) +
    `</defs>` +
    `<rect width="${W}" height="${H}" fill="${url(id('wall'))}"/>` +
    `<path d="${tints[0]}" fill="${ROOM.dusk}" fill-opacity="0.3"/>` +
    `<path d="${tints[1]}" fill="${ROOM.dusk}" fill-opacity="0.42"/>` +
    `<path d="${tints[2]}" fill="${mix(ROOM.dusk, ROOM.blush, 0.4)}" fill-opacity="0.36"/>` +
    `<path d="${bevel}" fill="none" stroke="#ffffff" stroke-width="3" stroke-opacity="0.34" stroke-linecap="round"/>` +
    oval(id('veil'), cx, midY, 490, 600)
  );
}

/** Window light from the upper left, and a few drifting soap bubbles. */
function air(id: Id): string {
  // Long feathered ellipses leaning down from the window; no filter needed.
  const beam = (x: number, w: number, a: number): string =>
    `<ellipse cx="${x}" cy="180" rx="${w}" ry="620" fill="${url(id('beam'))}" fill-opacity="${a}" transform="rotate(21 ${x} 180)"/>`;
  // Kept clear of the strips where wild hair dangles its hair tie.
  const bubbles: readonly [number, number, number][] = [
    [62, 96, 40],
    [138, 44, 22],
    [17, 178, 12],
    [26, 474, 16],
    [62, 528, 9],
    [850, 520, 27],
    [882, 600, 14],
    [826, 612, 10],
  ];
  const bubble = ([x, y, r]: readonly [number, number, number]): string =>
    `${oval(id('bubble'), x, y, r, r)}` +
    `<path d="M${n(x - r * 0.68)} ${n(y - r * 0.1)}A${n(r * 0.7)} ${n(r * 0.7)} 0 0 1 ${n(x - r * 0.1)} ${n(y - r * 0.68)}" fill="none" stroke="#ffffff" stroke-width="${n(r * 0.13)}" stroke-linecap="round" stroke-opacity="0.85"/>` +
    `<circle cx="${n(x + r * 0.42)}" cy="${n(y + r * 0.46)}" r="${n(r * 0.08)}" fill="#ffffff" fill-opacity="0.8"/>`;
  return (
    `<defs>` +
    radial(id('beam'), fade('#ffffff', 0.6)) +
    radial(id('bubble'), [
      { o: 0, c: '#ffffff', a: 0.1 },
      { o: 0.6, c: '#ffffff', a: 0.16 },
      { o: 0.84, c: ROOM.blush, a: 0.42 },
      { o: 0.95, c: '#ffffff', a: 0.72 },
      { o: 1, c: '#ffffff', a: 0 },
    ]) +
    `</defs>` +
    beam(150, 74, 0.8) +
    beam(272, 34, 0.7) +
    bubbles.map(bubble).join('')
  );
}

/** Marble ledge running behind her shoulders, with a darker panel below so the cream robe pops. */
function ledge(id: Id): string {
  return (
    `<defs>` +
    linear(id('ledge'), [{ o: 0, c: lighten(ROOM.ledge, 0.5) }, { o: 1, c: ROOM.ledge }]) +
    linear(id('front'), [{ o: 0, c: mix(ROOM.front, ROOM.shadow, 0.35) }, { o: 0.16, c: ROOM.front }, { o: 1, c: mix(ROOM.front, ROOM.shadow, 0.2) }]) +
    linear(id('lip'), [{ o: 0, c: mix(ROOM.ledge, ROOM.dusk, 0.35) }, { o: 1, c: mix(ROOM.ledge, ROOM.dusk, 0.8) }]) +
    `</defs>` +
    `<rect y="${LEDGE_Y + 34}" width="${W}" height="${H - LEDGE_Y - 34}" fill="${url(id('front'))}"/>` +
    `<rect y="${LEDGE_Y - 6}" width="${W}" height="24" fill="${url(id('ledge'))}"/>` +
    `<rect y="${LEDGE_Y + 18}" width="${W}" height="20" fill="${url(id('lip'))}"/>` +
    `<rect y="${LEDGE_Y + 16.5}" width="${W}" height="2.5" fill="#ffffff" fill-opacity="0.8"/>`
  );
}

/* Greenery ---------------------------------------------------------------------------------- */

type Leaf = [x: number, y: number, len: number, deg: number, tone: 0 | 1 | 2];

/** A plump two-tone leaf hanging from its stem end. `deg` 90 points straight down; `haze` sets it back. */
function leaf([x, y, len, deg, tone]: Leaf, haze = 0): string {
  const w = len * 0.36;
  const lit = [ROOM.leafLight, mix(ROOM.leafLight, ROOM.leaf, 0.55), ROOM.leaf][tone] ?? ROOM.leaf;
  const dim = [mix(ROOM.leafLight, ROOM.leaf, 0.6), ROOM.leaf, ROOM.leafDark][tone] ?? ROOM.leafDark;
  const air = (c: string): string => mix(c, ROOM.wall, haze);
  const half = (s: 1 | -1): string => `M0 0C${n(len * 0.14)} ${n(s * w * 0.95)} ${n(len * 0.62)} ${n(s * w * 1.05)} ${n(len)} 0Q${n(len * 0.5)} ${n(-w * 0.1)} 0 0Z`;
  return (
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)})">` +
    `<path d="${half(1)}" fill="${air(lit)}"/><path d="${half(-1)}" fill="${air(dim)}"/>` +
    `<path d="M0 0Q${n(len * 0.5)} ${n(-w * 0.1)} ${n(len * 0.9)} 0" fill="none" stroke="${air(lighten(ROOM.leafLight, 0.35))}" stroke-width="2" stroke-linecap="round" stroke-opacity="0.8"/></g>`
  );
}

function plant(): string {
  const back: Leaf[] = [
    [812, -20, 130, 128, 1],
    [900, 60, 140, 118, 2],
    [752, -30, 110, 108, 1],
    [920, 190, 130, 124, 1],
    [900, 330, 110, 112, 2],
  ];
  const front: Leaf[] = [
    [716, -14, 74, 116, 1],
    [770, 6, 92, 142, 0],
    [782, 14, 90, 74, 2],
    [838, 44, 104, 146, 1],
    [846, 60, 98, 70, 0],
    [870, 124, 98, 142, 0],
    [880, 140, 92, 66, 2],
    [884, 216, 90, 138, 1],
    [886, 232, 84, 74, 0],
    [886, 306, 74, 128, 0],
    [884, 330, 70, 84, 1],
  ];
  const stem = `M700 -30C760 0 830 30 858 92C880 150 890 230 884 344`;
  return (
    back.map((l) => leaf(l, 0.62)).join('') +
    `<path d="${stem}" fill="none" stroke="${ROOM.leafDark}" stroke-width="5" stroke-linecap="round"/>` +
    front.map((l) => leaf(l)).join('')
  );
}

/* On the ledge ------------------------------------------------------------------------------ */

function candle(id: Id, name: string, x: number, w: number, h: number): string {
  const top = LEDGE_Y + 8 - h;
  const mid = x + w / 2;
  const ry = w * 0.13;
  const fh = w * 0.62;
  const fy = top - 9;
  return (
    `<defs>` +
    linear(id(`wax-${name}`), [{ o: 0, c: ROOM.wax }, { o: 0.35, c: lighten(ROOM.wax, 0.5) }, { o: 0.7, c: mix(ROOM.wax, ROOM.waxShade, 0.6) }, { o: 1, c: darken(ROOM.waxShade, 0.05) }], 0, 0, 1, 0) +
    linear(id(`warm-${name}`), [{ o: 0, c: ROOM.flame, a: 0.42 }, { o: 1, c: ROOM.flame, a: 0 }]) +
    `</defs>` +
    `<path d="M${x} ${top}V${LEDGE_Y + 8 - ry}Q${x} ${LEDGE_Y + 8} ${mid} ${LEDGE_Y + 8}T${x + w} ${LEDGE_Y + 8 - ry}V${top}Z" fill="${url(id(`wax-${name}`))}"/>` +
    `<path d="M${x} ${top}h${w}v${n(w * 0.8)}h${-w}Z" fill="${url(id(`warm-${name}`))}"/>` +
    `<ellipse cx="${mid}" cy="${top}" rx="${w / 2}" ry="${n(ry)}" fill="${lighten(mix(ROOM.wax, ROOM.flame, 0.25), 0.3)}"/>` +
    `<path d="M${mid} ${top}V${n(fy)}" stroke="${mix(ROOM.shadow, ROOM.waxShade, 0.3)}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M${mid} ${n(fy - fh)}C${n(mid + fh * 0.1)} ${n(fy - fh * 0.62)} ${n(mid + fh * 0.34)} ${n(fy - fh * 0.4)} ${n(mid + fh * 0.3)} ${n(fy - fh * 0.1)}C${n(mid + fh * 0.24)} ${n(fy + fh * 0.12)} ${n(mid - fh * 0.24)} ${n(fy + fh * 0.12)} ${n(mid - fh * 0.3)} ${n(fy - fh * 0.1)}C${n(mid - fh * 0.34)} ${n(fy - fh * 0.4)} ${n(mid - fh * 0.1)} ${n(fy - fh * 0.62)} ${mid} ${n(fy - fh)}Z" fill="${url(id('flame'))}"/>`
  );
}

/** One folded towel seen end-on: a plump slab with the fold rolled over at the right. */
function towel(id: Id, name: string, x: number, y: number, w: number, h: number, color: string): string {
  const r = h * 0.48;
  const dim = mix(darken(color, 0.14), ROOM.shadow, 0.14);
  const slab = `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + h / 2}T${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h / 2}T${x + r} ${y}Z`;
  return (
    `<defs>${linear(id(`towel-${name}`), [{ o: 0, c: lighten(color, 0.6) }, { o: 0.4, c: color }, { o: 1, c: dim }])}</defs>` +
    `<path d="${slab}" fill="${url(id(`towel-${name}`))}"/>` +
    `<path d="M${x + 6} ${y + h * 0.5}Q${x + w * 0.4} ${y + h * 0.56} ${x + w - h * 0.62} ${y + h * 0.5}q${n(h * 0.3)} 0 ${n(h * 0.3)} ${n(h * 0.16)}" fill="none" stroke="${dim}" stroke-width="3.4" stroke-linecap="round" stroke-opacity="0.85"/>` +
    `<path d="M${x + 12} ${y + h * 0.6}Q${x + w * 0.4} ${y + h * 0.68} ${x + w - h * 0.8} ${y + h * 0.62}" fill="none" stroke="${lighten(color, 0.7)}" stroke-width="3" stroke-linecap="round" stroke-opacity="0.7"/>`
  );
}

/** A cup of tea, the source of the steam. */
function tea(id: Id): string {
  const x = 862;
  const y = LEDGE_Y + 8;
  const rim = y - 52;
  const wisp = (dx: number, s: number): string =>
    `M${x + dx} ${rim - 8}c${n(-34 * s)} ${n(-46 * s)} ${n(40 * s)} ${n(-84 * s)} ${n(4 * s)} ${n(-140 * s)}c${n(-24 * s)} ${n(-40 * s)} ${n(22 * s)} ${n(-66 * s)} ${n(12 * s)} ${n(-104 * s)}`;
  return (
    `<defs>` +
    linear(id('cup'), [{ o: 0, c: lighten(ROOM.wax, 0.5) }, { o: 0.45, c: mix(ROOM.wax, ROOM.blush, 0.4) }, { o: 1, c: mix(ROOM.blush, ROOM.shadow, 0.22) }], 0, 0, 1, 0.35) +
    linear(id('steam'), [{ o: 0, c: '#ffffff', a: 0 }, { o: 0.45, c: '#ffffff', a: 0.75 }, { o: 1, c: '#ffffff', a: 0.55 }], 0, rim - 250, 0, rim, true) +
    `</defs>` +
    softLine(id('wisp-1'), wisp(-6, 1), url(id('steam')), 13, 0.95, 5) +
    softLine(id('wisp-2'), wisp(14, 0.62), url(id('steam')), 9, 0.95, 4) +
    oval(id('foot'), x + 4, y + 2, 62, 10) +
    `<path d="M${x + 27} ${rim + 14}c26 -8 28 24 -4 24" fill="none" stroke="${mix(ROOM.blush, ROOM.shadow, 0.14)}" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M${x - 35} ${rim}C${x - 35} ${rim + 34} ${x - 24} ${y} ${x - 12} ${y}H${x + 12}C${x + 24} ${y} ${x + 35} ${rim + 34} ${x + 35} ${rim}Z" fill="${url(id('cup'))}"/>` +
    `<ellipse cx="${x}" cy="${rim}" rx="35" ry="8" fill="${lighten(ROOM.wax, 0.55)}"/>` +
    `<ellipse cx="${x}" cy="${rim + 1.5}" rx="29" ry="5.4" fill="${mix(ROOM.leafLight, ROOM.flame, 0.35)}"/>`
  );
}

function still(ctx: ArtContext, id: Id): string {
  const mint = mix(ctx.robe.trim, ROOM.wall, 0.35);
  const foot = LEDGE_Y + 8;
  return (
    `<defs>` +
    radial(id('halo'), fade(ROOM.warmth, 0.85)) +
    radial(id('foot'), fade(ROOM.shadow, 0.6)) +
    linear(id('flame'), [{ o: 0, c: mix(ROOM.flame, ROOM.ember, 0.75) }, { o: 0.5, c: ROOM.flame }, { o: 1, c: ROOM.flameCore }]) +
    `</defs>` +
    oval(id('foot'), 178, foot + 2, 110, 12) +
    oval(id('foot'), 62, foot + 2, 84, 11) +
    oval(id('halo'), 41, LEDGE_Y - 168, 150, 150) +
    oval(id('halo'), 84, LEDGE_Y - 88, 100, 100, 0.8) +
    towel(id, 'a', 104, foot - 44, 156, 44, mint) +
    towel(id, 'b', 110, foot - 84, 146, 41, ROOM.blush) +
    towel(id, 'c', 116, foot - 121, 134, 38, mix(ctx.robe.base, ROOM.ledge, 0.4)) +
    candle(id, 'tall', 14, 54, 132) +
    candle(id, 'short', 60, 48, 66)
  );
}

/* Assembly ---------------------------------------------------------------------------------- */

function background(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'bg', name);
  return (
    wall(ctx, id) +
    air(id) +
    ledge(id) +
    still(ctx, id) +
    tea(id) +
    plant()
  );
}

export const backgroundLayers: LayerDef[] = [
  {
    id: 'bg',
    z: 0,
    bounds: () => FULL_STAGE,
    build: background,
  },
];
