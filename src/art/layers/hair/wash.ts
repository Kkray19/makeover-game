/**
 * Hair on wash day: soaking wet, buried in shampoo foam, and combed through with conditioner.
 *
 * Wet hair is one drawing for all three hair types. It is slicked back from a clean hairline over a
 * tight crown, then hangs in heavy ropes: `ROPES` says where they run, `CROWN` how the crown is
 * combed, and how much a rope swings and winds up is data too, so straight, curly and coily hair
 * share every line of painting code. Water makes hair dark with small hard lights, so each rope is
 * one dark body with a few narrow, bright streaks where it turns towards the lamp.
 *
 * Conditioner is painted along the same ropes and the same comb marks. Foam sits on the wild hair
 * and is built from one pile of puffs.
 *
 * @author Krish Kowli
 */
import { darken, luminance, mix } from '../../color';
import { linear, radial, sid, url } from '../../svg';
import type { ArtContext, HairType, LayerDef, Rect } from '../../types';

type Xy = readonly [x: number, y: number];
type Shape = (u: number) => number;
type Rand = (lo?: number, hi?: number) => number;

// ---------------------------------------------------------------------------------------------
// Numbers and paths
// ---------------------------------------------------------------------------------------------

/** Small seeded generator: the same hair on every build. */
function seeded(seed: number): Rand {
  let a = seed >>> 0;
  return (lo = 0, hi = 1) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return lo + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo);
  };
}

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (t: number): number => { const u = clamp(t); return u * u * (3 - 2 * u); };
const cubic = (a: number, b: number, c: number, d: number, t: number): number =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

const num = (v: number): string => String(Math.round(v * 10) / 10).replace(/^(-?)0\./, '$1.');
const join = (vs: readonly number[]): string => vs.map((v, i) => { const s = num(v); return i && !s.startsWith('-') ? ` ${s}` : s; }).join('');

/** Smooth path through points: relative numbers and mirrored handles keep it short. `start` = 'L' carries on from the last one. */
function curve(pts: readonly Xy[], start: 'M' | 'L' = 'M', grid = 0.5): string {
  const snap = (v: number): number => Math.round(v / grid) * grid;
  const at = (i: number): Xy => pts[clamp(i, 0, pts.length - 1)] as Xy;
  let [x, y] = [snap(at(0)[0]), snap(at(0)[1])];
  let d = `${start}${join([x, y])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const [dx, dy] = [snap(c[0] - x), snap(c[1] - y)];
    const lead = i ? [] : [(c[0] - a[0]) / 6, (c[1] - a[1]) / 6];
    d += `${i ? 's' : 'c'}${join([...lead, c[0] - (e[0] - b[0]) / 6 - x, c[1] - (e[1] - b[1]) / 6 - y, dx, dy].map(snap))}`;
    [x, y] = [x + dx, y + dy];
  }
  return d;
}

/** Pointed at both ends, long or short in the point. */
const lens: Shape = (u) => Math.sin(Math.PI * clamp(u)) ** 0.75;
const petal: Shape = (u) => Math.sin(Math.PI * clamp(u)) ** 0.42;

/** One stroke of a brush that swells and tapers by `shape`, as a closed path to fill. */
function brush(pts: readonly Xy[], width: number, shape: Shape = lens, grid = 1): string {
  const last = pts.length - 1;
  const side = (m: 1 | -1): Xy[] =>
    pts.map(([x, y], i): Xy => {
      const [a, b] = [pts[Math.max(0, i - 1)] as Xy, pts[Math.min(last, i + 1)] as Xy];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const h = (m * width * shape(i / last)) / 2;
      return [x + ((b[1] - a[1]) / len) * h, y - ((b[0] - a[0]) / len) * h];
    });
  return `${curve(side(1), 'M', grid)}${curve(side(-1).reverse(), 'L', grid)}Z`;
}

/** A leaf from `a` to `b` whose two edges pass through `m` and `q`: the cheapest highlight there is. */
const leaf = (a: Xy, b: Xy, m: Xy, q: Xy): string => {
  const to = (from: Xy, via: Xy, end: Xy): string => `q${join([2 * via[0] - (3 * from[0] + end[0]) / 2, 2 * via[1] - (3 * from[1] + end[1]) / 2, end[0] - from[0], end[1] - from[1]].map(Math.round))}`;
  return `M${join(a.map(Math.round))}${to(a, m, b)}${to(b, q, a)}Z`;
};

const fill = (d: string, color: string, opacity = 1): string => (d ? `<path d="${d}" fill="${color}"${opacity < 1 ? ` fill-opacity="${Math.round(opacity * 100) / 100}"` : ''}/>` : '');
const stroke = (d: string, color: string, width: number, opacity: number): string => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round"/>`;

// ---------------------------------------------------------------------------------------------
// Wet hair: where it runs
// ---------------------------------------------------------------------------------------------

/** Positions are written for a face 228 px wide at the brows, as an offset from the centre line and a stage y. */
const placer = ({ geo }: ArtContext): ((dx: number, y: number) => Xy) => {
  const k = geo.faceHalfWidthAt(452) / 228;
  const lift = geo.hairlineY - 330;
  return (dx, y) => [geo.cx + dx * k, y + lift];
};

/** The hairline and the silhouette of the crown, both from the middle to the ear. Hair is combed from one to the other. */
const HAIRLINE: readonly Xy[] = [[0, 315], [48, 313], [96, 320], [140, 337], [178, 364], [206, 402], [223, 450], [231, 512]];
const OUTLINE: readonly Xy[] = [[0, 156], [66, 163], [132, 187], [190, 226], [234, 284], [260, 352], [270, 424], [268, 500]];

const onLine = (pts: readonly Xy[], u: number): Xy => {
  const f = clamp(u) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  const at = (k: number): Xy => (k < 0 ? [-(pts[1] as Xy)[0], (pts[1] as Xy)[1]] : (pts[Math.min(pts.length - 1, k)] as Xy));
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return [cubic(a[0], b[0], c[0], d[0], f - i), cubic(a[1], b[1], c[1], d[1], f - i)];
};

/** How the crown is combed. */
interface Crown {
  /** Silhouette: extra px outwards. */
  puff: number;
  /** Sideways ripple of the comb marks in px, and how many waves from hairline to outline. */
  ripple: number;
  waves: number;
  marks: number;
}

/** A rope of wet hair, on the viewer's right; `left` gives the other side its own. */
interface Rope {
  pts: readonly Xy[];
  half: number;
  /** 0 = in the shade behind, 1 = in front. */
  tone: number;
  /** Swing to each side and length of a turn, while it hangs loose and once it has wound up. */
  swing: readonly [loose: number, wound: number];
  turn: readonly [loose: number, wound: number];
  /** Where it starts to wind up and where it is wound, as a fraction of its length. */
  wind: readonly [from: number, to: number];
  /** Water drop hanging off the tip. */
  drop?: number;
  /** The root melts into the crown. */
  fade?: boolean;
}

interface WetStyle {
  crown: Crown;
  /** Half the outline of the hair behind her head: it fills every gap between the ropes. */
  mass: readonly Xy[];
  back: readonly Rope[];
  right: readonly Rope[];
  left: readonly Rope[];
  /** Ears that show: hair is tucked behind them. */
  ears: { left: boolean; right: boolean };
  /** Thin strands plastered to her face. */
  stuck: readonly Rope[];
}

const flip = (list: readonly Rope[]): Rope[] => list.map((k) => ({ ...k, pts: k.pts.map(([x, y]): Xy => [-x, y]) }));

const sleek = (pts: readonly Xy[], half: number, tone: number, drop?: number): Rope => ({ pts, half, tone, swing: [5, 7], turn: [330, 260], wind: [0.4, 1], drop, fade: true });
const wavy = (pts: readonly Xy[], half: number, tone: number, drop?: number): Rope => ({ pts, half, tone, swing: [9, 25], turn: [210, 92], wind: [0.42, 0.86], drop, fade: true });

/** Behind hair that hangs. */
const HANGING: readonly Xy[] = [[0, 300], [180, 320], [262, 440], [272, 600], [270, 760], [240, 900], [120, 930], [0, 930]];

const STRAIGHT: WetStyle = {
  mass: HANGING,
  crown: { puff: 0, ripple: 0, waves: 0, marks: 38 },
  ears: { left: true, right: true },
  stuck: [
    { ...sleek([[-20, 306], [-34, 326], [-62, 346], [-84, 368], [-82, 392]], 6, 1, 6), swing: [2, 3] },
    { ...sleek([[196, 380], [212, 430], [216, 510], [200, 590], [188, 640], [196, 672]], 7, 1), swing: [3, 4] },
  ],
  back: [
    ...[-150, -84, 84, 150].map((x) => sleek([[x, 600], [x * 1.04, 760], [x * 1.1, 960]], 40, 0.1)),
    ...[-230, 230].map((x) => sleek([[x, 480], [x * 1.05, 700], [x * 1.02, 960]], 40, 0)),
  ],
  right: [
    sleek([[84, 246], [184, 258], [248, 350], [276, 510], [290, 660], [306, 800], [298, 930], [312, 1046]], 28, 0.35, 11),
    sleek([[140, 296], [226, 330], [264, 440], [274, 560], [262, 690], [268, 830], [258, 960], [272, 1090]], 30, 0.6),
    sleek([[196, 372], [240, 386], [262, 450], [266, 550], [246, 660], [232, 790], [238, 910], [224, 1018]], 28, 0.85, 12),
    sleek([[222, 440], [246, 450], [260, 510], [256, 590], [220, 680], [196, 780], [196, 880], [178, 968]], 22, 1, 10),
  ],
  left: flip([
    sleek([[84, 246], [184, 258], [248, 350], [278, 510], [298, 650], [294, 790], [312, 900], [300, 1010]], 29, 0.35, 12),
    sleek([[140, 296], [226, 330], [264, 440], [272, 560], [268, 700], [256, 840], [270, 970], [258, 1100]], 30, 0.6),
    sleek([[196, 372], [240, 386], [262, 450], [266, 550], [240, 670], [236, 790], [220, 900], [230, 990]], 27, 0.85, 10),
    sleek([[222, 440], [246, 450], [260, 510], [256, 590], [226, 690], [200, 790], [206, 860], [190, 930]], 21, 1, 11),
  ]),
};

const CURLY: WetStyle = {
  mass: HANGING,
  crown: { puff: 8, ripple: 5, waves: 1.3, marks: 30 },
  ears: { left: true, right: false },
  stuck: [
    { ...wavy([[-26, 306], [-44, 326], [-70, 344], [-84, 368], [-80, 396]], 6.5, 1, 6), swing: [3, 9], turn: [60, 34], wind: [0.3, 0.7] },
    { ...wavy([[-198, 380], [-216, 430], [-218, 500], [-206, 580], [-190, 640], [-196, 690]], 7.5, 1), swing: [4, 10], turn: [110, 44], wind: [0.5, 0.8] },
  ],
  back: [
    ...[-150, -84, 84, 150].map((x) => wavy([[x, 600], [x * 1.04, 760], [x * 1.1, 960]], 34, 0.1)),
    ...[-236, 236].map((x) => wavy([[x, 480], [x * 1.05, 700], [x * 1.02, 940]], 36, 0)),
  ],
  right: [
    wavy([[90, 246], [186, 258], [250, 350], [280, 500], [298, 670], [322, 820], [308, 950]], 27, 0.35, 11),
    wavy([[120, 280], [214, 300], [264, 410], [284, 560], [288, 710], [298, 860], [288, 1040]], 28, 0.5),
    wavy([[150, 306], [226, 336], [262, 440], [266, 570], [256, 730], [250, 890], [262, 1060]], 29, 0.75, 12),
    wavy([[184, 366], [230, 392], [246, 470], [238, 590], [222, 720], [220, 840], [206, 970]], 28, 0.95, 11),
  ],
  left: flip([
    wavy([[90, 246], [186, 258], [250, 350], [282, 500], [306, 670], [302, 820], [320, 990]], 27, 0.35, 12),
    wavy([[120, 280], [214, 300], [264, 410], [288, 560], [284, 710], [296, 850], [282, 960]], 28, 0.5),
    wavy([[160, 310], [232, 340], [268, 440], [276, 570], [256, 730], [262, 890], [248, 1050]], 30, 0.75, 11),
    wavy([[204, 392], [244, 402], [264, 460], [266, 560], [238, 680], [212, 810], [216, 940]], 27, 0.95, 11),
  ]),
};

/** One finger-defined coil: the same rope, wound tight from the root. */
const coil = (pts: readonly Xy[], tone: number, drop?: number, half = 16): Rope => ({ pts, half, tone, swing: [6, 17], turn: [88, 64], wind: [0, 0.24], drop });

/** Coils that lie over the crown: they leave the combed front at `from` and flop over the outline. */
type Over = readonly [u: number, from: number, up: number, out: number, tone: number];
const OVER: readonly Over[] = [
  [-0.9, 0.24, 26, 58, 0.36], [0.9, 0.24, 24, 60, 0.36], [-0.72, 0.3, 40, 68, 0.4], [0.72, 0.3, 42, 66, 0.4], [-0.55, 0.36, 54, 78, 0.44], [0.55, 0.36, 52, 80, 0.44],
  [-0.38, 0.42, 58, 86, 0.48], [0.39, 0.42, 60, 84, 0.48], [-0.22, 0.46, 60, 92, 0.52], [0.23, 0.46, 58, 94, 0.52], [-0.05, 0.5, 58, 88, 0.56], [0.07, 0.48, 62, 92, 0.54],
];
/** The row behind, between the others. */
const OVER_BACK: readonly Over[] = [[-0.8, 0.6, 50, 66, 0.3], [0.81, 0.6, 48, 68, 0.3], [-0.62, 0.6, 66, 70, 0.3], [0.63, 0.6, 68, 72, 0.3], [-0.45, 0.6, 80, 74, 0.3], [0.46, 0.6, 78, 76, 0.3], [-0.29, 0.6, 86, 72, 0.3], [0.3, 0.6, 88, 74, 0.3], [-0.14, 0.6, 92, 62, 0.3], [0.15, 0.6, 90, 62, 0.3], [0.02, 0.5, 104, 26, 0.3]];
const flopped = (list: readonly Over[]): Rope[] =>
  list.map(([u, from, up, out, tone]) => {
    const side = Math.sign(u);
    const [a, b] = [onLine(HAIRLINE, Math.abs(u)), onLine(OUTLINE, Math.abs(u))];
    const at = (t: number): Xy => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    const [root, mid, top] = [at(from), at(0.8), at(1)];
    const pts: Xy[] = [root, mid, [top[0] + out * 0.3, top[1] - up * 0.52], [top[0] + out * 0.85, top[1] - up * 0.42], [top[0] + out * 1.3, top[1] + up * 0.2], [top[0] + out * 1.42, top[1] + 58 + up * 0.4]];
    return coil(pts.map(([x, y]): Xy => [side * x, y]), tone);
  });
const COILY_SIDE: readonly Rope[] = [
  coil([[236, 330], [298, 366], [326, 450], [330, 550], [312, 640]], 0.35, 10),
  coil([[232, 356], [286, 410], [306, 510], [310, 620], [292, 726]], 0.55),
  coil([[230, 390], [270, 446], [284, 560], [284, 680], [262, 780]], 0.7, 11),
  coil([[226, 430], [252, 490], [258, 600], [252, 720], [230, 816]], 0.85),
  coil([[224, 462], [236, 530], [232, 630], [214, 730], [200, 800]], 1, 10),
];
const COILY_OTHER: readonly Rope[] = [
  coil([[236, 324], [300, 356], [330, 440], [332, 530], [318, 606]], 0.35),
  coil([[232, 350], [290, 404], [312, 500], [312, 610], [300, 700]], 0.55, 11),
  coil([[230, 384], [274, 440], [290, 550], [286, 670], [270, 760]], 0.7),
  coil([[226, 424], [254, 484], [264, 590], [254, 710], [240, 800]], 0.85, 10),
  coil([[224, 456], [236, 524], [234, 620], [220, 716], [198, 778]], 1),
];

const COILY: WetStyle = {
  mass: [[0, 122], [76, 128], [150, 156], [214, 210], [262, 286], [292, 380], [300, 480], [294, 590], [274, 690], [236, 776], [160, 830], [0, 850]],
  crown: { puff: 0, ripple: 3.6, waves: 3, marks: 28 },
  ears: { left: false, right: false },
  stuck: [{ ...coil([[-20, 306], [-40, 322], [-66, 342], [-78, 372]], 1, 6, 5.5), swing: [2, 7], turn: [30, 24] }],
  back: [
    ...flopped(OVER_BACK),
    ...[-190, -130, -84, 84, 130, 190].map((x) => coil([[x, 600], [x * 1.1, 720], [x * 1.04, 860]], 0.1, undefined, 17)),
    ...[-250, 250].map((x) => coil([[x, 480], [x * 1.1, 620], [x * 1.0, 780]], 0.1, undefined, 17)),
  ],
  right: [...flopped(OVER), ...COILY_SIDE],
  left: flip(COILY_OTHER),
};

const WET: Record<HairType, WetStyle> = { straight: STRAIGHT, curly: CURLY, coily: COILY };

// ---------------------------------------------------------------------------------------------
// Wet hair: how it is painted
// ---------------------------------------------------------------------------------------------

interface Tones {
  deep: string;
  /** Shadow cast on her face and robe: lilac, like the room. */
  cast: string;
  edge: string;
  body: string;
  lit: string;
  sheen: string;
  spec: string;
}

/** Water darkens hair: everything slides towards the shade and the line colour, and the lights go hard and bright. */
function tonesOf({ hair: h }: ArtContext): Tones {
  // The darker the hair, the more its lit strands borrow from the sheen: otherwise they vanish.
  const dark = 1 - clamp(luminance(h.base) / 0.2);
  return {
    deep: darken(h.line, 0.35),
    cast: mix(h.line, '#3B2A4E', 0.4),
    edge: mix(h.line, h.shade, 0.25),
    body: mix(h.shade, h.base, 0.25),
    lit: mix(mix(h.shade, h.base, 0.85), h.light, 0.1 + 0.55 * dark),
    sheen: mix(h.light, h.shine, 0.35 + 0.3 * dark),
    spec: mix(h.shine, '#FFF3E8', 0.5),
  };
}

/** A rope laid out on the stage: its spine with the swing added, addressable by length. */
interface Laid {
  len: number;
  /** Points between two lengths, `off` half widths to the side (negative = towards the light on the left). */
  line: (from: number, to: number, off: number, count: number) => Xy[];
  half: (s: number) => number;
  wound: (s: number) => number;
  /** Where it swings furthest to one side. */
  bends: number[];
  /** The whole outline. */
  body: string;
}

const STEP = 5;

function lay(rope: Rope, pt: (x: number, y: number) => Xy, phase: number): Laid {
  const ctl = rope.pts.map(([x, y]) => pt(x, y));
  const at = (i: number): Xy => ctl[clamp(i, 0, ctl.length - 1)] as Xy;
  const fine: Xy[] = [];
  for (let i = 0; i < ctl.length - 1; i++)
    for (let k = 0; k < 14; k++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      fine.push([cubic(a[0], b[0], c[0], d[0], k / 14), cubic(a[1], b[1], c[1], d[1], k / 14)]);
    }
  fine.push(at(ctl.length - 1));
  // Walk the spine in even steps, then push each step sideways by the swing.
  const spine: Xy[] = [];
  let left = 0;
  for (let i = 0; i < fine.length - 1; i++) {
    const [a, b] = [fine[i] as Xy, fine[i + 1] as Xy];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (; left < d; left += STEP) spine.push([lerp(a[0], b[0], left / d), lerp(a[1], b[1], left / d)]);
    left -= d;
  }
  const len = (spine.length - 1) * STEP;
  const wound = (s: number): number => ease((s / len - rope.wind[0]) / (rope.wind[1] - rope.wind[0]));
  const bends: number[] = [];
  let turn = phase;
  const path = spine.map(([x, y], i): Xy => {
    const s = i * STEP;
    const w = wound(s);
    const [a, b] = [spine[Math.max(0, i - 1)] as Xy, spine[Math.min(spine.length - 1, i + 1)] as Xy];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [tx, ty] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const before = turn;
    turn += (Math.PI * 2 * STEP) / lerp(rope.turn[0], rope.turn[1], w);
    if (Math.floor(before / Math.PI - 0.5) !== Math.floor(turn / Math.PI - 0.5)) bends.push(s);
    const swing = lerp(rope.swing[0], rope.swing[1], w) * ease(s / 110) * (1 - 0.45 * ease((s - len + 90) / 90));
    const [across, along] = [swing * Math.sin(before), 0.3 * w * swing * Math.cos(before)];
    return [x + ty * across + tx * along, y - tx * across + ty * along];
  });
  const half = (s: number): number => rope.half * lerp(1, 0.8, wound(s)) * (0.08 + 0.92 * ease(s / Math.min(130, rope.half * 5))) * clamp((len - s) / lerp(Math.min(190, len * 0.4), rope.half * 5, wound(len * 0.7))) ** 0.62;
  // `off` < 0 is always the side that faces left, whichever way the hair runs.
  const m = (ctl[ctl.length - 1] as Xy)[1] >= (ctl[1] as Xy)[1] ? 1 : -1;
  const spot = (s: number, off: number): Xy => {
    const f = clamp(s / STEP, 0, path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(f));
    const [a, b] = [path[i] as Xy, path[i + 1] as Xy];
    const [p, q] = [path[Math.max(0, i - 1)] as Xy, path[Math.min(path.length - 1, i + 2)] as Xy];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const h = off * half(s);

    return [lerp(a[0], b[0], f - i) + (m * h * (q[1] - p[1])) / l, lerp(a[1], b[1], f - i) - (m * h * (q[0] - p[0])) / l];
  };
  const stops: number[] = [];
  for (let s = 0; s < len; s += clamp(lerp(rope.turn[0], rope.turn[1], wound(s)) / 5, 11, 42)) stops.push(s);
  stops.push(len);
  const body = `${curve(stops.map((s) => spot(s, -1)))}${curve(stops.map((s) => spot(s, 1)).reverse(), 'L')}Z`;
  return { len, bends, half, wound, body, line: (from, to, off, count) => Array.from({ length: count + 1 }, (_, i) => spot(lerp(from, to, count ? i / count : 0), off)) };
}

/** One rope: shadow on what is behind it, a dark body, the far side of its turns, then combed strands and hard wet lights. */
function paintRope(rope: Rope, r: Laid, t: Tones, rand: Rand, id: string, within = ''): string {
  const { len, bends } = r;
  const dim = 0.35 + 0.65 * rope.tone;
  const spine = within ? curve(r.line(Math.min(120, rope.half * 5), len * 0.86, 0.25, Math.max(5, Math.round(len / 48))), 'M', 1) : '';
  /** A streak inside half a turn, between two offsets. */
  const streak = (a: number, b: number, o1: number, o2: number): string => leaf(r.line(a, a, (o1 + o2) / 2, 0)[0] as Xy, r.line(b, b, (o1 + o2) / 2, 0)[0] as Xy, r.line((a + b) / 2, 0, o1, 0)[0] as Xy, r.line((a + b) / 2, 0, o2, 0)[0] as Xy);
  let [far, rim, mid, lit, dark, sheen, spec] = ['', '', '', '', '', '', ''];

  // From bend to bend: the half that leans towards the lamp is lit, the other falls into shade.
  const stops = [0, ...bends, len];
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, b] = [stops[i] as number, stops[i + 1] as number];
    if (b - a < 14) continue;
    const m = (a + b) / 2;
    const w = r.wound(m);
    const [p, q] = r.line(a, b, 0, 1) as [Xy, Xy];
    const faces = q[0] < p[0];
    const wide = 2 * r.half(m);
    if (w > 0.5 && !faces) {
      far += streak(a + 2, b - 2, -1.15, 0.75);
      rim += streak(lerp(a, b, 0.2), lerp(a, b, 0.8), -0.5, -0.05);
      continue;
    }
    mid += brush(r.line(a - 3, b + 3, w > 0.5 ? -0.05 : -0.22, Math.max(3, Math.round((b - a) / 45))), wide * (w > 0.5 ? 0.86 : 0.62), w > 0.5 ? petal : lens);
    if (w > 0.35) {
      dark += curve(r.line(lerp(a, b, 0.12), lerp(a, b, 0.8), 0.34, 2), 'M', 1);
      lit += streak(lerp(a, b, 0.1), lerp(a, b, 0.9), -0.82, 0.2);
      sheen += streak(lerp(a, b, 0.2), lerp(a, b, 0.84), -0.7, -0.24);
      spec += streak(lerp(a, b, 0.3), lerp(a, b, 0.74), -0.6, -0.36);
    }
  }
  // Loose hair clings together in strands that run on for a long way.
  const loose = len * (rope.wind[0] + (rope.wind[1] - rope.wind[0]) * (rope.swing[1] > 12 ? 0.45 : 1));
  const run = (off: number, from: number, long: number, w: number): string => {
    const to = Math.min(loose, from + long);
    if (!w) return to - from < 30 ? '' : curve(r.line(from, to, off, Math.max(3, Math.round((to - from) / 62))), 'M', 1);
    return to - from < 30 ? '' : brush(r.line(from, to, off, Math.max(3, Math.round((to - from) / 62))), w);
  };
  for (const off of [-0.72, -0.34, 0.02, 0.4, 0.74]) for (let s = rand(10, 90); s < loose; s += rand(190, 320)) lit += run(off + rand(-0.08, 0.08), s, rand(130, 260), rope.half * rand(0.14, 0.24));
  for (const off of [-0.52, -0.14, 0.24, 0.62]) for (let s = rand(0, 60); s < loose; s += rand(160, 260)) dark += run(off + rand(-0.06, 0.06), s, rand(150, 300), 0);
  for (const [off, w] of [[-0.6, 0.2], [-0.24, 0.12], [0.16, 0.1]] as const)
    for (let s = rand(30, 130); s < loose; s += rand(150, 270)) sheen += run(off + rand(-0.06, 0.06), s, rand(70, 170), rope.half * w);
  for (let s = rand(60, 150); s < loose; s += rand(170, 260)) spec += run(-0.55 + rand(-0.05, 0.05), s, rand(60, 130), rope.half * 0.14);

  const [a, b] = r.line(0, 130, 0, 1) as [Xy, Xy];
  return (
    (within ? `<g clip-path="${url(within)}" fill="none" stroke="${t.cast}" stroke-linecap="round" stroke-opacity=".08"><path id="${id}s" d="${spine}" stroke-width="${num(rope.half * 1.5 + 2)}"/>${[8, 13, 19, 26].map((e) => `<use href="#${id}s" stroke-width="${num(rope.half * 1.5 + e * Math.min(1, rope.half / 22))}"/>`).join('')}</g>` : '') +
    (rope.fade ? linear(id, [{ o: 0, c: t.edge, a: 0 }, { o: 1, c: t.edge }], a[0], a[1], b[0], b[1], true) : '') +
    fill(r.body, rope.fade ? url(id) : t.edge) +
    fill(far, mix(t.edge, t.body, 0.75), dim) +
    fill(rim, t.lit, 0.55 * dim) +
    fill(mid, t.body, dim) +
    fill(lit, t.lit, 0.75 * dim) +
    (dark ? stroke(dark, t.deep, rope.half > 10 ? 1.8 : 1, 0.55) : '') +
    fill(sheen, t.sheen, 0.62 * dim) +
    fill(spec, t.spec, 0.85 * dim)
  );
}

/** A water drop hanging from a point, `r` px wide. */
function drop([x, y]: Xy, r: number, id: string): string {
  const d = `M${num(x)} ${num(y - r * 1.5)}c${join([r * 0.2, r * 0.9, r * 1.05, r * 1.4, r * 1.05, r * 2.2])}c${join([0, r * 0.62, -r * 0.46, r * 1.08, -r * 1.05, r * 1.08])}s${join([-r * 1.05, -r * 0.46, -r * 1.05, -r * 1.08])}c${join([0, -r * 0.8, r * 0.85, -r * 1.3, r * 1.05, -r * 2.2])}Z`;
  return (
    `<path d="${d}" fill="${url(id)}" stroke="#5FA9CC" stroke-opacity=".7" stroke-width="1.4"/>` +
    `<ellipse cx="${num(x - r * 0.36)}" cy="${num(y + r * 0.5)}" rx="${num(r * 0.2)}" ry="${num(r * 0.42)}" fill="#fff"/>` +
    `<path d="M${num(x + r * 0.62)} ${num(y + r * 0.7)}q${join([-r * 0.05, r * 0.5, -r * 0.5, r * 0.62])}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="${num(r * 0.18)}" stroke-linecap="round"/>`
  );
}
const dropPaint = (id: string): string => linear(id, [{ o: 0, c: '#E9FAFF' }, { o: 0.45, c: '#BFE8F7' }, { o: 1, c: '#7FC6E4' }]);

/** A comb mark on the crown: `u` = -1 (left ear) to 1 (right ear), `t` = 0 at the hairline to 1 at the outline. */
function combed(ctx: ArtContext, crown: Crown): (u: number, t0: number, t1: number, count: number) => Xy[] {
  const pt = placer(ctx);
  return (u, t0, t1, count) => {
    const side = Math.sign(u) || 1;
    const v = Math.abs(u);
    const [a, b] = [onLine(HAIRLINE, v), onLine(OUTLINE, Math.min(1, v * 1.04 + 0.05 * Math.sin(v * Math.PI)))];
    const [ox, oy] = [b[0] / 270, (b[1] - 440) / 280];
    return Array.from({ length: count + 1 }, (_, i) => {
      const t = lerp(t0, t1, count ? i / count : 0);
      // Hair rises off the hairline, then rolls over the head.
      const bow = Math.sin(Math.PI * clamp(t)) * (6 + 16 * v);
      const wave = crown.ripple * ease(t * 3) * Math.sin(t * crown.waves * Math.PI * 2 + v * 3);
      const reach = crown.puff * ease(t);
      return pt(side * (lerp(a[0], b[0], t) + bow * 0.35 + ox * reach + wave * 0.6), lerp(a[1], b[1], t) - bow + oy * reach + wave * 0.5);
    });
  };
}

function crownArt(ctx: ArtContext, layer: string, style: WetStyle, t: Tones, rand: Rand): string {
  const { crown } = style;
  const comb = combed(ctx, crown);
  const us = Array.from({ length: 33 }, (_, i) => -1 + i / 16);
  const edge = (k: number, order: readonly number[]): Xy[] => order.map((u) => comb(u, k, k, 0)[0] as Xy);
  const cap = `${curve(edge(0, us))}${curve(edge(1, [...us].reverse()), 'L')}Z`;
  const id = sid(ctx, layer, 'cap');
  const { cx, hairlineY } = ctx.geo;
  let [grooves, fine, lit, sheen, spec] = ['', '', '', '', ''];
  const n = crown.ripple ? 5 : 3;
  const gap = 1.94 / crown.marks;
  for (let i = 0; i < crown.marks; i++) {
    const u = -0.97 + gap * (i + rand(0.3, 0.7));
    lit += brush(comb(u + gap * 0.5, rand(0.02, 0.12), rand(0.86, 1), n), rand(6, 12));
    grooves += brush(comb(u, rand(0, 0.06), rand(0.8, 1), n), rand(3, 5.4));
    if (i % 2) fine += curve(comb(u + gap * 0.45, rand(0.04, 0.3), rand(0.6, 1), n), 'M', 1);
    for (const o of [0.3, 0.72]) {
      const s = rand(0.12, 0.5);
      sheen += brush(comb(u + gap * (o + rand(-0.1, 0.1)), s, Math.min(0.96, s + rand(0.3, 0.55)), n), rand(1.8, 3.6));
    }
    // One wet band of light across the crown, broken up by the comb.
    const s = rand(0.34, 0.46);
    if (rand() < 0.8) spec += brush(comb(u + gap * rand(0.4, 0.65), s - 0.04, s + rand(0.2, 0.42), n), rand(2.4, 5));
  }
  // The hairline: a soft edge, so hair grows out of skin instead of sitting on it.
  const hairline = curve(edge(0.01, us), 'M', 1);
  return (
    `<defs>${radial(id, [{ o: 0, c: t.edge }, { o: 0.45, c: t.body }, { o: 0.72, c: t.body }, { o: 1, c: t.edge }], cx - 20, hairlineY + 90, 290, undefined, undefined, true)}</defs>` +
    [[11, 0.1], [7, 0.16], [3.5, 0.3]].map(([w = 0, o = 0]) => stroke(hairline, t.edge, w, o)).join('') +

    fill(cap, url(id)) +
    fill(lit, t.lit, 0.55) +
    fill(grooves, t.deep, 0.62) +
    stroke(fine, t.deep, 1.4, 0.55) +
    fill(sheen, t.sheen, 0.5) +
    fill(spec, t.spec, 0.85)
  );
}

/** Warm soft shadow under the hairline, on the face only. */
function hairlineShadow(ctx: ArtContext, layer: string, style: WetStyle): string {
  const comb = combed(ctx, style.crown);
  const d = curve(Array.from({ length: 21 }, (_, i) => comb(-1 + i / 10, 0, 0, 0)[0] as Xy), 'M', 1);
  const [id, clip] = [sid(ctx, layer, 'cast'), sid(ctx, layer, 'face')];
  return (
    `<defs><path id="${id}" d="${d}"/><clipPath id="${clip}"><path d="${ctx.geo.face.d}"/></clipPath></defs>` +
    `<g clip-path="${url(clip)}" fill="none" stroke="${ctx.skin.deep}" stroke-opacity=".05" stroke-linecap="round">${[44, 38, 32, 26, 20, 14, 9].map((w) => `<use href="#${id}" stroke-width="${w}"/>`).join('')}</g>`
  );
}

/** Everything except the ears that show: ropes run on behind them. */
function behindEars(ctx: ArtContext, layer: string, style: WetStyle, shade = tonesOf(ctx).deep): { defs: string; attr: string; shade: string } {
  const shown = (['left', 'right'] as const).filter((s) => style.ears[s]).map((s) => ctx.geo.ears[s]);
  if (!shown.length) return { defs: '', attr: '', shade: '' };
  const ears = shown.map((e) => e.d);
  // The outer rim only: the ear's inner edge lies on the cheek.
  const rim = shown.map((e) => curve(e.poly.slice(5, -8).filter((_, i) => i % 3 === 0).map((p): Xy => [p.x, p.y]))).join('');
  const id = sid(ctx, layer, 'ears');
  return {
    defs: `<clipPath id="${id}"><path d="M0 0H900V1200H0Z${ears.join('')}" clip-rule="evenodd"/></clipPath>`,
    attr: ` clip-path="${url(id)}"`,
    shade: `<g fill="none" stroke="${shade}" stroke-opacity=".2" stroke-linecap="round">${[6, 12, 20].map((w) => `<path d="${rim}" stroke-width="${w}"/>`).join('')}</g>`,
  };
}

/** A half outline, top middle to bottom middle, closed on the other side. */
const both = (half: readonly Xy[]): Xy[] => [...half, ...half.slice(1, -1).reverse().map(([x, y]): Xy => [-x, y])];

/** Where ropes may drop a shadow: on hair, on the face and on the robe, never on the wall. */
const SHADOWED: readonly (readonly Xy[])[] = [
  [[0, 170], [66, 174], [130, 196], [186, 236], [228, 292], [252, 356], [262, 430], [264, 560], [258, 700], [250, 800], [0, 800]],
  [[0, 860], [150, 880], [190, 896], [262, 950], [330, 1010], [350, 1130], [0, 1130]],
];

function wetFront(ctx: ArtContext): string {
  const layer = 'hairFrontWet';
  const style = WET[ctx.hair.type];
  const [t, rand, pt] = [tonesOf(ctx), seeded(7), placer(ctx)];
  const ears = behindEars(ctx, layer, style);
  const water = sid(ctx, layer, 'water');
  const within = sid(ctx, layer, 'within');
  const ropes = [...style.left, ...style.right].map((k, i) => ({ k, r: lay(k, pt, i * 1.7) }));
  ropes.sort((a, b) => a.k.tone - b.k.tone);
  const drops = [...ropes, ...style.stuck.map((k, i) => ({ k, r: lay(k, pt, i * 2) }))].filter(({ k }) => k.drop).map(({ k, r }) => { const [x, y] = r.line(r.len, r.len, 0, 0)[0] as Xy; return drop([x, y + 2], k.drop ?? 10, water); }).join('');
  return (
    `<defs>${ears.defs}${dropPaint(water)}<clipPath id="${within}">${SHADOWED.map((half) => `<path d="${curve(both(half).map(([x, y]) => pt(x, y)))}Z"/>`).join('')}</clipPath></defs>` +
    hairlineShadow(ctx, layer, style) +
    `<g${ears.attr}>` +
    crownArt(ctx, layer, style, t, rand) +
    ropes.map(({ k, r }, i) => paintRope(k, r, t, rand, sid(ctx, layer, `r${i}`), within)).join('') +
    ears.shade +
    '</g>' +
    style.stuck.map((k, i) => paintRope(k, lay(k, pt, i * 2), t, rand, sid(ctx, layer, `s${i}`), within)).join('') +
    drops
  );
}

function wetBack(ctx: ArtContext): string {
  const style = WET[ctx.hair.type];
  const [t, rand, pt] = [tonesOf(ctx), seeded(3), placer(ctx)];
  return fill(`${curve(both(style.mass).map(([x, y]) => pt(x, y)))}Z`, t.deep) + style.back.map((k, i) => paintRope(k, lay(k, pt, i * 1.3), t, rand, sid(ctx, 'hairBackWet', `r${i}`))).join('');
}

// ---------------------------------------------------------------------------------------------
// Foam and conditioner
// ---------------------------------------------------------------------------------------------

/** Foam: white in the light, the room's lilac blue in the folds. */
const SUDS = { light: '#FFFFFF', body: '#E9EDFD', shade: '#BFC6EE', fold: '#9A93D6' };

type Puff = readonly [dx: number, y: number, r: number];

/** The big puffs of the cloud: over the crown, then down both sides. Small ones grow on their rims. */
const PILE: readonly Puff[] = [
  [-84, 168, 72], [92, 164, 74], [-172, 186, 80], [180, 182, 78], [4, 176, 76], [-256, 246, 74], [262, 242, 76], [-112, 226, 70], [116, 224, 72], [2, 226, 64],
  [-316, 330, 58], [326, 326, 60], [-222, 290, 68], [226, 288, 68], [-268, 372, 70], [272, 370, 72], [-338, 420, 56], [342, 414, 54], [-276, 452, 72], [282, 450, 70],
  [-344, 510, 54], [346, 504, 58], [-268, 530, 70], [272, 532, 68], [-324, 596, 56], [328, 594, 52], [-264, 606, 62], [268, 604, 64], [-294, 662, 44], [292, 664, 46],
];
/** Rolls along the hairline, never lower than the top of the forehead. */
const ROLLS: readonly Puff[] = [[-160, 268, 52], [-204, 306, 38], [-108, 278, 30], [66, 250, 56], [-52, 252, 52], [8, 284, 28], [152, 270, 50], [112, 290, 26], [-82, 296, 20], [204, 304, 40], [-132, 306, 22], [36, 298, 17], [174, 312, 22]];
/** Suds on the move: [dx, top, width, length]. */
const DRIPS: ReadonlyArray<readonly [dx: number, y: number, w: number, long: number]> = [[-296, 676, 30, 78], [-250, 640, 22, 62], [306, 684, 28, 64], [258, 650, 24, 92], [-26, 286, 20, 48]];

/** A soap bubble: a clear ball with a rainbow rim and two glints. */
const soap = (x: number, y: number, r: number, paint: string): string =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${paint}" stroke="#fff" stroke-opacity=".85" stroke-width="${num(Math.max(1, r * 0.08))}"/>` +
  `<path d="M${join([x - r * 0.66, y - r * 0.08])}q${join([r * 0.04, -r * 0.5, r * 0.5, -r * 0.6])}" fill="none" stroke="#fff" stroke-width="${num(r * 0.17)}" stroke-linecap="round"/>` +
  `<circle cx="${num(x + r * 0.42)}" cy="${num(y + r * 0.44)}" r="${num(r * 0.1)}" fill="#fff"/>`;

/** The silly bit: a soft-serve swirl, bottom roll first, each with its own shaded underside. */
const SWIRL: readonly string[] = [
  'M-158 150C-168 108 -108 104 -4 98C100 92 164 106 162 146C160 192 -146 196 -158 150Z',
  'M-108 112C-118 74 -66 66 2 60C74 54 116 68 114 102C112 142 -98 148 -108 112Z',
  'M-66 72C-74 42 -34 36 -10 24C10 14 16 1 40 4C66 8 70 32 50 38C40 41 32 34 36 27C28 38 38 48 52 53C74 62 76 84 50 92C8 104 -60 100 -66 72Z',
];
/** Where each roll tucks under the one above, and the curl of the tip. */
const SWIRL_FOLDS = ['M-124 132C-60 150 66 146 126 118', 'M-74 88C-22 106 44 100 84 76', 'M36 27C28 38 38 48 52 53'];

/** A cloud of shampoo foam on the wild hair: a turban with a soft-serve swirl on top and a beard of suds down each side. */
function foam(ctx: ArtContext): string {
  const layer = 'hairFoam';
  const rand = seeded(12);
  const { cx } = ctx.geo;
  const id = (name: string): string => sid(ctx, layer, name);
  const { light, body, shade, fold } = SUDS;
  // Lit from the upper left: that side of every puff melts into its neighbours, the other side folds away.
  const puffs = [0, 1, 2, 3, 4].map((k) =>
    radial(id(`p${k}`), [{ o: 0, c: light }, { o: 0.42 - k * 0.07, c: mix(light, body, k * 0.08) }, { o: 0.68 - k * 0.04, c: mix(light, body, 0.7 + k * 0.07) }, { o: 0.86, c: mix(body, k % 2 ? '#D3C4F2' : shade, 0.6 + k * 0.1) }, { o: 1, c: mix(k % 2 ? '#C5AEE8' : shade, fold, 0.25 + k * 0.14) }], 0.36, 0.3, 0.76),
  );
  const rims = radial(id('soap'), [{ o: 0, c: light, a: 0.05 }, { o: 0.62, c: '#E8DCFF', a: 0.18 }, { o: 0.84, c: '#B9E8F0', a: 0.5 }, { o: 1, c: '#F6B4D6', a: 0.75 }]);
  const paint = (dx: number, y: number): string => url(id(`p${Math.round(clamp(1.1 + dx / 210 + (y - 200) / 260 + rand(-0.4, 0.4), 0, 4))}`));
  const puff = ([dx, y, r]: Puff): string => `<circle cx="${num(cx + dx)}" cy="${num(y)}" r="${num(r)}" fill="${paint(dx, y)}"/>`;
  // Small puffs on the rims of the big ones: outwards and downwards, never towards her face.
  const crumbs = ([dx, y, r]: Puff): Puff[] =>
    Array.from({ length: 5 }, (_, i): Puff => {
      const a = Math.PI * (0.06 + 0.2 * i + rand(-0.06, 0.06));
      const size = r * rand(0.22, 0.44);
      return [dx + Math.cos(a) * (r - size * 0.5), y + Math.sin(a) * (r - size * 0.5), size];
    }).filter(([x, v, s]) => v < 240 || Math.abs(x) - s > 206);
  const drip = ([dx, y, w, long]: (typeof DRIPS)[number]): string => {
    const [x, h] = [cx + dx, w / 2];
    const d = `M${join([x - h * 0.8, y])}c${join([0, long * 0.4, -h * 0.5, long * 0.55, -h * 0.5, long - h])}c${join([0, h * 1.9, h * 2.6, h * 1.9, h * 2.6, 0])}c${join([0, -long * 0.3, -h * 0.6, -long * 0.6, -h * 0.5, -long + h])}Z`;
    return `<path d="${d}" fill="${url(id('swirl'))}"/><path d="M${join([x - h * 0.62, y + long - h * 1.7])}q${join([-h * 0.12, h * 0.9, h * 0.4, h * 1.1])}" fill="none" stroke="#fff" stroke-width="${num(h * 0.26)}" stroke-linecap="round"/>`;
  };
  /** Contact shadow of the suds on her forehead and hair. */
  const cast = [[0, 14, 3], [0, 9, 2], [0, 4, 1]].map(([, down = 0, grow = 0]) => ROLLS.map(([dx, y, r]) => `<circle cx="${num(cx + dx)}" cy="${num(y + down)}" r="${num(r + grow)}"/>`).join('')).map((c) => `<g fill="${ctx.skin.deep}" fill-opacity=".1">${c}</g>`).join('');
  const heap = (list: readonly Puff[]): string => [...list].sort((a, b) => a[1] - b[1]).map((q) => puff(q) + crumbs(q).map(puff).join('')).join('');
  const swirl =
    `<g transform="translate(${cx} 9) scale(1.2 1.12)">` +
    SWIRL.map((d, i) => `<path d="${d}" fill="none" stroke="${shade}" stroke-opacity=".5" stroke-width="5"/><path d="${d}" fill="${url(id('swirl'))}"/>${[9, 5.5, 2.5].map((w) => `<path d="${SWIRL_FOLDS[i] ?? ''}" fill="none" stroke="${fold}" stroke-opacity=".22" stroke-width="${w}" stroke-linecap="round"/>`).join('')}`).join('') +
    '</g>';
  // Froth: tiny bubbles crowding on the puffs.
  let froth = '';
  for (let i = 0; i < 150; i++) {
    const [dx, y, r] = PILE[Math.floor(rand(0, PILE.length))] as Puff;
    const a = rand(0, Math.PI * 2);
    const d = r * rand(0.3, 0.9);
    const [x, v, s] = [dx + Math.cos(a) * d, y + Math.sin(a) * d, rand(2, 6.5)];
    if (v < 250 || Math.abs(x) > 214) froth += `<circle cx="${num(cx + x)}" cy="${num(v)}" r="${num(s)}"/>`;
  }
  const balls: readonly Puff[] = [[-214, 214, 19], [-120, 158, 12], [86, 196, 16], [232, 262, 21], [-262, 420, 17], [300, 398, 13], [-300, 556, 21], [262, 566, 18], [-46, 232, 10], [330, 480, 9], [-338, 344, 11], [-372, 250, 17], [384, 340, 21], [-392, 470, 10], [362, 684, 15], [-344, 712, 12], [250, 78, 15], [-232, 96, 20], [-268, 136, 8], [300, 128, 9]];
  return (
    `<defs>${puffs.join('')}${rims}${linear(id('swirl'), [{ o: 0, c: light }, { o: 0.38, c: light }, { o: 0.66, c: body }, { o: 0.88, c: shade }, { o: 1, c: mix(shade, fold, 0.5) }], 0.36, 0, 0.64, 1)}</defs>` +
    cast +
    heap(PILE.filter(([, y]) => y < 200)) +
    swirl +
    heap(PILE.filter(([, y]) => y >= 200 && y < 640)) +
    DRIPS.map(drip).join('') +
    heap(PILE.filter(([, y]) => y >= 640)) +
    ROLLS.map(puff).join('') +
    `<g fill="#fff" fill-opacity=".5" stroke="${fold}" stroke-opacity=".5" stroke-width="1">${froth}</g>` +
    balls.map(([dx, y, r]) => soap(cx + dx, y, r, url(id('soap')))).join('')
  );
}

/** Conditioner: strawberry milk with a pearl sheen. */
const MILK = { deep: '#C97C98', shade: '#F2BAC6', body: '#FFE3E4', light: '#FFF8F1', pearl: '#FFFFFF' };

/** One ribbon of cream on each side of her head. */
interface Silk {
  /** How far over the crown it lies: 0 = hairline, 1 = outline. */
  t: number;
  /** Where it starts, past the middle on the other side. */
  start: number;
  half: number;
  /** The rope it follows down, and how much of its length it stays short of the tip. */
  rope: number;
  short: number;
  drop: boolean;
}
/** From the outside in. */
const SILK: readonly Silk[] = [
  { t: 0.86, start: -0.08, half: 16, rope: 0, short: 0.21, drop: true },
  { t: 0.67, start: -0.17, half: 17.5, rope: 1, short: 0.09, drop: true },
  { t: 0.46, start: -0.1, half: 19, rope: 2, short: 0.17, drop: true },
  { t: 0.24, start: -0.19, half: 16.5, rope: 3, short: 0.07, drop: true },
];

/** Conditioner smoothed through wet hair: long silky ribbons that sweep over the crown and run down each side. */
function cream(ctx: ArtContext): string {
  const style = WET[ctx.hair.type];
  const [rand, pt] = [seeded(31), placer(ctx)];
  const { deep, shade, body, light, pearl } = MILK;
  const under = tonesOf(ctx).deep;
  const coily = style.mass !== HANGING;
  // Coils stand further out, so their ribbons spread and one more reaches the outer row.
  const silks = coily ? [{ t: 1.04, start: -0.16, half: 13, rope: 0, short: 0.1, drop: true }, ...SILK.map((k) => ({ ...k, rope: k.rope + 1 }))] : SILK;
  const ribbons: string[] = [];
  let blobs = '';
  for (const [side, ropes] of [[-1, style.left], [1, style.right]] as const) {
    const down = coily ? ropes.slice(-5) : ropes;
    silks.forEach((k, i) => {
      const lane = down[Math.min(down.length - 1, k.rope)] as Rope;
      const { half } = k;
      const t = coily ? k.t * 1.24 : k.t + side * 0.035;
      const crown = [k.start, 0.02, 0.14, 0.27, 0.4, 0.54, 0.67].map((u): Xy => {
        const v = Math.abs(u);
        const [a, b] = [onLine(HAIRLINE, v), onLine(OUTLINE, v)];
        return [Math.sign(u) * side * lerp(a[0], b[0], t), lerp(a[1], b[1], t) + (i % 2 ? 3 : -3) * Math.sin(v * 14)];
      });
      const tail = lane.pts.filter(([, y]) => y > 455 + i * 12);
      const wound = lane.swing[1];
      const r = lay({ pts: [...crown, ...tail], half: half * (coily ? 0.86 : 1), tone: 1, swing: [3, clamp(wound * 0.7, 6, 13)], turn: [300, wound > 12 ? 118 : 240], wind: [0.42, 0.8] }, pt, i * 1.9 + side);
      const stop = r.len * (1 - k.short);
      const n = (from: number, to: number): number => Math.max(3, Math.round((to - from) / 54));
      const run = (from: number, to: number, off: number, w: number, shape = lens): string => brush(r.line(from, to, off, n(from, to)), w, shape);
      const silk: Shape = (u) => clamp(u * 12) ** 0.6 * clamp((1 - u) * 6) ** 0.55;
      const w = half * (coily ? 1.72 : 2);
      let [folds, lit, gloss] = ['', '', ''];
      for (const off of [0.42, 0.78, -0.1]) for (let s = rand(20, 90); s < stop - 90; s += rand(210, 330)) folds += run(s, Math.min(stop - 20, s + rand(150, 280)), off, half * rand(0.12, 0.22));
      for (let s = rand(10, 40); s < stop - 80; s += rand(170, 250)) lit += run(s, Math.min(stop - 14, s + rand(170, 260)), -0.3 + rand(-0.08, 0.08), half * rand(0.62, 0.86));
      for (const off of [-0.48, 0.14]) for (let s = rand(20, 80); s < stop - 60; s += rand(150, 260)) gloss += run(s, Math.min(stop - 20, s + rand(70, 170)), off + rand(-0.06, 0.06), half * (off < 0 ? 0.2 : 0.1));
      if (k.drop) {
        const [x, y] = r.line(stop, 0, 0, 0)[0] as Xy;
        blobs += dollop(x, y - 3, half * 0.62);
      }
      ribbons.push(
        // The outermost ribbon has only the wall behind it, so it casts nothing.
        (i ? fill(run(0, stop + 3, 0.16, w + 4, silk), mix(under, deep, 0.6), 0.4) : '') + fill(run(0, stop + 1, 0, w + 2, silk), mix(deep, shade, 0.4)) + fill(run(3, stop - 2, -0.04, w - 1, silk), body) + fill(folds, shade, 0.7) + fill(lit, light, 0.85) + fill(gloss, pearl, 0.95),
      );
    });
  }
  // Left and right take turns, so the ribbons cross over in the middle.
  const pairs = silks.length;
  const art = silks.map((_, i) => (i % 2 ? [i + pairs, i] : [i, i + pairs]).map((k) => ribbons[k] ?? '').join('')).join('') + blobs;
  const ears = behindEars(ctx, 'hairCream', style, deep);
  return ears.defs ? `<defs>${ears.defs}</defs><g${ears.attr}>${art}${ears.shade}</g>` : art;
}

/** A fat drop of cream at the end of a ribbon. */
const dollop = (x: number, y: number, r: number): string => {
  const { deep, shade, body, pearl } = MILK;
  const shape = (k: number, dx: number, dy: number, color: string): string => `<path d="M${join([x + dx, y + dy - r * 2.4 * k])}c${join([r * 0.5 * k, r * 1.1 * k, r * 1.15 * k, r * 1.5 * k, r * 1.1 * k, r * 2.5 * k])}c${join([0, r * 1.4 * k, -r * 2.2 * k, r * 1.4 * k, -r * 2.2 * k, 0])}c${join([0, -r * k, r * 0.6 * k, -r * 1.4 * k, r * 1.1 * k, -r * 2.5 * k])}Z" fill="${color}"/>`;
  return shape(1.2, 0, 0, deep) + shape(1.04, -r * 0.05, 0, shade) + shape(0.84, -r * 0.14, -r * 0.1, body) + `<ellipse cx="${num(x - r * 0.42)}" cy="${num(y + r * 0.1)}" rx="${num(r * 0.2)}" ry="${num(r * 0.44)}" fill="${pearl}"/>`;
};

const WET_BACK: Rect = { x: 40, y: 60, w: 820, h: 920 };
const WET_FRONT: Rect = { x: 40, y: 80, w: 820, h: 1040 };

export const hairWashLayers: LayerDef[] = [
  { id: 'hairBackWet', z: 12, bounds: () => WET_BACK, build: wetBack, uses: (c) => [c.hair] },
  { id: 'hairFrontWet', z: 82, bounds: () => WET_FRONT, build: wetFront, uses: (c) => [c.hair] },
  { id: 'hairFoam', z: 84, bounds: () => ({ x: 32, y: 0, w: 846, h: 776 }), build: foam, uses: (c) => [c.hair] },
  { id: 'hairCream', z: 85, bounds: () => ({ x: 70, y: 80, w: 760, h: 950 }), build: cream, uses: (c) => [c.hair] },
];

