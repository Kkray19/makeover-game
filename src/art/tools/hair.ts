/**
 * Finger tools for wash day and the salon: shampoo, conditioner, a hand shower, a hair dryer,
 * scissors and a tint brush. One set with `classic.ts`: mint, lilac and cream with gold trim and a
 * little heart. Each is drawn upright with its working point at the origin, then leaned so the
 * point sits at the lower left of `bounds` and the rest clears the finger.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { linear, n, radial, url } from '../svg';
import type { Stop } from '../svg';
import type { Point, Rect, ToolArt } from '../types';

const MINT = '#8FDCCB';
const LILAC = '#C9B2F2';
const ROSE = '#FF9FB2';
const GOLD = '#EDC27A';
const GOLD_DARK = '#A8683A';
const CREAM = '#FFF9EF';
const INK = '#2E1626';
const MINT_DARK = mix(darken(MINT, 0.35), '#3E6FA0', 0.25);
const LILAC_DARK = mix(darken(LILAC, 0.4), '#7A3E86', 0.35);
const CREAM_DARK = '#D9A98F';
const WATER = { light: '#EEFCFF', body: '#A6DFF6', deep: '#4FB0DA' };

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
      { o: 0.9, c: mix(GOLD, GOLD_DARK, 0.3) },
      { o: 1, c: mix(GOLD, GOLD_DARK, 0.85) },
    ],
    -half,
    0,
    half,
    0,
    true,
  );

/** A symmetrical part from its right-hand profile [half width, y], corners rounded by `round`. */
function turned(profile: ReadonlyArray<readonly [number, number]>, round = 0): string {
  const right = profile.map(([w, y]) => ({ x: w, y }));
  const pts = [...right, ...[...right].reverse().map((p) => ({ x: -p.x, y: p.y }))];
  const count = pts.length;
  return `${pts
    .map((p, i) => {
      const toward = (q: Point): Point => {
        const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        const k = Math.min(round, len / 2) / len;
        return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
      };
      const [a, b] = [toward(pts[(i + count - 1) % count] ?? p), toward(pts[(i + 1) % count] ?? p)];
      return `${i ? 'L' : 'M'}${n(a.x)} ${n(a.y)}Q${n(p.x)} ${n(p.y)} ${n(b.x)} ${n(b.y)}`;
    })
    .join('')}Z`;
}

const fill = (d: string, paint: string, opacity = 1): string => `<path d="${d}" fill="${paint}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ''}/>`;
const line = (d: string, color: string, w: number, opacity = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"${opacity < 1 ? ` stroke-opacity="${opacity}"` : ''} stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x: number, y: number, r: number, paint: string, opacity = 1): string => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${paint}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ''}/>`;

/** A plump heart centred on (x, y). */
const heart = (x: number, y: number, s: number): string =>
  `M${n(x)} ${n(y + s)}C${n(x - s * 1.5)} ${n(y)} ${n(x - s * 1.05)} ${n(y - s * 1.15)} ${n(x)} ${n(y - s * 0.4)}C${n(x + s * 1.05)} ${n(y - s * 1.15)} ${n(x + s * 1.5)} ${n(y)} ${n(x)} ${n(y + s)}Z`;
const badge = (x: number, y: number, s: number, paint: string): string => `<path d="${heart(x, y, s)}" fill="${paint}" stroke="${CREAM}" stroke-opacity=".95" stroke-width="1.6" stroke-linejoin="round"/>`;

/** A water or cream drop, point up. */
const bead = (x: number, y: number, r: number, paint: string, glint = '#FFFFFF'): string =>
  `<path d="M${n(x)} ${n(y - r * 2)}C${n(x + r * 0.3)} ${n(y - r * 1.1)} ${n(x + r)} ${n(y - r * 0.6)} ${n(x + r)} ${n(y)}C${n(x + r)} ${n(y + r * 1.3)} ${n(x - r)} ${n(y + r * 1.3)} ${n(x - r)} ${n(y)}C${n(x - r)} ${n(y - r * 0.6)} ${n(x - r * 0.3)} ${n(y - r * 1.1)} ${n(x)} ${n(y - r * 2)}Z" fill="${paint}"/>` +
  `<ellipse cx="${n(x - r * 0.36)}" cy="${n(y - r * 0.05)}" rx="${n(r * 0.2)}" ry="${n(r * 0.38)}" fill="${glint}"/>`;

interface Drawing {
  defs: string;
  /** Solid outlines that cast the shadow. */
  solid: string;
  art: string;
  /** Drawn first, with no shadow of its own: air and water. */
  before?: string;
}

const solid = (...shapes: string[]): string => shapes.map((d) => `<path d="${d}"/>`).join('');

/** Leans an upright drawing so its working point (`from`, normally the origin) sits on the tip, over a soft drop shadow. */
function tool(id: string, bounds: Rect, tip: Point, lean: number, draw: (id: (name: string) => string, tint?: string) => Drawing, from: Point = { x: 0, y: 0 }): ToolArt {
  return {
    id,
    bounds,
    tip,
    build: (uid, tint) => {
      const { defs, solid: outline, art, before = '' } = draw((name) => `${uid}-${id}-${name}`, tint);
      const at = (d: number, inner: string): string => `<g transform="translate(${n(tip.x + d)} ${n(tip.y + d)}) rotate(${lean}) translate(${n(-from.x)} ${n(-from.y)})">${inner}</g>`;
      const ref = `${uid}-${id}-outline`;
      const shadow = Array.from({ length: 11 }, (_, i) => `<use href="#${ref}" stroke-width="${n(15 - i * 1.45)}" opacity=".024"/>`).join('');
      return `<defs>${defs}<g id="${ref}">${outline}</g></defs>${before ? at(0, before) : ''}<g fill="${INK}" stroke="${INK}" stroke-linejoin="round">${at(8, shadow)}</g>${at(0, art)}`;
    },
  };
}

const UPRIGHT = 30;

// ---- Shampoo: a squeezy bottle, tipped, with foam at the nozzle ----

const FROTH: ReadonlyArray<readonly [number, number, number]> = [[-15, -8, 11], [14, -9, 12], [-22, 3, 7.5], [22, 3, 7], [0, -13, 12], [-9, 5, 11.5], [10, 6, 11], [1, 11, 8.5], [-18, 12, 4.5], [18, 14, 4], [27, -7, 4]];

const shampoo = tool('shampoo', { x: 0, y: 0, w: 192, h: 244 }, { x: 42, y: 204 }, UPRIGHT, (id) => {
  const body = 'M-15 -62C-31 -66 -37 -76 -37 -92C-37 -108 -30 -118 -30 -132C-30 -146 -36 -152 -36 -172C-36 -196 -30 -206 -14 -206H14C30 -206 36 -196 36 -172C36 -152 30 -146 30 -132C30 -118 37 -108 37 -92C37 -76 31 -66 15 -62Z';
  return {
    defs:
      cylinder(id('body'), MINT, MINT_DARK, 37) +
      cylinder(id('cap'), LILAC, LILAC_DARK, 19) +
      cylinder(id('label'), CREAM, CREAM_DARK, 31) +
      metal(id('gold'), 20) +
      radial(id('foam'), [{ o: 0, c: '#FFFFFF' }, { o: 0.45, c: '#FFFFFF' }, { o: 0.72, c: '#EAEEFD' }, { o: 1, c: '#AEB6E6' }], 0.36, 0.3, 0.78) +
      linear(id('low'), [{ o: 0, c: MINT_DARK, a: 0.45 }, { o: 1, c: MINT_DARK, a: 0 }], 0, -62, 0, -92, true),
    solid: solid(body, turned([[19, -68], [18, -36], [10, -30], [7, -14]], 3)),
    art:
      fill(body, url(id('body'))) +
      fill(body, url(id('low'))) +
      // Bubbles in the soap, a cream label, the long shine of soft plastic.
      [[20, -188, 3.4], [12, -194, 2], [25, -178, 1.8], [-6, -196, 2.4], [23, -76, 2.4]].map(([x = 0, y = 0, r = 0]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity=".3" stroke="#fff" stroke-opacity=".75" stroke-width=".9"/>`).join('') +
      fill('M-31.6 -114C-30.4 -122 -30 -127 -30 -132C-30 -144 -34.4 -151 -35.7 -164C-14 -159 14 -159 35.7 -164C34.4 -151 30 -144 30 -132C30 -127 30.4 -122 31.6 -114C12 -109 -12 -109 -31.6 -114Z', url(id('label'))) +
      line('M-30.6 -118.6C-12 -113.6 12 -113.6 30.6 -118.6M-34.6 -159C-14 -154.4 14 -154.4 34.6 -159', GOLD, 1.5, 0.9) +
      badge(0, -137, 10, ROSE) +
      line('M-27 -92C-27 -106 -21.6 -118 -21.6 -132M-25.6 -170C-25.6 -186 -24 -194 -17 -197', '#FFFFFF', 4.2, 0.72) +
      dot(-24.6, -82, 2.1, '#FFFFFF', 0.8) +
      // Collar, flip cap and nozzle.
      fill(turned([[20, -57], [20, -67]], 2.4), url(id('gold'))) +
      line('M-19.5 -62H19.5', GOLD_DARK, 1.2, 0.4) +
      fill(turned([[7.5, -10], [10.5, -31], [18.5, -35], [18.5, -58]], 3), url(id('cap'))) +
      line('M-18 -44H18', LILAC_DARK, 1.2, 0.35) +
      line('M-10.6 -40V-53', '#FFFFFF', 2.6, 0.7) +
      FROTH.map(([x, y, r]) => dot(x, y, r, url(id('foam')))).join('') +
      [[-13, -4, 2.6], [8, -5, 3.4], [16, 5, 2], [-4, 8, 2.4], [-1, -16, 1.8]].map(([x = 0, y = 0, r = 0]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity=".6" stroke="#9A93D6" stroke-opacity=".6" stroke-width=".8"/>`).join(''),
  };
});

// ---- Conditioner: a soft tube with a curl of pearly cream ----

const conditioner = tool('conditioner', { x: 0, y: 0, w: 186, h: 244 }, { x: 36, y: 206 }, UPRIGHT, (id) => {
  const body = 'M-19 -62C-25 -92 -33 -140 -35 -192H35C33 -140 25 -92 19 -62Z';
  const crimp = 'M-36 -190H36V-207C36 -209 35 -210 33 -210H-33C-35 -210 -36 -209 -36 -207Z';
  // Squeezed out in three soft folds, each smaller than the last.
  const curl = 'M-19 -9C-24 -22 -10 -29 0 -29C11 -29 24 -22 19 -9C28 -4 25 9 13 10C12 19 0 23 -7 17C-11 14 -9 10 -10 9C-24 11 -29 -4 -19 -9Z';
  return {
    defs:
      cylinder(id('body'), LILAC, LILAC_DARK, 34) +
      cylinder(id('cap'), CREAM, CREAM_DARK, 21) +
      metal(id('gold'), 21) +
      linear(id('crimp'), [{ o: 0, c: lighten(LILAC, 0.35) }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.3) }]) +
      linear(id('fold'), [{ o: 0, c: LILAC_DARK, a: 0.42 }, { o: 1, c: LILAC_DARK, a: 0 }]) +
      radial(id('cream'), [{ o: 0, c: '#FFFFFF' }, { o: 0.36, c: '#FFF1EE' }, { o: 0.66, c: '#FFD5DC' }, { o: 1, c: '#E58FA9' }], 0.36, 0.26, 0.8),
    solid: solid(body, crimp, turned([[20, -66], [20, -32], [10, -20]], 5)),
    art:
      fill(body, url(id('body'))) +
      // The flat, crimped end, and the dents it presses into the tube.
      fill('M-34.6 -190H34.6C34.4 -182 33.8 -172 33 -164C20 -176 -20 -176 -33 -164C-33.8 -172 -34.4 -182 -34.6 -190Z', url(id('fold')), 0.7) +
      fill(crimp, url(id('crimp'))) +
      line(Array.from({ length: 12 }, (_, i) => `M${n(-30.2 + i * 5.5)} -206V-194`).join(''), LILAC_DARK, 1.4, 0.32) +
      line('M-35 -190.5H35', LILAC_DARK, 1.4, 0.45) +
      line('M-34 -188.6H34', '#FFFFFF', 1.2, 0.5) +
      // A gold wave and a heart instead of a label.
      line('M-27.6 -122C-14 -130 -6 -112 6 -118C14 -122 20 -128 28.4 -124', GOLD, 2.6) +
      line('M-26.4 -114C-14 -121 -5 -104 6 -110C14 -114 19 -119 27.4 -116', CREAM, 1.5, 0.85) +
      badge(0, -146, 9.5, ROSE) +
      line('M-17 -78C-20 -104 -24.6 -140 -25.6 -170', '#FFFFFF', 3.8, 0.7) +
      dot(-16, -70, 1.9, '#FFFFFF', 0.8) +
      // Collar, cap, and the cream.
      fill(turned([[8, -14], [9.5, -36]], 2), url(id('cap'))) +
      fill(turned([[19, -30], [21, -36], [21, -60]], 3.4), url(id('cap'))) +
      line(Array.from({ length: 6 }, (_, i) => `M${n(-15 + i * 6)} -35V-55`).join(''), CREAM_DARK, 1.2, 0.35) +
      fill(turned([[20.6, -56], [20.6, -65]], 2.2), url(id('gold'))) +
      fill(curl, url(id('cream'))) +
      line('M-17 -8C-8 -1.4 9 -2 17 -7.6M-9 9.4C-2 13.4 7 12.8 11.4 10.6', '#D97F9C', 4, 0.22) +
      line('M-17.6 -8.4C-8 -1.4 9 -2 18 -8.4M-9.4 9.2C-2 13.4 7 12.8 12.4 10.2', '#D97F9C', 1.7, 0.6) +
      line('M-12 -18C-8 -22.6 -2 -24 4 -23.4M-20 0C-19 3 -17 4 -14 4.6M-4 16C-2 17.6 0 18 2 17.6', '#FFFFFF', 3, 0.95),
  };
});

// ---- Hand shower ----

const shower = tool('shower', { x: 0, y: 0, w: 222, h: 250 }, { x: 77, y: 177 }, UPRIGHT, (id) => {
  // The head is tipped a little further than the handle; `N` streams leave its face.
  const tilt = 14;
  const neck = -74;
  const bell = `M-12 -82C-14 -66 -46 -66 -49 -42C-49 -34 -46 -30 -42 -29H42C46 -30 49 -34 49 -42C46 -66 14 -66 12 -82Z`;
  const handle = 'M-11.5 -74C-10 -96 -12.4 -126 -12.8 -156C-13 -172 -12 -184 -10 -192H10C12 -184 13 -172 12.8 -156C12.4 -126 10 -96 11.5 -74Z';
  const jets = [-34, -20.5, -7, 7, 20.5, 34];
  const stream = (x: number, i: number): string => {
    const [spread, end] = [x * 1.34, i % 2 ? 37 : 27];
    const half = 3.1;
    return `M${n(x - 1.6)} -26C${n(x * 1.1 - half)} -6 ${n(spread - half)} 8 ${n(spread - half * 0.7)} ${end}C${n(spread - half * 0.4)} ${end + 6} ${n(spread + half * 1.2)} ${end + 6} ${n(spread + half * 1.3)} ${end}C${n(spread + half)} 8 ${n(x * 1.1 + half)} -6 ${n(x + 1.6)} -26Z`;
  };
  const head = (inner: string): string => `<g transform="rotate(${tilt} 0 ${neck})">${inner}</g>`;
  return {
    defs:
      cylinder(id('bell'), MINT, MINT_DARK, 49) +
      cylinder(id('handle'), CREAM, CREAM_DARK, 13) +
      metal(id('rim'), 49) +
      metal(id('gold'), 14) +
      linear(id('water'), [{ o: 0, c: WATER.body, a: 0.95 }, { o: 0.6, c: WATER.light, a: 0.95 }, { o: 1, c: WATER.deep, a: 0.95 }], 0, -26, 0, 40, true) +
      linear(id('mist'), [{ o: 0, c: WATER.body, a: 0.4 }, { o: 1, c: WATER.light, a: 0.06 }], 0, -28, 0, 40, true) +
      radial(id('drop'), [{ o: 0, c: WATER.light }, { o: 0.55, c: WATER.body }, { o: 1, c: WATER.deep }], 0.4, 0.4, 0.62) +
      linear(id('face'), [{ o: 0, c: mix(CREAM, LILAC, 0.75) }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.35) }]),
    solid: solid(handle) + head(solid(bell)),
    before: head(
      fill('M-42 -28H42L56 34C30 46 -30 46 -56 34Z', url(id('mist'))) +
        jets.map((x, i) => fill(stream(x, i), url(id('water')))).join('') +
        line(jets.map((x, i) => `M${n(x * 1.06 - 0.6)} -18Q${n(x * 1.2 - 0.8)} 0 ${n(x * 1.3 - 0.8)} ${i % 2 ? 24 : 14}`).join(''), '#FFFFFF', 1.5, 0.95) +
        [[-52, 44, 4.2], [-19, 47, 3.4], [16, 45, 4.4], [51, 42, 3.6]].map(([x = 0, y = 0, r = 0]) => bead(x, y, r, url(id('drop')))).join(''),
    ),
    art:
      // Hose, gold ferrules, cream handle with a grip.
      line('M0 -192V-205', mix(LILAC, LILAC_DARK, 0.5), 11) +
      line('M-1.4 -192V-205', lighten(LILAC, 0.4), 4) +
      line('M-4.6 -203H4.6', LILAC_DARK, 1.2, 0.5) +
      fill(handle, url(id('handle'))) +
      line('M-6.6 -100C-6.6 -126 -7.8 -150 -7 -178', '#FFFFFF', 3, 0.85) +
      badge(0.6, -136, 6.8, ROSE) +
      fill(turned([[11.6, -188], [13, -191], [13, -198], [10, -201]], 1.6), url(id('gold'))) +
      head(
        `<ellipse cx="0" cy="-29.5" rx="43" ry="6.4" fill="${url(id('face'))}"/>` +
          [-33, -22, -11, 0, 11, 22, 33].map((x) => dot(x, -26.6 + Math.abs(x) * 0.04, 1.7, LILAC_DARK, 0.7)).join('') +
          fill(bell, url(id('bell'))) +
          fill('M-49.6 -42C-49.6 -34 -46 -29.4 -42 -29C-20 -24.6 20 -24.6 42 -29C46 -29.4 49.6 -34 49.6 -42C24 -35.6 -24 -35.6 -49.6 -42Z', url(id('rim'))) +
          line('M-46 -36C-22 -30.6 22 -30.6 46 -36', GOLD_DARK, 1.2, 0.35) +
          line('M-37 -47C-33 -56 -24 -60 -17 -64', '#FFFFFF', 4.2, 0.8) +
          dot(-40.4, -43.6, 1.9, '#FFFFFF', 0.8),
      ) +
      fill(turned([[12.6, -72], [14.4, -76], [14.4, -85], [11.4, -89]], 2), url(id('gold'))),
  };
}, { x: -18, y: -2 });

// ---- Hair dryer ----

const dryer = tool('dryer', { x: 0, y: 0, w: 238, h: 196 }, { x: 44, y: 144 }, 46, (id) => {
  // Barrel up the page from the nozzle, handle out to the right.
  const nozzle = 'M-25 -24C-25 -40 -31 -46 -31 -60H31C31 -46 25 -40 25 -24C10 -20 -10 -20 -25 -24Z';
  const barrel = 'M-32 -62C-38 -84 -42 -104 -42 -124C-42 -158 -26 -176 0 -176C26 -176 42 -158 42 -124C42 -104 38 -84 32 -62Z';
  const grip = 'M30 -146C56 -146 84 -142 108 -134C118 -130 121 -122 119 -113C117 -103 109 -99 99 -101C78 -106 56 -106 34 -100Z';
  const gust = (x: number, y0: number, y1: number, sway: number): string => `M${x} ${y0}C${x - sway} ${n(y0 + (y1 - y0) * 0.3)} ${x + sway} ${n(y0 + (y1 - y0) * 0.62)} ${x} ${y1}`;
  return {
    defs:
      cylinder(id('barrel'), MINT, MINT_DARK, 42) +
      cylinder(id('nozzle'), LILAC, LILAC_DARK, 31) +
      metal(id('gold'), 34) +
      linear(id('grip'), [{ o: 0, c: mix(CREAM, CREAM_DARK, 0.42) }, { o: 0.24, c: CREAM }, { o: 0.46, c: '#FFFFFF' }, { o: 0.76, c: mix(CREAM, CREAM_DARK, 0.3) }, { o: 1, c: mix(CREAM, CREAM_DARK, 0.75) }], 90, -146, 82, -98, true) +
      linear(id('joint'), [{ o: 0, c: INK, a: 0.26 }, { o: 1, c: INK, a: 0 }], 36, 0, 58, 0, true) +
      linear(id('end'), [{ o: 0, c: GOLD_DARK }, { o: 0.4, c: lighten(GOLD, 0.6) }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.6) }]) +
      radial(id('mouth'), [{ o: 0, c: '#FFD9A8' }, { o: 0.5, c: '#C77A9A' }, { o: 1, c: darken(LILAC_DARK, 0.3) }]) +
      linear(id('air'), [{ o: 0, c: '#FFFFFF', a: 0.75 }, { o: 1, c: '#DDF4FF', a: 0 }], 0, -22, 0, 34, true),
    solid: solid(barrel, nozzle, grip),
    before:
      fill('M-22 -22H22L34 20C20 34 -20 34 -34 20Z', url(id('air'))) +
      line(gust(-20, -14, 26, 7) + gust(0, -14, 36, -7) + gust(20, -14, 27, 7), '#8CCBE6', 4.6, 0.55) +
      line(gust(-20, -14, 26, 7) + gust(0, -14, 36, -7) + gust(20, -14, 27, 7), '#FFFFFF', 2.8, 0.95),
    art:
      // Handle first, then the barrel over its root.
      fill(grip, url(id('grip'))) +
      fill('M30 -146C42 -146 52 -145 62 -144V-105C52 -105 42 -103 34 -100Z', url(id('joint'))) +
      line('M104.6 -132.6C99.4 -123 97.4 -112 98.4 -104', url(id('end')), 5) +
      badge(76, -124.6, 7.6, ROSE) +
      line('M57 -137.6C72 -137 86 -134.6 97 -131.6', '#FFFFFF', 3, 0.95) +
      line('M119 -115C128 -114 132 -110 138 -104', mix(LILAC, LILAC_DARK, 0.45), 6.4) +
      line('M119 -115.6C128 -114.6 132 -110.6 137 -105', lighten(LILAC, 0.35), 2.4, 0.9) +
      // Nozzle with a warm glow in its mouth.
      fill(nozzle, url(id('nozzle'))) +
      `<ellipse cx="0" cy="-24" rx="25" ry="4.4" fill="${url(id('mouth'))}"/>` +
      line('M-25 -24.4C-10 -20.4 10 -20.4 25 -24.4', lighten(LILAC, 0.45), 1.8) +
      line('M-18.6 -34C-19.6 -42 -22.4 -47 -22.8 -54', '#FFFFFF', 3, 0.75) +
      fill(barrel, url(id('barrel'))) +
      fill(turned([[33, -56], [34.6, -61], [34.6, -67], [33, -71]], 2), url(id('gold'))) +
      line('M-34 -64H34', GOLD_DARK, 1.2, 0.35) +
      // Air vents at the back, a sweep of shine down the lit side.
      line('M-31 -151C-14 -158 14 -158 31 -151M-36.6 -142C-16 -149 16 -149 36.6 -142M-24 -160C-12 -165 12 -165 24 -160', MINT_DARK, 2.6, 0.5) +
      line('M-31 -149.4C-14 -156.4 14 -156.4 31 -149.4M-36.6 -140.4C-16 -147.4 16 -147.4 36.6 -140.4', '#FFFFFF', 1.1, 0.6) +
      line('M-26.6 -80C-29.6 -96 -31 -110 -30.6 -126', '#FFFFFF', 5, 0.78) +
      dot(-26, -73.6, 2.4, '#FFFFFF', 0.8),
  };
});

// ---- Scissors ----

const scissors = tool('scissors', { x: 0, y: 0, w: 196, h: 246 }, { x: 34, y: 212 }, UPRIGHT, (id) => {
  const pivot = -100;
  const open = 6.5;
  // One half, drawn closed and upright: blade down to the tip, shank and finger loop above.
  const blade = `M-1.4 2C-7.4 -20 -12 -58 -11 -92C-10.6 -102 -5 -110 1 -112C7 -108 8 -100 7 -92C5.6 -58 3.4 -26 -1.4 2Z`;
  const loop = (r: number): string => `M${n(27 + r)} -178C${n(27 + r)} ${n(-178 - r * 1.62)} ${n(27 - r)} ${n(-178 - r * 1.62)} ${n(27 - r)} -178C${n(27 - r)} ${n(-178 + r * 1.62)} ${n(27 + r)} ${n(-178 + r * 1.62)} ${n(27 + r)} -178Z`;
  const shank = 'M-3 -96C-2 -120 4 -138 14 -154C18 -160 25 -158 24 -150C20 -134 12 -116 7 -94Z';
  const halfOf = (m: 1 | -1, inner: string): string => `<g transform="rotate(${n(m * open)} 0 ${pivot}) scale(${m} 1)">${inner}</g>`;
  const half = `${solid(blade, shank)}<path fill-rule="evenodd" d="${loop(24.5)}${loop(13.5)}"/>`;
  // Both halves share one set of paints.
  const side = (m: 1 | -1): string =>
    halfOf(
      m,
      fill(shank, url(id('shank'))) +
        line('M3 -120C7 -132 11 -141 16 -149', '#FFFFFF', 2, 0.65) +
        fill(blade, url(id(m > 0 ? 'bladeA' : 'bladeB'))) +
        fill('M-1.4 2C-7.4 -20 -12 -58 -11 -92C-10.8 -96 -9.8 -99.6 -8.2 -102.6C-6.6 -66 -4.6 -28 -1.4 2Z', lighten(GOLD, 0.86), 0.92) +
        line('M3.8 -88C2.8 -64 1.6 -44 -0.2 -24', GOLD_DARK, 1.2, 0.45) +
        `<path d="${loop(19)}" fill="none" stroke="${LILAC_DARK}" stroke-width="13"/>` +
        `<path d="${loop(19)}" fill="none" stroke="${url(id('loop'))}" stroke-width="11"/>` +
        `<path d="${loop(13.6)}" fill="none" stroke="${GOLD}" stroke-width="1.8"/>` +
        line('M10.8 -187C12 -196.6 18 -202 25.6 -202.6', '#FFFFFF', 3, 0.85) +
        dot(9.4, -179.6, 1.6, '#FFFFFF', 0.85),
    );
  return {
    defs:
      metal(id('shank'), 24) +
      linear(id('bladeA'), [{ o: 0, c: lighten(GOLD, 0.7) }, { o: 0.5, c: GOLD }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.6) }], -11, 0, 7, 0, true) +
      linear(id('bladeB'), [{ o: 0, c: mix(GOLD, GOLD_DARK, 0.35) }, { o: 0.5, c: lighten(GOLD, 0.35) }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.45) }], -11, 0, 7, 0, true) +
      linear(id('loop'), [{ o: 0, c: lighten(LILAC, 0.45) }, { o: 0.45, c: LILAC }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.6) }], 0.1, 0, 0.8, 1) +
      radial(id('screw'), [{ o: 0, c: '#FFFFFF' }, { o: 0.35, c: lighten(GOLD, 0.55) }, { o: 0.75, c: GOLD }, { o: 1, c: GOLD_DARK }], 0.5, 0.5, 0.55, 0.34, 0.3),
    solid: halfOf(-1, half) + halfOf(1, half),
    art: side(-1) + side(1) + dot(0, pivot, 9, GOLD_DARK) + dot(0, pivot, 8, url(id('screw'))) + badge(0, pivot, 4.4, ROSE),
  };
});

// ---- Tint brush ----

const dyeBrush = tool('dye-brush', { x: 0, y: 0, w: 182, h: 244 }, { x: 40, y: 208 }, UPRIGHT, (id, tint = '#A82A5E') => {
  const lum = Math.min(1, luminance(tint) / 0.4);
  const deep = mix(darken(tint, 0.45), INK, 0.12);
  const bright = lighten(tint, 0.34 - 0.1 * lum);
  const bristles = 'M-23 -64C-24 -44 -27 -24 -28 -6C-20 0 -10 2 0 2C10 2 20 0 28 -6C27 -24 24 -44 23 -64Z';
  const dye = 'M-27.4 -30C-20 -36 -16 -26 -9 -31C-3 -36 2 -26 9 -30C15 -34 21 -27 27 -32C28.6 -22 29 -12 28.6 -4C24 1 20 0 17 4C14 9 8 4 4 5C-1 7 -6 3 -10 5C-14 9 -19 2 -22 1C-27 0 -29 -4 -28.8 -8C-28.6 -16 -28 -24 -27.4 -30Z';
  const handle = 'M-9 -88C-10 -110 -12.6 -124 -12 -142C-11.4 -164 -5.6 -186 -2.6 -206C-2 -210.6 2 -210.6 2.6 -206C5.6 -186 11.4 -164 12 -142C12.6 -124 10 -110 9 -88Z';
  return {
    defs:
      cylinder(id('handle'), MINT, MINT_DARK, 12.6) +
      cylinder(id('clamp'), LILAC, LILAC_DARK, 26) +
      metal(id('gold'), 13) +
      linear(id('hair'), [{ o: 0, c: mix(CREAM, CREAM_DARK, 0.55) }, { o: 0.4, c: CREAM }, { o: 1, c: mix(CREAM, CREAM_DARK, 0.8) }], -26, 0, 26, 0, true) +
      linear(id('dye'), [{ o: 0, c: mix(tint, deep, 0.35) }, { o: 0.24, c: bright }, { o: 0.5, c: tint }, { o: 1, c: deep }], -28, 0, 28, 0, true) +
      linear(id('wet'), [{ o: 0, c: deep, a: 0 }, { o: 1, c: deep, a: 0.55 }], 0, -20, 0, 6, true),
    solid: solid(bristles, handle, turned([[11, -94], [24, -78], [25, -58]], 4)),
    art:
      fill(handle, url(id('handle'))) +
      line('M-5.6 -104C-7.2 -124 -7 -146 -3.6 -168', '#FFFFFF', 2.6, 0.8) +
      badge(0, -138, 6.6, ROSE) +
      dot(0, -199, 1.5, MINT_DARK, 0.6) +
      // Bristles, the tint they carry, and its gloss.
      fill(bristles, url(id('hair'))) +
      line('M-17 -60C-17.6 -46 -19 -36 -20 -26M-9 -60C-9 -46 -10 -36 -10.4 -26M0 -60V-26M9 -60C9 -46 10 -36 10.4 -26M17 -60C17.6 -46 19 -36 20 -26', CREAM_DARK, 1.2, 0.6) +
      fill(dye, url(id('dye'))) +
      fill(dye, url(id('wet'))) +
      line('M-17 -18C-17.6 -12 -18.4 -7 -19 -3M-6 -20C-6.4 -12 -7 -6 -7 -1M6 -19C6.4 -12 7 -6 7 0M17 -20C17.4 -14 18 -8 18.4 -3', deep, 1.3, 0.5) +
      line('M-22 -26C-22.6 -18 -23.4 -12 -23.6 -8', '#FFFFFF', 3, 0.85) +
      line('M-13.6 -24C-13.8 -20 -14.2 -17 -14.4 -14', '#FFFFFF', 1.8, 0.7) +
      // Clamp and collar.
      fill(turned([[25.4, -56], [26, -62], [24, -78], [11, -90]], 4.5), url(id('clamp'))) +
      line('M-25 -62H25', LILAC_DARK, 1.2, 0.4) +
      line('M-17 -68L-15.6 -76', '#FFFFFF', 3, 0.75) +
      fill(turned([[11.4, -85], [12.6, -88], [12.6, -95], [10, -98]], 1.8), url(id('gold'))),
  };
});

export const hairTools: ToolArt[] = [shampoo, conditioner, shower, dryer, scissors, dyeBrush];
