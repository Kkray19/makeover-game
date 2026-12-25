/**
 * Finger tools for the base makeup, one matching set in mint, lilac, cream and gold: a primer tube,
 * two doe-foot wands, a sponge, four brushes, a powder puff and a setting spray. Each silhouette is
 * its own, so they are told apart at a glance in a small tray.
 *
 * Every tool is drawn upright with its working end at the origin, then leaned 30 degrees so that end
 * sits at the lower left. The spray leans the other way: its nozzle is the working end and it aims
 * to the lower left. `tint` is the shade on her skin and colours the working end only.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { linear, n, radial, url } from '../svg';
import type { Stop } from '../svg';
import type { Point, Rect, ToolArt } from '../types';

const LEAN = 30;

const MINT = '#8FDCCB';
const MINT_DARK = '#4E8E93';
const LILAC = '#C9B2F2';
const LILAC_DARK = '#7D5FA0';
const ROSE = '#FF9FB2';
const GOLD = '#EDC27A';
const GOLD_DARK = '#A8683A';
const CREAM = '#FFF9EF';
const CREAM_DARK = '#B99BB4';
const INK = '#2E1626';
const WHITE = '#FFFFFF';

/* Materials ---------------------------------------------------------------------------------- */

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
  radial(id, [{ o: 0, c: WHITE }, { o: 0.28, c: lighten(c, 0.7) }, { o: 0.62, c }, { o: 0.88, c: mix(c, edge, 0.6) }, { o: 1, c: mix(c, edge, 0.3) }], 0.5, 0.5, 0.56, 0.34, 0.3);

/* Shapes ------------------------------------------------------------------------------------- */

const pt = (p: Point): string => `${n(p.x)} ${n(p.y)}`;

/** A symmetrical part: right-hand profile points [half width, y] from the working end upwards. */
function turned(profile: ReadonlyArray<readonly [number, number]>, round = 0): string {
  const right = profile.map(([w, y]) => ({ x: w, y }));
  const pts = [...right, ...[...right].reverse().map((p) => ({ x: -p.x, y: p.y }))];
  const toward = (p: Point, q: Point): Point => {
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const k = Math.min(round, len / 2) / len;
    return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
  };
  const d = pts.map((p, i) => {
    const prev = pts[(i + pts.length - 1) % pts.length] ?? p;
    const next = pts[(i + 1) % pts.length] ?? p;
    return `${i ? 'L' : 'M'}${pt(toward(p, prev))}Q${pt(p)} ${pt(toward(p, next))}`;
  });
  return `${d.join('')}Z`;
}

/** A plump heart centred on (0, y). */
const heart = (y: number, s: number): string =>
  `M0 ${n(y + s)}C${n(-s * 1.5)} ${n(y)} ${n(-s * 1.05)} ${n(y - s * 1.15)} 0 ${n(y - s * 0.4)}C${n(s * 1.05)} ${n(y - s * 1.15)} ${n(s * 1.5)} ${n(y)} 0 ${n(y + s)}Z`;

const line = (d: string, color: string, width: number, opacity = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${n(opacity)}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d: string, fill: string, extra = ''): string => `<path d="${d}" fill="${fill}"${extra}/>`;
const badge = (y: number, s: number, fill = ROSE): string => shape(heart(y, s), fill, ` stroke="${CREAM}" stroke-width="1.6" stroke-linejoin="round"`);

/** Soft drop shadow: stacked translucent strokes along the tool's axis, as [from, to, width] runs. */
const shadow = (tip: Point, runs: ReadonlyArray<readonly [number, number, number]>, lean = LEAN, x = 0): string =>
  `<g transform="translate(${n(tip.x + 9)} ${n(tip.y + 9)}) rotate(${lean})" fill="none" stroke="${INK}" stroke-linecap="round">` +
  runs
    .map(([from, to, width]) =>
      Array.from({ length: 14 }, (_, i) => `<path d="M${n(x)} ${n(from)}V${n(to)}" stroke-opacity="0.018" stroke-width="${n(width + 12 - i * 1.7)}"/>`).join(''),
    )
    .join('') +
  `</g>`;

const leaned = (tip: Point, inner: string, lean = LEAN): string => `<g transform="translate(${n(tip.x)} ${n(tip.y)}) rotate(${lean})">${inner}</g>`;

/* Hair --------------------------------------------------------------------------------------- */

/** A small steady random, so a brush keeps the same hairs every time it is drawn. */
function steady(seed: number): () => number {
  let v = seed;
  return () => {
    v = (v * 16807) % 2147483647;
    return v / 2147483647;
  };
}

/** An edge of fine uneven tufts: `at(t, out)` is the point `t` of the way along, pushed out by `out` px. */
function furry(at: (t: number, out: number) => Point, tufts: number, fluff: number, seed: number): string {
  const rnd = steady(seed);
  let d = '';
  for (let i = 0; i < tufts; i++) {
    const lean = 0.5 + (rnd() - 0.5) * 0.7;
    const out = fluff * (0.25 + 0.75 * rnd());
    d += `Q${pt(at((i + lean * 0.35) / tufts, out * 0.72))} ${pt(at((i + lean) / tufts, out))}Q${pt(at((i + 0.8) / tufts, out * 0.3))} ${pt(at((i + 1) / tufts, 0))}`;
  }
  return d;
}

/** A brush head as a family of hairs: where each one leaves the ferrule, how it bows, where it ends. `u` runs -1..1. */
interface Head {
  /** Half width and height of the ferrule mouth. */
  mouth: number;
  top: number;
  bow: (u: number) => [Point, Point];
  end: (u: number) => Point;
  /** How far the longest tufts stand out from the edge, in px. */
  fluff: number;
  tufts: number;
  /** Fine hairs drawn on top. */
  strands: number;
}

/** Cream hair that takes the powder at its ends: one soft body with a furry edge, then loose fine hairs. */
function hairs(id: (name: string) => string, h: Head, tint: string, colorFrom = 0.42): { defs: string; art: string } {
  const root = (u: number): Point => ({ x: u * h.mouth, y: h.top });
  const along = (u: number, t: number): Point => {
    const p = [root(u), ...h.bow(u), h.end(u)];
    const w = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3];
    return p.reduce((sum, q, i) => ({ x: sum.x + q.x * (w[i] ?? 0), y: sum.y + q.y * (w[i] ?? 0) }), { x: 0, y: 0 });
  };
  const hair = (u: number, t0: number, t1: number): string => {
    const [p, m, q] = [along(u, t0), along(u, (t0 + t1) / 2), along(u, t1)];
    return `M${pt(p)}Q${pt({ x: 2 * m.x - (p.x + q.x) / 2, y: 2 * m.y - (p.y + q.y) / 2 })} ${pt(q)}`;
  };
  const rim = (t: number, out: number): Point => {
    const u = 2 * t - 1;
    const e = h.end(u);
    const [, b] = h.bow(u);
    const len = Math.hypot(e.x - b.x, e.y - b.y) || 1;
    return { x: e.x + ((e.x - b.x) / len) * out, y: e.y + ((e.y - b.y) / len) * out };
  };
  const [la, lb] = h.bow(-1);
  const [ra, rb] = h.bow(1);
  const edge = `M${pt(root(-1))}C${pt(la)} ${pt(lb)} ${pt(h.end(-1))}${furry(rim, h.tufts, h.fluff, 4177)}C${pt(rb)} ${pt(ra)} ${pt(root(1))}Z`;

  const deepTint = mix(darken(tint, 0.34), LILAC_DARK, 0.12);
  const paleTint = lighten(tint, 0.34 + 0.16 * (1 - luminance(tint)));
  const defs =
    linear(
      id('hair'),
      [
        { o: 0, c: mix(CREAM, CREAM_DARK, 0.7) },
        { o: 0.14, c: mix(CREAM, CREAM_DARK, 0.24) },
        { o: colorFrom, c: CREAM },
        { o: colorFrom + (1 - colorFrom) * 0.42, c: mix(CREAM, tint, 0.62) },
        { o: colorFrom + (1 - colorFrom) * 0.78, c: tint },
        { o: 1, c: mix(tint, deepTint, 0.3) },
      ],
      0,
      h.top,
      0,
      0,
      true,
    ) +
    linear(id('dark'), [{ o: 0, c: CREAM_DARK, a: 0.9 }, { o: colorFrom, c: mix(CREAM_DARK, deepTint, 0.4), a: 0.7 }, { o: 1, c: deepTint }], 0, h.top, 0, 0, true) +
    linear(id('lit'), [{ o: 0, c: WHITE }, { o: colorFrom, c: WHITE }, { o: 1, c: paleTint }], 0, h.top, 0, 0, true) +
    linear(id('side'), [{ o: 0, c: LILAC_DARK, a: 0.14 }, { o: 0.2, c: LILAC_DARK, a: 0 }, { o: 0.5, c: LILAC_DARK, a: 0 }, { o: 1, c: LILAC_DARK, a: 0.46 }], 0, 0, 1, 0) +
    radial(id('glow'), [{ o: 0, c: WHITE, a: 0.6 }, { o: 0.55, c: WHITE, a: 0.2 }, { o: 1, c: WHITE, a: 0 }], 0.32, 0.46, 0.34);
  const rnd = steady(90210);
  const fine = Array.from({ length: h.strands }, (_, i) => {
    const u = -0.96 + (1.92 * (i + rnd())) / h.strands;
    const light = i % 5 === 1 || i % 5 === 3;
    const t0 = light ? 0.12 + rnd() * 0.45 : 0.3 + rnd() * 0.42;
    const t1 = Math.min(1, t0 + 0.24 + rnd() * 0.32);
    return `<path d="${hair(u, t0, t1)}" stroke="${url(id(light ? 'lit' : 'dark'))}" stroke-opacity="${n((light ? 0.62 : 0.34) * (0.7 + 0.5 * rnd()))}" stroke-width="${light ? 1.3 : 1}"/>`;
  }).join('');
  return { defs, art: shape(edge, url(id('hair'))) + shape(edge, url(id('glow'))) + shape(edge, url(id('side'))) + `<g fill="none" stroke-linecap="round">${fine}</g>` };
}

/* Handles ------------------------------------------------------------------------------------ */

interface Handle {
  color: string;
  dark: string;
  /** Turned profile from the ferrule end to the far end. */
  profile: ReadonlyArray<readonly [number, number]>;
  round: number;
}

/** A lacquered handle with a long gloss line. */
function handle(id: string, h: Handle): { defs: string; art: string } {
  const half = Math.max(...h.profile.map(([w]) => w));
  const first = h.profile[0]?.[1] ?? 0;
  const last = h.profile[h.profile.length - 1]?.[1] ?? 0;
  return {
    defs: cylinder(id, h.color, h.dark, half),
    art: shape(turned(h.profile, h.round), url(id)) + line(`M${n(-half * 0.5)} ${n(first - 12)}V${n(last + 14)}`, WHITE, Math.max(2, half * 0.17), 0.7),
  };
}

/** A gold ferrule or collar: [half width, y] profile with fine pressed lines across it. */
const collar = (fill: string, profile: ReadonlyArray<readonly [number, number]>, lines: readonly number[] = [], round = 2): string => {
  const half = Math.min(...profile.map(([w]) => w));
  return shape(turned(profile, round), fill) + lines.map((y) => line(`M${n(-half)} ${y}Q0 ${y + 2.4} ${n(half)} ${y}`, GOLD_DARK, 1.2, 0.42)).join('');
};

/* The tools ---------------------------------------------------------------------------------- */

type Paint = (id: (name: string) => string, tint: string) => { defs: string; art: string; under?: string };

const make = (id: string, bounds: Rect, tip: Point, fallback: string, paint: Paint, runs: ReadonlyArray<readonly [number, number, number]>): ToolArt => ({
  id,
  bounds,
  tip,
  build: (uid, tint = fallback) => {
    const { defs, art } = paint((name) => `${uid}-${id}-${name}`, tint);
    return `<defs>${defs}</defs>${shadow(tip, runs)}${leaned(tip, art)}`;
  },
});

/** Primer: a cream squeeze tube standing on its mint pump collar, a pearl of cream at the nozzle. */
const primer = make('primer', { x: 0, y: 0, w: 156, h: 218 }, { x: 20, y: 198 }, CREAM, (id) => {
  const tube = 'M-19 -62C-24 -70 -25 -78 -26 -92L-31 -184L31 -184L26 -92C25 -78 24 -70 19 -62Z';
  return {
    defs:
      cylinder(id('tube'), '#FFF4E8', CREAM_DARK, 31) +
      cylinder(id('collar'), MINT, MINT_DARK, 18) +
      cylinder(id('nozzle'), LILAC, LILAC_DARK, 9) +
      metal(id('gold'), 21) +
      radial(id('pearl'), [{ o: 0, c: WHITE }, { o: 0.4, c: '#FFF8F0' }, { o: 0.72, c: '#FFE9DC' }, { o: 0.9, c: '#EFC3CF' }, { o: 1, c: '#D8B4E0' }], 0.5, 0.5, 0.56, 0.38, 0.36) +
      linear(id('wave'), [{ o: 0, c: lighten(LILAC, 0.35) }, { o: 0.5, c: LILAC }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.35) }], 0, 0, 1, 0),
    art:
      `<g transform="translate(0 -3.6)">` +
      shape(turned([[4.4, -12], [8.6, -36]], 1.5), url(id('nozzle'))) +
      // Pearl of cream, just squeezed out.
      shape('M-4.6 -21C-6.6 -19.6 -14.4 -17 -14.4 -7.4C-14.4 -0.4 -7.8 4 0 4C7.8 4 14.4 -0.4 14.4 -7.4C14.4 -17 6.6 -19.6 4.6 -21Z', url(id('pearl'))) +
      `<ellipse cx="0" cy="-19.4" rx="5" ry="2" fill="${LILAC_DARK}" fill-opacity="0.28"/>` +
      `<ellipse cx="-5.6" cy="-9.4" rx="4.8" ry="3" transform="rotate(-36 -5.6 -9.4)" fill="${WHITE}"/>` +
      `<ellipse cx="6.4" cy="-1.6" rx="3.6" ry="1.4" transform="rotate(-34 6.4 -1.6)" fill="${WHITE}" fill-opacity="0.65"/>` +
      shape(tube, url(id('tube'))) +
      shape('M-28.6 -140C-18 -148 -8 -133 4 -139C14 -144 22 -146 28.7 -141L31 -184L-31 -184Z', url(id('wave'))) +
      line('M-28.4 -140C-18 -148 -8 -133 4 -139C14 -144 22 -146 28.5 -141', GOLD, 2) +
      line('M-15 -80L-18 -132', WHITE, 5, 0.9) +
      line('M-18.6 -150L-20 -178', WHITE, 4, 0.55) +
      shape(heart(-106, 9), url(id('gold')), ` stroke="${WHITE}" stroke-width="1.4" stroke-linejoin="round"`) +
      // Pressed seam at the far end.
      shape(turned([[32, -182], [33, -201]], 3), url(id('wave'))) +
      line('M-24 -186V-197M-16 -186V-197M-8 -186V-197M0 -186V-197M8 -186V-197M16 -186V-197M24 -186V-197', LILAC_DARK, 1.6, 0.38) +
      shape(turned([[17, -36], [18.5, -56]], 4), url(id('collar'))) +
      line('M-11 -41V-52M-5.5 -41.5V-52.5M0 -41.5V-52.5M5.5 -41.5V-52.5M11 -41V-52', MINT_DARK, 1.6, 0.42) +
      collar(url(id('gold')), [[20.5, -55], [20.5, -63]]) +
      `</g>`,
  };
}, [[-10, -40, 14], [-60, -178, 50]]);

/** A doe-foot applicator: slanted, flocked, loaded with product. The point touches the origin. */
const doeFoot = (id: (name: string) => string, tint: string): { defs: string; art: string } => {
  const lum = Math.min(1, luminance(tint) / 0.5);
  return {
    defs:
      cylinder(id('foot'), tint, mix(darken(tint, 0.42), LILAC_DARK, 0.15), 11) +
      linear(id('load'), [{ o: 0, c: lighten(tint, 0.62) }, { o: 1, c: lighten(tint, 0.12 + 0.12 * (1 - lum)) }], 0, 0, 1, 1) +
      metal(id('stem'), 3.4),
    art:
      shape(turned([[3.2, -44], [3.4, -84]], 0.5), url(id('stem'))) +
      `<g transform="scale(1.18)">` +
      shape('M-6.4 -45C-10.6 -40 -11.6 -26 -10 -14C-8.8 -5 -5 0.4 -0.4 0.4C5.4 0.4 10.6 -9 11.4 -21C12 -31 10.4 -41 6.4 -45C3 -47.6 -3 -47.6 -6.4 -45Z', url(id('foot'))) +
      shape('M-7 -13C-8.8 -23 -7.6 -33.6 -3.4 -36.4C1.4 -39.4 7.4 -33 7.4 -23.4C7.4 -13 2.8 -4 -1 -4C-4 -4 -6 -7.4 -7 -13Z', url(id('load'))) +
      line('M-4.6 -18C-5 -24 -4 -30 -1.4 -32', WHITE, 2.6, 0.9) +
      `</g>`,
  };
};

/** Corrector: a slim cream wand with a leaf, a pearl on the end and a loaded green tip. */
const corrector = make('corrector', { x: 0, y: 0, w: 148, h: 217 }, { x: 14, y: 197 }, '#A6E0B7', (id) => {
  const foot = doeFoot(id, '#9FE0B4');
  const grip = handle(id('grip'), { color: '#FFF3E6', dark: CREAM_DARK, profile: [[8.6, -92], [13.6, -128], [13.4, -160], [9, -196]], round: 14 });
  const leaf = 'M0 -124C-9 -130 -10 -142 0 -152C10 -142 9 -130 0 -124Z';
  return {
    defs: foot.defs + grip.defs + metal(id('gold'), 11) + pearl(id('ball'), MINT, MINT_DARK),
    art:
      foot.art +
      `<circle cx="0" cy="-206" r="9.5" fill="${url(id('ball'))}"/>` +
      collar(url(id('gold')), [[8.6, -201], [10.6, -198], [10.6, -192], [9.4, -189]], [], 1.6) +
      grip.art +
      shape(leaf, '#7CCB98', ` stroke="${WHITE}" stroke-width="1.4"`) +
      line('M0 -127V-147M0 -133L-4 -138M0 -133L4 -138', '#4E9E70', 1.2, 0.8) +
      collar(url(id('gold')), [[7, -80], [11, -83], [11, -93], [8.4, -96]], [-88]),
  };
}, [[-10, -40, 12], [-60, -205, 17]]);

/** Concealer: a short wand with a chunky mint cap, loaded with her shade. */
const concealer = make('concealer', { x: 0, y: 0, w: 146, h: 207 }, { x: 14, y: 187 }, '#F4D3B5', (id, tint) => {
  const foot = doeFoot(id, tint);
  const cap = handle(id('cap'), { color: MINT, dark: MINT_DARK, profile: [[20, -92], [20, -196]], round: 7 });
  return {
    defs: foot.defs + cap.defs + metal(id('gold'), 22),
    art:
      foot.art +
      shape(turned([[9.5, -72], [9.5, -90]], 2), url(id('gold'))) +
      line('M-9 -77.5Q0 -75.5 9 -77.5M-9 -83Q0 -81 9 -83', GOLD_DARK, 1.2, 0.45) +
      cap.art +
      collar(url(id('gold')), [[21.5, -88], [21.5, -102]], [-95], 3) +
      shape('M-20 -176H20V-182H-20Z', url(id('gold'))) +
      badge(-140, 9.5),
  };
}, [[-10, -40, 12], [-92, -182, 36]]);

/** Contour: a dense, angled brush on a lilac handle. */
const contourBrush = make('contour-brush', { x: 0, y: 0, w: 150, h: 208 }, { x: 16, y: 192 }, '#A96E43', (id, tint) => {
  // The hair is cut on a slant: long on the left, where the point is.
  const end = (u: number): Point => {
    const t = (u + 1) / 2;
    const near = Math.max(0, 0.2 - t) / 0.2;
    const far = Math.max(0, t - 0.84) / 0.16;
    return { x: -11 + 47 * t, y: 5.4 - 52 * t - 13 * near * near - 10 * far * far };
  };
  const x0 = 10;
  const head = hairs(id, {
    mouth: 16.4,
    top: -90,
    bow: (u) => [{ x: u * 21, y: -74 }, { x: u * 25 + 1, y: -50 - 12 * (u + 1) }],
    end: (u) => ({ x: end(u).x - x0, y: end(u).y }),
    fluff: 2.6,
    tufts: 16,
    strands: 34,
  }, tint, 0.3);
  const grip = handle(id('grip'), { color: LILAC, dark: LILAC_DARK, profile: [[10, -120], [13, -150], [11.4, -182], [6.6, -213]], round: 12 });
  return {
    defs: head.defs + grip.defs + metal(id('gold'), 18),
    art:
      `<g transform="translate(${x0} 0)">${head.art}` +
      grip.art +
      collar(url(id('gold')), [[17.8, -86], [16.6, -103], [10.6, -123]], [-93, -99]) +
      badge(-157, 7) +
      `</g>`,
  };
}, [[-24, -80, 28], [-116, -208, 14]]);

const dome = (rx: number, ry: number, spread: number) => (u: number): Point => {
  const a = (u * spread * Math.PI) / 180;
  return { x: rx * Math.sin(a), y: -ry + ry * Math.cos(a) };
};

/** Bronzer: the big one. A round cloud of hair on a short, chubby mint handle. */
const bronzerBrush = make('bronzer-brush', { x: 0, y: 0, w: 166, h: 210 }, { x: 34, y: 183 }, '#C98550', (id, tint) => {
  const head = hairs(id, {
    mouth: 21,
    top: -92,
    bow: (u) => [{ x: u * 38, y: -86 }, { x: u * 44, y: -58 + 6 * Math.abs(u) }],
    end: dome(43, 42, 104),
    fluff: 5.2,
    tufts: 40,
    strands: 70,
  }, tint, 0.34);
  const grip = handle(id('grip'), { color: MINT, dark: MINT_DARK, profile: [[17, -114], [21, -138], [21.5, -166], [17, -196]], round: 15 });
  return {
    defs: head.defs + grip.defs + metal(id('gold'), 23.5),
    art: head.art + grip.art + collar(url(id('gold')), [[22.5, -88], [23.5, -104], [18, -118]], [-95, -101], 3) + badge(-156, 10.5),
  };
}, [[-42, -46, 80], [-100, -180, 38]]);

/** Blush: a soft tulip of hair, half the size, on a slim cream handle. */
const blushBrush = make('blush-brush', { x: 0, y: 0, w: 157, h: 215 }, { x: 23, y: 197 }, '#F2806E', (id, tint) => {
  const tulip = (u: number): Point => {
    const p = dome(29, 37, 98)(u);
    return { x: p.x * (1 - 0.12 * (1 - Math.abs(u))), y: p.y };
  };
  const head = hairs(id, {
    mouth: 13.4,
    top: -80,
    bow: (u) => [{ x: u * 19, y: -72 }, { x: u * 32, y: -55 + 5 * Math.abs(u) }],
    end: tulip,
    fluff: 5,
    tufts: 24,
    strands: 46,
  }, tint, 0.34);
  const grip = handle(id('grip'), { color: '#FFF3E6', dark: CREAM_DARK, profile: [[9.6, -112], [12.4, -150], [10, -188], [7, -204]], round: 10 });
  return {
    defs: head.defs + grip.defs + metal(id('gold'), 14.5) + pearl(id('ball'), ROSE, '#C9607E'),
    art:
      head.art +
      `<circle cx="0" cy="-208" r="8" fill="${url(id('ball'))}"/>` +
      grip.art +
      collar(url(id('gold')), [[14.6, -77], [14, -94], [10, -114]], [-83, -89]) +
      badge(-150, 7),
  };
}, [[-32, -44, 46], [-100, -206, 16]]);

/** Highlighter: a flat fan of fine hair with pearl dust on its edge. */
const highlighterBrush = make('highlighter-brush', { x: 0, y: 0, w: 173, h: 220 }, { x: 44, y: 192 }, '#FFDF9E', (id, tint) => {
  const fan = (u: number): Point => {
    const a = (u * 52 * Math.PI) / 180;
    return { x: 64 * Math.sin(a), y: -64 + 64 * Math.cos(a) };
  };
  const head = hairs(id, {
    mouth: 7,
    top: -68,
    bow: (u) => [{ x: u * 14, y: -58 }, { x: fan(u).x * 0.62, y: -64 + (fan(u).y + 64) * 0.55 }],
    end: fan,
    fluff: 5,
    tufts: 34,
    strands: 84,
  }, tint, 0.3);
  const grip = handle(id('grip'), { color: LILAC, dark: LILAC_DARK, profile: [[6.4, -104], [9.6, -132], [8.6, -168], [5, -198]], round: 10 });
  const glint = (x: number, y: number, r: number): string =>
    shape(`M${x} ${y - r}Q${x + r * 0.14} ${y - r * 0.14} ${x + r * 0.74} ${y}Q${x + r * 0.14} ${y + r * 0.14} ${x} ${y + r}Q${x - r * 0.14} ${y + r * 0.14} ${x - r * 0.74} ${y}Q${x - r * 0.14} ${y - r * 0.14} ${x} ${y - r}Z`, WHITE);
  return {
    defs: head.defs + grip.defs + metal(id('gold'), 10) + pearl(id('ball'), MINT, MINT_DARK),
    art:
      head.art +
      glint(-26, -16, 7) +
      glint(14, -9, 5.4) +
      glint(34, -26, 6) +
      `<circle cx="0" cy="-202" r="7.4" fill="${url(id('ball'))}"/>` +
      grip.art +
      collar(url(id('gold')), [[9.6, -64], [7.6, -78], [7, -106]], [-72, -92, -98]) +
      badge(-140, 5.6),
  };
}, [[-30, -34, 62], [-80, -200, 12]]);

/** Sponge: a plump lilac teardrop, its round end pressed in her foundation. */
const sponge = make('sponge', { x: 0, y: 0, w: 122, h: 148 }, { x: 28, y: 124 }, '#E2A878', (id, tint) => {
  const drop = 'M0 0.6C-25 0.6 -41 -18 -40 -42C-39 -64 -26 -80 -17 -101C-11 -115 -8 -134 0 -134C8 -134 11 -115 17 -101C26 -80 39 -64 40 -42C41 -18 25 0.6 0 0.6Z';
  // Makeup soaks in unevenly: a few overlapping blotches rather than a dipped line.
  const blots: readonly (readonly [number, number, number, number])[] = [[0, -8, 42, 32], [-20, -24, 25, 24], [19, -26, 25, 25], [-2, -30, 22, 19], [-31, -39, 11, 11], [28, -45, 13, 12], [-9, -48, 11, 8], [12, -50, 8, 7]];
  const pores: readonly (readonly [number, number, number])[] = [[-22, -70, 1.5], [-9, -84, 1.8], [8, -74, 1.4], [20, -80, 1.5], [3, -100, 1.5], [-6, -112, 1.2], [12, -92, 1.1], [-15, -92, 1.1], [26, -66, 1.3], [-4, -66, 1.2]];
  const wetPores: readonly (readonly [number, number, number])[] = [[-24, -34, 1.7], [-10, -22, 1.6], [6, -36, 1.8], [18, -24, 1.6], [28, -38, 1.4], [-4, -10, 1.3], [-17, -46, 1.2], [14, -44, 1.2]];
  const lum = luminance(tint);
  const deepTint = mix(darken(tint, 0.34), LILAC_DARK, 0.15);
  return {
    defs:
      radial(id('body'), [{ o: 0, c: lighten(LILAC, 0.6) }, { o: 0.35, c: lighten(LILAC, 0.14) }, { o: 0.72, c: mix(LILAC, '#B98BE0', 0.45) }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.62) }], 0.5, 0.5, 0.66, 0.34, 0.52) +
      radial(id('blot'), [{ o: 0, c: tint, a: 0.96 }, { o: 0.55, c: tint, a: 0.86 }, { o: 0.8, c: tint, a: 0.46 }, { o: 1, c: tint, a: 0 }]) +
      linear(id('press'), [{ o: 0, c: deepTint, a: 0 }, { o: 0.45, c: deepTint, a: 0.1 }, { o: 1, c: deepTint, a: 0.62 }], 0, -52, 0, 0, true) +
      radial(id('round'), [{ o: 0, c: WHITE, a: 0.42 }, { o: 0.5, c: WHITE, a: 0 }, { o: 0.72, c: LILAC_DARK, a: 0 }, { o: 1, c: LILAC_DARK, a: 0.5 }], 0.5, 0.5, 0.66, 0.36, 0.56) +
      `<clipPath id="${id('clip')}"><path d="${drop}"/></clipPath>`,
    art:
      shape(drop, url(id('body'))) +
      `<g clip-path="${url(id('clip'))}">${blots.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${url(id('blot'))}"/>`).join('')}</g>` +
      shape(drop, url(id('press'))) +
      shape(drop, url(id('round'))) +
      pores.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${n(r * 0.75)}" fill="${LILAC_DARK}" fill-opacity="0.42"/>`).join('') +
      wetPores.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${n(r * 0.75)}" fill="${deepTint}" fill-opacity="${n(0.4 + 0.2 * lum)}"/>`).join('') +
      line('M-26 -62C-20 -78 -12 -92 -8 -110', WHITE, 6, 0.55) +
      line('M-30 -26C-27.6 -17 -22 -11 -15 -7.6', WHITE, 4, 0.38),
  };
}, [[-40, -44, 72], [-60, -118, 24]]);

/** Powder puff: a plush round puff, satin on its back, held by a ribbon with a bow. */
const powderPuff = make('powder-puff', { x: 0, y: 0, w: 149, h: 150 }, { x: 40, y: 125 }, CREAM, (id) => {
  const R = 62;
  const cy = -R;
  const round = (r: number, dx = 0, dy = 0) => (t: number, out: number): Point => {
    const a = t * Math.PI * 2;
    return { x: dx + Math.sin(a) * (r + out), y: cy + dy + Math.cos(a) * (r + out) };
  };
  const plush = (r: number, tufts: number, fluff: number, seed: number, dx = 0, dy = 0): string => `M${pt(round(r, dx, dy)(0, 0))}${furry(round(r, dx, dy), tufts, fluff, seed)}Z`;
  const rnd = steady(777);
  const fur = Array.from({ length: 120 }, (_, i) => {
    const t = (i + rnd()) / 120;
    const r0 = 38 + rnd() * 10;
    const bend = (rnd() - 0.5) * 0.02;
    const pink = i % 4 === 0;
    return `<path d="M${pt(round(r0)(t, 0))}Q${pt(round(r0 + 4)(t + bend, 0))} ${pt(round(r0 + 7 + rnd() * 5)(t + bend * 2.6, 0))}" stroke="${pink ? '#E3B4CC' : WHITE}" stroke-opacity="${n(pink ? 0.5 : 0.5 + rnd() * 0.35)}" stroke-width="${pink ? 1 : 1.5}"/>`;
  }).join('');
  const loop = (m: number): string =>
    shape(`M0 ${cy}C${m * 6} ${cy - 15} ${m * 24} ${cy - 22} ${m * 30} ${cy - 13}C${m * 34} ${cy - 6} ${m * 32} ${cy + 6} ${m * 28} ${cy + 9}C${m * 20} ${cy + 14} ${m * 8} ${cy + 8} 0 ${cy}Z`, url(id(m < 0 ? 'bowL' : 'bowR'))) +
    shape(`M${m * 5} ${cy - 2}C${m * 12} ${cy - 11} ${m * 20} ${cy - 13} ${m * 25} ${cy - 8}C${m * 20} ${cy - 6} ${m * 12} ${cy - 4} ${m * 5} ${cy - 2}Z`, MINT_DARK, ' fill-opacity="0.32"');
  const tail = (m: number): string => shape(`M${m * 2} ${cy + 2}C${m * 6} ${cy + 12} ${m * 12} ${cy + 20} ${m * 15} ${cy + 30}L${m * 21} ${cy + 22}L${m * 26} ${cy + 25}C${m * 20} ${cy + 14} ${m * 12} ${cy + 6} ${m * 6} ${cy}Z`, mix(MINT, MINT_DARK, m < 0 ? 0.12 : 0.28));
  return {
    defs:
      radial(id('plush'), [{ o: 0, c: WHITE }, { o: 0.6, c: '#FFF4EC' }, { o: 0.84, c: '#FBDDE0' }, { o: 1, c: '#DDB4D0' }], 0.5, 0.5, 0.56, 0.42, 0.42) +
      radial(id('satin'), [{ o: 0, c: lighten(LILAC, 0.62) }, { o: 0.45, c: lighten(LILAC, 0.1) }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.4) }], 0.5, 0.5, 0.62, 0.34, 0.3) +
      linear(id('bowL'), [{ o: 0, c: lighten(MINT, 0.5) }, { o: 0.6, c: MINT }, { o: 1, c: mix(MINT, MINT_DARK, 0.45) }], 0, 0, 1, 0.3) +
      linear(id('bowR'), [{ o: 0, c: mix(MINT, MINT_DARK, 0.5) }, { o: 0.4, c: MINT }, { o: 1, c: lighten(MINT, 0.3) }], 0, 0, 1, 0.3) +
      metal(id('gold'), 7),
    art:
      shape(plush(R - 5, 64, 6.4, 31), url(id('plush'))) +
      shape(plush(R - 13, 50, 6.4, 97, -1.5, -1.5), WHITE, ' fill-opacity="0.72"') +
      `<circle cx="0" cy="${cy}" r="42" fill="${url(id('satin'))}"/>` +
      `<g fill="none" stroke-linecap="round">${fur}</g>` +
      `<circle cx="0" cy="${cy}" r="33" fill="none" stroke="${WHITE}" stroke-opacity="0.6" stroke-width="1.4" stroke-dasharray="3 4" stroke-linecap="round"/>` +
      line(`M-25 ${cy - 14}C-20 ${cy - 22} -12 ${cy - 27} -3 ${cy - 28}`, WHITE, 3.8, 0.55) +
      tail(-1) + tail(1) + loop(-1) + loop(1) +
      shape(heart(cy, 7.6), url(id('gold')), ` stroke="${CREAM}" stroke-width="1.4" stroke-linejoin="round"`),
  };
}, [[-60, -64, 108]]);

/** Setting spray: a mint bottle with a lilac pump. It leans to its nozzle, which aims to the lower left. */
const SPRAY_TIP: Point = { x: 47, y: 46 };
const settingSpray: ToolArt = {
  id: 'setting-spray',
  bounds: { x: 0, y: 0, w: 195, h: 200 },
  tip: SPRAY_TIP,
  build: (uid) => {
    const id = (name: string): string => `${uid}-setting-spray-${name}`;
    const ax = 34;
    const at = (inner: string): string => `<g transform="translate(${ax} 0)">${inner}</g>`;
    const defs =
      cylinder(id('glass'), lighten(MINT, 0.3), MINT_DARK, 27) +
      linear(id('liquid'), [{ o: 0, c: mix(MINT, '#67C7C0', 0.5), a: 0.85 }, { o: 1, c: mix(MINT, MINT_DARK, 0.42), a: 0.95 }]) +
      cylinder(id('pump'), LILAC, LILAC_DARK, 17) +
      linear(id('spout'), [{ o: 0, c: lighten(LILAC, 0.5) }, { o: 0.45, c: LILAC }, { o: 1, c: mix(LILAC, LILAC_DARK, 0.6) }]) +
      linear(id('ring'), [{ o: 0, c: lighten(GOLD, 0.7) }, { o: 0.5, c: GOLD }, { o: 1, c: mix(GOLD, GOLD_DARK, 0.7) }]) +
      metal(id('gold'), 18) +
      radial(id('mist'), [{ o: 0, c: WHITE, a: 0.95 }, { o: 0.45, c: '#E9FBF7', a: 0.55 }, { o: 1, c: '#CFF3EC', a: 0 }]);
    const glass = 'M-13 38C-13 47 -27 50 -27 64V150C-27 159 -22 163 -14 163H14C22 163 27 159 27 150V64C27 50 13 47 13 38Z';
    const bottle =
      shape(glass, url(id('glass'))) +
      shape('M-23.4 84C-12 79 0 88 11 84C16 82 20 82.4 23.4 84V148C23.4 156 19 159.4 12.6 159.4H-12.6C-19 159.4 -23.4 156 -23.4 148Z', url(id('liquid'))) +
      line('M-23 84C-12 79 0 88 11 84C16 82 20 82.4 23 84', WHITE, 1.8, 0.75) +
      `<circle cx="13" cy="96" r="2.6" fill="${WHITE}" fill-opacity="0.6"/><circle cx="17" cy="106" r="1.6" fill="${WHITE}" fill-opacity="0.6"/><circle cx="-15" cy="146" r="2" fill="${WHITE}" fill-opacity="0.5"/>` +
      // Label, gloss, then the collar and pump head.
      shape('M-15 104C-15 99 -12 97 -8 97H8C12 97 15 99 15 104V134C15 139 12 141 8 141H-8C-12 141 -15 139 -15 134Z', CREAM) +
      shape(heart(119, 10), ROSE) +
      line('M-20 70V138', WHITE, 4.4, 0.75) +
      collar(url(id('gold')), [[15.5, 41], [15.5, 28]], [32, 36.5]) +
      shape(turned([[6, 30], [6, 16]], 1), url(id('gold'))) +
      shape('M-15 18C-17 18 -18 16.6 -18 14V-6C-18 -14 -11 -18 -2 -18H4C12 -18 17 -13 17 -5V14C17 16.6 16 18 14 18Z', url(id('pump'))) +
      line('M-7 -11C-10.4 -9.6 -11.6 -7 -11.6 -2V9', WHITE, 3, 0.7);
    const nozzle =
      shape('M6 -6.4H20V6.4H6C4.6 6.4 4 5.6 4 4.4V-4.4C4 -5.6 4.6 -6.4 6 -6.4Z', url(id('spout'))) +
      shape('M1.4 -5H6.4V5H1.4C0.4 5 0 4.4 0 3.6V-3.6C0 -4.4 0.4 -5 1.4 -5Z', url(id('ring'))) +
      `<circle cx="1" cy="0" r="1.6" fill="${INK}" fill-opacity="0.55"/>`;
    const drops: readonly (readonly [number, number, number])[] = [[-11, 0, 2.8], [-20, -8, 2.8], [-21, 7, 3], [-31, -1, 3.6], [-31, -15, 2.4], [-33, 13, 2.8]];
    const spray = `<ellipse cx="-20" cy="0" rx="19" ry="15" fill="${url(id('mist'))}"/>` + drops.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${WHITE}" stroke="${MINT_DARK}" stroke-opacity="0.45" stroke-width="0.8"/>`).join('');
    return (
      `<defs>${defs}</defs>${shadow(SPRAY_TIP, [[0, 30, 30], [70, 142, 50]], -LEAN, ax)}` +
      leaned(SPRAY_TIP, spray + nozzle + at(bottle), -LEAN)
    );
  },
};

export const complexionTools: ToolArt[] = [
  primer,
  corrector,
  sponge,
  concealer,
  contourBrush,
  bronzerBrush,
  blushBrush,
  highlighterBrush,
  powderPuff,
  settingSpray,
];
