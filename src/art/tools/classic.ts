/**
 * Art for the finger tools: the pimple remover (a pastel blemish wand with an open ring, so the bump
 * shows through as it pops) and the lipstick. Each is drawn upright with its working tip at the origin, then leaned 30 degrees so the tip sits at the
 * lower left of `bounds` and the handle clears the finger. The engine lands `tip` on the finger.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { linear, n, radial, url } from '../svg';
import type { Stop } from '../svg';
import type { Point, ToolArt } from '../types';

const LEAN = 30;

/** Decorative pastels: a mint wand with a lilac end pearl, a lilac lipstick case, shared gold trim. */
const MINT = '#8FDCCB';
const LILAC = '#C9B2F2';
const ROSE = '#FF9FB2';
const GOLD = '#EDC27A';
const GOLD_DARK = '#A8683A';
const CREAM = '#FFF9EF';
const INK = '#2E1626';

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

/** A lustrous pearl: white core, pastel body, a deeper edge and a cool bounce light. */
const pearl = (id: string, c: string, edge: string): string =>
  radial(id, [{ o: 0, c: '#FFFFFF' }, { o: 0.28, c: lighten(c, 0.7) }, { o: 0.62, c }, { o: 0.88, c: mix(c, edge, 0.6) }, { o: 1, c: mix(c, edge, 0.3) }], 0.5, 0.5, 0.56, 0.34, 0.3);

/** A symmetrical part: right-hand profile points [half width, y] from the tip upwards. */
function turned(profile: ReadonlyArray<readonly [number, number]>, round = 0): string {
  const right = profile.map(([w, y]) => ({ x: w, y }));
  const left = [...right].reverse().map((p) => ({ x: -p.x, y: p.y }));
  const pts = [...right, ...left];
  const count = pts.length;
  let d = '';
  pts.forEach((p, i) => {
    const prev = pts[(i + count - 1) % count] ?? p;
    const next = pts[(i + 1) % count] ?? p;
    const toward = (q: Point): Point => {
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const k = Math.min(round, len / 2) / len;
      return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
    };
    const a = toward(prev);
    const b = toward(next);
    d += `${i ? 'L' : 'M'}${n(a.x)} ${n(a.y)}Q${n(p.x)} ${n(p.y)} ${n(b.x)} ${n(b.y)}`;
  });
  return `${d}Z`;
}

/** Soft drop shadow: the silhouette's centre line, stacked in translucent strokes. */
const dropShadow = (tip: Point, from: number, to: number, width: number): string =>
  `<g transform="translate(${n(tip.x + 9)} ${n(tip.y + 9)}) rotate(${LEAN})">` +
  Array.from({ length: 18 }, (_, i) => {
    const w = width + 13 - i * 1.4;
    return `<path d="M0 ${from}V${to}" fill="none" stroke="${INK}" stroke-opacity="0.016" stroke-width="${n(w)}" stroke-linecap="round"/>`;
  }).join('') +
  `</g>`;

const leaned = (tip: Point, inner: string): string =>
  `<g transform="translate(${n(tip.x)} ${n(tip.y)}) rotate(${LEAN})">${inner}</g>`;

/** A plump heart centred on (0, y). */
const heart = (y: number, s: number): string =>
  `M0 ${n(y + s)}C${n(-s * 1.5)} ${n(y)} ${n(-s * 1.05)} ${n(y - s * 1.15)} 0 ${n(y - s * 0.4)}C${n(s * 1.05)} ${n(y - s * 1.15)} ${n(s * 1.5)} ${n(y)} 0 ${n(y + s)}Z`;

// ---- Blemish wand ----

/** The centre of the ring: the pimple sits inside it. */
const WAND_TIP: Point = { x: 30, y: 208 };
/** Centre line and thickness of the ring. The opening clears the biggest pimple's bump. */
const RING = { r: 21.5, wire: 5 };

export const pimpleTool: ToolArt = {
  id: 'pimple-remover',
  bounds: { x: 0, y: 0, w: 164, h: 244 },
  tip: WAND_TIP,
  build: (uid) => {
    const id = (name: string): string => `${uid}-wand-${name}`;
    const mintDark = mix(darken(MINT, 0.35), '#3E6FA0', 0.25);
    const lilacEdge = '#8A62CC';
    const defs =
      cylinder(id('handle'), MINT, mintDark, 13) +
      metal(id('gold'), 10.5) +
      metal(id('neck'), 5.5) +
      pearl(id('ball'), LILAC, lilacEdge) +
      linear(
        id('ring'),
        [{ o: 0, c: lighten(GOLD, 0.75) }, { o: 0.3, c: GOLD }, { o: 0.55, c: mix(GOLD, GOLD_DARK, 0.5) }, { o: 0.78, c: lighten(GOLD, 0.35) }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.55) }],
        -24,
        -14,
        24,
        14,
        true,
      );
    const arc = (r: number, a0: number, a1: number, color: string, w: number, o: number): string => {
      const at = (deg: number): string => `${n(Math.cos((deg * Math.PI) / 180) * r)} ${n(Math.sin((deg * Math.PI) / 180) * r)}`;
      return `<path d="M${at(a0)}A${n(r)} ${n(r)} 0 0 1 ${at(a1)}" fill="none" stroke="${color}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`;
    };
    const handle = 'M7.6 -56C9.6 -84 13.2 -108 13 -134C12.8 -160 10.4 -180 9 -197L-9 -197C-10.4 -180 -12.8 -160 -13 -134C-13.2 -108 -9.6 -84 -7.6 -56Z';
    const groove = (y: number, w: number): string =>
      `<path d="M${n(-w)} ${y}Q0 ${y + 4.5} ${n(w)} ${y}" fill="none" stroke="${mintDark}" stroke-opacity="0.5" stroke-width="1.8" stroke-linecap="round"/>` +
      `<path d="M${n(-w)} ${y + 1.8}Q0 ${y + 6.3} ${n(w)} ${y + 1.8}" fill="none" stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="1" stroke-linecap="round"/>`;
    const art =
      // End pearl, handle, grip grooves, heart, collar, neck, then the open ring on top.
      `<circle cx="0" cy="-205" r="9.5" fill="${url(id('ball'))}"/>` +
      `<path d="${turned([[8.4, -201], [10.4, -198], [10.4, -191], [9.6, -188]], 1.6)}" fill="${url(id('gold'))}"/>` +
      `<path d="${handle}" fill="${url(id('handle'))}"/>` +
      `<path d="M-6.6 -108C-7.8 -128 -7.4 -152 -5.8 -180" fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="2.8" stroke-linecap="round"/>` +
      `<circle cx="-6.2" cy="-99" r="1.4" fill="#FFFFFF" fill-opacity="0.8"/>` +
      groove(-70, 6.4) +
      groove(-78, 7.2) +
      groove(-86, 8) +
      `<path d="${heart(-139, 7)}" fill="${ROSE}" stroke="${CREAM}" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<path d="${turned([[6.6, -61], [10, -58], [10, -50], [6.4, -46]], 2.4)}" fill="${url(id('gold'))}"/>` +
      `<path d="${turned([[3.4, -23], [5.6, -47]], 1)}" fill="${url(id('neck'))}"/>` +
      `<circle cx="0" cy="0" r="${RING.r}" fill="none" stroke="${mix(GOLD, GOLD_DARK, 0.8)}" stroke-width="${RING.wire}"/>` +
      `<circle cx="0" cy="0" r="${RING.r}" fill="none" stroke="${url(id('ring'))}" stroke-width="${RING.wire - 1.2}"/>` +
      arc(RING.r + 0.6, 196, 262, lighten(GOLD, 0.88), 1.5, 0.95) +
      arc(RING.r + 0.6, 16, 62, lighten(GOLD, 0.7), 1.2, 0.7) +
      `<circle cx="0" cy="${n(-RING.r - 2.6)}" r="5.2" fill="${url(id('ball'))}"/>` +
      `<ellipse cx="-1.7" cy="${n(-RING.r - 4.6)}" rx="1.6" ry="1.1" transform="rotate(-40 -1.7 ${n(-RING.r - 4.6)})" fill="#FFFFFF" fill-opacity="0.95"/>`;
    // The ring's own shadow, kept faint so the skin inside stays clear.
    const ringShadow = Array.from(
      { length: 6 },
      (_, i) =>
        `<circle cx="${WAND_TIP.x + 3.5}" cy="${WAND_TIP.y + 4.5}" r="${RING.r}" fill="none" stroke="${INK}" stroke-opacity="0.035" stroke-width="${n(RING.wire + 5 - i * 1.6)}"/>`,
    ).join('');
    return `<defs>${defs}</defs>${ringShadow}${dropShadow(WAND_TIP, -46, -203, 17)}${leaned(WAND_TIP, art)}`;
  },
};

// ---- Lipstick ----

const LIPSTICK_TIP: Point = { x: 34, y: 212 };

export const lipstickTool: ToolArt = {
  id: 'lipstick',
  bounds: { x: 0, y: 0, w: 180, h: 244 },
  tip: LIPSTICK_TIP,
  build: (uid, tint = '#D42650') => {
    const id = (name: string): string => `${uid}-lipstick-${name}`;
    const lum = Math.min(1, luminance(tint) / 0.45);
    const tintDark = lighten(darken(tint, 0.42), -0.25 * lum);
    const vivid = darken(tint, -0.5 * (1 - lum));
    const lilacDark = mix(darken(LILAC, 0.4), '#7A3E86', 0.35);
    const defs =
      cylinder(id('bullet'), tint, tintDark, 15) +
      linear(id('facet'), [{ o: 0, c: lighten(vivid, 0.42) }, { o: 1, c: lighten(vivid, 0.08) }], 0, 1, 1, 0) +
      metal(id('cup'), 17.5) +
      metal(id('gold'), 23) +
      cylinder(id('case'), LILAC, lilacDark, 21.5) +
      linear(id('lip'), [{ o: 0, c: INK, a: 0 }, { o: 1, c: INK, a: 0.3 }]);
    const art =
      // Bullet with a slanted, freshly cut face.
      `<path d="M-15 -62V-25C-15 -10 -10 0 -3.6 0C4.6 0 15 -15 15 -29V-62Z" fill="${url(id('bullet'))}"/>` +
      `<path d="M-12 -20C-10.8 -8.4 -7.2 -2.8 -3.2 -2.8C2.8 -2.8 11.4 -16.4 11.8 -27C12 -34.4 4.6 -37.4 -2.6 -34.2C-9 -31.2 -12.8 -27.4 -12 -20Z" fill="${url(id('facet'))}"/>` +
      `<path d="M-8.2 -20C-7.8 -14 -6 -9.4 -3.4 -8" fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="2.4" stroke-linecap="round"/>` +
      // Inner cup, ribbed collar, case with a gold foot ring.
      `<path d="${turned([[17.5, -54], [17.5, -88]], 2)}" fill="${url(id('cup'))}"/>` +
      `<path d="M-17.5 -58.5H17.5" stroke="${GOLD_DARK}" stroke-opacity="0.35" stroke-width="1.2"/>` +
      `<path d="${turned([[21.5, -86], [21.5, -206]], 9)}" fill="${url(id('case'))}"/>` +
      `<path d="${turned([[23, -80], [23, -100]], 3)}" fill="${url(id('gold'))}"/>` +
      `<path d="M-23 -86.5H23M-23 -93.5H23" stroke="${GOLD_DARK}" stroke-opacity="0.4" stroke-width="1.3"/>` +
      `<rect x="-21.5" y="-107" width="43" height="8" fill="${url(id('lip'))}"/>` +
      `<path d="M-21.5 -188H21.5V-194H-21.5Z" fill="${url(id('gold'))}"/>` +
      `<path d="M-11.6 -112V-181" fill="none" stroke="#FFFFFF" stroke-opacity="0.62" stroke-width="3.6" stroke-linecap="round"/>` +
      `<path d="${heart(-146, 9.5)}" fill="${url(id('gold'))}" stroke="${CREAM}" stroke-opacity="0.9" stroke-width="1.6" stroke-linejoin="round"/>`;
    return `<defs>${defs}</defs>${dropShadow(LIPSTICK_TIP, -18, -190, 34)}${leaned(LIPSTICK_TIP, art)}`;
  },
};
