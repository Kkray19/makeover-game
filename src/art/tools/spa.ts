/**
 * Art for the spa tools: a chubby cleansing brush heaped with foam, a soft damp washcloth held by
 * its corner, and slanted tweezers with gold tips. Built like the classic tools: drawn upright with
 * the working tip at the origin, then leaned 30 degrees so the handle clears the finger.
 *
 * @author Krish Kowli
 */
import { lighten, mix } from '../color';
import { linear, n, radial, url } from '../svg';
import type { Point, ToolArt } from '../types';

const LEAN = 30;
const PINK = '#FFB0C8';
const PINK_DARK = '#C75A8A';
const LILAC = '#C9B2F2';
const LILAC_DARK = '#7D5CB8';
const MINT = '#A5E6DA';
const MINT_DARK = '#3E9C98';
const GOLD = '#EDC27A';
const GOLD_DARK = '#A8683A';
const CREAM = '#FFF9EF';
const INK = '#2E1626';
const WHITE = '#FFFFFF';

// ---- Shared helpers ----

/** Side-lit cylinder shading across a part's width. */
const cylinder = (id: string, c: string, dark: string, half: number): string =>
  linear(
    id,
    [
      { o: 0, c: mix(c, dark, 0.38) },
      { o: 0.16, c: mix(c, dark, 0.06) },
      { o: 0.34, c: lighten(c, 0.55) },
      { o: 0.52, c },
      { o: 0.78, c: mix(c, dark, 0.3) },
      { o: 1, c: mix(c, dark, 0.62) },
    ],
    -half,
    0,
    half,
    0,
    true,
  );

/** Polished gold: two bright bands with a warm core between them. */
const metal = (id: string, half: number): string =>
  linear(
    id,
    [
      { o: 0, c: mix(GOLD, GOLD_DARK, 0.75) },
      { o: 0.12, c: GOLD },
      { o: 0.28, c: lighten(GOLD, 0.8) },
      { o: 0.42, c: GOLD },
      { o: 0.62, c: mix(GOLD, GOLD_DARK, 0.45) },
      { o: 0.8, c: lighten(GOLD, 0.25) },
      { o: 1, c: mix(GOLD, GOLD_DARK, 0.8) },
    ],
    -half,
    0,
    half,
    0,
    true,
  );

const leaned = (tip: Point, inner: string, dx = 0, dy = 0): string =>
  `<g transform="translate(${n(tip.x + dx)} ${n(tip.y + dy)}) rotate(${LEAN})">${inner}</g>`;

/** Soft drop shadow: the tool's own outline, stacked in ever thinner translucent strokes. */
const dropShadow = (tip: Point, d: string, spread = 12): string =>
  leaned(
    tip,
    `<g fill="${INK}" stroke="${INK}" stroke-linejoin="round" opacity="0.24">` +
      Array.from({ length: 6 }, (_, i) => `<path d="${d}" fill-opacity="${i === 5 ? 0.5 : 0}" stroke-opacity="0.16" stroke-width="${n(spread - i * (spread / 6))}"/>`).join('') +
      `</g>`,
    8,
    9,
  );

/** A plump heart centred on (0, y). */
const heart = (y: number, s: number): string =>
  `M0 ${n(y + s)}C${n(-s * 1.5)} ${n(y)} ${n(-s * 1.05)} ${n(y - s * 1.15)} 0 ${n(y - s * 0.4)}C${n(s * 1.05)} ${n(y - s * 1.15)} ${n(s * 1.5)} ${n(y)} 0 ${n(y + s)}Z`;

// ---- Cleansing brush ----

const BRUSH_TIP: Point = { x: 42, y: 204 };

/** Foam heaped on the bristles: [x, y, r], back to front. */
const SUDS: ReadonlyArray<readonly [number, number, number]> = [
  [31, -16, 10], [-32, -20, 9], [22, -20, 13], [-22, -22, 13], [2, -24, 15], [34, -7, 7], [27, -4, 10], [-33, -9, 8], [-25, -7, 11], [13, -5, 13], [-10, -6, 14], [2, 0, 9], [19, 4, 6], [-19, 4, 6],
];

const foamBrush: ToolArt = {
  id: 'foam-brush',
  bounds: { x: 0, y: 0, w: 184, h: 244 },
  tip: BRUSH_TIP,
  build: (uid) => {
    const id = (name: string): string => `${uid}-foambrush-${name}`;
    const shell = 'M-36 -46C-37 -66 -24 -76 -15 -86C-10.5 -92 -11 -99 -12.6 -110C-16.5 -134 -19 -156 -17 -178C-15.4 -194 -8.6 -202 0 -202C8.6 -202 15.4 -194 17 -178C19 -156 16.5 -134 12.6 -110C11 -99 10.5 -92 15 -86C24 -76 37 -66 36 -46Z';
    const bristles = 'M-32 -44C-36 -30 -37 -18 -34 -8C-22 2 22 2 34 -8C37 -18 36 -30 32 -44Z';
    const tufts = Array.from({ length: 13 }, (_, i) => {
      const u = -1 + (2 * i) / 12;
      return `M${n(u * 30)} -43Q${n(u * 34.5)} -26 ${n(u * 33)} -9`;
    }).join('');
    const defs =
      cylinder(id('shell'), PINK, PINK_DARK, 30) +
      metal(id('gold'), 37) +
      linear(id('hair'), [{ o: 0, c: '#E9C7DA' }, { o: 0.3, c: '#FFF1F6' }, { o: 0.62, c: '#FBDDE9' }, { o: 1, c: '#D9A9C6' }], 0, 0, 1, 0.1) +
      radial(id('puff'), [{ o: 0, c: WHITE }, { o: 0.48, c: WHITE }, { o: 0.72, c: '#F5F0FF' }, { o: 0.9, c: '#DCCEF7' }, { o: 1, c: '#B9A5E4' }], 0.38, 0.32, 0.7) +
      radial(id('bubble'), [{ o: 0, c: WHITE, a: 0.7 }, { o: 0.6, c: '#E5D9FB', a: 0.75 }, { o: 0.9, c: '#F6BFE0' }, { o: 1, c: '#A890DE' }], 0.42, 0.4, 0.6);
    const art =
      `<path d="${bristles}" fill="${url(id('hair'))}"/>` +
      `<path d="${tufts}" fill="none" stroke="${PINK_DARK}" stroke-opacity="0.28" stroke-width="1.4" stroke-linecap="round"/>` +
      `<path d="${shell}" fill="${url(id('shell'))}"/>` +
      // Shade under the shoulders, gold band, soft gloss, heart button, hanging loop.
      `<path d="M-15 -86C-10.5 -92 -11 -99 -12.6 -110H12.6C11 -99 10.5 -92 15 -86C5 -80 -5 -80 -15 -86Z" fill="${PINK_DARK}" fill-opacity="0.22"/>` +
      `<path d="M-37 -53Q0 -44 37 -53L37 -43Q0 -34 -37 -43Z" fill="${url(id('gold'))}"/>` +
      `<path d="M-37 -44.6Q0 -35.6 37 -44.6" fill="none" stroke="${GOLD_DARK}" stroke-opacity="0.5" stroke-width="1.4"/>` +
      `<path d="M-25 -59C-23 -68 -15 -75 -9.5 -82" fill="none" stroke="${WHITE}" stroke-opacity="0.85" stroke-width="4.4" stroke-linecap="round"/>` +
      `<path d="M-7.6 -108C-10.6 -130 -12 -152 -10.6 -174" fill="none" stroke="${WHITE}" stroke-opacity="0.85" stroke-width="4" stroke-linecap="round"/>` +
      `<circle cx="-8.8" cy="-184" r="2" fill="${WHITE}" fill-opacity="0.85"/>` +
      `<circle cx="1" cy="-141.4" r="10.6" fill="${PINK_DARK}" fill-opacity="0.35"/>` +
      `<circle cx="0" cy="-143" r="10.4" fill="${CREAM}"/>` +
      `<path d="${heart(-142.6, 6)}" fill="#FF7FA6"/>` +
      // Foam, with two glossy bubbles.
      `<g fill="${url(id('puff'))}">${SUDS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>` +
      [[-14, -30, 7.6], [30, -26, 5.4]]
        .map(([x = 0, y = 0, r = 1]) =>
          `<circle cx="${x}" cy="${y}" r="${r}" fill="${url(id('bubble'))}" stroke="#A48FDA" stroke-width="1.1"/>` +
          `<ellipse cx="${n(x - r * 0.4)}" cy="${n(y - r * 0.25)}" rx="${n(r * 0.18)}" ry="${n(r * 0.34)}" transform="rotate(15 ${n(x - r * 0.4)} ${n(y - r * 0.25)})" fill="${WHITE}"/>`,
        )
        .join('');
    return `<defs>${defs}</defs>${dropShadow(BRUSH_TIP, `${shell}${bristles}`)}${leaned(BRUSH_TIP, art)}`;
  },
};

// ---- Washcloth ----

const CLOTH_TIP: Point = { x: 54, y: 200 };

const washcloth: ToolArt = {
  id: 'washcloth',
  bounds: { x: 0, y: 0, w: 200, h: 244 },
  tip: CLOTH_TIP,
  build: (uid) => {
    const id = (name: string): string => `${uid}-washcloth-${name}`;
    // A folded cloth lifted by its top corner: the near fold in front, the other layers stacked behind it.
    const front =
      'M-52 -20C-47 -44 -52 -76 -46 -108C-44 -120 -35 -122 -26 -126C-8 -134 4 -152 12 -174C15 -184 19 -196 29 -197C39 -197 40 -184 41 -170C44 -128 45 -84 53 -24C55 -9 44 -3 35 -9C28 -14 23 -13 17 -6C10 2 -1 3 -8 -4C-14 -10 -20 -9 -26 -3C-36 5 -55 -2 -52 -20Z';
    const layer = (dx: number, dy: number, turn: number, fill: string): string => `<path d="${front}" transform="translate(${dx} ${dy}) rotate(${turn})" fill="${fill}"/>`;
    const band = (y: number): string => `M-58 ${y + 1}C-46 ${y + 8} -36 ${y + 6} -26 ${y}C-18 ${y - 5} -12 ${y - 2} -6 ${y + 3}C2 ${y + 9} 12 ${y + 6} 20 ${y - 2}C28 ${y - 9} 38 ${y - 6} 60 ${y - 2}`;
    // Terry loops, laid like bricks.
    let loops = '';
    for (let row = 0; row < 22; row++) for (let col = 0; col < 13; col++) loops += `M${n(-52 + col * 8 + (row % 2) * 4)} ${n(-172 + row * 5.6 + ((col * 3) % 4) * 0.5)}q1.4 -2 2.8 0`;
    const water = (x: number, y: number, r: number): string =>
      `<path d="M${x} ${n(y - r * 1.8)}C${n(x + r * 0.5)} ${n(y - r * 0.8)} ${n(x + r)} ${n(y - r * 0.35)} ${n(x + r)} ${n(y + r * 0.2)}A${r} ${r} 0 0 1 ${n(x - r)} ${n(y + r * 0.2)}C${n(x - r)} ${n(y - r * 0.35)} ${n(x - r * 0.5)} ${n(y - r * 0.8)} ${x} ${n(y - r * 1.8)}Z" fill="${url(id('drop'))}" stroke="#4E9FD6" stroke-opacity="0.65" stroke-width="1"/>` +
      `<ellipse cx="${n(x - r * 0.38)}" cy="${n(y + r * 0.1)}" rx="${n(r * 0.2)}" ry="${n(r * 0.38)}" fill="${WHITE}"/>`;
    const defs =
      linear(id('front'), [{ o: 0, c: lighten(MINT, 0.62) }, { o: 0.5, c: lighten(MINT, 0.12) }, { o: 1, c: mix(MINT, MINT_DARK, 0.26) }], 0, 0.1, 1, 0.8) +
      linear(id('damp'), [{ o: 0, c: MINT_DARK, a: 0 }, { o: 1, c: MINT_DARK, a: 0.46 }]) +
      linear(id('fold'), [{ o: 0, c: MINT_DARK, a: 0.62 }, { o: 1, c: MINT_DARK, a: 0 }], 34, -180, 0, -60, true) +
      linear(id('lift'), [{ o: 0, c: WHITE, a: 0.85 }, { o: 1, c: WHITE, a: 0 }], 26, -180, -20, -60, true) +
      linear(id('drop'), [{ o: 0, c: '#E8F8FF' }, { o: 1, c: '#7CC4F0' }]) +
      `<clipPath id="${id('clip')}"><path d="${front}"/></clipPath>`;
    const art =
      layer(9.5, 1, 2.4, mix(MINT, MINT_DARK, 0.78)) +
      layer(7.4, 0.4, 1.8, lighten(MINT, 0.35)) +
      layer(4.6, 0.6, 1.1, mix(MINT, MINT_DARK, 0.62)) +
      layer(2.6, 0.2, 0.6, lighten(MINT, 0.3)) +
      layer(1, 1, 0.2, mix(MINT, MINT_DARK, 0.5)) +
      `<path d="${front}" fill="${url(id('front'))}"/>` +
      `<g clip-path="${url(id('clip'))}">` +
      `<path d="${loops}" fill="none" stroke="${WHITE}" stroke-opacity="0.5" stroke-width="1.2" stroke-linecap="round"/>` +
      // Soft creases running down from the lifted corner.
      `<path d="M32 -190C26 -150 2 -118 -26 -92C-6 -100 20 -122 36 -160Z" fill="${url(id('fold'))}"/>` +
      `<path d="M30 -190C18 -156 -4 -132 -36 -112C-14 -114 18 -136 32 -172Z" fill="${url(id('lift'))}"/>` +
      `<path d="M38 -186C38 -140 28 -92 12 -52C32 -80 46 -128 46 -170Z" fill="${url(id('fold'))}"/>` +
      `<path d="M17 -4C20 -34 8 -70 -8 -92C22 -78 36 -40 35 -6ZM-26 0C-22 -28 -28 -56 -36 -78C-16 -62 -8 -30 -8 0Z" fill="${MINT_DARK}" fill-opacity="0.26"/>` +
      `<path d="M-8 0C-6 -30 -14 -60 -26 -80C-2 -64 14 -30 17 -2ZM35 -6C36 -34 30 -60 22 -84C40 -62 50 -34 54 -10Z" fill="${WHITE}" fill-opacity="0.3"/>` +
      `<rect x="-58" y="-84" width="116" height="92" fill="${url(id('damp'))}"/>` +
      `<path d="${band(-30)}" fill="none" stroke="${mix(MINT, MINT_DARK, 0.7)}" stroke-opacity="0.6" stroke-width="14"/>` +
      `<path d="${band(-31)}" fill="none" stroke="${CREAM}" stroke-width="12"/>` +
      `<path d="${band(-31)}" fill="none" stroke="#FFB6CB" stroke-width="3.4"/>` +
      `<path d="M-50 -24C-45 -46 -50 -78 -44 -106C-42 -117 -34 -119 -25 -123C-7 -131 6 -150 14 -172" fill="none" stroke="${WHITE}" stroke-opacity="0.85" stroke-width="4.4" stroke-linecap="round"/>` +
      `</g>` +
      // Embroidered heart.
      `<path d="${heart(-70, 9.5)}" transform="translate(-17 1.6)" fill="${MINT_DARK}" fill-opacity="0.55"/><path d="${heart(-70, 9)}" transform="translate(-17 0)" fill="#FF9FB9" stroke="${CREAM}" stroke-width="1.8" stroke-linejoin="round"/>`;
    return `<defs>${defs}</defs>${dropShadow(CLOTH_TIP, front, 16)}${leaned(CLOTH_TIP, art)}${water(20, 212, 7.5)}${water(38, 230, 5)}`;
  },
};

// ---- Tweezers ----

const TWEEZER_TIP: Point = { x: 30, y: 210 };

const tweezers: ToolArt = {
  id: 'tweezers',
  bounds: { x: 0, y: 0, w: 168, h: 244 },
  tip: TWEEZER_TIP,
  build: (uid) => {
    const id = (name: string): string => `${uid}-tweezers-${name}`;
    // Two sprung arms, joined at the top; each ends in a slanted edge that meets the other at the tip.
    const left = 'M0 -200C-9 -200 -12 -192 -13 -182C-19 -146 -25 -116 -22 -84C-20 -56 -10.4 -28 -8 3L-1.2 -0.6C-2.4 -28 -8.8 -56 -9.6 -84C-10.6 -116 -5 -146 0 -170Z';
    const right = 'M0 -200C9 -200 12 -192 13 -182C19 -146 25 -116 22 -84C20 -56 10.4 -28 8 -5.8L1.2 -2C2.4 -28 8.8 -56 9.6 -84C10.6 -116 5 -146 0 -170Z';
    const tipOf = (s: 1 | -1): string => {
      const end = s < 0 ? [3, -0.4] : [-5.4, -2];
      return `M${n(s * 17.6)} -53C${n(s * 13.6)} -34 ${n(s * 9.6)} -18 ${n(s * 8)} ${end[0]}L${n(s * 1.2)} ${end[1]}C${n(s * 2)} -18 ${n(s * 4.2)} -36 ${n(s * 6.4)} -50Q${n(s * 11.8)} -48 ${n(s * 17.6)} -53Z`;
    };
    const pads = (s: 1 | -1): string => [-74, -82, -90, -98].map((y) => `M${n(s * 12.4)} ${y}L${n(s * 20.4)} ${y - 1.6}`).join('');
    const defs =
      linear(id('left'), [{ o: 0, c: mix(LILAC, LILAC_DARK, 0.25) }, { o: 0.3, c: lighten(LILAC, 0.6) }, { o: 0.7, c: LILAC }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.45) }], -24, 0, -6, 0, true) +
      linear(id('right'), [{ o: 0, c: mix(LILAC, LILAC_DARK, 0.5) }, { o: 0.35, c: LILAC }, { o: 0.6, c: lighten(LILAC, 0.3) }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.7) }], 6, 0, 24, 0, true) +
      metal(id('gold'), 18) +
      metal(id('cap'), 14);
    const art =
      `<path d="${right}" fill="${url(id('right'))}"/>` +
      `<path d="${left}" fill="${url(id('left'))}"/>` +
      `<path d="${tipOf(1)}${tipOf(-1)}" fill="${url(id('gold'))}"/>` +
      `<path d="M-14.6 -46C-11.4 -32 -8.6 -18 -6.8 -4M11 -40C8.6 -28 6.6 -18 5.6 -9" fill="none" stroke="${WHITE}" stroke-opacity="0.75" stroke-width="1.5" stroke-linecap="round"/>` +
      // Grip lines, gloss, gold cap and a little bow on the joint.
      `<path d="${pads(-1)}${pads(1)}" fill="none" stroke="${LILAC_DARK}" stroke-opacity="0.55" stroke-width="2.2" stroke-linecap="round"/>` +
      `<path d="M-18.6 -112C-18 -132 -14 -150 -10.4 -170" fill="none" stroke="${WHITE}" stroke-opacity="0.85" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M-13.4 -179C-12.6 -194 -9 -203 0 -203C9 -203 12.6 -194 13.4 -179Q0 -172 -13.4 -179Z" fill="${url(id('cap'))}"/>` +
      `<path d="${heart(-160, 11)}" fill="${INK}" fill-opacity="0.16" transform="translate(1 2)"/>` +
      `<path d="${heart(-160, 10.5)}" fill="#FF9FB9" stroke="${CREAM}" stroke-width="1.8" stroke-linejoin="round"/>` +
      `<ellipse cx="-5.4" cy="-165" rx="2.4" ry="1.6" transform="rotate(-35 -5.4 -165)" fill="${WHITE}" fill-opacity="0.9"/>`;
    return `<defs>${defs}</defs>${dropShadow(TWEEZER_TIP, `${left}${right}`, 9)}${leaned(TWEEZER_TIP, art)}`;
  },
};

export const spaTools: ToolArt[] = [foamBrush, washcloth, tweezers];
