/**
 * The drive: golden-hour scenery that scrolls past her car. Sky, hills, a little town, a verge of
 * lamps and trees, and the road with flowers in front. Every strip repeats sideways without a seam:
 * the ground lines are built from whole waves, and anything that crosses the edge is drawn twice.
 *
 * Hidden along the way, one of each: a pig that flies, a giraffe having lunch, a teddy on the washing
 * line, a cat up a tree, a frog who hopes, ducks out for a walk and a gnome on holiday.
 *
 * @author Krish Kowli
 */
import { darken, lighten, mix } from '../color';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext } from '../types';
import { CAR_BOX, f1, fade, fill, heart, line, oval, seeded } from './garage';

export interface Strip {
  id: string;
  /** Width of one repeat, and height, in stage px. */
  w: number;
  h: number;
  /** Top edge on the 900 x 1200 stage. */
  y: number;
  /** Scroll speed as a fraction of the road's speed: far things move slowly. */
  speed: number;
  /** Markup in the strip's own box, 0..w by 0..h. The left and right edges must match. */
  build: (ctx: ArtContext) => string;
}

type Id = (name: string) => string;

const DUSK = {
  zenith: '#A79AE2',
  lilac: '#CFA8E0',
  pink: '#F7B2C4',
  peach: '#FFC9A2',
  gold: '#FFE7B4',
  sun: '#FFF9E2',
  shade: '#8F74B8',
  cream: '#FFF6EA',
  mint: '#A9DDCF',
  mintDeep: '#4F9A90',
  rose: '#F58FA8',
  roseDeep: '#D65C86',
  butter: '#FFDD9A',
  leafLight: '#C8D98F',
  leaf: '#8DBB86',
  leafDark: '#54907E',
  trunk: '#94688A',
  asphalt: '#9484B4',
} as const;

/** Draws something that may cross the edge of a strip `w` wide: once as is, once a whole strip along. */
const wrap = (w: number, x: number, reach: number, draw: (x: number) => string): string =>
  draw(x) + (x + reach > w ? draw(x - w) : '') + (x - reach < 0 ? draw(x + w) : '');

/** A rolling line made of whole waves, so it meets itself at the edge. Returns y at x. */
const rolling = (w: number, base: number, waves: readonly (readonly [amp: number, times: number, phase: number])[]) => (x: number): number =>
  base + waves.reduce((sum, [amp, times, phase]) => sum + amp * Math.sin((x / w) * Math.PI * 2 * times + phase), 0);

function ground(w: number, h: number, at: (x: number) => number): { area: string; edge: string } {
  let edge = '';
  for (let x = 0; x <= w; x += 25) edge += `${x ? 'L' : 'M'}${x} ${f1(at(x))}`;
  return { area: `${edge}V${h}H0Z`, edge };
}

/* Passers-by -------------------------------------------------------------------------------- */

/** Lit from the upper left, for anything small and round. */
const round = (id: string, lit: string, base: string, shade: string): string => radial(id, [{ o: 0, c: lit }, { o: 0.5, c: base }, { o: 1, c: shade }], 0.5, 0.5, 0.66, 0.34, 0.26);
const placed = (x: number, y: number, k: number, inner: string, flip = false): string => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(flip ? -k : k)} ${n(k)})">${inner}</g>`;
const eye = (x: number, y: number, r: number, look = 0.25): string =>
  oval(x, y, r, r * 1.12, '#FFFFFF') + oval(x + r * look, y - r * 0.12, r * 0.58, r * 0.66, '#3D2A4E') + oval(x + r * look - r * 0.2, y - r * 0.4, r * 0.22, r * 0.22, '#FFFFFF');

/** A small pig with small wings, very pleased about it. */
function pig(id: Id): string {
  const skin = url(id('pig'));
  const feather = 'M4 -12C-2 -34 -26 -42 -40 -35C-33 -33 -32 -29 -36 -26C-29 -26 -27 -21 -30 -18C-22 -13 -8 -6 4 -6Z';
  return (
    `<defs>${round(id('pig'), '#FFE6E8', '#FBB2C2', '#DD86A8')}</defs>` +
    line('M-16 14L-23 26M-4 17L-10 29M12 16L7 28M21 11L19 24', '#E892AE', 8) +
    line('M-30 -4C-39 -3 -42 -11 -36 -13C-31 -14 -31 -7 -39 -7', '#E892AE', 3) +
    fill('M12 -16C2 -30 -10 -36 -22 -34C-14 -28 -12 -20 -4 -12Z', '#E9CFE4') +
    oval(-2, 0, 31, 22, skin) +
    fill('M14 -20C12 -29 16 -33 21 -34C26 -30 28 -25 27 -19Z', '#EE9BB4') + oval(27, -7, 17, 15.5, skin) + fill('M30 -20C31 -28 36 -31 41 -30C43 -25 41 -19 37 -16Z', '#EE9BB4') +
    oval(41, -4, 6.6, 7.6, '#F58FA8') + oval(40, -5, 1.3, 2, '#A8476E') + oval(44, -5, 1.3, 2, '#A8476E') +
    line('M25 -11q4 -5 8 0', '#6A3352', 2.4) + line('M31 3q4 4 8 1', '#B04E77', 2) + oval(23, -2, 5, 3.4, '#FF8FA8', 0.6) +
    fill(feather, DUSK.cream) + line('M-32 -31C-22 -30 -12 -24 -4 -14M-27 -21C-20 -20 -12 -16 -6 -10', '#D9B8DA', 2, 0.8)
  );
}

/** A giraffe looking over the rooftops, with a sprig of somebody's tree. Stands on y = 0. */
function giraffe(id: Id): string {
  const hide = url(id('giraffe'));
  const spots = 'M-12 -30q8 -8 16 -2q2 10 -5 15q-11 1 -11 -13ZM14 -42q10 -5 14 2q0 12 -8 14q-9 -4 -6 -16ZM-6 -66q9 -7 15 0q1 10 -6 14q-10 -2 -9 -14ZM15 -84q8 -5 12 1q0 10 -7 12q-7 -3 -5 -13ZM-1 -106q8 -6 13 0q1 9 -5 12q-9 -2 -8 -12ZM-15 -6q9 -5 16 1l-1 8h-17ZM12 -14q10 -4 16 3l1 14h-16Z';
  return (
    `<defs>${linear(id('giraffe'), [{ o: 0, c: '#FFEDBE' }, { o: 0.45, c: '#FBD184' }, { o: 1, c: '#DB9A5C' }], 0, 0, 1, 0.3)}</defs>` +
    line('M2 -186L-3 -207M17 -188L18 -209', '#D9A05F', 5) + oval(-3, -209, 5.4, 5.4, '#9C5F4C') + oval(18, -211, 5.4, 5.4, '#9C5F4C') +
    fill('M-6 -172C-24 -186 -38 -182 -42 -174C-34 -164 -18 -160 -4 -164Z', '#F0B870') + fill('M-9 -171C-22 -180 -32 -178 -36 -174C-28 -168 -18 -166 -8 -167Z', '#F6A9A4') +
    line('M-10 -158C-16 -120 -22 -60 -27 0', '#A9663F', 8) +
    fill('M-24 0C-20 -60 -16 -112 -8 -152L26 -146C27 -100 31 -50 36 0Z', hide) + fill(spots, '#C67F4B', 0.85) +
    fill('M-10 -152C-15 -178 4 -192 24 -188C46 -183 66 -172 77 -161C85 -151 80 -140 66 -139C50 -137 38 -133 24 -134C8 -136 -5 -141 -10 -152Z', hide) +
    oval(66, -151, 17, 12.5, '#FFE7D0') + line('M55 -145C62 -140 70 -140 78 -146', '#A9663F', 2.4) + oval(72, -157, 2.2, 1.6, '#A9663F') + oval(20, -150, 8, 5, '#FF9C8E', 0.55) +
    eye(30, -166, 7.6, 0.35) + line('M22 -170C25 -177 34 -178 39 -172M23 -172l-6 -4M27 -176l-4 -6M33 -177l0 -6', '#4B2E3F', 2.6) +
    // Lunch.
    line('M76 -146C86 -150 94 -148 102 -154', '#8A6A4A', 3) + fill('M88 -150C88 -162 96 -166 104 -166C104 -156 98 -150 88 -150ZM92 -149C100 -146 106 -138 106 -132C96 -132 90 -138 92 -149ZM100 -154C108 -160 116 -158 120 -154C114 -148 106 -148 100 -154Z', DUSK.leaf) +
    // Dressed for the evening.
    fill('M8 -122C-4 -134 -18 -132 -20 -124C-22 -112 -8 -108 8 -116C20 -106 36 -108 37 -118C37 -130 22 -132 8 -122Z', DUSK.roseDeep) + oval(8, -119, 5.4, 6.4, DUSK.rose)
  );
}

/** Washing between two houses. Somebody washed the teddy. */
function washing(id: Id, x0: number, y0: number, x1: number, y1: number): string {
  const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 4 * 16 * t * (1 - t)];
  const peg = (x: number, y: number): string => `<rect x="${f1(x - 2)}" y="${f1(y - 6)}" width="4" height="11" rx="1.6" fill="#D9A05F"/>`;
  const [sx, sy] = at(0.15);
  const [tx, ty] = at(0.42);
  const [bx, by] = at(0.79);
  const sock = (x: number, c: string): string => `<g transform="translate(${f1(x)} ${f1(sy)})">${fill('M-5 0H5V22C5 27 17 26 17 33C17 38 2 38 -3 35C-6 32 -5 26 -5 22Z', c)}${fill('M-5 6H5V11H-5ZM-5 16H5V21H-5Z', DUSK.cream)}</g>`;
  return (
    `<defs>${round(id('teddy'), '#F1C08F', '#D0935F', '#9E6554')}</defs>` +
    line(`M${x0} ${y0}Q${f1((x0 + x1) / 2)} ${f1((y0 + y1) / 2 + 32)} ${x1} ${y1}`, DUSK.trunk, 2.4) +
    sock(sx - 9, DUSK.rose) + sock(sx + 10, DUSK.rose) + peg(sx - 9, sy) + peg(sx + 10, sy) +
    placed(tx, ty, 1, fill('M-20 0H20L24 56H7L1 20L-6 56H-23Z', '#BFE3EE') + fill('M4 0H20L24 56H7L2 24Z', DUSK.shade, 0.2) + [[-13, 14], [2, 9], [13, 20], [-13, 34], [13, 41], [-15, 48]].map(([x = 0, y = 0]) => fill(heart(x, y, 9), DUSK.roseDeep)).join('')) + peg(tx - 16, ty) + peg(tx + 16, ty) +
    placed(bx, by + 8, 1,
      oval(-17, 0, 9, 9, '#B87B54') + oval(17, 0, 9, 9, '#B87B54') + oval(-14, 58, 8, 11, '#B87B54', 1, 14) + oval(14, 58, 8, 11, '#B87B54', 1, -14) + oval(-22, 40, 6.5, 12, '#C48658', 1, 20) + oval(22, 40, 6.5, 12, '#C48658', 1, -20) +
      oval(0, 44, 19, 21, url(id('teddy'))) + oval(0, 47, 11, 12, '#F6D9B0') + oval(0, 15, 23, 20, url(id('teddy'))) + oval(0, 22, 9.4, 7, '#F6D9B0') + oval(0, 19, 3.6, 2.6, '#5B3445') +
      line('M-12 12h7M5 12h7M-3 26q3 -3 6 0', '#5B3445', 2.4)) + peg(bx - 17, by + 2) + peg(bx + 17, by + 2)
  );
}

/** A cat halfway up a tree, holding on and saying nothing. */
function cat(id: Id): string {
  return (
    `<defs>${round(id('cat'), '#FFD9A0', '#F5A964', '#D07A55')}</defs>` +
    line('M34 26C54 30 58 56 48 74C42 86 30 82 34 74', '#E08D55', 9) + line('M50 44l8 -3M52 58l8 1', '#B9603F', 5) +
    fill('M-25 -8C-28 -26 -25 -33 -22 -35C-14 -31 -8 -25 -6 -20ZM25 -8C28 -26 25 -33 22 -35C14 -31 8 -25 6 -20Z', '#E8935A') + fill('M-21 -14C-22 -24 -21 -28 -20 -29C-15 -26 -12 -22 -11 -19ZM21 -14C22 -24 21 -28 20 -29C15 -26 12 -22 11 -19Z', '#F6A9A4') +
    oval(0, 0, 29, 23, url(id('cat'))) + line('M0 -22v9M-7 -21l1 7M7 -21l-1 7', '#B9603F', 3.6) +
    eye(-11, -1, 8.6, 0.1) + eye(11, -1, 8.6, 0.1) + fill('M-3 8H3L0 11.5Z', '#C2536E') + line('M-24 6l-14 -2M-24 10l-13 3M24 6l14 -2M24 10l13 3', '#FFF1DC', 1.8, 0.9) + line('M-3 15h6', '#8A3F4E', 2) +
    [-17, 17].map((x) => oval(x, 25, 9, 7, '#FFC98A') + line(`M${x - 3} 27v4M${x + 3} 27v4`, '#B9603F', 1.8)).join('')
  );
}

/** A frog in a crown, lips ready. Wrong date, but you have to admire it. */
function frog(id: Id): string {
  const skin = url(id('frog'));
  return (
    `<defs>${round(id('frog'), '#E4F5A6', '#9BD077', '#4F9C6B')}${linear(id('crown2'), [{ o: 0, c: '#FFF0BC' }, { o: 0.5, c: '#F6C860' }, { o: 1, c: '#CF8D3E' }])}</defs>` +
    oval(0, 1, 50, 7, '#2F6B5C', 0.35) +
    oval(-31, -11, 17, 13, skin, 1, -16) + oval(31, -11, 17, 13, skin, 1, 16) + oval(0, -20, 30, 23, skin) + oval(0, -14, 19, 16, '#F3F7CC') +
    line('M-16 -20C-18 -10 -16 -4 -19 0M16 -20C18 -10 16 -4 19 0', '#7DBB69', 8) + line('M-26 0h14M12 0h14', '#7DBB69', 5) +
    oval(-17, -66, 12.5, 12, skin) + oval(17, -66, 12.5, 12, skin) + oval(0, -49, 35, 22, skin) +
    eye(-17, -67, 8.6, 0.2) + eye(17, -67, 8.6, 0.2) + oval(-24, -46, 6.5, 4.4, '#FF9FB0', 0.7) + oval(24, -46, 6.5, 4.4, '#FF9FB0', 0.7) +
    fill('M-11 -43C-8 -50 -3 -49 0 -46C3 -49 8 -50 11 -43C6 -33 -6 -33 -11 -43Z', '#EE4F7E') + line('M-7 -42.4C-3 -40 3 -40 7 -42.4', '#A82A5E', 1.8) + oval(-4, -45, 2.4, 1.2, '#FFFFFF', 0.8) +
    `<g transform="rotate(-9 0 -76)">${fill('M-15 -72L-19 -92L-8 -82L0 -97L8 -82L19 -92L15 -72Q0 -67 -15 -72Z', url(id('crown2')))}${[[-19, -93], [0, -98], [19, -93]].map(([x = 0, y = 0]) => oval(x, y, 3, 3, '#FFF0BC')).join('')}${fill(heart(0, -79, 9), DUSK.roseDeep)}</g>` +
    fill(heart(36, -86, 14), DUSK.rose) + fill(heart(48, -104, 9), DUSK.rose, 0.8)
  );
}

/** One duck, walking right. */
function duck(id: Id, x: number, y: number, k: number, extra = '', flip = false): string {
  return placed(x, y, k,
    oval(0, 1, 32, 5, '#2F6B5C', 0.3) + line('M-7 -6V0h7M8 -6V0h7', '#EF8A4C', 3.6) +
    fill('M-39 -36C-40 -15 -26 -3 -2 -3C20 -3 30 -14 27 -26C17 -32 6 -32 -5 -32C-18 -32 -30 -29 -39 -36Z', url(id('duck'))) + oval(17, -47, 17, 16, url(id('duck'))) +
    fill('M32 -52C42 -54 48 -49 46 -45C40 -41 34 -42 31 -44Z', '#F6934F') + oval(24, -51, 3, 3.8, '#3D2A4E') + oval(23.2, -52.4, 1.1, 1.1, '#FFFFFF') + oval(15, -43, 4.6, 3, '#FF9A7E', 0.6) +
    fill('M-20 -24C-14 -9 6 -8 11 -22C2 -29 -12 -30 -20 -24Z', '#F3B743', 0.8) + line('M-15 -20C-9 -13 2 -13 7 -19', '#FFF3B8', 2.4, 0.8) + extra, flip);
}

/** Mother duck with her good handbag, and three behind her. The last has seen something. */
function ducks(id: Id, x: number, y: number): string {
  const scarf = fill('M2 -56C6 -68 26 -70 33 -58C28 -54 26 -58 22 -58C14 -60 8 -52 4 -38C-2 -42 0 -50 2 -56Z', DUSK.roseDeep) + [[10, -60], [20, -63], [6, -50]].map(([a = 0, b = 0]) => oval(a, b, 2, 2, DUSK.cream)).join('') + fill('M5 -38L-6 -33L-3 -42L-10 -46L4 -45Z', DUSK.rose);
  const handbag = line('M-4 -20C-6 -32 8 -32 7 -20', '#7D5BB4', 2.6) + `<rect x="-8" y="-20" width="19" height="14" rx="4" fill="#8E6BC4"/><rect x="0" y="-15" width="4" height="4" rx="1.4" fill="#F4D27A"/>`;
  return `<defs>${round(id('duck'), '#FFF3B4', '#FFDC6C', '#E9A344')}</defs>` + duck(id, x + 176, y, 1.12, scarf + handbag) + duck(id, x + 104, y + 4, 0.6) + duck(id, x + 54, y, 0.58) + duck(id, x, y + 5, 0.6, '', true);
}

/** A garden gnome on holiday: heart-shaped sunglasses, a cold drink, no plans. */
function gnome(id: Id): string {
  return (
    `<defs>${linear(id('hat'), [{ o: 0, c: '#FF9FB0' }, { o: 0.45, c: DUSK.rose }, { o: 1, c: '#C4507F' }], 0, 0, 1, 0.4)}${round(id('coat'), '#B9C8F4', '#8FA0E0', '#6673BA')}${linear(id('beard'), [{ o: 0, c: '#FFFFFF' }, { o: 1, c: '#E3D3EC' }], 0, 0, 0.6, 1)}</defs>` +
    oval(0, 1, 42, 7, '#2F6B5C', 0.35) + oval(-13, -4, 13, 7, '#7B5268') + oval(14, -4, 13, 7, '#7B5268') +
    line('M22 -32C34 -30 38 -38 40 -46', '#8FA0E0', 11) + fill('M-27 -6C-33 -30 -22 -50 0 -50C22 -50 33 -30 27 -6Q0 1 -27 -6Z', url(id('coat'))) + line('M-29 -17Q0 -8 29 -17', '#6A4668', 6) + `<rect x="-6" y="-19" width="12" height="10" rx="3" fill="#F4D27A"/>` +
    fill('M34 -72H50L46 -48H38Z', '#FFD98A') + fill('M34 -72H50L49 -65H35Z', '#FF9C8E') + line('M44 -66L52 -84', DUSK.cream, 2.6) + oval(41, -46, 6.4, 6, '#F6BE9C') +
    oval(0, -56, 22, 17, '#F6BE9C') + fill('M-23 -56C-27 -28 -9 -13 0 -9C9 -13 27 -28 23 -56C16 -46 8 -47 0 -47C-8 -47 -16 -46 -23 -56Z', url(id('beard'))) + line('M-12 -42C-6 -36 6 -36 12 -42', '#D7C2E2', 2.4) + oval(0, -50, 6.6, 5.8, '#EE9478') +
    fill('M-27 -62C-14 -70 14 -70 27 -62C21 -90 8 -118 -16 -132C-14 -106 -24 -86 -27 -62Z', url(id('hat'))) + line('M-27 -62C-14 -69 14 -69 27 -62', '#FFD3DA', 5) +
    line('M-20 -58H20', '#3D2A4E', 2.6) + fill(heart(-10, -56, 17), '#3D2A4E') + fill(heart(10, -56, 17), '#3D2A4E') + line('M-14 -60l4 -1M6 -60l4 -1', '#FFFFFF', 2.4, 0.8)
  );
}

/* Sky --------------------------------------------------------------------------------------- */

const SKY = { w: 1200, h: 820 } as const;

/** A flat-bottomed cloud with a lit crown and a rosy belly. */
function cloud(id: Id, x: number, y: number, k: number, a: number): string {
  const puffs = 'M-118 0C-140 0 -146 -26 -122 -32C-122 -58 -86 -66 -72 -48C-60 -86 -6 -92 8 -58C30 -76 66 -64 66 -38C92 -46 112 -30 108 -14C128 -12 126 0 112 0Z';
  const crown = 'M-114 -26C-108 -50 -84 -56 -72 -40C-58 -78 -8 -82 6 -48C28 -66 60 -56 62 -30C40 -46 24 -40 12 -28C-8 -56 -50 -52 -62 -26C-80 -40 -102 -38 -114 -26Z';
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${k})" fill-opacity="${a}"><path d="${puffs}" fill="${url(id('cloud'))}"/><path d="${crown}" fill="#FFFDF6"/></g>`;
}

/** A striped hot-air balloon with a little basket. */
function balloon(id: Id, x: number, y: number, r: number, a: string, b: string): string {
  const q = (dx: number, dy: number): string => `${f1(x + dx * r)} ${f1(y + dy * r)}`;
  const skin = `M${q(-0.26, 1.24)}C${q(-0.5, 0.86)} ${q(-1, 0.56)} ${q(-1, -0.06)}C${q(-1, -0.66)} ${q(-0.55, -1.04)} ${q(0, -1.04)}C${q(0.55, -1.04)} ${q(1, -0.66)} ${q(1, -0.06)}C${q(1, 0.56)} ${q(0.5, 0.86)} ${q(0.26, 1.24)}Z`;
  return (
    line(`M${q(-0.22, 1.24)}L${q(-0.16, 1.62)}M${q(0.22, 1.24)}L${q(0.16, 1.62)}`, DUSK.trunk, r * 0.04) +
    fill(skin, a) +
    fill(`M${q(-0.16, 1.24)}C${q(-0.3, 0.7)} ${q(-0.56, 0.5)} ${q(-0.56, -0.06)}C${q(-0.56, -0.62)} ${q(-0.3, -1.04)} ${q(0, -1.04)}C${q(0.3, -1.04)} ${q(0.56, -0.62)} ${q(0.56, -0.06)}C${q(0.56, 0.5)} ${q(0.3, 0.7)} ${q(0.16, 1.24)}Z`, b) +
    fill(`M${q(-0.06, 1.24)}C${q(-0.1, 0.7)} ${q(-0.19, 0.5)} ${q(-0.19, -0.06)}C${q(-0.19, -0.62)} ${q(-0.1, -1.04)} ${q(0, -1.04)}C${q(0.1, -1.04)} ${q(0.19, -0.62)} ${q(0.19, -0.06)}C${q(0.19, 0.5)} ${q(0.1, 0.7)} ${q(0.06, 1.24)}Z`, a) +
    fill(skin, url(id('balloon'))) +
    `<rect x="${f1(x - r * 0.2)}" y="${f1(y + r * 1.6)}" width="${f1(r * 0.4)}" height="${f1(r * 0.3)}" rx="${f1(r * 0.08)}" fill="#C98F5C"/><rect x="${f1(x - r * 0.23)}" y="${f1(y + r * 1.57)}" width="${f1(r * 0.46)}" height="${f1(r * 0.1)}" rx="${f1(r * 0.05)}" fill="#E8B982"/>`
  );
}

function sky(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'driveSky', name);
  const { w, h } = SKY;
  const streak = (x: number, y: number, rx: number, ry: number, c: string, a: number): string => wrap(w, x, rx, (q) => oval(q, y, rx, ry, c, a));
  return (
    `<defs>` +
    linear(id('sky'), [{ o: 0, c: DUSK.zenith }, { o: 0.26, c: DUSK.lilac }, { o: 0.5, c: DUSK.pink }, { o: 0.72, c: DUSK.peach }, { o: 0.92, c: DUSK.gold }, { o: 1, c: DUSK.gold }]) +
    radial(id('halo'), [{ o: 0, c: DUSK.sun, a: 0.95 }, { o: 0.2, c: '#FFEDC0', a: 0.7 }, { o: 0.5, c: '#FFD9A6', a: 0.3 }, { o: 1, c: '#FFD0A0', a: 0 }]) +
    radial(id('sun'), [{ o: 0, c: '#FFFFFF' }, { o: 0.7, c: DUSK.sun }, { o: 1, c: '#FFE9B0' }]) +
    linear(id('cloud'), [{ o: 0, c: '#FFF6EC' }, { o: 0.5, c: '#FFE0DC' }, { o: 1, c: '#EFB4D0' }]) +
    radial(id('balloon'), [{ o: 0, c: '#FFFFFF', a: 0.6 }, { o: 0.35, c: '#FFFFFF', a: 0 }, { o: 0.65, c: DUSK.shade, a: 0 }, { o: 1, c: DUSK.shade, a: 0.55 }], 0.5, 0.5, 0.62, 0.3, 0.26) +
    `</defs>` +
    `<rect width="${w}" height="${h}" fill="${url(id('sky'))}"/>` +
    oval(660, 470, 420, 380, url(id('halo'))) + `<circle cx="660" cy="470" r="72" fill="${url(id('sun'))}"/>` +
    streak(260, 470, 240, 7, '#FFF1D6', 0.55) + streak(980, 520, 220, 6, '#FFF1D6', 0.6) + streak(60, 560, 260, 8, '#FFF1D6', 0.5) + streak(640, 556, 170, 5, '#FFFFFF', 0.5) + streak(420, 610, 260, 6, '#FFFFFF', 0.4) +
    [[210, 210, 0.95, 0.95], [560, 118, 0.7, 0.85], [842, 268, 1.12, 0.95], [1180, 150, 0.85, 0.9], [420, 370, 0.62, 0.8], [1090, 400, 0.78, 0.85], [20, 392, 0.7, 0.8]]
      .map(([x = 0, y = 0, k = 1, a = 1]) => wrap(w, x, 150 * k, (q) => cloud(id, q, y, k, a)))
      .join('') +
    balloon(id, 372, 176, 50, DUSK.rose, DUSK.cream) + balloon(id, 1010, 128, 32, DUSK.mint, '#FFF1C9') + balloon(id, 742, 116, 21, '#B79BE4', '#FFE1E8') +
    placed(612, 262, 0.92, `<g transform="rotate(-10)">${pig(id)}</g>`)
  );
}

/* Hills ------------------------------------------------------------------------------------- */

const HILLS = { w: 1200, h: 360 } as const;

function hills(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'driveHills', name);
  const { w, h } = HILLS;
  const far = rolling(w, 96, [[34, 2, 0.4], [16, 5, 1.2], [8, 3, 2]]);
  const mid = rolling(w, 156, [[30, 1, 2.2], [18, 3, 0.3], [7, 7, 1]]);
  const near = rolling(w, 226, [[26, 2, 3.6], [12, 3, 5]]);
  const rng = seeded(4);
  let cypress = '';
  for (let i = 0; i < 26; i++) {
    const x = 20 + ((i * 173) % 1160) + rng() * 16;
    const tall = 24 + rng() * 20;
    const y = mid(x) + 6;
    cypress += `M${f1(x)} ${f1(y - tall)}Q${f1(x + 8)} ${f1(y - tall * 0.3)} ${f1(x + 4)} ${f1(y)}H${f1(x - 4)}Q${f1(x - 8)} ${f1(y - tall * 0.3)} ${f1(x)} ${f1(y - tall)}Z`;
  }
  // Lavender rows bending over the near hill.
  let rowsOf = '';
  for (let i = 0; i < 24; i++) {
    const x = i * 50 + 12;
    const y = near(x) + 10;
    rowsOf += `M${x} ${f1(y)}Q${x + 10} ${f1(y + 50)} ${x - 18} ${h}`;
  }
  const cottage = (x: number, k: number): string => {
    const y = mid(x) + 8;
    return `<g transform="translate(${x} ${f1(y)}) scale(${k})"><rect x="-20" y="-24" width="40" height="26" fill="#FFF1E2"/><rect x="6" y="-24" width="14" height="26" fill="#D9B4D2"/><path d="M-26 -22L-14 -42H14L26 -22Z" fill="#E88C94"/><rect x="-10" y="-16" width="9" height="10" rx="2" fill="#FFC36B"/><rect x="8" y="-52" width="7" height="14" fill="#C98AB0"/></g>`;
  };
  const f = ground(w, h, far);
  const m = ground(w, h, mid);
  const e = ground(w, h, near);
  return (
    `<defs>` +
    linear(id('far'), [{ o: 0, c: '#D3B0E4' }, { o: 1, c: '#F2C2D0' }], 0, 40, 0, 240, true) +
    linear(id('mid'), [{ o: 0, c: '#D7A6D0' }, { o: 1, c: '#EFBFC0' }], 0, 110, 0, 300, true) +
    linear(id('near'), [{ o: 0, c: '#CFCB96' }, { o: 0.5, c: '#A9C294' }, { o: 1, c: '#9DBB98' }], 0, 190, 0, h, true) +
    `</defs>` +
    fill(f.area, url(id('far'))) + line(f.edge, '#FFE3DC', 3, 0.6) +
    fill(m.area, url(id('mid'))) + line(m.edge, '#FFE0C6', 3, 0.75) +
    fill(cypress, '#9C85B8') + cottage(300, 1) + cottage(362, 0.8) + cottage(884, 1.05) +
    fill(e.area, url(id('near'))) + line(rowsOf, '#B79BD6', 9, 0.4) + line(e.edge, '#FFF0C0', 3.6, 0.85)
  );
}

/* The town ---------------------------------------------------------------------------------- */

const TOWN = { w: 2600, h: 480 } as const;
/** Where walls meet the pavement. */
const FOOT = 452;

interface House {
  x: number;
  w: number;
  /** Height of the walls. */
  tall: number;
  color: string;
  roof: string;
  trim?: string;
}

/** Evening air between the road and the houses: it keeps them behind her. */
const far = (c: string): string => mix(c, '#FFD8C8', 0.2);

/** Lit from the left: warm edge, true colour, lilac shade. */
const facadeGradient = (id: Id, name: string, c: string): string =>
  linear(id(name), [{ o: 0, c: mix(far(c), '#FFEBC8', 0.55) }, { o: 0.35, c: far(c) }, { o: 1, c: mix(far(c), DUSK.shade, 0.24) }], 0, 0, 1, 0.25);

/** A lit window: frame, glow, bars, a glint and a sill. */
function pane(id: Id, x: number, y: number, w: number, h: number, round = false): string {
  const r = round ? w / 2 : 5;
  const box = (g: number, dy: number): string => `M${f1(x - g)} ${f1(y + h + dy)}V${f1(y + r - g * 0.4)}Q${f1(x - g)} ${f1(y - g)} ${f1(x + r)} ${f1(y - g)}H${f1(x + w - r)}Q${f1(x + w + g)} ${f1(y - g)} ${f1(x + w + g)} ${f1(y + r - g * 0.4)}V${f1(y + h + dy)}Z`;
  return (
    oval(x + w / 2, y + h / 2, w * 1.15, h * 0.95, url(id('spill')), 0.6) + fill(box(5, 3), DUSK.cream) + fill(box(0, 0), url(id('lit'))) +
    line(`M${f1(x + w / 2)} ${f1(y + 1)}V${f1(y + h)}M${f1(x)} ${f1(y + h * 0.45)}H${f1(x + w)}`, DUSK.cream, 3.4) +
    fill(`M${f1(x + w * 0.1)} ${f1(y + h * 0.94)}L${f1(x + w * 0.4)} ${f1(y + h * 0.14)}H${f1(x + w * 0.56)}L${f1(x + w * 0.26)} ${f1(y + h * 0.94)}Z`, '#FFFFFF', 0.4) +
    `<rect x="${f1(x - 9)}" y="${f1(y + h)}" width="${f1(w + 18)}" height="7" rx="3" fill="${DUSK.cream}"/>`
  );
}

/** A window box in bloom. */
function flowerBox(x: number, y: number, w: number, seed: number): string {
  const rng = seeded(seed);
  let greens = '';
  let blooms = '';
  for (let i = 0; i < w / 9; i++) {
    const q = x + 4 + i * 9;
    greens += `<circle cx="${f1(q)}" cy="${f1(y - 1 + rng() * 5)}" r="${f1(6 + rng() * 3)}"/>`;
    if (i % 2 === 0) blooms += `<circle cx="${f1(q + rng() * 5)}" cy="${f1(y - 4 + rng() * 7)}" r="4.6" fill="${[DUSK.rose, DUSK.cream, DUSK.butter][Math.floor(rng() * 3)] ?? DUSK.rose}"/>`;
  }
  return `<g fill="${DUSK.leafDark}">${greens}</g>${blooms}<rect x="${x}" y="${y + 4}" width="${w}" height="13" rx="4" fill="#C98AA0"/>`;
}

/** A striped awning with a scalloped hem. */
function awning(x: number, y: number, w: number, a: string): string {
  const count = Math.round(w / 24);
  const s = w / count;
  let stripes = '';
  let hem = '';
  let hemLight = '';
  for (let i = 0; i < count; i++) {
    const top = (k: number): number => x + 8 + (k * (w - 16)) / count;
    const foot = (k: number): number => x + k * s;
    if (i % 2 === 0) stripes += `M${f1(top(i))} ${y}H${f1(top(i + 1))}L${f1(foot(i + 1))} ${y + 38}H${f1(foot(i))}Z`;
    const drop = `M${f1(foot(i))} ${y + 37}h${f1(s)}v7a${f1(s / 2)} 9 0 0 1 ${f1(-s)} 0Z`;
    if (i % 2 === 0) hem += drop;
    else hemLight += drop;
  }
  return (
    fill(`M${x + 6} ${y + 44}H${x + w + 4}L${x + w - 4} ${y + 66}H${x + 16}Z`, DUSK.shade, 0.24) +
    fill(`M${x + 8} ${y}H${x + w - 8}L${x + w} ${y + 38}H${x}Z`, DUSK.cream) + fill(stripes, a) + fill(hemLight, mix(DUSK.cream, DUSK.shade, 0.14)) + fill(hem, darken(mix(a, DUSK.shade, 0.12), 0.05)) +
    `<rect x="${x + 6}" y="${y - 5}" width="${w - 12}" height="7" rx="3" fill="${lighten(a, 0.35)}"/>`
  );
}

/** A shop front: big lit window, glazed door, awning over both. */
function shop(id: Id, x: number, w: number, a: string, doorOnLeft: boolean): string {
  const doorW = 46;
  const winW = w - doorW - 40;
  const wx = doorOnLeft ? x + doorW + 26 : x + 14;
  const dx = doorOnLeft ? x + 14 : x + w - doorW - 14;
  const top = FOOT - 118;
  return (
    `<rect x="${x}" y="${top - 6}" width="${w}" height="124" fill="${darken(mix(a, DUSK.shade, 0.2), 0.04)}"/>` +
    `<rect x="${wx - 5}" y="${top + 26}" width="${winW + 10}" height="68" rx="6" fill="${DUSK.cream}"/><rect x="${wx}" y="${top + 26}" width="${winW}" height="63" rx="4" fill="${url(id('lit'))}"/>` +
    fill(`M${wx + 4} ${top + 89}L${wx + 24} ${top + 40}V${top + 74}L${wx + 18} ${top + 89}Z`, '#FFFFFF', 0.34) + (winW > 80 ? fill(`M${wx + 34} ${top + 89}L${wx + 60} ${top + 26}H${wx + 73}L${wx + 47} ${top + 89}Z`, '#FFFFFF', 0.4) : '') +
    `<rect x="${dx}" y="${top + 26}" width="${doorW}" height="92" rx="6" fill="${DUSK.cream}"/><rect x="${dx + 7}" y="${top + 33}" width="${doorW - 14}" height="50" rx="4" fill="${url(id('lit'))}"/>` +
    `<circle cx="${dx + (doorOnLeft ? doorW - 7 : 7)}" cy="${top + 90}" r="3.4" fill="#D79A46"/>` +
    awning(x - 6, top - 8, w + 12, a)
  );
}

/** Round hanging sign with a picture instead of words. */
const sign = (x: number, y: number, picture: string, c: string): string =>
  line(`M${x - 22} ${y - 25}H${x + 5}M${x} ${y - 25}V${y - 18}`, DUSK.trunk, 3.4) + `<circle cx="${x}" cy="${y}" r="20" fill="${c}"/><circle cx="${x}" cy="${y}" r="16" fill="${DUSK.cream}"/>${picture}`;

function walls(id: Id, name: string, { x, w, tall, color, trim = DUSK.cream }: House): string {
  const top = FOOT - tall;
  return (
    `<rect x="${x}" y="${top}" width="${w}" height="${tall}" fill="${url(id(name))}"/>` +
    `<rect x="${x + w - 9}" y="${top}" width="9" height="${tall}" fill="${mix(color, DUSK.shade, 0.5)}" fill-opacity="0.4"/>` +
    `<rect x="${x - 6}" y="${top - 2}" width="${w + 12}" height="12" rx="4" fill="${trim}"/><rect x="${x}" y="${top + 10}" width="${w}" height="7" fill="${DUSK.shade}" fill-opacity="0.2"/>`
  );
}

const roofLines = (x0: number, x1: number, y0: number, y1: number): string => {
  let d = '';
  for (let y = y0 + 12; y < y1; y += 12) {
    const k = (y - y0) / (y1 - y0);
    d += `M${f1(x0 + (1 - k) * 26 + 4)} ${y}H${f1(x1 - (1 - k) * 26 - 4)}`;
  }
  return d;
};

/** A sloping roof with a warm ridge, and a chimney if there is room. */
function roof(id: Id, { x, w, tall, roof: tiles }: House, high: number, chimney = 0): string {
  const top = FOOT - tall;
  const c = far(tiles);
  return (
    (chimney ? `<rect x="${x + chimney}" y="${top - high - 20}" width="22" height="44" fill="#D98F92"/><rect x="${x + chimney + 14}" y="${top - high - 20}" width="8" height="44" fill="#A9709A"/><rect x="${x + chimney - 3}" y="${top - high - 24}" width="28" height="8" rx="3" fill="${DUSK.cream}"/>` : '') +
    fill(`M${x - 12} ${top}L${x + 18} ${top - high}H${x + w - 18}L${x + w + 12} ${top}Z`, c) +
    fill(`M${x + w * 0.62} ${top - high}H${x + w - 18}L${x + w + 12} ${top}H${x + w * 0.7}Z`, DUSK.shade, 0.24) +
    line(roofLines(x - 12, x + w + 12, top - high, top), darken(c, 0.14), 2.4, 0.4) +
    oval(x + w * 0.4, top - high * 0.55, w * 0.3, high * 0.5, url(id('spill')), 0.4) + line(`M${x + 20} ${top - high + 1}H${x + w - 20}`, '#FFF0CC', 4, 0.9)
  );
}

/** Flags on a string between two points. */
function bunting(x0: number, y0: number, x1: number, y1: number, sag: number): string {
  const count = Math.round((x1 - x0) / 21);
  const flags = ['', '', ''];
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2 + sag * 2;
  const at = (t: number): [number, number] => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * my + t * t * y1];
  for (let i = 0; i < count; i++) {
    const [ax, ay] = at((i + 0.14) / count);
    const [bx, by] = at((i + 0.86) / count);
    flags[i % 3] += `M${f1(ax)} ${f1(ay)}L${f1(bx)} ${f1(by)}L${f1((ax + bx) / 2)} ${f1((ay + by) / 2 + 19)}Z`;
  }
  return line(`M${x0} ${y0}Q${f1(mx)} ${f1(my)} ${x1} ${y1}`, DUSK.trunk, 2) + fill(flags[0] ?? '', DUSK.rose) + fill(flags[1] ?? '', '#FFF1C9') + fill(flags[2] ?? '', '#7CC7BB');
}

/** Foliage every tree in a strip shares: sun from the upper left, violet underneath, soft dabs for the clumps. */
const treeDefs = (id: Id): string =>
  radial(id('crown'), [{ o: 0, c: '#E3E6A0' }, { o: 0.3, c: '#B3CF8C' }, { o: 0.68, c: DUSK.leaf }, { o: 1, c: '#5F9C88' }], 0.5, 0.5, 0.66, 0.3, 0.24) +
  radial(id('blossom'), [{ o: 0, c: '#FFF1EA' }, { o: 0.35, c: '#FFD3DA' }, { o: 0.72, c: '#F3A3BE' }, { o: 1, c: '#B97BB4' }], 0.5, 0.5, 0.66, 0.3, 0.24) +
  radial(id('sunny'), fade('#FFF6BE', 0.85)) + radial(id('shady'), fade('#3F7F78', 0.8)) + radial(id('sunnyPink'), fade('#FFFFFF', 0.8)) + radial(id('shadyPink'), fade('#A45C9C', 0.7));

/** A round tree: a scalloped crown on a slim trunk, modelled in soft clumps, with a few leaves where the sun lands. */
function tree(id: Id, x: number, foot: number, k: number, blossom = false): string {
  const q = (dx: number, dy: number): string => `${f1(x + dx * k)} ${f1(foot + dy * k)}`;
  const crown = (s: number, ox: number, oy: number): string => {
    let d = '';
    const lobes = 9;
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 - 1.2;
      const rx = 58 + (i % 2) * 5;
      const px = ox + Math.cos(a) * rx * s;
      const py = -122 + oy + Math.sin(a) * 50 * s;
      d += i === 0 ? `M${q(px, py)}` : `A${f1(23 * s * k)} ${f1(22 * s * k)} 0 0 1 ${q(px, py)}`;
    }
    return `${d}Z`;
  };
  const clumps: readonly (readonly [dx: number, dy: number, rx: number, ry: number, lit: boolean])[] = [
    [34, -92, 44, 30, false], [-14, -84, 46, 20, false], [56, -128, 26, 40, false], [6, -108, 26, 12, false], [-34, -112, 20, 10, false], [22, -138, 22, 10, false],
    [-26, -148, 34, 18, true], [14, -158, 26, 13, true], [-44, -124, 18, 13, true], [-4, -124, 20, 9, true], [30, -122, 16, 8, true],
  ];
  const rng = seeded(Math.round(k * 100));
  let leaves = '';
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const m = Math.sqrt((i + 0.5) / 16);
    const [dx, dy] = [Math.cos(a) * m * 48 - 8, -130 + Math.sin(a) * m * 36];
    if (dx * 0.7 + (dy + 124) > 12 + rng() * 10) continue;
    leaves += `M${q(dx - 6, dy + 2)}Q${q(dx - 2, dy - 5)} ${q(dx + 6, dy - 3)}Q${q(dx + 1, dy)} ${q(dx - 6, dy + 2)}Z`;
  }
  const clip = id(`crown${f1(x)}`);
  return (
    fill(`M${q(-7, 0)}C${q(-4, -40)} ${q(-5, -70)} ${q(-4, -100)}H${f1(x + 5 * k)}C${q(5, -70)} ${q(5, -40)} ${q(9, 0)}Z`, DUSK.trunk) + line(`M${q(0, -62)}L${q(20, -86)}`, DUSK.trunk, 4 * k) + line(`M${q(-3, -6)}C${q(-2, -40)} ${q(-2, -60)} ${q(-1, -78)}`, '#C79AAC', 2.4 * k, 0.7) +
    fill(crown(1.02, 3, 6), blossom ? '#A9689F' : DUSK.leafDark) + `<defs><clipPath id="${clip}"><path d="${crown(0.95, -2, -2)}"/></clipPath></defs>` + fill(crown(0.95, -2, -2), url(id(blossom ? 'blossom' : 'crown'))) +
    `<g clip-path="${url(clip)}">${clumps.map(([dx, dy, rx, ry, lit]) => oval(x + dx * k, foot + dy * k, rx * k, ry * k, url(id(`${lit ? 'sunny' : 'shady'}${blossom ? 'Pink' : ''}`)), lit ? 0.75 : 0.6)).join('')}</g>` +
    fill(leaves, blossom ? '#FFFFFF' : '#FBFAC8', 0.75)
  );
}

function town(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'driveTown', name);
  const { w, h } = TOWN;
  const cafe: House = { x: 40, w: 224, tall: 250, color: '#F6B3BC', roof: '#B98AC4' };
  const florist: House = { x: 286, w: 158, tall: 306, color: '#B5DFD0', roof: '#E8919C' };
  const bakery: House = { x: 520, w: 210, tall: 226, color: '#FFDDA6', roof: '#E58F86' };
  const tower: House = { x: 752, w: 108, tall: 330, color: '#FBEBDD', roof: '#7FBDB4' };
  const books: House = { x: 884, w: 196, tall: 262, color: '#CDB9EC', roof: '#A077B8' };
  const cinema: House = { x: 1160, w: 236, tall: 240, color: '#F9C2A0', roof: '#D9808E' };
  const hats: House = { x: 1418, w: 160, tall: 292, color: '#F4A9B9', roof: '#8FC4B8' };
  const tearoom: House = { x: 1716, w: 214, tall: 214, color: '#BFE0D8', roof: '#8FC4B8' };
  const narrow: House = { x: 2080, w: 132, tall: 300, color: '#FFD9A8', roof: '#D9808E' };
  const salon: House = { x: 2250, w: 226, tall: 246, color: '#E2C4F0', roof: '#A077B8' };
  const homes: [string, House][] = [['cafe', cafe], ['florist', florist], ['bakery', bakery], ['tower', tower], ['books', books], ['cinema', cinema], ['hats', hats], ['tearoom', tearoom], ['narrow', narrow], ['salon', salon]];
  const cup = (x: number, y: number): string => fill(`M${x - 8} ${y - 4}H${x + 6}V${y + 3}Q${x + 6} ${y + 8} ${x + 1} ${y + 8}H${x - 3}Q${x - 8} ${y + 8} ${x - 8} ${y + 3}Z`, DUSK.roseDeep) + line(`M${x + 6} ${y - 1}q6 0 5 3q-1 3 -5 3M${x - 4} ${y - 7}q-3 -3 0 -5M${x + 2} ${y - 7}q-3 -3 0 -5`, DUSK.roseDeep, 2);
  const cake = (x: number, y: number): string => fill(`M${x - 7} ${y + 1}H${x + 7}L${x + 5} ${y + 9}H${x - 5}Z`, '#D79A46') + fill(`M${x - 9} ${y + 1}C${x - 10} ${y - 5} ${x - 4} ${y - 5} ${x - 4} ${y - 6}C${x - 3} ${y - 11} ${x + 4} ${y - 11} ${x + 4} ${y - 6}C${x + 5} ${y - 5} ${x + 10} ${y - 5} ${x + 9} ${y + 1}Z`, DUSK.rose);
  // The tea room took its sign seriously.
  const teapot = (x: number, y: number): string =>
    line(`M${x + 66} ${y - 78}C${x + 122} ${y - 96} ${x + 118} ${y - 18} ${x + 62} ${y - 24}`, '#8FC4B8', 15) + line(`M${x + 66} ${y - 80}C${x + 118} ${y - 96} ${x + 114} ${y - 22} ${x + 62} ${y - 27}`, '#CDEBE2', 5) +
    fill(`M${x - 58} ${y - 26}C${x - 92} ${y - 30} ${x - 84} ${y - 76} ${x - 116} ${y - 92}L${x - 98} ${y - 102}C${x - 70} ${y - 92} ${x - 76} ${y - 68} ${x - 54} ${y - 68}Z`, '#A3D3C8') + line(`M${x - 114} ${y - 94}L${x - 99} ${y - 102}`, DUSK.cream, 6) +
    fill(`M${x - 40} ${y - 2}C${x - 86} ${y - 12} ${x - 84} ${y - 96} ${x - 34} ${y - 104}H${x + 34}C${x + 84} ${y - 96} ${x + 86} ${y - 12} ${x + 40} ${y - 2}Z`, url(id('pot'))) +
    [[-34, -52, 0], [2, -40, 1], [38, -56, 0], [-10, -76, 1]].map(([dx = 0, dy = 0, c = 0]) => fill(heart(x + dx, y + dy, 20), c ? '#FFF1C9' : DUSK.rose)).join('') +
    fill(`M${x - 38} ${y - 102}C${x - 30} ${y - 122} ${x + 30} ${y - 122} ${x + 38} ${y - 102}Z`, '#CDEBE2') + line(`M${x - 40} ${y - 102}H${x + 40}`, DUSK.cream, 6) + `<circle cx="${x}" cy="${y - 124}" r="8" fill="#EFB95C"/>` +
    line(`M${x - 112} ${y - 112}q-10 -10 0 -20q9 -9 0 -20`, '#FFFFFF', 6, 0.6) + fill(heart(x - 104, y - 164, 16), '#FFFFFF', 0.7);
  // Tables and parasols outside the cafe.
  const table = (x: number, c: string): string =>
    line(`M${x} ${FOOT + 12}V${FOOT - 86}`, DUSK.cream, 4) +
    fill(`M${x - 46} ${FOOT - 66}Q${x - 34} ${FOOT - 94} ${x} ${FOOT - 100}Q${x + 34} ${FOOT - 94} ${x + 46} ${FOOT - 66}Q${x + 38} ${FOOT - 59} ${x + 30.6} ${FOOT - 66}Q${x + 23} ${FOOT - 59} ${x + 15.3} ${FOOT - 66}Q${x + 7.6} ${FOOT - 59} ${x} ${FOOT - 66}Q${x - 7.6} ${FOOT - 59} ${x - 15.3} ${FOOT - 66}Q${x - 23} ${FOOT - 59} ${x - 30.6} ${FOOT - 66}Q${x - 38} ${FOOT - 59} ${x - 46} ${FOOT - 66}Z`, c) +
    fill(`M${x - 15.3} ${FOOT - 66}Q${x - 12} ${FOOT - 90} ${x} ${FOOT - 100}Q${x + 12} ${FOOT - 90} ${x + 15.3} ${FOOT - 66}Q${x + 7.6} ${FOOT - 59} ${x} ${FOOT - 66}Q${x - 7.6} ${FOOT - 59} ${x - 15.3} ${FOOT - 66}Z`, DUSK.cream) +
    oval(x, FOOT - 24, 27, 5, DUSK.cream) + line(`M${x - 34} ${FOOT + 10}V${FOOT - 10}M${x - 22} ${FOOT + 10}V${FOOT - 10}M${x - 36} ${FOOT - 11}H${x - 20}M${x - 36} ${FOOT - 11}V${FOOT - 34}M${x + 34} ${FOOT + 10}V${FOOT - 10}M${x + 22} ${FOOT + 10}V${FOOT - 10}M${x + 36} ${FOOT - 11}H${x + 20}M${x + 36} ${FOOT - 11}V${FOOT - 34}`, DUSK.mintDeep, 3.4);
  const buckets = (x: number, seed: number): string => {
    const rng = seeded(seed);
    let out = '';
    for (let i = 0; i < 4; i++) {
      const q = x + i * 22;
      const c = [DUSK.rose, DUSK.butter, '#C9A6EC', DUSK.cream][i] ?? DUSK.rose;
      out += `<circle cx="${q}" cy="${FOOT - 24}" r="12" fill="${DUSK.leafDark}"/>` + [[-7, -26], [6, -30], [0, -20], [9, -20]].map(([dx = 0, dy = 0]) => `<circle cx="${f1(q + dx + rng() * 2)}" cy="${f1(FOOT + dy)}" r="5" fill="${c}"/>`).join('') + fill(`M${q - 10} ${FOOT - 14}H${q + 10}L${q + 7} ${FOOT + 8}H${q - 7}Z`, '#D9C8EC') + fill(`M${q + 2} ${FOOT - 14}H${q + 10}L${q + 7} ${FOOT + 8}H${q + 2}Z`, DUSK.shade, 0.3);
    }
    return out;
  };
  return (
    `<defs>` +
    homes.map(([name, home]) => facadeGradient(id, name, home.color)).join('') +
    treeDefs(id) +
    linear(id('pot'), [{ o: 0, c: '#E3F6EE' }, { o: 0.4, c: '#BFE3D9' }, { o: 1, c: '#7DB5AE' }], 0, 0, 1, 0.5) + radial(id('spill'), fade('#FFE9B4', 0.9)) +
    linear(id('lit'), [{ o: 0, c: '#FFC97E' }, { o: 0.55, c: '#FFE6AE' }, { o: 1, c: '#FFD0A0' }]) +
    linear(id('path'), [{ o: 0, c: '#E6C6D6' }, { o: 1, c: '#F6DFD6' }]) +
    linear(id('haze'), [{ o: 0, c: '#FFE0BE', a: 0.05 }, { o: 1, c: '#FFD9C4', a: 0.3 }]) +
    `</defs>` +
    // Trees behind the gaps.
    placed(1112, 316, 1.22, giraffe(id)) +
    [[18, 1.35], [482, 1.5], [1130, 1.2], [1650, 1.5], [1596, 1.1], [2234, 1.4], [2528, 1.5]].map(([x = 0, k = 1], i) => wrap(w, x, 84 * k, (q) => tree(id, q, FOOT, k, i === 1 || i === 6))).join('') +
    // Cafe: two windows with boxes, parasols.
    walls(id, 'cafe', cafe) + roof(id, cafe, 58, 150) + pane(id, 74, 226, 42, 60) + pane(id, 131, 226, 42, 60) + pane(id, 188, 226, 42, 60) + flowerBox(68, 292, 168, 3) + shop(id, 52, 200, DUSK.roseDeep, false) +
    // Florist: tall and narrow, a round window in the gable.
    walls(id, 'florist', florist) + fill(`M274 146L365 66L456 146Z`, far(florist.roof)) + fill(`M365 66L456 146H378Z`, DUSK.shade, 0.24) + line('M276 145L365 68L454 145', DUSK.cream, 8) + `<circle cx="365" cy="116" r="17" fill="${DUSK.cream}"/><circle cx="365" cy="116" r="12" fill="${url(id('lit'))}"/>` +
    pane(id, 314, 178, 38, 62, true) + pane(id, 378, 178, 38, 62, true) + flowerBox(306, 246, 54, 5) + flowerBox(370, 246, 54, 6) + shop(id, 296, 138, DUSK.mintDeep, true) + buckets(366, 8) +
    // Bakery with a curved front.
    walls(id, 'bakery', bakery) + fill('M520 228V204C548 204 556 172 590 172H660C694 172 702 204 730 204V228Z', url(id('bakery'))) + line('M514 204C548 204 556 172 590 172H660C694 172 702 204 736 204', DUSK.cream, 10) + fill(heart(625, 200, 26), DUSK.roseDeep) +
    pane(id, 558, 250, 46, 54, true) + pane(id, 646, 250, 46, 54, true) + shop(id, 532, 186, '#EE9A5E', true) +
    // Clock tower.
    walls(id, 'tower', tower) + fill('M740 124C754 92 790 74 802 22C814 74 858 92 872 124Z', far(tower.roof)) + fill('M802 22C814 74 858 92 872 124H820C816 90 806 60 802 22Z', DUSK.shade, 0.26) + line('M802 24V4', '#D79A46', 4) + fill(heart(802, 4 + 8, 18), '#EFB95C') +
    `<circle cx="806" cy="178" r="32" fill="#E2B064"/><circle cx="806" cy="178" r="26" fill="#FFFBF0"/>` + line('M806 178V161M806 178L818 185', DUSK.shade, 4) + pane(id, 788, 232, 36, 62, true) + pane(id, 788, 346, 36, 104, true) +
    // Bookshop with a mansard and two dormers.
    walls(id, 'books', books) + roof(id, books, 70, 140) + [922, 1008].map((x) => fill(`M${x - 8} 176L${x + 17} 138L${x + 42} 176Z`, DUSK.cream) + `<rect x="${x - 2}" y="170" width="38" height="22" fill="${DUSK.cream}"/>` + pane(id, x + 5, 160, 24, 26)).join('') + pane(id, 916, 226, 44, 56) + pane(id, 1004, 226, 44, 56) + shop(id, 896, 172, '#8D6CC0', false) +
    // Little cinema with a sunburst.
    walls(id, 'cinema', cinema) + fill('M1190 212C1200 150 1356 150 1366 212Z', far(cinema.roof)) + line('M1278 210V172M1244 210L1228 180M1312 210L1328 180M1216 210L1200 196M1340 210L1356 196', '#FFE2B8', 4, 0.85) + line('M1186 212C1198 148 1358 148 1370 212', DUSK.cream, 8) + `<circle cx="1278" cy="212" r="15" fill="#FFE2B8"/>` +
    pane(id, 1186, 238, 40, 52) + pane(id, 1258, 238, 40, 52) + pane(id, 1330, 238, 40, 52) + shop(id, 1174, 208, DUSK.rose, true) +
    // Milliner, tall again.
    walls(id, 'hats', hats) + roof(id, hats, 66, 24) + pane(id, 1446, 188, 38, 64, true) + pane(id, 1512, 188, 38, 64, true) + flowerBox(1438, 258, 120, 12) + shop(id, 1430, 136, '#5FAFA4', false) +
    // Tea room, a tall thin house with washing out, the hair salon.
    walls(id, 'tearoom', tearoom) + teapot(1823, 240) + pane(id, 1746, 262, 44, 50, true) + pane(id, 1856, 262, 44, 50, true) + flowerBox(1738, 318, 170, 21) + shop(id, 1728, 190, DUSK.mintDeep, false) +
    walls(id, 'narrow', narrow) + roof(id, narrow, 74, 84) + pane(id, 2098, 178, 36, 58, true) + pane(id, 2158, 178, 36, 58, true) + flowerBox(2090, 242, 112, 14) + pane(id, 2098, 268, 36, 46) + pane(id, 2158, 268, 36, 46) + shop(id, 2090, 112, '#EE9A5E', true) +
    washing(id, 1932, 236, 2082, 226) +
    walls(id, 'salon', salon) + roof(id, salon, 62, 30) + pane(id, 2276, 226, 42, 60) + pane(id, 2342, 226, 42, 60) + pane(id, 2408, 226, 42, 60) + flowerBox(2270, 292, 186, 25) + shop(id, 2264, 198, DUSK.roseDeep, true) +
    // Hanging signs, bunting across the street gaps.
    sign(278, 316, cup(278, 317), DUSK.roseDeep) + sign(744, 318, cake(744, 318), '#EE9A5E') + sign(1094, 318, fill(heart(1094, 319, 17), '#8D6CC0'), '#8D6CC0') +
    bunting(444, 196, 520, 214, 18) + bunting(1080, 214, 1160, 224, 18) + bunting(1578, 196, 1716, 232, 26) + bunting(2212, 196, 2250, 206, 10) + wrap(w, 2476, 190, (x) => bunting(x, 206, x + 164, 214, 26)) + sign(1944, 330, cup(1944, 331), DUSK.mintDeep) +
    // Pavement, tables, haze.
    `<rect y="${FOOT - 1}" width="${w}" height="${h - FOOT + 1}" fill="${url(id('path'))}"/><rect y="${FOOT - 1}" width="${w}" height="6" fill="${DUSK.shade}" fill-opacity="0.26"/>` +
    table(96, DUSK.rose) + table(204, '#8FD3C8') +
    `<rect y="${FOOT - 1}" width="${w}" height="${h - FOOT + 1}" fill="${url(id('haze'))}"/>`
  );
}

/* The verge: lamps, trees and hedges between town and road ---------------------------------- */

const VERGE = { w: 2480, h: 470 } as const;

function verge(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'driveVerge', name);
  const { w, h } = VERGE;
  const foot = h - 14;
  const lamp = (x: number): string =>
    oval(x, 78, 96, 96, url(id('glow'))) +
    line(`M${x} ${foot}V112`, DUSK.mintDeep, 9) + line(`M${x - 2} ${foot - 10}V116`, DUSK.mint, 2.6, 0.9) +
    fill(`M${x - 15} ${foot}L${x - 9} ${foot - 34}H${x + 9}L${x + 15} ${foot}Z`, DUSK.mintDeep) + `<rect x="${x - 11}" y="${foot - 40}" width="22" height="8" rx="4" fill="#E9B65A"/>` +
    // Lantern.
    fill(`M${x - 13} 108L${x - 20} 62H${x + 20}L${x + 13} 108Z`, url(id('lantern'))) + line(`M${x - 13} 108L${x - 20} 62M${x + 13} 108L${x + 20} 62M${x} 62V108`, DUSK.mintDeep, 3) +
    fill(`M${x - 27} 63Q${x - 6} 52 ${x - 5} 40H${x + 5}Q${x + 6} 52 ${x + 27} 63Z`, DUSK.mintDeep) + `<circle cx="${x}" cy="36" r="6" fill="#E9B65A"/><rect x="${x - 16}" y="106" width="32" height="8" rx="4" fill="${DUSK.mintDeep}"/>` +
    // A hanging basket.
    line(`M${x} 150H${x + 40}Q${x + 48} 150 ${x + 48} 160V170`, DUSK.mintDeep, 5) +
    `<g fill="${DUSK.leafDark}"><circle cx="${x + 34}" cy="182" r="13"/><circle cx="${x + 50}" cy="178" r="15"/><circle cx="${x + 64}" cy="184" r="12"/><circle cx="${x + 28}" cy="196" r="7"/><circle cx="${x + 69}" cy="198" r="7"/></g>` +
    fill(`M${x + 28} 186H${x + 70}Q${x + 66} 208 ${x + 49} 208Q${x + 32} 208 ${x + 28} 186Z`, '#C98AA0') +
    [[34, 178, 0], [46, 170, 1], [59, 174, 0], [67, 184, 2], [41, 185, 2], [54, 184, 0], [29, 192, 1]].map(([dx = 0, y = 0, c = 0]) => `<circle cx="${x + dx}" cy="${y}" r="5.6" fill="${[DUSK.rose, DUSK.cream, DUSK.butter][c] ?? DUSK.rose}"/>`).join('');
  const hedge = (x: number, wide: number): string => {
    const count = Math.round(wide / 26);
    const row = (dy: number, r: number, dx: number): string => Array.from({ length: count }, (_, i) => `<circle cx="${f1(x + dx + (i + 0.5) * 26)}" cy="${f1(foot - 30 + dy + (i % 2) * 4)}" r="${r}"/>`).join('');
    return (
      `<g fill="${DUSK.leafDark}">${row(0, 21, 0)}<rect x="${x}" y="${foot - 32}" width="${count * 26}" height="32" rx="8"/></g><g fill="${DUSK.leaf}">${row(-4, 16, -4)}</g><g fill="${DUSK.leafLight}">${row(-11, 7, -8)}</g>` +
      Array.from({ length: count }, (_, i) => `<circle cx="${f1(x + 12 + i * 26 + ((i * 7) % 9))}" cy="${foot - 16 - ((i * 11) % 18)}" r="5" fill="${i % 2 ? DUSK.rose : DUSK.cream}"/>`).join('')
    );
  };
  return (
    `<defs>` +
    treeDefs(id) + radial(id('glow'), fade('#FFEDB8', 0.95)) + linear(id('lantern'), [{ o: 0, c: '#FFF9E0' }, { o: 1, c: '#FFD98A' }]) +
    linear(id('grass'), [{ o: 0, c: DUSK.leafLight }, { o: 1, c: DUSK.leaf }]) +
    `</defs>` +
    tree(id, 420, foot, 1.75) + tree(id, 1060, foot, 1.95) + tree(id, 1610, foot, 1.7, true) + tree(id, 2190, foot, 1.85) + placed(2160, foot - 206, 1.16, cat(id)) +
    hedge(210, 156) + hedge(520, 260) + hedge(1144, 130) + hedge(1330, 208) + hedge(1700, 156) + hedge(1980, 130) + hedge(2270, 104) + wrap(w, 2450, 80, (x) => hedge(x - 52, 104)) +
    lamp(130) + lamp(842) + lamp(1880) +
    `<rect y="${foot - 6}" width="${w}" height="20" fill="${url(id('grass'))}"/>`
  );
}

/* The road ---------------------------------------------------------------------------------- */

const ROAD = { w: 2400, h: 360 } as const;

/** Where the bottom edge of the car's box sits on the stage while driving. The wheels are a shadow's width above it. */
export const ROAD_Y = CAR_BOX.y + CAR_BOX.h;

function road(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'driveRoad', name);
  const { w, h } = ROAD;
  const kerb = (y: number, tall: number, step: number): string => {
    let joints = '';
    for (let x = step / 2; x < w; x += step) joints += `M${x} ${y + 2}V${y + tall}`;
    return `<rect y="${y}" width="${w}" height="${tall}" fill="${url(id('kerb'))}"/>` + line(joints, '#C9A6C8', 2.6, 0.7) + `<rect y="${y}" width="${w}" height="3" fill="#FFFFFF" fill-opacity="0.8"/>`;
  };
  const near = 206;
  const rng = seeded(17);
  // Grass blades and stems share one path per tone.
  let blades = '';
  for (let i = 0; i < 270; i++) {
    const x = 18 + i * 8.7;
    const y = near + 34 + rng() * 100;
    const tall = 18 + rng() * 20;
    const lean = (rng() - 0.4) * 16;
    blades += `M${f1(x - 3)} ${f1(y)}Q${f1(x + lean * 0.3)} ${f1(y - tall * 0.6)} ${f1(x + lean)} ${f1(y - tall)}Q${f1(x + lean * 0.3 + 4)} ${f1(y - tall * 0.5)} ${f1(x + 3)} ${f1(y)}Z`;
  }
  const petals = (count: number, rx: number, ry: number, reach: number): string => Array.from({ length: count }, (_, i) => `<ellipse cy="${-reach}" rx="${rx}" ry="${ry}" transform="rotate(${f1((i * 360) / count)})"/>`).join('');
  const kinds = ['daisy', 'poppy', 'bell', 'tulip'];
  let flowers = '';
  // Somebody is standing here, so nothing grows in front of them.
  const taken = [[560, 70], [1250, 170], [2010, 74]] as const;
  for (let i = 0; i < 80; i++) {
    const kind = kinds[(i * 7 + Math.floor(i / 5) + Math.floor(i / 11)) % 4] ?? 'daisy';
    const x = 24 + i * 29.6 + rng() * 10;
    const y = near + 28 + ((i * 47) % 92);
    if (taken.some(([at, half]) => Math.abs(x - at) < half)) continue;
    const k = 0.8 + (y - near) / 190;
    flowers += wrap(w, x, 34, (q) => `<use href="#${id(kind)}" transform="translate(${f1(q)} ${f1(y)}) scale(${n(k)})"/>`);
  }
  const stem = (d: string): string => line(d, DUSK.leafDark, 4);
  return (
    `<defs>` +
    linear(id('tar'), [{ o: 0, c: mix(DUSK.asphalt, '#E9B7C8', 0.45) }, { o: 0.35, c: DUSK.asphalt }, { o: 1, c: mix(DUSK.asphalt, '#5F4C8C', 0.35) }]) +
    radial(id('sheen'), fade('#FFE1CF', 0.6)) +
    linear(id('kerb'), [{ o: 0, c: '#FFF4E6' }, { o: 1, c: '#E3C3D2' }]) +
    linear(id('lawn'), [{ o: 0, c: '#C9D592' }, { o: 0.35, c: '#9CC48A' }, { o: 1, c: '#6FA684' }]) +
    `<g id="${id('daisy')}">${stem('M0 0Q3 20 0 44')}<g fill="#FFFFFF">${petals(9, 4.4, 8, 10)}</g><circle r="5.6" fill="#F6B73C"/><circle cx="-1.4" cy="-1.6" r="2" fill="#FFE3A0"/></g>` +
    `<g id="${id('poppy')}">${stem('M0 4Q-3 24 0 46')}<path d="M-17 -8C-18 -20 -4 -20 0 -14C4 -20 18 -20 17 -8C18 6 8 12 0 12C-8 12 -18 6 -17 -8Z" fill="${DUSK.rose}"/><path d="M-17 -8C-10 -2 10 -2 17 -8C18 6 8 12 0 12C-8 12 -18 6 -17 -8Z" fill="${DUSK.roseDeep}"/><ellipse cx="-7" cy="-13" rx="4" ry="2.4" fill="#FFD6DE"/></g>` +
    `<g id="${id('bell')}">${stem('M0 -30Q2 8 0 44')}<g fill="#A98BE0"><circle cy="-32" r="4.4"/><circle cx="-5" cy="-24" r="5"/><circle cx="5" cy="-22" r="5"/><circle cx="-6" cy="-13" r="5.6"/><circle cx="6" cy="-11" r="5.6"/><circle cx="-5" cy="-2" r="5.6"/><circle cx="6" cy="0" r="5.6"/></g><g fill="#D5C2F6"><circle cx="-6" cy="-25" r="2.2"/><circle cx="-7" cy="-14" r="2.4"/><circle cx="4" cy="-23" r="2"/><circle cx="-6" cy="-3" r="2.2"/></g></g>` +
    `<g id="${id('tulip')}">${stem('M0 8Q3 26 0 46')}<path d="M0 36Q-16 24 -18 6Q-4 14 0 36Z" fill="${DUSK.leaf}"/><path d="M-12 -14L-5 -8L0 -18L5 -8L12 -14C15 2 9 11 0 11C-9 11 -15 2 -12 -14Z" fill="#FFC15E"/><path d="M0 -18L5 -8L12 -14C15 2 9 11 0 11C6 2 5 -8 0 -18Z" fill="#F0935A"/></g>` +
    `</defs>` +
    // Tarmac between two kerbs, with sunlight lying along it.
    `<rect y="12" width="${w}" height="${near}" fill="${url(id('tar'))}"/>` + kerb(0, 16, 60) + `<rect y="16" width="${w}" height="7" fill="#6A5596" fill-opacity="0.35"/>` +
    [[180, 44, 150], [640, 62, 210], [1010, 40, 130], [380, 178, 170], [900, 186, 150], [1420, 52, 190], [1700, 180, 210], [2140, 44, 160], [2210, 188, 130]].map(([x = 0, y = 0, rx = 0]) => oval(x, y, rx, 9, url(id('sheen')))).join('') +
    [100, 400, 700, 1000, 1300, 1600, 1900, 2200].map((x) => `<path d="M${x + 6} 152H${x + 136}L${x + 130} 165H${x}Z" fill="#6A5596" fill-opacity="0.3"/><path d="M${x + 8} 149H${x + 138}L${x + 132} 161H${x + 2}Z" fill="#FFF6E6"/>`).join('') +
    kerb(near - 6, 24, 80) +
    `<rect y="${near + 18}" width="${w}" height="${h - near - 18}" fill="${url(id('lawn'))}"/><rect y="${near + 18}" width="${w}" height="6" fill="#4F7F78" fill-opacity="0.3"/>` +
    fill(blades, '#5E9C7E', 0.7) + placed(560, near + 116, 1, frog(id)) + ducks(id, 1160, near + 106) + placed(2010, near + 126, 0.94, gnome(id)) + flowers
  );
}

/* Assembly: back to front ------------------------------------------------------------------- */

export const DRIVE_STRIPS: readonly Strip[] = [
  { id: 'sky', ...SKY, y: 0, speed: 0.02, build: sky },
  { id: 'hills', ...HILLS, y: 480, speed: 0.12, build: hills },
  { id: 'town', ...TOWN, y: 372, speed: 0.45, build: town },
  { id: 'verge', ...VERGE, y: 380, speed: 0.72, build: verge },
  { id: 'road', ...ROAD, y: 840, speed: 1, build: road },
];
