/**
 * Finger tools for the manicure and the pedicure: a cotton pad in a clip, an emery board, an
 * orange-wood cuticle stick, the brush from a polish bottle and a gem picker pen. One set with the
 * wand and the lipstick: mint, lilac and gold, drawn upright with the working end at the origin and
 * then leaned 30 degrees, so the tip sits at the lower left and the handle clears the finger.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { linear, n, radial, url } from '../svg';
import type { Stop } from '../svg';
import type { Point, Rect, ToolArt } from '../types';

const LEAN = 30;
const MINT = '#8FDCCB';
const MINT_DARK = '#4C8C95';
const LILAC = '#C9B2F2';
const LILAC_DARK = '#7B5AA8';
const ROSE = '#FF9FB2';
const GOLD = '#EDC27A';
const GOLD_DARK = '#A8683A';
const CREAM = '#FFF9EF';
const WOOD = '#EBC08A';
const WOOD_DARK = '#B47A42';
const INK = '#2E1626';
const WHITE = '#FFFFFF';

// ---- Shared helpers ----

/** Side-lit cylinder shading across a part's width. */
const cylinder = (id: string, c: string, dark: string, half: number): string => {
  const stops: Stop[] = [
    { o: 0, c: mix(c, dark, 0.42) },
    { o: 0.16, c: mix(c, dark, 0.08) },
    { o: 0.34, c: lighten(c, 0.55) },
    { o: 0.5, c },
    { o: 0.78, c: mix(c, dark, 0.3) },
    { o: 1, c: mix(c, dark, 0.62) },
  ];
  return linear(id, stops, -half, 0, half, 0, true);
};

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
      { o: 1, c: mix(GOLD, GOLD_DARK, 0.85) },
    ],
    -half,
    0,
    half,
    0,
    true,
  );

const pearl = (id: string, c: string, edge: string): string =>
  radial(id, [{ o: 0, c: WHITE }, { o: 0.28, c: lighten(c, 0.7) }, { o: 0.62, c }, { o: 0.88, c: mix(c, edge, 0.6) }, { o: 1, c: mix(c, edge, 0.3) }], 0.5, 0.5, 0.56, 0.34, 0.3);

/** A symmetrical part: right-hand profile points [half width, y] from the tip upwards, corners rounded by `round`. */
function turned(profile: ReadonlyArray<readonly [number, number]>, round = 0): string {
  const right = profile.map(([w, y]) => ({ x: w, y }));
  const pts = [...right, ...[...right].reverse().map((p) => ({ x: -p.x, y: p.y }))];
  const count = pts.length;
  let d = '';
  pts.forEach((p, i) => {
    const toward = (q: Point): Point => {
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const k = Math.min(round, len / 2) / len;
      return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
    };
    const a = toward(pts[(i + count - 1) % count] ?? p);
    const b = toward(pts[(i + 1) % count] ?? p);
    d += `${i ? 'L' : 'M'}${n(a.x)} ${n(a.y)}Q${n(p.x)} ${n(p.y)} ${n(b.x)} ${n(b.y)}`;
  });
  return `${d}Z`;
}

/** Soft drop shadow: the centre line, stacked in translucent strokes. */
const dropShadow = (tip: Point, from: number, to: number, width: number): string =>
  `<g transform="translate(${n(tip.x + 9)} ${n(tip.y + 9)}) rotate(${LEAN})">` +
  Array.from({ length: 16 }, (_, i) => `<path d="M0 ${from}V${to}" fill="none" stroke="${INK}" stroke-opacity="0.018" stroke-width="${n(Math.max(1, width + 13 - i * 1.5))}" stroke-linecap="round"/>`).join('') +
  `</g>`;

const leaned = (tip: Point, inner: string): string => `<g transform="translate(${n(tip.x)} ${n(tip.y)}) rotate(${LEAN})">${inner}</g>`;

const heart = (y: number, s: number): string =>
  `M0 ${n(y + s)}C${n(-s * 1.5)} ${n(y)} ${n(-s * 1.05)} ${n(y - s * 1.15)} 0 ${n(y - s * 0.4)}C${n(s * 1.05)} ${n(y - s * 1.15)} ${n(s * 1.5)} ${n(y)} 0 ${n(y + s)}Z`;

const shape = (d: string, fill: string, more = ''): string => `<path d="${d}" fill="${fill}"${more}/>`;
const mark = (d: string, color: string, w: number, a = 1): string => `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${a}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Three grip grooves cut into a handle. */
const grooves = (ys: readonly number[], w: number, dark: string): string =>
  ys.map((y) => mark(`M${-w} ${y}Q0 ${y + 4} ${w} ${y}`, dark, 1.8, 0.5) + mark(`M${-w} ${y + 1.8}Q0 ${y + 5.8} ${w} ${y + 1.8}`, WHITE, 1, 0.5)).join('');

interface Plan {
  id: string;
  bounds: Rect;
  tip: Point;
  /** Centre line and width of the drop shadow. */
  shadow: readonly [from: number, to: number, width: number];
  draw: (id: (name: string) => string, tint: string) => { defs: string; art: string; under?: string };
}

const tool = ({ id: toolId, bounds, tip, shadow, draw }: Plan): ToolArt => ({
  id: toolId,
  bounds,
  tip,
  build: (uid, tint = '#E4366B') => {
    const { defs, art, under = '' } = draw((name) => `${uid}-${toolId}-${name}`, tint);
    return `<defs>${defs}</defs>${under}${dropShadow(tip, ...shadow)}${leaned(tip, art)}`;
  },
});

// ---- Cotton pad ----

const PAD_TIP: Point = { x: 46, y: 204 };

/** A quilted cotton round in a lilac clip, already smeared with someone's mustard polish. */
const cottonPad = tool({
  id: 'cotton-pad',
  bounds: { x: 0, y: 0, w: 178, h: 254 },
  tip: PAD_TIP,
  shadow: [-40, -196, 20],
  draw: (id) => {
    const r = 35;
    const rim = Array.from({ length: 48 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2;
      const q = r + (i % 2 ? 0.9 : -0.9);
      return `${n(Math.cos(a) * q)} ${n(Math.sin(a) * q)}`;
    }).join('L');
    const crimp = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return `M${n(Math.cos(a) * r * 0.8)} ${n(Math.sin(a) * r * 0.8)}L${n(Math.cos(a) * r * 0.92)} ${n(Math.sin(a) * r * 0.92)}`;
    }).join('');
    const shade = '#CDBFDD';
    const defs =
      radial(id('pad'), [{ o: 0, c: '#FFFFFF' }, { o: 0.6, c: '#FBF6FA' }, { o: 0.86, c: '#EFE5F2' }, { o: 1, c: '#D6C8E4' }], 0.5, 0.5, 0.54, 0.38, 0.34) +
      cylinder(id('jaw'), GOLD, GOLD_DARK, 13) +
      cylinder(id('body'), LILAC, LILAC_DARK, 13) +
      metal(id('gold'), 12) +
      pearl(id('ball'), MINT, MINT_DARK) +
      `<clipPath id="${id('round')}"><circle r="${r - 1}"/></clipPath>`;
    const quilt = [-24, -12, 0, 12, 24].map((q) => `M${q - 40} -40L${q + 40} 40M${q + 40} -40L${q - 40} 40`).join('');
    const art =
      shape(`M${rim}Z`, url(id('pad')), ` stroke="${shade}" stroke-width="1.2" stroke-linejoin="round"`) +
      `<g clip-path="${url(id('round'))}">` +
      mark(quilt, shade, 1.6, 0.4) +
      `<g transform="translate(0.8 1.2)">${mark(quilt, WHITE, 1.2, 0.8)}</g>` +
      // The old polish it has already picked up.
      shape('M-34 4C-28 -5 -19 -2 -15 5C-10 13 -1 11 1 19C3 28 -8 36 -20 34C-32 30 -40 14 -34 4Z', '#D8C24A', ' fill-opacity="0.72"') +
      shape('M-31 11C-26 5 -20 6 -18 12C-15 19 -8 19 -9 25C-11 31 -22 30 -27 24C-32 19 -34 15 -31 11Z', '#B79C22', ' fill-opacity="0.75"') +
      mark('M-4 8C2 9 7 14 8 21M2 1C10 3 14 9 16 16', '#D8C24A', 3, 0.5) +
      `</g>` +
      mark(crimp, shade, 1.8, 0.75) +
      mark('M-27 -13C-23 -21 -16 -26 -8 -28', WHITE, 4, 0.95) +
      // Clip: two gold jaws biting the edge, a lilac grip, a mint pearl.
      shape(turned([[9, -17], [12.5, -26], [10, -47], [6.5, -58]], 5), INK, ' fill-opacity="0.16" transform="translate(2.500 3)"') +
      shape(turned([[9, -18], [12, -27], [9.5, -48], [6.5, -60]], 5), url(id('jaw'))) +
      mark('M0 -21V-52', GOLD_DARK, 1.6, 0.6) +
      mark('M-6.500 -26L-5 -48', lighten(GOLD, 0.85), 2, 0.9) +
      shape('M7 -62C10 -84 13.500 -112 13 -138C12.500 -160 10.500 -174 9.500 -184H-9.500C-10.500 -174 -12.500 -160 -13 -138C-13.500 -112 -10 -84 -7 -62Z', url(id('body'))) +
      shape(turned([[8.5, -56], [10.5, -59], [10.5, -66], [8.5, -69]], 2), url(id('gold'))) +
      grooves([-80, -88, -96], 7.6, LILAC_DARK) +
      mark('M-6.500 -108C-7.500 -126 -7 -150 -5.500 -172', WHITE, 2.8, 0.8) +
      shape(heart(-138, 7), ROSE, ` stroke="${CREAM}" stroke-width="1.6" stroke-linejoin="round"`) +
      shape(turned([[9.5, -180], [11.5, -183], [11.5, -189], [9.5, -192]], 2), url(id('gold'))) +
      `<circle cy="-198" r="9" fill="${url(id('ball'))}"/>`;
    const under = Array.from({ length: 7 }, (_, i) => `<circle cx="${PAD_TIP.x + 6}" cy="${PAD_TIP.y + 8}" r="${n(r + 6 - i * 2.2)}" fill="${INK}" fill-opacity="0.028"/>`).join('');
    return { defs, art, under };
  },
});

// ---- Nail file ----

/** An emery board: lilac grit on the working half, a daisy print on the grip, a gold band between. */
const nailFile = tool({
  id: 'nail-file',
  bounds: { x: 0, y: 0, w: 178, h: 254 },
  tip: { x: 34, y: 226 },
  shadow: [-12, -218, 28],
  draw: (id) => {
    const board = 'M0 0C9.500 0 15 6 15 16V-212C15 -222 9.500 -228 0 -228C-9.500 -228 -15 -222 -15 -212V-14C-15 -5 -9 0 0 0Z'.replace('0 0C9.500 0 15 6 15 16V', '0 0C9 0 15 -5 15 -14V');
    const grit = 'M0 -3C7 -3 12 -7 12 -15V-108H-12V-15C-12 -7 -7 -3 0 -3Z';
    // Scattered by the golden ratio, so the grit never lines up.
    const specks = Array.from({ length: 70 }, (_, i) => `M${n(-10.5 + ((i * 0.618) % 1) * 21)} ${n(-9 - ((i * 0.7549 + (i % 5) * 0.013) % 1) * 96)}h.01`).join('');
    const daisy = (x: number, y: number, r: number, turn: number): string =>
      `<g transform="translate(${x} ${y}) rotate(${turn})">${Array.from({ length: 6 }, (_, i) => `<ellipse cy="${n(-r * 0.6)}" rx="${n(r * 0.28)}" ry="${n(r * 0.42)}" transform="rotate(${i * 60})" fill="${WHITE}"/>`).join('')}<circle r="${n(r * 0.3)}" fill="${GOLD}"/></g>`;
    const defs =
      linear(id('edge'), [{ o: 0, c: '#F7EFE4' }, { o: 1, c: '#B9A2C8' }], -15, 0, 15, 0, true) +
      linear(id('grit'), [{ o: 0, c: mix(LILAC, LILAC_DARK, 0.12) }, { o: 0.32, c: lighten(LILAC, 0.45) }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.42) }], -12, 0, 12, 0, true) +
      linear(id('grip'), [{ o: 0, c: mix(MINT, MINT_DARK, 0.14) }, { o: 0.32, c: lighten(MINT, 0.42) }, { o: 1, c: mix(MINT, MINT_DARK, 0.42) }], -12, 0, 12, 0, true) +
      metal(id('gold'), 15) +
      `<clipPath id="${id('print')}"><path d="M-12 -122H12V-211C12 -219 7.500 -225 0 -225C-7.500 -225 -12 -219 -12 -211Z"/></clipPath>`;
    const art =
      shape(board, mix(LILAC_DARK, INK, 0.25), ' fill-opacity="0.5" transform="translate(1.800 1.600)"') +
      shape(board, url(id('edge'))) +
      shape(grit, url(id('grit'))) +
      mark(specks, WHITE, 2, 0.75) +
      `<g transform="translate(0 -117) scale(1 -1)">${mark(specks, LILAC_DARK, 1.6, 0.3)}</g>` +
      `<g clip-path="${url(id('print'))}"><rect x="-13" y="-226" width="26" height="106" fill="${url(id('grip'))}"/>` +
      daisy(-4, -138, 9, 10) +
      daisy(7, -158, 7.5, 40) +
      daisy(-6, -177, 8, 0) +
      daisy(6, -198, 9, 25) +
      daisy(-9, -214, 6.5, 12) +
      `</g>` +
      shape(turned([[15, -107], [15, -122]], 1.5), url(id('gold'))) +
      mark('M-15 -111.500H15M-15 -117.500H15', GOLD_DARK, 1.1, 0.4) +
      mark('M-9 -20V-98', WHITE, 2.4, 0.5) +
      mark('M-9.500 -130V-208', WHITE, 2.4, 0.7) +
      // A little nail dust at the working end.
      `<g fill="${CREAM}" stroke="${LILAC_DARK}" stroke-opacity="0.25" stroke-width="0.6"><circle cx="-19" cy="-9" r="2.400"/><circle cx="-21" cy="-22" r="1.600"/><circle cx="19" cy="-8" r="2"/><circle cx="9" cy="5" r="1.700"/><circle cx="-8" cy="6" r="2.200"/></g>`;
    return { defs, art };
  },
});

// ---- Cuticle stick ----

/** Orange wood with a slanted hoof for a tip and a grooved mint grip. */
const cuticleStick = tool({
  id: 'cuticle-stick',
  bounds: { x: 0, y: 0, w: 170, h: 254 },
  tip: { x: 30, y: 226 },
  shadow: [-10, -216, 14],
  draw: (id) => {
    const defs =
      cylinder(id('wood'), WOOD, WOOD_DARK, 8) +
      linear(id('hoof'), [{ o: 0, c: lighten(WOOD, 0.65) }, { o: 1, c: lighten(WOOD, 0.2) }], -5, -30, 6, 0, true) +
      cylinder(id('grip'), MINT, MINT_DARK, 11.5) +
      metal(id('gold'), 11) +
      pearl(id('ball'), LILAC, LILAC_DARK);
    const art =
      shape('M-3.400 0C-6 -1 -7 -5 -7 -11L-7.500 -64H7.500L7 -30C6.500 -19 3 -5 0 -1C-1 0.400 -2.200 0.500 -3.400 0Z', url(id('wood'))) +
      shape('M-3.600 -1.600C-5 -3 -5.400 -7 -5 -13C-4 -23 -1 -29 2.500 -31C5 -30 5 -23 3.400 -17C1.600 -9 -0.600 -3 -2 -1.700Z', url(id('hoof')), ` stroke="${WOOD_DARK}" stroke-opacity="0.35" stroke-width="1"`) +
      mark('M-1 -38C-1.500 -46 0.500 -52 0 -60M3.600 -36C3.200 -46 4.400 -54 4 -62M-4.500 -30C-4.800 -42 -4 -52 -4.400 -62', WOOD_DARK, 1.1, 0.4) +
      shape(turned([[7.5, -56], [10.5, -60], [10.5, -68], [8.5, -71]], 2.2), url(id('gold'))) +
      shape('M8.500 -69C10.500 -88 12 -108 11.500 -130C11 -152 8.500 -172 7 -190H-7C-8.500 -172 -11 -152 -11.500 -130C-12 -108 -10.500 -88 -8.500 -69Z', url(id('grip'))) +
      grooves([-80, -88, -96, -104], 8, MINT_DARK) +
      mark('M-6 -116C-6.600 -134 -5.600 -156 -4.200 -180', WHITE, 2.6, 0.8) +
      shape(heart(-138, 6.4), ROSE, ` stroke="${CREAM}" stroke-width="1.5" stroke-linejoin="round"`) +
      shape(turned([[7, -186], [9, -189], [9, -196], [7, -199]], 2), url(id('gold'))) +
      `<circle cy="-206" r="9" fill="${url(id('ball'))}"/>`;
    return { defs, art };
  },
});

// ---- Polish brush ----

/** The cap of a polish bottle with its brush, a fat bead of the picked shade on the bristles. A clear coat is a glassy bead: the bristles show through. */
const polishBrush = tool({
  id: 'polish-brush',
  bounds: { x: 0, y: 0, w: 182, h: 254 },
  tip: { x: 34, y: 222 },
  shadow: [-12, -204, 30],
  draw: (id, tint) => {
    // Pale shades still need an edge to be seen, so they borrow a cool shadow.
    const pale = Math.max(0, (luminance(tint) - 0.55) / 0.45);
    const deep = mix(darken(tint, 0.38), '#8FA0BE', pale * 0.85);
    const clear = luminance(tint) > 0.85;
    const cap = '#F8F2FB';
    const defs =
      linear(id('bristle'), [{ o: 0, c: mix(tint, deep, 0.75) }, { o: 0.2, c: mix(tint, deep, 0.12) }, { o: 0.38, c: lighten(tint, 0.42) }, { o: 0.6, c: tint }, { o: 1, c: deep }], -11, 0, 11, 0, true) +
      linear(id('hair'), [{ o: 0, c: '#8B6F92' }, { o: 0.4, c: '#D9C6DC' }, { o: 1, c: '#7A5C84' }], -6, 0, 6, 0, true) +
      cylinder(id('stem'), '#EFE7F4', '#8B78A8', 4) +
      metal(id('gold'), 20) +
      cylinder(id('cap'), cap, '#A58CC6', 20);
    const bristles = 'M-6 -50C-7.500 -38 -11.500 -26 -11.500 -15C-11.500 -5 -7 0 0 0C7 0 11.500 -5 11.500 -15C11.500 -26 7.500 -38 6 -50Z';
    const art =
      shape(turned([[4, -50], [4, -92]], 0), url(id('stem'))) +
      shape('M-5.500 -44L-5 -62H5L5.500 -44Z', url(id('hair'))) +
      shape(bristles, clear ? url(id('hair')) : deep, ` stroke="${deep}" stroke-width="2.400" stroke-linejoin="round"`) +
      shape(bristles, url(id('bristle')), clear ? ' fill-opacity="0.62"' : '') +
      mark('M-1 -46C-1.500 -34 -2 -20 -1.500 -8M3.500 -44C5 -32 6 -20 5.500 -9M-4.500 -42C-6 -32 -7 -22 -7 -13', deep, 1.1, 0.42) +
      mark('M-6 -30C-7.600 -22 -8 -16 -7 -10', WHITE, 2.8, 0.9) +
      `<circle cx="-4.500" cy="-5.500" r="1.500" fill="${WHITE}" fill-opacity="0.9"/>` +
      shape(turned([[16, -88], [20, -91], [20, -106], [17, -109]], 3), url(id('gold'))) +
      mark('M-20 -97.500H20M-20 -102H20', GOLD_DARK, 1.2, 0.4) +
      shape('M19 -107L14.500 -200C14 -209 10 -213 0 -213C-10 -213 -14 -209 -14.500 -200L-19 -107Z', url(id('cap'))) +
      mark('M-11.500 -116L-8.400 -196', WHITE, 4, 0.95) +
      shape(heart(-146, 8.6), url(id('gold')), ` stroke="${CREAM}" stroke-width="1.6" stroke-linejoin="round"`) +
      shape('M15.300 -183L14.900 -191.500H-14.900L-15.300 -183Z', url(id('gold')));
    return { defs, art };
  },
});

// ---- Gem pen ----

/** A picker pen: a waxy tip that carries one stone in the accent shade. */
const gemPen = tool({
  id: 'gem-pen',
  bounds: { x: 0, y: 0, w: 174, h: 254 },
  tip: { x: 34, y: 222 },
  shadow: [-22, -212, 18],
  draw: (id, tint) => {
    const stone = mix(tint, '#FF8FB4', Math.max(0, (luminance(tint) - 0.6) / 0.4) * 0.45);
    const edge = mix(darken(stone, 0.3), '#B0528C', 0.35);
    const r = 12.5;
    const at = (deg: number, q: number): string => `${n(Math.cos((deg * Math.PI) / 180) * r * q)} ${n(Math.sin((deg * Math.PI) / 180) * r * q)}`;
    const ring = (q: number, off: number): string[] => Array.from({ length: 8 }, (_, i) => at(i * 45 + off, q));
    const table = ring(0.52, 22.5);
    const girdle = ring(1, 0);
    const facets = table.map((p, i) => `M${p}L${girdle[i]}M${p}L${girdle[(i + 1) % 8]}`).join('');
    const spark = 'M0 -11Q1.200 -1.200 11 0Q1.200 1.200 0 11Q-1.200 1.200 -11 0Q-1.200 -1.200 0 -11Z';
    const defs =
      radial(id('stone'), [{ o: 0, c: WHITE }, { o: 0.4, c: lighten(stone, 0.5) }, { o: 0.8, c: stone }, { o: 1, c: edge }], 0.5, 0.5, 0.56, 0.34, 0.3) +
      cylinder(id('wax'), '#FFFDF8', '#C7B3DA', 6) +
      metal(id('gold'), 11) +
      cylinder(id('body'), LILAC, LILAC_DARK, 12) +
      cylinder(id('band'), MINT, MINT_DARK, 12) +
      pearl(id('ball'), mix(stone, ROSE, 0.3), edge);
    const art =
      shape(turned([[4, -6], [6, -26]], 1), url(id('wax'))) +
      shape(turned([[5.5, -22], [7, -25], [10.5, -58], [8.5, -62]], 2), url(id('gold'))) +
      mark('M-8.600 -46H8.600M-9.200 -51.500H9.200', GOLD_DARK, 1.2, 0.45) +
      shape('M10 -60C11.500 -84 12 -118 12 -150C12 -176 11 -190 9 -200H-9C-11 -190 -12 -176 -12 -150C-12 -118 -11.500 -84 -10 -60Z', url(id('body'))) +
      shape('M11.500 -96C11.800 -110 12 -122 12 -134H-12C-12 -122 -11.800 -110 -11.500 -96Z', url(id('band'))) +
      mark('M-11.500 -96H11.500M-12 -134H12', lighten(GOLD, 0.2), 2.6) +
      grooves([-70, -78, -86], 8.4, LILAC_DARK) +
      shape(heart(-115, 7), ROSE, ` stroke="${CREAM}" stroke-width="1.5" stroke-linejoin="round"`) +
      mark('M-6.500 -142C-6.800 -160 -6.400 -178 -5.400 -192', WHITE, 2.8, 0.85) +
      shape(turned([[9, -196], [11, -199], [11, -206], [8.5, -209]], 2), url(id('gold'))) +
      `<circle cy="-215" r="8" fill="${url(id('ball'))}"/>` +
      // The stone, held level by the wax.
      `<circle cx="1.500" cy="2.500" r="${r + 0.6}" fill="${INK}" fill-opacity="0.2"/>` +
      shape(`M${girdle.join('L')}Z`, url(id('stone')), ` stroke="${edge}" stroke-width="1.300" stroke-linejoin="round"`) +
      shape(`M${table.join('L')}Z`, WHITE, ' fill-opacity="0.62"') +
      mark(facets, WHITE, 1, 0.8) +
      `<g transform="translate(-9 -9) rotate(-30)">${shape(spark, WHITE)}</g>`;
    return { defs, art };
  },
});

export const nailsTools: ToolArt[] = [cottonPad, nailFile, cuticleStick, polishBrush, gemPen];
