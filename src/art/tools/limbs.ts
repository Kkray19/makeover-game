/**
 * Tools for shaving arms and legs: a pastel can of shaving foam, squirting a puff at its tip, and a
 * cute safety razor. Same set as the wand and the lipstick in `classic.ts`: mint, lilac and gold,
 * drawn upright with the working tip at the origin, then leaned so the tip sits at the lower left.
 *
 * @author Krish Kowli
 */
import { darken, lighten, mix } from '../color';
import { linear, n, radial, url, type Stop } from '../svg';
import type { Point, ToolArt } from '../types';

const LEAN = 30;
const MINT = '#8FDCCB';
const LILAC = '#C9B2F2';
const ROSE = '#FF9FB2';
const GOLD = '#EDC27A';
const GOLD_DARK = '#A8683A';
const CREAM = '#FFF9EF';
const INK = '#2E1626';
const MINT_DARK = mix(darken(MINT, 0.35), '#3E6FA0', 0.25);
const LILAC_DARK = mix(darken(LILAC, 0.4), '#7A3E86', 0.35);

/* Shared helpers ---------------------------------------------------------------------------- */

/** Side-lit cylinder shading across a part's width. */
const cylinder = (id: string, c: string, dark: string, half: number): string => {
  const stops: Stop[] = [{ o: 0, c: mix(c, dark, 0.42) }, { o: 0.16, c: mix(c, dark, 0.08) }, { o: 0.34, c: lighten(c, 0.55) }, { o: 0.5, c }, { o: 0.78, c: mix(c, dark, 0.3) }, { o: 1, c: mix(c, dark, 0.62) }];
  return linear(id, stops, -half, 0, half, 0, true);
};

/** Polished metal: two bright bands with a deeper core between them. */
const metal = (id: string, half: number, c = GOLD, dark = GOLD_DARK): string =>
  linear(id, [{ o: 0, c: mix(c, dark, 0.75) }, { o: 0.12, c }, { o: 0.28, c: lighten(c, 0.8) }, { o: 0.42, c }, { o: 0.62, c: mix(c, dark, 0.45) }, { o: 0.8, c: lighten(c, 0.25) }, { o: 1, c: mix(c, dark, 0.85) }], -half, 0, half, 0, true);

/** A symmetrical rounded box between two heights, `a` half wide at `y0` and `b` at `y1`. */
function turned(a: number, y0: number, b: number, y1: number, r: number): string {
  const s = Math.sign(y1 - y0);
  return `M${n(-a + r)} ${n(y0)}H${n(a - r)}Q${n(a)} ${n(y0)} ${n(a)} ${n(y0 + s * r)}L${n(b)} ${n(y1 - s * r)}Q${n(b)} ${n(y1)} ${n(b - r)} ${n(y1)}H${n(-b + r)}Q${n(-b)} ${n(y1)} ${n(-b)} ${n(y1 - s * r)}L${n(-a)} ${n(y0 + s * r)}Q${n(-a)} ${n(y0)} ${n(-a + r)} ${n(y0)}Z`;
}

/** Soft drop shadow: the tool's centre lines, stacked in translucent strokes. */
const dropShadow = (tip: Point, d: string, width: number): string =>
  `<g transform="translate(${n(tip.x + 9)} ${n(tip.y + 9)}) rotate(${LEAN})" fill="none" stroke="${INK}" stroke-opacity="0.018" stroke-linecap="round" stroke-linejoin="round">` +
  Array.from({ length: 16 }, (_, i) => `<path d="${d}" stroke-width="${n(width + 13 - i * 1.6)}"/>`).join('') +
  `</g>`;

const leaned = (tip: Point, inner: string): string => `<g transform="translate(${n(tip.x)} ${n(tip.y)}) rotate(${LEAN})">${inner}</g>`;

const heart = (y: number, s: number): string =>
  `M0 ${n(y + s)}C${n(-s * 1.5)} ${n(y)} ${n(-s * 1.05)} ${n(y - s * 1.15)} 0 ${n(y - s * 0.4)}C${n(s * 1.05)} ${n(y - s * 1.15)} ${n(s * 1.5)} ${n(y)} 0 ${n(y + s)}Z`;

const stroke = (d: string, c: string, w: number, a = 1): string => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${a}" stroke-linecap="round" stroke-linejoin="round"/>`;

/* Shaving foam ------------------------------------------------------------------------------ */

const FOAM_TIP: Point = { x: 40, y: 224 };

const shaveFoam: ToolArt = {
  id: 'shave-foam',
  bounds: { x: 0, y: 0, w: 204, h: 262 },
  tip: FOAM_TIP,
  build: (uid) => {
    const id = (name: string): string => `${uid}-foamcan-${name}`;
    const defs =
      cylinder(id('body'), LILAC, LILAC_DARK, 33) +
      cylinder(id('band'), CREAM, '#C9A9C4', 33) +
      cylinder(id('dome'), MINT, MINT_DARK, 31) +
      cylinder(id('cap'), MINT, MINT_DARK, 19) +
      cylinder(id('spout'), lighten(MINT, 0.25), MINT_DARK, 9) +
      metal(id('gold'), 34) +
      radial(id('puff'), [{ o: 0, c: '#FFFFFF' }, { o: 0.45, c: '#FFFFFF' }, { o: 0.68, c: '#F5F0FB' }, { o: 0.86, c: '#E0D7F0' }, { o: 1, c: '#C3B5DF' }], 0.34, 0.27, 0.86);
    const puff = ([x, y, r]: readonly [number, number, number]): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${url(id('puff'))}"/>`;
    // The puff sits on the skin, so it stays upright while the can leans.
    const foam = ([[24, -20, 14], [-24, -8, 14], [2, -24, 17], [27, -3, 15], [-15, 11, 15], [14, 12, 16], [-2, -4, 24]] as const).map(puff).join('');
    const curl = `<path d="M-15 -4C-18 -18 0 -26 11 -18C20 -11 14 1 4 -1C-2 -3 0 -10 5 -9" fill="none" stroke="#CDBFE6" stroke-width="3.4" stroke-linecap="round" stroke-opacity="0.9"/><path d="M-13 -7C-13 -16 -1 -21 8 -16" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>`;
    const drops = `<circle cx="-31" cy="9" r="4.6" fill="${url(id('puff'))}"/><circle cx="33" cy="15" r="3.6" fill="${url(id('puff'))}"/>`;
    const art =
      // From the base down to the spout: rim, can, label, shoulder, cap, nozzle.
      `<path d="${turned(31, -224, 28, -232, 4)}" fill="${url(id('gold'))}"/>` +
      `<path d="${turned(33, -92, 33, -225, 8)}" fill="${url(id('body'))}"/>` +
      `<rect x="-33" y="-192" width="66" height="70" fill="${url(id('band'))}"/>` +
      `<path d="M-33 -192H33M-33 -122H33" stroke="${GOLD}" stroke-width="3.4"/>` +
      stroke('M-33 -112q5.5 -6 11 0t11 0t11 0t11 0t11 0t11 0', '#FFFFFF', 2.6, 0.75) +
      stroke('M-33 -204q5.5 -6 11 0t11 0t11 0t11 0t11 0t11 0', '#FFFFFF', 2.6, 0.75) +
      `<path d="${heart(-157, 15)}" fill="${ROSE}"/>` +
      stroke('M-9.5 -160C-11 -166 -8 -170 -4.6 -169', '#FFFFFF', 3, 0.85) +
      stroke('M-21 -99V-214', '#FFFFFF', 4.2, 0.6) +
      `<path d="M-33 -96C-33 -78 -24 -70 -18 -68H18C24 -70 33 -78 33 -96Z" fill="${url(id('dome'))}"/>` +
      `<path d="${turned(34, -92, 34, -99, 2.6)}" fill="${url(id('gold'))}"/>` +
      stroke('M-22 -87C-21 -80 -18 -76 -14 -74', '#FFFFFF', 3.2, 0.7) +
      `<path d="M-19 -72V-52C-19 -42 -11 -38 -8.5 -34H8.5C11 -38 19 -42 19 -52V-72Z" fill="${url(id('cap'))}"/>` +
      stroke('M-10.5 -68V-52', '#FFFFFF', 3, 0.75) +
      `<path d="${turned(8, -14, 9, -38, 2)}" fill="${url(id('spout'))}"/>` +
      stroke('M-8.4 -31H8.4', MINT_DARK, 1.6, 0.45);
    const shade = Array.from({ length: 5 }, (_, i) => `<ellipse cx="${FOAM_TIP.x + 4}" cy="${FOAM_TIP.y + 8}" rx="${40 - i * 3.4}" ry="${28 - i * 2.6}" fill="${INK}" fill-opacity="0.035"/>`).join('');
    return (
      `<defs>${defs}</defs>${shade}${dropShadow(FOAM_TIP, 'M0 -50V-205', 54)}${leaned(FOAM_TIP, art)}` +
      `<g transform="translate(${FOAM_TIP.x} ${FOAM_TIP.y})">${foam}${curl}${drops}</g>`
    );
  },
};

/* Razor ------------------------------------------------------------------------------------- */

const RAZOR_TIP: Point = { x: 52, y: 214 };

const razor: ToolArt = {
  id: 'razor',
  bounds: { x: 0, y: 0, w: 188, h: 262 },
  tip: RAZOR_TIP,
  build: (uid) => {
    const id = (name: string): string => `${uid}-razor-${name}`;
    const steel = '#DCE3EE';
    const defs =
      cylinder(id('handle'), MINT, MINT_DARK, 13) +
      metal(id('gold'), 13) +
      metal(id('neck'), 7) +
      linear(id('head'), [{ o: 0, c: mix(LILAC, LILAC_DARK, 0.3) }, { o: 0.2, c: LILAC }, { o: 0.42, c: lighten(LILAC, 0.6) }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.45) }], 0, -38, 0, 4, true) +
      linear(id('strip'), [{ o: 0, c: lighten(ROSE, 0.5) }, { o: 1, c: ROSE }]) +
      linear(id('blade'), [{ o: 0, c: '#FFFFFF' }, { o: 0.3, c: steel }, { o: 0.48, c: '#FFFFFF' }, { o: 0.7, c: '#B4BFD2' }, { o: 1, c: '#EEF2F8' }], -36, 0, 36, 0, true) +
      radial(id('pearl'), [{ o: 0, c: '#FFFFFF' }, { o: 0.28, c: lighten(LILAC, 0.7) }, { o: 0.62, c: LILAC }, { o: 1, c: mix(LILAC, '#8A62CC', 0.6) }], 0.5, 0.5, 0.56, 0.34, 0.3);
    const blade = (y: number): string => `<rect x="-35" y="${y}" width="70" height="4.2" rx="1.6" fill="${url(id('blade'))}"/><path d="M-34 ${y + 4.6}H34" stroke="${INK}" stroke-opacity="0.28" stroke-width="1.2"/>`;
    const groove = (y: number, w: number): string => stroke(`M${-w} ${y}Q0 ${y + 4.5} ${w} ${y}`, MINT_DARK, 1.9, 0.5) + stroke(`M${-w} ${y + 1.9}Q0 ${y + 6.4} ${w} ${y + 1.9}`, '#FFFFFF', 1, 0.55);
    const art =
      // Pearl, collar, a waisted handle with grip grooves, a gold neck, then the head on top.
      `<circle cx="0" cy="-212" r="10" fill="${url(id('pearl'))}"/>` +
      `<path d="${turned(10.6, -194, 9, -206, 2.4)}" fill="${url(id('gold'))}"/>` +
      `<path d="M8 -58C10 -78 8.4 -92 10.4 -112C12.6 -134 13.6 -150 12.6 -168C11.8 -182 10.6 -190 9.4 -198H-9.4C-10.6 -190 -11.8 -182 -12.6 -168C-13.6 -150 -12.6 -134 -10.4 -112C-8.4 -92 -10 -78 -8 -58Z" fill="${url(id('handle'))}"/>` +
      stroke('M-6 -118C-7.6 -138 -8 -160 -6.4 -186', '#FFFFFF', 3, 0.8) +
      groove(-76, 7) + groove(-84, 7) + groove(-92, 7.2) + groove(-100, 7.8) +
      `<path d="${heart(-148, 7.4)}" fill="${ROSE}" stroke="${CREAM}" stroke-width="1.7" stroke-linejoin="round"/>` +
      `<path d="${turned(10, -54, 9, -64, 2.6)}" fill="${url(id('gold'))}"/>` +
      `<path d="M-13 -34C-7 -38 -6 -46 -6 -56H6C6 -46 7 -38 13 -34Z" fill="${url(id('neck'))}"/>` +
      // The head: soft lilac body, a rose glide strip and three bright blades, the last one at the tip.
      `<rect x="-44" y="-38" width="88" height="43" rx="13" fill="${mix(LILAC, LILAC_DARK, 0.62)}"/>` +
      `<rect x="-44" y="-39" width="88" height="42" rx="13" fill="${url(id('head'))}"/>` +
      `<rect x="-37" y="-33" width="74" height="9" rx="4.5" fill="${url(id('strip'))}"/>` +
      stroke('M-31 -30.4H14', '#FFFFFF', 2, 0.85) +
      `<rect x="-38" y="-21" width="76" height="23" rx="5" fill="${mix(LILAC_DARK, INK, 0.2)}" fill-opacity="0.55"/>` +
      blade(-19) + blade(-11.6) + blade(-4.2) +
      stroke('M-41 -24C-41 -32 -37 -36 -30 -36.4', '#FFFFFF', 2.4, 0.85) +
      `<path d="M30 -52l2.6 6.4l6.4 2.6l-6.4 2.6l-2.6 6.4l-2.6 -6.4l-6.4 -2.6l6.4 -2.6Z" fill="#FFFFFF"/>`;
    return `<defs>${defs}</defs>${dropShadow(RAZOR_TIP, 'M0 -40V-200M-30 -18H30', 20)}${leaned(RAZOR_TIP, art)}`;
  },
};

export const limbsTools: ToolArt[] = [shaveFoam, razor];
