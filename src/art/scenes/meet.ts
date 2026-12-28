/**
 * The meeting: a little lookout over the city at dusk, and Theo, the love of her life, who has
 * clearly had a very bad day too. Leaf in his hair, shirt buttoned one hole out and wearing his
 * coffee, odd socks, a plaster on his chin and a bouquet somebody sat on. He only has eyes for her.
 *
 * Theo stands in his own space, centred on `THEO.x`, and his face is drawn in units of the face rig
 * and scaled down, so it can be modelled like hers. Waiting and smitten share his clothes and legs;
 * the arms, the head and the bouquet move, and smitten he leans in from the hips. Everything is lit
 * from the upper left and falls into violet on the far side, like her.
 *
 * @author Krish Kowli
 */
import { darken, lighten, mix } from '../color';
import { FULL_STAGE } from '../layers/common';
import { linear, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, LayerDef, Rect } from '../types';

/** Where her full figure (the 900 x 1200 figure stage) is placed in this scene once they meet. */
export const HER_SPOT: { x: number; y: number; scale: number } = { x: -124, y: 125, scale: 0.88 };
/** How far to the left of that she starts, in stage px: a real walk, but with her whole face in the picture. */
export const WALK = 150;

/** Where he stands: his middle, and the ground both of them stand on. */
const THEO = { x: 652, ground: 1130 } as const;

type Mood = 'waiting' | 'smitten';

/** Waiting, the flowers are behind his back; smitten, he holds them out to her. */
const AREA: Record<Mood, Rect> = {
  waiting: { x: 440, y: 40, w: 456, h: 1114 },
  smitten: { x: 340, y: 40, w: 520, h: 1114 },
};

/* Colours ----------------------------------------------------------------------------------- */

const SKY = {
  top: '#6F62AE',
  high: '#9A83C6',
  mid: '#C9A0CE',
  low: '#F2B9BC',
  glow: '#FFD3A8',
  sun: '#FFE9C4',
  haze: '#D9A9C6',
  dusk: '#7E6AA8',
  stone: '#D8C3DA',
  stoneShade: '#A78DB8',
  floor: '#C4A6C8',
  bulb: '#FFDE9A',
  bulbCore: '#FFF8DF',
  leafDark: '#4C7470',
} as const;

const SKIN = {
  base: '#CF9A6C',
  light: '#E6B78A',
  highlight: '#F8D6AE',
  shade: '#A9694A',
  deep: '#74402F',
  dusk: '#8F5650',
  blush: '#E4604E',
  lip: '#C06F5C',
  lipDeep: '#87403A',
} as const;

const HAIR = { deep: '#1E1210', shade: '#33201A', base: '#4D3125', light: '#7C5239', shine: '#C08A5C' } as const;
const WOOL = { light: '#F8CD78', base: '#E5A440', shade: '#BD742C', deep: '#8A4B22', dusk: '#8E4A3A' } as const;
const SHIRT = { light: '#FFFFFF', base: '#E3ECF8', shade: '#AFBADB', deep: '#7C86B4', button: '#3E4676' } as const;
const DENIM = { light: '#8690C2', base: '#5F69A0', shade: '#454C7D', deep: '#30345E' } as const;
const SHOE = { light: '#C98254', base: '#9C5A38', shade: '#6D3A27', sole: '#FFF2DE', soleShade: '#D9BFA8' } as const;
const SOCK = { pink: '#FF8DB2', mint: '#7DE3CB' } as const;
const COFFEE = '#5E321A';

/** The evening light: warm from the lamp on the left, violet wherever it does not reach. */
const GLOW = '#FFE2B4';
const DUSK = '#4B2F6E';

/* Drawing kit ------------------------------------------------------------------------------- */

type Xy = readonly [x: number, y: number];
/** A point on a spine and half the thickness there. */
type Node = readonly [x: number, y: number, half: number];

const f = (v: number): string => String(Math.round(v * 10) / 10);
const xy = (p: Xy): string => `${f(p[0])} ${f(p[1])}`;

/** Small seeded generator, so every build is identical. */
function seeded(seed: number): (lo?: number, hi?: number) => number {
  let a = seed;
  return (lo = 0, hi = 1) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return lo + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo);
  };
}

/** Bell-shaped falloff: no visible core and no visible edge. */
const bell = (c: string, a = 1): Stop[] => [0, 0.2, 0.4, 0.6, 0.8, 1].map((o) => ({ o, c, a: a * (1 - o * o) ** 2 }));
const ramp = (...colors: string[]): Stop[] => colors.map((c, i) => ({ o: i / (colors.length - 1), c }));

/** Collects gradients and clips for one layer while its shapes are being drawn. */
class Paint {
  private readonly defs: string[] = [];
  private readonly made = new Map<string, string>();
  private count = 0;

  constructor(
    private readonly ctx: ArtContext,
    /** Short, because it is in every id: hundreds of them. */
    private readonly layer: string,
  ) {}

  private next(): string {
    return sid(this.ctx, this.layer, (this.count++).toString(36));
  }

  /** Linear gradient between two points in the current space. */
  lin(stops: readonly Stop[], x1: number, y1: number, x2: number, y2: number): string {
    const id = this.next();
    this.defs.push(linear(id, stops, x1, y1, x2, y2, true));
    return url(id);
  }

  /** The same, for many gradients that share their colours and differ only in where they run. */
  shared(key: string, stops: readonly Stop[], x1: number, y1: number, x2: number, y2: number): string {
    const base = this.once(key, (id) => linear(id, stops));
    const id = this.next();
    this.defs.push(`<linearGradient id="${id}" href="#${base}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    return url(id);
  }

  /** Draws `make()` once, then stamps it wherever it is needed again. */
  stamp(key: string, transform: string, make: () => string): string {
    return `<use href="#${this.once(key, (id) => `<g id="${id}">${make()}</g>`)}" transform="${transform}"/>`;
  }

  rad(stops: readonly Stop[], cx: number, cy: number, r: number): string {
    const id = this.next();
    this.defs.push(radial(id, stops, cx, cy, r, undefined, undefined, true));
    return url(id);
  }

  /** A shared definition, made the first time it is asked for. Returns its id. */
  once(key: string, make: (id: string) => string): string {
    let id = this.made.get(key);
    if (!id) {
      id = this.next();
      this.made.set(key, id);
      this.defs.push(make(id));
    }
    return id;
  }

  /** A gradient that fits whatever shape it fills. */
  fit(key: string, make: (id: string) => string): string {
    return url(this.once(key, make));
  }

  /** One soft airbrushed dab. */
  dab(color: string, cx: number, cy: number, rx: number, ry: number, a: number, deg = 0): string {
    const fill = this.fit(color, (id) => radial(id, bell(color)));
    return `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" fill-opacity="${a}"${deg ? ` transform="rotate(${f(deg)} ${f(cx)} ${f(cy)})"` : ''}/>`;
  }

  /** Clips `inner` to `d`. The speck keeps the group's box on the stage, which the preview renderer needs. */
  clip(d: string, inner: string): string {
    const id = this.next();
    this.defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`);
    return `<g clip-path="${url(id)}">${inner}</g>`;
  }

  /**
   * A lit volume: the shape, whatever is painted on it, and a shade that turns in from the edges.
   * `dx`, `dy` slide the shade away from the light, so one side stays bright. `glow` adds lamplight
   * along the edges that face it, `cast` a shadow of that strength just below.
   */
  form(d: string, fill: string, shade: string, o: { w?: number; a?: number; dx?: number; dy?: number; steps?: number; inner?: string; over?: string; glow?: number; cast?: number } = {}): string {
    const { w = 26, a = 0.6, dx = -5, dy = -4, steps = 6, inner = '', over = '', glow = 0, cast = 0 } = o;
    const id = this.next();
    const clip = this.next();
    this.defs.push(`<path id="${id}" d="${d}"/><clipPath id="${clip}"><use href="#${id}"/></clipPath>`);
    const each = 1 - (1 - a) ** (1 / steps);
    let rim = '';
    for (let i = 0; i < steps; i++) rim += `<use href="#${id}" stroke-width="${f(w * (1 - i / steps))}"/>`;
    let lit = '';
    for (let i = 1; glow && i <= 3; i++) lit += `<use href="#${id}" stroke-width="${f((w * i) / 7)}"/>`;
    if (lit) lit = `<g fill="none" stroke="${GLOW}" stroke-opacity="${(glow / 3).toFixed(3)}" transform="translate(${f(-dx * 0.5)} ${f(-dy * 0.5)})">${lit}</g>`;
    const below = cast ? `<use href="#${id}" fill="${shade}" fill-opacity="${cast}" transform="translate(1 2.4)"/>` : '';
    return `${below}<g clip-path="${url(clip)}"><use href="#${id}" fill="${fill}"/>${inner}<g fill="none" stroke="${shade}" stroke-opacity="${each.toFixed(3)}" transform="translate(${dx} ${dy})">${rim}</g>${lit}${over}</g>`;
  }

  wrap(body: string): string {
    return `<defs>${this.defs.join('')}</defs>${body}`;
  }
}

const shape = (d: string, fill: string, a = 1): string => `<path d="${d}" fill="${fill}"${a === 1 ? '' : ` fill-opacity="${a}"`}/>`;
const line = (d: string, color: string, w: number, a = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${a}" stroke-linecap="round" stroke-linejoin="round"/>`;
const disc = (x: number, y: number, r: number, fill: string, a = 1, ry = r): string =>
  `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(ry)}" fill="${fill}"${a === 1 ? '' : ` fill-opacity="${a}"`}/>`;
const group = (transform: string, inner: string): string => `<g transform="${transform}">${inner}</g>`;

/** Numbers joined with as few characters as SVG allows. */
const join = (vs: readonly number[]): string => vs.map((v, i) => { const t = f(v).replace(/^(-?)0\./, '$1.'); return i && !t.startsWith('-') ? ` ${t}` : t; }).join('');

/**
 * Smooth curve through points, carrying on from the first one. Every joint mirrors the handle before
 * it, so the short `s` command does most of the work. `grid` is the rounding step.
 */
function flow(pts: readonly Xy[], grid = 0.1): string {
  const at = (i: number): Xy => pts[Math.max(0, Math.min(pts.length - 1, i))] as Xy;
  const snap = (v: number): number => Math.round(v / grid) * grid;
  let [x, y] = [snap(at(0)[0]), snap(at(0)[1])];
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const [dx, dy] = [snap(c[0] - x), snap(c[1] - y)];
    const lead = i ? [] : [(c[0] - a[0]) / 6, (c[1] - a[1]) / 6];
    d += `${i ? 's' : 'c'}${join([...lead, c[0] - (e[0] - b[0]) / 6 - x, c[1] - (e[1] - b[1]) / 6 - y, dx, dy].map(snap))}`;
    [x, y] = [snap(x + dx), snap(y + dy)];
  }
  return d;
}

const curve = (pts: readonly Xy[], grid = 0.1): string => `M${pts[0] ? xy([Math.round(pts[0][0] / grid) * grid, Math.round(pts[0][1] / grid) * grid]) : ''}${flow(pts, grid)}`;

/** Points beside a spine: `k` times its half thickness to the left of travel, plus `px`. */
function beside(nodes: readonly Node[], k: number, px = 0): Xy[] {
  return nodes.map(([x, y, w], i) => {
    const a = nodes[i - 1] ?? (nodes[i] as Node);
    const b = nodes[i + 1] ?? (nodes[i] as Node);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const off = w * k + px;
    return [x + ((b[1] - a[1]) / len) * off, y - ((b[0] - a[0]) / len) * off];
  });
}

/** A limb, a lock of hair or a stem: a spine with a thickness, round at the ends unless they come to a point. */
function tube(nodes: readonly Node[], grid = 0.1): string {
  const snapped = (pts: Xy[]): Xy[] => pts.map(([x, y]) => [Math.round(x / grid) * grid, Math.round(y / grid) * grid]);
  const left = snapped(beside(nodes, 1));
  const right = snapped(beside(nodes, -1).reverse());
  const cap = (n: Node, to: Xy): string => (n[2] > 0.4 ? `A${f(n[2])} ${f(n[2])} 0 0 1 ${xy(to)}` : `L${xy(to)}`);
  return `${curve(left, grid)}${cap(nodes[nodes.length - 1] as Node, right[0] as Xy)}${flow(right, grid)}${cap(nodes[0] as Node, left[0] as Xy)}Z`;
}

/** The same in his head, which is drawn large and shrunk: whole units are fine enough. */
const wisp = (nodes: readonly Node[]): string => tube(nodes, 1);

/** The spine resampled from `t0` to `t1` (0 to 1), smooth in position and thickness. */
function along(nodes: readonly Node[], t0 = 0, t1 = 1, count = 8): Node[] {
  const at = (i: number): Node => nodes[Math.max(0, Math.min(nodes.length - 1, i))] as Node;
  return Array.from({ length: count + 1 }, (_, i) => {
    const u = (t0 + ((t1 - t0) * i) / count) * (nodes.length - 1);
    const s = Math.min(nodes.length - 2, Math.floor(u));
    const t = u - s;
    const [a, b, c, e] = [at(s - 1), at(s), at(s + 1), at(s + 2)];
    const axis = (k: 0 | 1 | 2): number =>
      0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t * t * t);
    return [axis(0), axis(1), Math.max(0, axis(2))];
  });
}

/** Folds in cloth: short curved strokes that come to a point, as `[x0, y0, x1, y1, sag]`. */
const creases = (list: readonly (readonly [number, number, number, number, number])[], half: number): string =>
  list.map(([x0, y0, x1, y1, sag]) => tube([[x0, y0, 0], [x0 + (x1 - x0) * 0.35, y0 + (y1 - y0) * 0.35 + sag * 0.9, half], [x0 + (x1 - x0) * 0.7, y0 + (y1 - y0) * 0.7 + sag * 0.8, half * 0.8], [x1, y1, 0]])).join('');

/** Points on a cubic curve. */
const bezier = (a: Xy, b: Xy, c: Xy, e: Xy, count = 10): Xy[] =>
  Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const u = 1 - t;
    const axis = (k: 0 | 1): number => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * e[k];
    return [axis(0), axis(1)];
  });

/* Flowers ----------------------------------------------------------------------------------- */

const PETAL = { magenta: '#E0407C', coral: '#FF7F7A', peach: '#FFB389', cream: '#FFF1DA', lilac: '#9A77D1' } as const;

/** A plump garden rose: three rings of cupped petals around a swirl. */
function rose(p: Paint, x: number, y: number, r: number, color: string, turn = 0, squash = 1): string {
  const k = r / 20;
  return p.stamp(`rose${color}`, `translate(${f(x)} ${f(y)}) scale(${k.toFixed(2)} ${(k * squash).toFixed(2)}) rotate(${turn})`, () => {
    const petal = p.fit(`petal${color}`, (id) =>
      radial(id, [{ o: 0, c: darken(mix(color, PETAL.magenta, 0.25), 0.16) }, { o: 0.55, c: color }, { o: 0.9, c: lighten(color, 0.32) }, { o: 1, c: lighten(color, 0.5) }], 0.5, 0.62, 0.62),
    );
    const ring = (count: number, reach: number, rx: number, phase: number): string =>
      Array.from({ length: count }, (_, i) => `<ellipse cy="${-reach}" rx="${rx}" ry="${f(rx * 0.82)}" transform="rotate(${f(((i + phase) / count) * 360)})"/>`).join('');
    const dark = darken(mix(color, PETAL.magenta, 0.4), 0.28);
    return `<circle r="14" fill="${dark}"/><g fill="${petal}">${ring(5, 10, 10.4, 0)}${ring(4, 5.4, 8.4, 0.4)}<circle r="6"/></g>${line('M4 -1C3 -5 -5 -4 -4 1C-3 4 2 3.5 1.5 0.5', dark, 1.5, 0.75)}`;
  });
}

function daisy(p: Paint, x: number, y: number, r: number, turn = 0, petal = '#FFFFFF', shade = '#E6D9EE'): string {
  return p.stamp(`daisy${petal}`, `translate(${f(x)} ${f(y)}) scale(${(r / 20).toFixed(2)}) rotate(${turn})`, () => {
    const one = 'M4 0C10 6 20 5 20 0C20 -5 10 -6 4 0Z';
    const ring = (color: string, phase: number): string => `<g fill="${color}">${Array.from({ length: 9 }, (_, i) => `<path d="${one}" transform="rotate(${(i + phase) * 40})"/>`).join('')}</g>`;
    return ring(shade, 0.5) + ring(petal, 0) + disc(0, 0, 6.4, '#F2A93B') + disc(-1.4, -1.6, 3.6, '#FFD56B');
  });
}

/** What is left of a daisy after somebody sat on it: two petals and its pride. */
const baldDaisy = (x: number, y: number, r: number): string =>
  group(`translate(${x} ${y}) rotate(24)`, `<ellipse cx="${f(-r * 0.66)}" cy="${f(-r * 0.1)}" rx="${f(r * 0.44)}" ry="${f(r * 0.2)}" fill="#FFFFFF"/><ellipse cx="${f(r * 0.3)}" cy="${f(-r * 0.62)}" rx="${f(r * 0.42)}" ry="${f(r * 0.2)}" fill="#F1E6F6" transform="rotate(-64 ${f(r * 0.3)} ${f(-r * 0.62)})"/>` + disc(0, 0, r * 0.36, '#F2A93B') + disc(-r * 0.07, -r * 0.08, r * 0.2, '#FFD56B'));

/** A leaf from its stem end, pointing along `deg`: dark at the stem, lit towards the tip. */
function leaf(p: Paint, x: number, y: number, len: number, deg: number, lit: string, dim: string, fat = 0.34): string {
  const w = len * fat;
  const half = (s: 1 | -1): string => `M0 0C${f(len * 0.18)} ${f(s * w)} ${f(len * 0.64)} ${f(s * w)} ${f(len)} 0Q${f(len * 0.5)} ${f(-w * 0.12)} 0 0Z`;
  const paint = (c: string): string => p.fit(`leaf${c}`, (id) => linear(id, [{ o: 0, c: mix(c, '#2F4A66', 0.45) }, { o: 0.45, c }, { o: 1, c: mix(c, '#FFF0C4', 0.3) }], 0, 0.4, 1, 0.6));
  return group(`translate(${f(x)} ${f(y)}) rotate(${f(deg)})`, shape(half(1), paint(dim)) + shape(half(-1), paint(lit)) + line(`M${f(len * 0.06)} 0Q${f(len * 0.5)} ${f(-w * 0.12)} ${f(len * 0.88)} 0`, lighten(lit, 0.35), Math.max(0.8, len * 0.02), 0.6));
}

/** Lavender: a stem with paired little bells. */
function sprig(p: Paint, x: number, y: number, len: number, deg: number, color: string): string {
  return p.stamp(`sprig${color}`, `translate(${f(x)} ${f(y)}) rotate(${deg}) scale(${(len / 100).toFixed(2)})`, () => {
    let bells = '';
    for (let i = 0; i < 6; i++) {
      const r = 8.5 - i * 0.8;
      for (const s of [-1, 1]) bells += `M${42 + i * 10} 0q${f(r * 0.4)} ${f(s * r * 1.9)} ${f(r * 1.9)} ${f(s * r * 1.5)}q${f(-r * 0.2)} ${f(-s * r * 1.5)} ${f(-r * 1.9)} ${f(-s * r * 1.5)}Z`;
    }
    return line('M0 0H100', '#5E8F74', 3.5) + shape(bells, color) + line('M46 -3H96', lighten(color, 0.45), 2.5, 0.7);
  });
}

/**
 * The bouquet, held at the origin and pointing up. Somebody sat on it: the right side is flat, the
 * paper is crumpled and one daisy has given up.
 */
function bouquet(p: Paint): string {
  const paper = { light: '#FFFBF2', base: '#FBE9D8', shade: '#D9B9B4', deep: '#A98698' };
  const back = 'M-13 4L-60 -74L-50 -96L-38 -84L-22 -108L-4 -92L16 -106L28 -84L48 -88L54 -62L14 4Z';
  const front = 'M-14 8C-24 -16 -44 -44 -58 -70L-42 -58L-30 -68L-14 -50L4 -62L18 -46L34 -56L42 -42L58 -50C44 -30 22 -12 14 8Z';
  const tail = 'M-12 2L-28 48L-14 42L-2 52L10 40L25 46L12 2Z';
  const leaves = ([[-20, -70, 62, -150], [-28, -84, 58, -122], [4, -92, 60, -84], [30, -78, 54, -32], [36, -66, 50, -8], [-8, -92, 58, -104]] as const)
    .map(([x, y, len, deg], i) => leaf(p, x, y, len, deg, i % 2 ? '#7DB48C' : '#94C79A', i % 2 ? '#4F8A6E' : '#619A78'))
    .join('');
  const nest = (x: number, y: number, r: number): string => p.dab('#4A2A55', x + 3, y + 5, r * 1.35, r * 1.25, 0.55);
  const stem = 'M34 -66C52 -78 70 -76 74 -58C76 -48 76 -42 74 -34';
  return (
    shape(back, p.lin(ramp(paper.shade, paper.base), 0, 0, 0, -108)) +
    leaves +
    sprig(p, -24, -74, 72, -128, PETAL.lilac) +
    sprig(p, -6, -84, 66, -98, PETAL.lilac) +
    sprig(p, 26, -78, 58, -50, PETAL.lilac) +
    line('M20 -84C24 -114 32 -132 44 -142', '#5E8F74', 3) +
    baldDaisy(45, -144, 14) +
    line(stem, '#5E8F74', 3.4) +
    nest(-48, -82, 17) + rose(p, -48, -82, 17, PETAL.cream, 20) +
    nest(47, -74, 19) + rose(p, 47, -74, 19, PETAL.cream, 50, 0.62) +
    nest(-23, -104, 23) + rose(p, -23, -104, 23, PETAL.magenta, 12) +
    nest(22, -101, 23) + rose(p, 22, -101, 23, PETAL.peach, 40, 0.78) +
    daisy(p, -46, -112, 15, 8) +
    daisy(p, -4, -128, 14, 30) +
    nest(2, -80, 25) + rose(p, 2, -80, 25, PETAL.coral, 0, 0.92) +
    daisy(p, 74, -26, 14, 160, '#FFF9F0', '#DFCBDF') +
    p.dab('#4A2A55', 2, -56, 52, 14, 0.4) +
    p.form(front, p.lin(ramp(paper.light, paper.base, paper.shade), -50, -50, 44, -10), paper.deep, {
      w: 16,
      a: 0.4,
      inner:
        shape('M-14 -50L-30 -68L-22 -20ZM4 -62L18 -46L6 -6ZM34 -56L42 -42L14 -4Z', paper.shade, 0.6) +
        shape('M-42 -58L-26 -22L-12 4L-30 -30ZM-14 -50L-4 -20L4 -62Z', '#FFFFFF', 0.75),
      over: line('M-34 -44L-18 -24L-22 -6M10 -48L2 -26L10 -8M38 -40L22 -28', paper.deep, 1.6, 0.4),
    }) +
    p.form(tail, p.lin(ramp(paper.base, paper.light, paper.shade), -26, 0, 26, 0), paper.deep, { w: 10, a: 0.4, over: line('M-6 8L-10 40M6 8L9 36', paper.deep, 1.4, 0.45) }) +
    line('M-14 8C-30 14 -36 34 -30 54M-10 10C-18 26 -12 44 -18 62', '#58C4AE', 5) +
    shape('M-16 0Q0 8 16 0L15 13Q0 20 -15 13Z', '#7ADCC6') +
    line('M-15 3Q0 10 15 3', '#C5F5EA', 1.8, 0.9)
  );
}

/* Theo's face ------------------------------------------------------------------------------- */

/**
 * Drawn around the point between his eyes, in face-rig pixels. He is turned a little to the left,
 * towards her: `MID` is the centre line of his features and the near ear is on the right.
 */
const FACE = 'M0 -290C122 -290 204 -196 208 -66C210 6 206 66 199 120C193 166 184 200 162 232C136 268 92 306 46 317C20 322 -46 322 -68 316C-102 306 -138 268 -158 234C-180 196 -190 148 -194 96C-204 60 -208 28 -201 -8C-199 -36 -204 -60 -202 -92C-196 -212 -112 -290 0 -290Z';
const MID = -26;

interface EyeSpot {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 1 = the outer corner points right. */
  dir: 1 | -1;
}

const EYES: readonly EyeSpot[] = [
  { x: -114, y: 2, w: 94, h: 84, dir: -1 },
  { x: 80, y: 2, w: 106, h: 86, dir: 1 },
];

/** One eye, looking at her: wide and hopeful, or pushed up into a smile with everything sparkling. */
function theoEye(p: Paint, s: EyeSpot, mood: Mood): string {
  const at = (u: number, v: number): Xy => [s.x + s.dir * u * s.w, s.y + v * s.h];
  const soft = mood === 'smitten';
  const inner = at(-0.53, 0.12);
  const outer = at(0.53, 0.04);
  // Eight steps along the upper lid; everything that follows the lashes is built on them.
  const upper = bezier(inner, at(-0.36, -0.64), at(0.3, soft ? -0.86 : -0.82), outer, 8);
  const lower = bezier(outer, at(0.3, soft ? 0.17 : 0.42), at(-0.28, soft ? 0.19 : 0.48), inner, 8);
  const opening = `${curve(upper, 1)}${flow(lower, 1)}Z`;
  const lash = '#2A1512';

  // Iris: dark at the top, lit amber from below, looking left and down at her.
  const r = 37;
  const ix = s.x - 13;
  const iy = s.y + (soft ? -4 : 0);
  const ball =
    disc(ix, iy, r, p.lin([{ o: 0, c: '#2B130B' }, { o: 0.4, c: '#64351A' }, { o: 0.72, c: '#B06C30' }, { o: 1, c: '#E0A152' }], ix, iy - r, ix, iy + r)) +
    p.dab('#FFCF7E', ix, iy + r * 0.52, r * 0.62, r * 0.42, soft ? 0.95 : 0.7) +
    disc(ix, iy, r, p.rad([{ o: 0.6, c: '#2B130B', a: 0 }, { o: 0.84, c: '#2B130B', a: 0.5 }, { o: 1, c: '#1D0C08', a: 0.96 }], ix, iy, r)) +
    disc(ix, iy, r * (soft ? 0.54 : 0.46), p.rad([{ o: 0, c: '#140806' }, { o: 0.8, c: '#140806' }, { o: 1, c: '#2B130B', a: 0 }], ix, iy, r * (soft ? 0.54 : 0.46)));
  const spark = (kx: number, ky: number, k: number): string => disc(ix + r * kx, iy + r * ky, r * k, '#FFFFFF', 1, r * k * 1.12);
  const lights = soft ? spark(-0.34, -0.16, 0.29) + spark(0.4, 0.24, 0.16) + spark(-0.12, 0.38, 0.09) : spark(-0.34, -0.22, 0.26) + spark(0.38, 0.34, 0.13);

  const weight = upper.map(([x, y], i): Node => [x, y - 1, 1.6 + 3.6 * Math.sin((Math.min(1, (i / 8) * 1.25) * Math.PI) / 2)]);
  const last = weight[8] as Node;
  const lid = wisp([...weight.slice(0, 8), [last[0], last[1], 4], [last[0] + s.dir * 9, last[1] - 1, 0]]);
  const fold = upper.map(([x, y], i): Node => [x + s.dir * 2, y - 13 * Math.sin((i / 8) * Math.PI) ** 0.6 - 3, 2.3 * Math.sin((i / 8) * Math.PI) ** 0.6]);
  const under = [...lower].reverse().map(([x, y], i): Node => [x, y + 3 + (soft ? 14 : 11) * Math.sin((i / 8) * Math.PI), (soft ? 2 : 1.4) * Math.sin((i / 8) * Math.PI)]);

  // The lid throws a soft shadow on the eyeball.
  const shade = group('translate(0 4)', line(curve(upper, 1), '#5A3A3E', 14, 0.3) + line(curve(upper, 1), '#3A2024', 7, 0.35));

  return (
    p.dab(SKIN.shade, s.x, s.y - 34, s.w * 0.78, 40, 0.7) +
    p.dab(SKIN.dusk, s.x - s.dir * 44, s.y - 22, 34, 40, 0.4) +
    p.dab(SKIN.highlight, s.x + s.dir * 8, s.y - 56, s.w * 0.4, 10, 0.4) +
    p.clip(opening, `${shape(opening, p.lin([{ o: 0, c: '#CDB2B8' }, { o: 0.45, c: '#FBF1EA' }, { o: 1, c: '#FFF9F2' }], 0, s.y - 46, 0, s.y + 20))}${p.dab('#A9747A', outer[0], s.y + 4, 30, 40, 0.55)}${p.dab('#A9747A', inner[0], s.y + 8, 26, 34, 0.55)}${ball}${shade}${lights}`) +
    line(curve(lower, 1), mix(SKIN.light, '#FFE9DC', 0.4), 3, 0.7) +
    shape(wisp(fold), SKIN.deep, 0.6) +
    p.dab(SKIN.shade, s.x, s.y + (soft ? 34 : 50), s.w * 0.5, 13, 0.6) +
    shape(wisp(under), mix(SKIN.deep, SKIN.blush, 0.3), soft ? 0.42 : 0.2) +
    (soft ? p.dab(SKIN.highlight, s.x, s.y + 20, s.w * 0.4, 7, 0.6) : '') +
    shape(lid, lash)
  );
}

function brow(p: Paint, nodes: readonly Node[]): string {
  const spine = along(nodes, 0, 1, 10);
  const rnd = seeded(7);
  let hairs = '';
  for (let i = 0; i < 18; i++) {
    const at = Math.min(9, Math.floor((i / 18) * 10));
    const [s, e] = [spine[at] as Node, spine[at + 1] as Node];
    const y = s[1] + rnd(-0.7, 0.5) * s[2];
    hairs += `M${f(s[0])} ${f(y)}l${f((e[0] - s[0]) * 1.4)} ${f((e[1] - s[1]) * 1.3 - 4)}`;
  }
  const [from, to] = [nodes[0] as Node, nodes[nodes.length - 1] as Node];
  return shape(wisp(spine), p.lin([{ o: 0, c: HAIR.base }, { o: 0.35, c: HAIR.shade }, { o: 1, c: HAIR.deep }], from[0], from[1], to[0], to[1])) + line(hairs, HAIR.light, 2, 0.42);
}

/** Nose in a slight turn: a lit bridge, a shaded far side towards the right, a round tip and soft nostrils. */
function nose(p: Paint): string {
  return (
    p.dab(SKIN.shade, 6, 40, 22, 88, 0.62, -4) +
    p.dab(SKIN.shade, -4, 126, 46, 17, 0.65) +
    p.dab(SKIN.light, -44, 106, 42, 34, 0.75) +
    p.dab(SKIN.highlight, -32, 30, 11, 76, 0.75, 4) +
    p.dab(SKIN.highlight, -48, 98, 17, 14, 0.95) +
    shape(wisp([[10, 88, 0], [21, 106, 2.6], [15, 124, 3.2], [-2, 129, 0]]), SKIN.deep, 0.62) +
    shape(wisp([[-82, 108, 0], [-85, 121, 2], [-73, 129, 0]]), SKIN.deep, 0.45) +
    shape(wisp([[-68, 128, 0], [-58, 124, 4.4], [-46, 131, 0]]), SKIN.deep, 0.85) +
    shape(wisp([[-24, 132, 0], [-10, 123, 5], [3, 128, 0]]), SKIN.deep, 0.85) +
    shape(wisp([[-48, 133, 0], [-35, 139, 2], [-22, 134, 0]]), SKIN.deep, 0.5)
  );
}

/** Three days without a razor, then five careless minutes with one: soft at the edges, hairs in the middle. */
function stubble(p: Paint): string {
  const tone = mix(HAIR.shade, SKIN.deep, 0.5);
  const jaw: Node[] = [[206, -10, 14], [194, 100, 24], [170, 190, 36], [114, 258, 50], [42, 290, 50], [-28, 296, 48], [-92, 284, 46], [-144, 236, 38], [-178, 172, 26], [-192, 92, 17], [-200, -10, 10]];
  const lip: Node[] = [[-106, 196, 10], [-78, 174, 15], [-30, 164, 16], [18, 172, 15], [50, 192, 10]];
  const rnd = seeded(31);
  const soft = (nodes: Node[], count: number, k: number, a: number): string => along(nodes, 0, 1, count).map(([x, y, w]) => p.dab(tone, x, y, w * k, w * k, a)).join('');
  const hairs = (nodes: Node[], count: number, k: number): string => {
    const spine = along(nodes, 0.12, 0.88, 60);
    let d = '';
    for (let i = 0; i < count; i++) {
      const [x, y, w] = spine[Math.floor(rnd(0, 61))] as Node;
      d += `M${Math.round(x + (rnd(-1, 1) + rnd(-1, 1)) * w * k)} ${Math.round(y + (rnd(-1, 1) + rnd(-1, 1)) * w * k)}l${Math.round((x - MID) * 0.012 + rnd(-1.5, 1.5))} ${Math.round(rnd(5, 8))}`;
    }
    return d;
  };
  return p.clip(FACE, soft(jaw, 17, 2, 0.32) + soft(lip, 8, 1.7, 0.18) + p.dab(tone, MID, 262, 34, 22, 0.35) + line(hairs(jaw, 210, 0.52) + hairs(lip, 50, 0.5), HAIR.shade, 1.9, 0.28));
}

function mouth(p: Paint, mood: Mood): string {
  if (mood === 'waiting') {
    // A small, brave, crooked smile.
    const part: Node[] = [[-106, 184, 0], [-84, 205, 3.2], [-34, 219, 4.2], [20, 205, 3.6], [54, 172, 0]];
    return (
      p.dab(SKIN.shade, -30, 246, 46, 11, 0.6) +
      shape('M-88 203C-66 197 -48 196 -36 202C-24 195 -4 192 28 199C10 212 -16 219 -36 219C-56 218 -74 212 -88 203Z', mix(SKIN.lip, SKIN.base, 0.15)) +
      shape('M-74 212C-52 220 -14 220 14 209C6 228 -14 238 -34 238C-54 238 -68 228 -74 212Z', p.lin([{ o: 0, c: SKIN.lip }, { o: 1, c: mix(SKIN.lip, SKIN.light, 0.4) }], 0, 214, 0, 238)) +
      p.dab('#FFE3D0', -38, 228, 20, 5, 0.7) +
      shape(wisp(part), SKIN.lipDeep) +
      shape(wisp([[54, 154, 0], [68, 168, 3.2], [65, 187, 0]]), SKIN.deep, 0.62) +
      shape(wisp([[-110, 168, 0], [-120, 181, 2.6], [-115, 197, 0]]), SKIN.deep, 0.5)
    );
  }
  // The biggest softest smile he has.
  const top = bezier([-122, 176], [-84, 202], [6, 202], [62, 170], 10);
  const bottom = bezier([62, 170], [46, 222], [6, 249], [-34, 249], 8).concat(bezier([-34, 249], [-72, 249], [-110, 226], [-122, 176], 8).slice(1));
  const hole = `${curve(top)}${flow(bottom)}Z`;
  const teeth = `${curve(top)}L52 190${flow([[52, 190], [14, 220], [-34, 226], [-80, 220], [-114, 194]])}Z`;
  return (
    p.dab(SKIN.deep, -30, 268, 58, 12, 0.4) +
    p.dab(SKIN.shade, 72, 176, 26, 34, 0.7) +
    p.dab(SKIN.shade, -132, 180, 22, 32, 0.6) +
    shape(wisp(top.map(([x, y], i): Node => [x, y - 2, 1.5 + 5.6 * Math.sin((i / 10) * Math.PI) ** 0.7 - (i === 5 ? 1.4 : 0)])), SKIN.lip) +
    shape(wisp(bottom.map(([x, y], i): Node => [x, y + 1, 1 + 8 * Math.sin((i / 16) * Math.PI) ** 1.6])), p.lin([{ o: 0, c: SKIN.lipDeep }, { o: 0.6, c: SKIN.lip }, { o: 1, c: mix(SKIN.lip, SKIN.light, 0.35) }], 0, 180, 0, 257)) +
    shape(hole, p.lin([{ o: 0, c: '#5B1E22' }, { o: 1, c: '#8A3033' }], 0, 176, 0, 249)) +
    p.clip(hole, disc(-32, 262, 52, '#E8737A', 1, 28) + shape(teeth, p.lin([{ o: 0, c: '#D9C2C0' }, { o: 0.4, c: '#FFF8F1' }, { o: 1, c: '#FFFDF8' }], 0, 180, 0, 222)) + p.dab('#8F4A4C', 58, 186, 38, 34, 0.7) + p.dab('#8F4A4C', -118, 190, 32, 34, 0.6) + line(curve(top.map(([x, y]): Xy => [x, y + 3])), '#7A2A2C', 5, 0.25)) +
    p.dab('#FFE3D0', -40, 252, 24, 4, 0.8) +
    shape(wisp([[62, 150, 0], [78, 166, 3.4], [74, 188, 0]]), SKIN.deep, 0.62) +
    shape(wisp([[-124, 156, 0], [-137, 171, 2.8], [-132, 190, 0]]), SKIN.deep, 0.52)
  );
}

/** One wavy clump of hair: shaded at root and tip, lit where it bends, with fine strands. */
function lock(p: Paint, nodes: readonly Node[], tone: 0 | 1 | 2, side: 1 | -1 = 1): string {
  const from = nodes[0] as Node;
  const to = nodes[nodes.length - 1] as Node;
  const [edge, mid, lit] = [
    [HAIR.deep, HAIR.shade, mix(HAIR.shade, HAIR.base, 0.7)],
    [mix(HAIR.deep, HAIR.shade, 0.6), mix(HAIR.shade, HAIR.base, 0.6), HAIR.base],
    [HAIR.shade, HAIR.base, HAIR.light],
  ][tone] as [string, string, string];
  const fill = p.shared(`hair${tone}`, [{ o: 0, c: edge }, { o: 0.3, c: mid }, { o: 0.52, c: lit }, { o: 0.72, c: mid }, { o: 1, c: edge }], from[0], from[1], to[0], to[1]);
  const inside = (t0: number, t1: number, k: number, thick: number): string =>
    wisp(along(nodes, t0, t1, 4).map((n, i, all): Node => {
      const [x, y] = beside(all, k * side)[i] as Xy;
      return [x, y, Math.max(0, n[2] * thick * Math.sin((i / 4) * Math.PI))];
    }));
  return (
    shape(wisp(along(nodes, 0, 1, nodes.length + 1)), fill) +
    shape(inside(0.05, 0.95, -0.62, 0.3), HAIR.deep, 0.5) +
    shape(inside(0.16, 0.86, 0.42, 0.22), HAIR.light, tone === 0 ? 0.3 : 0.65) +
    shape(inside(0.26, 0.68, 0.46, 0.09), HAIR.shine, tone === 0 ? 0.35 : 0.9) +
    shape(inside(0.24, 0.85, -0.05, 0.05) + inside(0.2, 0.9, 0.74, 0.05), HAIR.deep, 0.55)
  );
}

/** What the pillow did: one side stands straight up, and there is a leaf in it. */
function tuft(p: Paint): string {
  return (
    shape('M70 -300C52 -370 84 -416 130 -424C176 -426 220 -392 236 -334C246 -292 236 -240 214 -190Z', HAIR.deep) +
    lock(p, [[86, -336, 20], [54, -404, 23], [48, -462, 12], [76, -508, 0]], 0) +
    lock(p, [[204, -206, 26], [262, -212, 28], [310, -244, 15], [322, -288, 0]], 0) +
    lock(p, [[104, -312, 32], [98, -408, 40], [134, -490, 25], [204, -528, 0]], 1) +
    lock(p, [[172, -258, 36], [244, -296, 42], [304, -344, 25], [362, -350, 0]], 1) +
    lock(p, [[120, -298, 40], [152, -386, 54], [218, -452, 37], [296, -470, 17], [326, -434, 0]], 2)
  );
}

/** Dark waves pushed over from a side part, short at the sides, warm where the lamp catches them. */
function theoHair(p: Paint): string {
  const cap = 'M-200 30C-210 -10 -224 -80 -222 -160C-220 -290 -128 -380 10 -386C130 -390 216 -318 230 -204C238 -132 224 -60 212 26L200 48L194 -20C200 -80 190 -130 162 -166C104 -204 40 -212 -20 -206C-84 -200 -146 -182 -172 -140C-186 -104 -190 -64 -192 6Z';
  const crown = 'M-222 -160C-224 -300 -130 -420 0 -424C130 -420 240 -330 240 -190L214 -60L170 -160C100 -210 -40 -214 -120 -170L-196 -110Z';
  return (
    p.clip(FACE, p.dab(HAIR.shade, 120, -186, 120, 44, 0.45, 14) + p.dab(HAIR.shade, 204, -60, 22, 90, 0.7) + p.dab(HAIR.shade, -200, -40, 18, 80, 0.6)) +
    shape(cap, p.lin([{ o: 0, c: mix(HAIR.shade, HAIR.base, 0.5) }, { o: 0.5, c: HAIR.shade }, { o: 1, c: HAIR.deep }], -180, -300, 200, -60)) +
    lock(p, [[-206, -166, 12], [-210, -90, 13], [-203, -24, 9], [-196, 34, 0]], 0) +
    lock(p, [[222, -170, 14], [219, -86, 14], [210, -14, 10], [201, 52, 0]], 0) +
    tuft(p) +
    // Flyaways off the crown.
    shape(wisp([[-50, -396, 8], [-104, -430, 6], [-166, -434, 0]]) + wisp([[-172, -330, 8], [-226, -342, 6], [-266, -322, 0]]), HAIR.shade) +
    lock(p, [[122, -326, 14], [30, -396, 44], [-82, -402, 54], [-178, -330, 46], [-222, -236, 28], [-212, -150, 0]], 0) +
    lock(p, [[122, -316, 14], [180, -304, 32], [222, -238, 32], [228, -160, 20], [214, -88, 0]], 0) +
    lock(p, [[116, -314, 14], [28, -362, 46], [-80, -354, 54], [-166, -282, 40], [-200, -200, 22], [-178, -140, 0]], 1) +
    lock(p, [[116, -306, 10], [162, -264, 28], [194, -206, 26], [206, -144, 15], [198, -92, 0]], 1) +
    lock(p, [[112, -306, 12], [34, -324, 44], [-58, -302, 50], [-134, -240, 34], [-154, -180, 17], [-124, -140, 0]], 2) +
    lock(p, [[112, -296, 10], [150, -250, 24], [180, -196, 22], [190, -140, 12], [172, -98, 0]], 1) +
    lock(p, [[106, -296, 8], [112, -250, 20], [118, -206, 19], [138, -168, 11], [164, -150, 0]], 2) +
    lock(p, [[108, -298, 10], [50, -286, 32], [-14, -254, 36], [-70, -206, 23], [-78, -160, 11], [-48, -134, 0]], 1) +
    lock(p, [[102, -296, 8], [74, -252, 20], [36, -218, 20], [14, -180, 13], [36, -148, 0]], 2) +
    p.clip(crown, p.dab('#C97C42', -104, -322, 130, 34, 0.42, -40) + p.dab('#C97C42', -40, -262, 90, 22, 0.3, -36) + p.dab(HAIR.deep, 196, -250, 80, 130, 0.45) + p.dab(HAIR.deep, 110, -300, 44, 30, 0.6)) +
    // The leaf, wedged in the tuft.
    p.dab(HAIR.deep, 176, -352, 60, 50, 0.6) +
    line('M150 -330L166 -358', '#8A6B3A', 6) +
    leaf(p, 162, -352, 150, -74, '#B5DB74', '#77AE4E', 0.42)
  );
}

function ears(p: Paint): string {
  const near = 'M190 -14C220 -38 252 -20 247 28C244 66 224 104 192 98Z';
  const far = 'M-194 -6C-216 -22 -232 -4 -226 32C-222 62 -210 84 -190 82Z';
  return (
    p.form(far, p.lin(ramp(SKIN.light, SKIN.base), -230, 0, -190, 20), SKIN.shade, { w: 14, a: 0.6, dx: 4, dy: -3 }) +
    p.form(near, p.lin(ramp(SKIN.shade, SKIN.base, SKIN.light), 190, 34, 248, 14), SKIN.deep, { w: 22, a: 0.4, dx: -6, dy: -5 }) +
    shape('M198 12C214 -6 234 6 227 34C223 52 212 54 208 72C200 64 196 36 198 12Z', mix(SKIN.shade, SKIN.deep, 0.5), 0.75) +
    p.dab(SKIN.blush, 214, 80, 22, 22, 0.35)
  );
}

/** A pastel plaster: shaving went about as well as the rest of the day. */
function plaster(p: Paint): string {
  const dots = [[-31, -6], [-31, 5], [31, -6], [31, 5]].map(([x, y]) => disc(x ?? 0, y ?? 0, 2.6, '#EE86A6')).join('');
  return group(
    'translate(72 262) rotate(-34) scale(1.12)',
    `<rect x="-42" y="-13" width="86" height="34" rx="15" fill="${SKIN.deep}" fill-opacity="0.4"/>` +
      `<rect x="-43" y="-18" width="86" height="34" rx="15" fill="${p.lin(ramp('#FFF6F8', '#FFCEDC'), 0, -18, 0, 16)}"/>` +
      `<rect x="-17" y="-18" width="34" height="34" rx="5" fill="#FF9DBB"/><rect x="-15" y="-16" width="30" height="13" rx="4" fill="#FFFFFF" fill-opacity="0.35"/>` +
      dots,
  );
}

/** His whole head, around the middle of his neck line. Smitten, it tips towards her. */
function head(p: Paint, mood: Mood): string {
  const soft = mood === 'smitten';
  const skin = p.rad([{ o: 0, c: mix(SKIN.light, SKIN.highlight, 0.3) }, { o: 0.36, c: SKIN.light }, { o: 0.68, c: SKIN.base }, { o: 1, c: SKIN.shade }], -84, 0, 350);
  const modelling =
    p.dab(SKIN.shade, 0, -176, 230, 72, 0.85) +
    p.dab(SKIN.dusk, 60, -196, 170, 44, 0.45) +
    p.dab(SKIN.highlight, -66, -106, 84, 30, 0.4) +
    p.dab(SKIN.shade, 196, -20, 60, 170, 0.75) +
    p.dab(SKIN.dusk, 176, 176, 88, 60, 0.55, -58) +
    p.dab(SKIN.shade, -172, 160, 62, 30, 0.5, 66) +
    p.dab(SKIN.highlight, -138, 72, 58, 30, 0.65, -18) +
    p.dab(SKIN.light, 112, 74, 62, 32, 0.8, 18) +
    p.dab(SKIN.light, MID - 6, 286, 54, 26, 0.6);
  const flush = p.clip(
    FACE,
    p.dab(SKIN.blush, -138, 100, soft ? 88 : 66, soft ? 54 : 38, soft ? 0.62 : 0.34, -12) +
      p.dab(SKIN.blush, 122, 104, soft ? 104 : 76, soft ? 58 : 40, soft ? 0.62 : 0.32, 12) +
      p.dab(SKIN.blush, -36, 100, 80, 30, soft ? 0.4 : 0.2) +
      // Lamplight down one cheek, the evening sky down the other.
      p.dab(GLOW, -206, 30, 26, 150, 0.6) +
      p.dab('#C79AC8', 216, 70, 20, 130, 0.55),
  );
  const brows = soft
    ? brow(p, [[26, -98, 9], [76, -114, 14.5], [126, -106, 11.5], [170, -76, 1.5]]) + brow(p, [[-76, -98, 9], [-114, -114, 13.5], [-152, -104, 10.5], [-184, -76, 1.5]])
    : brow(p, [[26, -114, 9.5], [76, -108, 15], [124, -86, 11.5], [164, -54, 1.5]]) + brow(p, [[-76, -114, 9.5], [-116, -106, 14], [-154, -84, 10.5], [-184, -54, 1.5]]);
  const drop = soft
    ? ''
    : shape('M178 -46C194 -20 205 -8 205 10C205 26 193 36 178 36C163 36 151 26 151 10C151 -8 162 -20 178 -46Z', p.lin(ramp('#E3F6FF', '#74C2EE'), 164, -34, 194, 36)) + disc(168, 10, 5.4, '#FFFFFF', 0.95, 9);
  return group(
    soft ? 'translate(-7 229) rotate(-8 0 90) scale(0.288)' : 'translate(0 225) rotate(2 0 90) scale(0.288)',
    ears(p) +
      p.form(FACE, skin, SKIN.shade, { w: 96, a: 0.6, dx: -22, dy: -14, steps: 14, inner: modelling }) +
      stubble(p) +
      flush +
      EYES.map((e) => theoEye(p, e, mood)).join('') +
      nose(p) +
      mouth(p, mood) +
      plaster(p) +
      brows +
      theoHair(p) +
      drop,
  );
}

/* Theo's body ------------------------------------------------------------------------------- */

/** Knit stitches: one swatch of little Vs, laid over a box, to be clipped by the garment. */
function stitches(p: Paint, x: number, y: number, w: number, h: number): string {
  const row = `${'l4.5 5l4.5-5'.repeat(10)}m-90 9`;
  const swatch = p.once('swatch', (id) => `<path id="${id}" d="M0 0${row.repeat(12)}" fill="none" stroke="${WOOL.deep}" stroke-width="1.5" stroke-opacity="0.2" stroke-linecap="round"/>`);
  let tiles = '';
  for (let dy = 0; dy < h; dy += 108) for (let dx = 0; dx < w; dx += 90) tiles += `<use href="#${swatch}" x="${f(x + dx)}" y="${f(y + dy)}"/>`;
  return tiles;
}

/** Ribbing across a cuff or a hem, as strokes from one edge to the other. */
function ribs(a: Xy, b: Xy, depth: Xy, count: number): string {
  let d = '';
  for (let i = 1; i < count; i++) d += `M${xy([a[0] + ((b[0] - a[0]) * i) / count, a[1] + ((b[1] - a[1]) * i) / count])}l${xy(depth)}`;
  return line(d, WOOL.deep, 1.8, 0.4);
}

/** Part of a sleeve: a soft knitted tube with a lit top and a dark underside, and a ribbed cuff if it ends at the wrist. */
function sleeve(p: Paint, nodes: readonly Node[], cuffed = true): string {
  const xs = nodes.map((q) => q[0]);
  const ys = nodes.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs) - 26, Math.max(...xs) + 26, Math.min(...ys) - 26, Math.max(...ys) + 26];
  const [w0, w1] = [nodes[nodes.length - 2] as Node, nodes[nodes.length - 1] as Node];
  const len = Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) || 1;
  const [ux, uy] = [(w1[0] - w0[0]) / len, (w1[1] - w0[1]) / len];
  const h = w1[2] + 2.5;
  // The round end of a cuffed sleeve stays inside its cuff.
  const spine: readonly Node[] = cuffed ? [...nodes.slice(0, -1), [w1[0] - ux * w1[2], w1[1] - uy * w1[2], w1[2]]] : nodes;
  const d = tube(along(spine, 0, 1, nodes.length * 2));
  // The cuff: a slightly fatter band around the last bit of the sleeve.
  const c0: Xy = [w1[0] - ux * 13, w1[1] - uy * 13];
  const c1: Xy = [w1[0] + ux * 6, w1[1] + uy * 6];
  const corner = (c: Xy, s: 1 | -1): Xy => [c[0] + uy * h * s, c[1] - ux * h * s];
  const cuff = `M${xy(corner(c0, 1))}L${xy(corner(c1, 1))}Q${xy([c1[0] + ux * 5, c1[1] + uy * 5])} ${xy(corner(c1, -1))}L${xy(corner(c0, -1))}Q${xy([c0[0] - ux * 2, c0[1] - uy * 2])} ${xy(corner(c0, 1))}Z`;
  const paint = along(nodes, 0.04, 0.96, 5)
    .map(([x, y, w]) => p.dab(WOOL.light, x - w * 0.34, y - w * 0.42, w * 0.9, w * 0.95, 0.42) + p.dab(WOOL.dusk, x + w * 0.62, y + w * 0.6, w * 0.85, w * 0.95, 0.42))
    .join('');
  // Knit bunches up where the arm bends.
  const [bx, by, bw] = nodes[Math.floor(nodes.length / 2)] as Node;
  const bend = nodes.length < 3 ? '' : shape(creases([[bx + bw, by - bw * 0.6, bx - bw * 0.5, by - bw * 0.1, 3], [bx + bw, by + bw * 0.1, bx - bw * 0.4, by + bw * 0.4, 3]], 2.2), WOOL.deep, 0.35);
  return (
    p.form(d, WOOL.base, WOOL.shade, { w: 26, a: 0.75, dx: -6, dy: -5, glow: 0.5, inner: stitches(p, x0, y0, x1 - x0, y1 - y0) + paint + bend }) +
    (cuffed ? p.form(cuff, WOOL.base, WOOL.shade, { w: 10, a: 0.65, dx: -2, dy: -2, glow: 0.4, inner: ribs(corner(c0, 1), corner(c0, -1), [ux * 24, uy * 24], 7) }) : '')
  );
}

/** This morning's coffee, all down his front: a soaked blot, two runs and a spray of drops. */
function stain(p: Paint): string {
  const blot = 'M-22 -4C-25 -15 -13 -20 -6 -17C-1 -24 11 -21 14 -14C24 -16 28 -4 22 2C24 9 17 13 12 11C12 22 11 33 8 39C5 43 2 40 2 35C2 27 1 19 -2 13C-6 14 -8 13 -9 11C-10 16 -11 21 -13 23C-16 25 -17 20 -17 11C-23 8 -25 1 -22 -4Z';
  const drops = [[29, -17, 3], [34, -6, 1.8], [-29, -14, 2.2], [-26, 18, 2.6], [22, 26, 2.2], [3, -30, 2.4], [-13, 34, 1.9]].map(([dx, dy, r]) => disc(dx ?? 0, dy ?? 0, r ?? 0, COFFEE, 0.62)).join('');
  return p.dab(COFFEE, 0, 0, 40, 36, 0.3) + shape(blot, p.lin(ramp('#8A5732', COFFEE), 0, -20, 0, 36), 0.72) + line(blot, darken(COFFEE, 0.2), 2, 0.45) + p.dab('#C08F62', -2, -4, 17, 9, 0.7) + drops;
}

/** Soft old jeans: creased at the hip, faded on the knees, stacked and turned up at the ankle. */
function trousers(p: Paint): string {
  const left = 'M-80 632C-87 712 -84 780 -80 836C-81 868 -75 920 -73 966C-72 984 -72 998 -72 1010L-20 1012C-18 950 -15 900 -14 850C-10 800 -5 760 -2 716L4 632Z';
  const right = 'M82 632C89 712 87 780 84 836C84 868 76 920 74 966C73 984 73 998 73 1010L20 1012C19 950 18 900 18 850C14 800 6 760 2 716L-6 632Z';
  const cloth = (x0: number, x1: number, lit: number): string => p.lin(ramp(mix(DENIM.base, DENIM.light, lit), DENIM.base, mix(DENIM.base, DENIM.shade, 0.7)), x0, 0, x1, 0);
  const cuff = (x: number): string => {
    const d = `M${x - 30} 1002Q${x} 1009 ${x + 30} 1002L${x + 31} 1026Q${x} 1035 ${x - 31} 1026Z`;
    return p.form(d, p.lin(ramp(lighten(DENIM.light, 0.32), DENIM.light, DENIM.base), x - 30, 0, x + 30, 0), DENIM.shade, { w: 12, a: 0.6, dx: -3, dy: -2, over: line(`M${x - 30} 1008Q${x} 1015 ${x + 30} 1008`, '#FFFFFF', 1.4, 0.5) });
  };
  /** Everything both legs share, around the middle of a leg: faded thigh and knee, hollows below, stacks at the ankle. */
  const wear = (x: number, k: number): string =>
    p.dab(DENIM.light, x - 8, 740, 20, 110, 0.6 * k) +
    p.dab(lighten(DENIM.light, 0.25), x - 6, 846, 24, 40, 0.75 * k) +
    p.dab(DENIM.light, x - 10, 940, 13, 56, 0.5 * k) +
    p.dab(DENIM.deep, x + 4, 898, 32, 13, 0.55, -6) +
    p.dab(DENIM.deep, x + 2, 918, 26, 8, 0.4, 8) +
    p.dab(DENIM.deep, x, 974, 30, 8, 0.5, -7) +
    p.dab(lighten(DENIM.light, 0.1), x - 6, 962, 22, 6, 0.6 * k, -7) +
    p.dab(DENIM.deep, x, 995, 30, 9, 0.6, 5) +
    shape(creases([[x - 30, 884, x + 20, 892, 8], [x + 28, 908, x - 12, 902, 5], [x - 28, 978, x + 18, 984, 7], [x + 26, 990, x - 14, 996, 5]], 1.5), DENIM.deep, 0.38);
  const hip = p.dab(DUSK, 0, 640, 110, 44, 0.7);
  return (
    p.form(right, cloth(0, 86, 0.25), DENIM.deep, {
      w: 40, a: 0.66, dx: -9, dy: 0, steps: 12,
      inner:
        wear(46, 0.75) + p.dab(DUSK, 8, 850, 20, 170, 0.4) +
        p.dab(DENIM.deep, 34, 696, 34, 8, 0.6, 22) + p.dab(DENIM.deep, 24, 716, 26, 8, 0.55, 42) + p.dab(DENIM.light, 38, 712, 26, 7, 0.45, 24) + shape(creases([[4, 678, 50, 700, 7], [6, 696, 34, 722, 6]], 1.5), DENIM.deep, 0.35) + hip,
      over: line('M74 640C80 720 78 800 74 850C72 910 66 960 66 1004', DENIM.deep, 1.6, 0.4),
    }) +
    p.form(left, cloth(-84, 0, 0.6), DENIM.deep, {
      w: 40, a: 0.6, dx: -9, dy: 0, steps: 12,
      inner:
        wear(-46, 1) + p.dab(DUSK, -4, 830, 18, 190, 0.45) +
        p.dab(DENIM.deep, -36, 696, 36, 8, 0.6, -22) + p.dab(DENIM.deep, -26, 716, 28, 8, 0.55, -42) + p.dab(DENIM.light, -40, 712, 28, 7, 0.6, -24) + shape(creases([[-4, 678, -54, 700, 7], [-6, 696, -38, 724, 7]], 1.5), DENIM.deep, 0.35) + hip,
    }) +
    cuff(-46) +
    cuff(46)
  );
}

/** One pink sock and one mint one, in lace-ups with a lace that gave up. */
function feet(p: Paint): string {
  const sock = (x: number, color: string): string => {
    const dark = mix(darken(color, 0.25), '#7A5AA0', 0.25);
    const d = `M${x - 19} 1020C${x - 19} 1050 ${x - 20} 1070 ${x - 22} 1098H${x + 20}C${x + 18} 1070 ${x + 18} 1050 ${x + 18} 1020Z`;
    let rib = '';
    for (let i = -14; i <= 14; i += 7) rib += `M${x + i} 1022V1056`;
    return p.form(d, color, dark, { w: 18, a: 0.6, dx: -4, dy: 0, inner: line(rib, dark, 2, 0.45) + `<rect x="${x - 24}" y="1060" width="48" height="8" fill="#FFFFFF" fill-opacity="0.75"/>` + p.dab(dark, x, 1022, 24, 14, 0.8) });
  };
  const shoe = (x: number, long: number, loose: boolean): string => {
    // Ankle opening at the right, toe pointing left and a little forward.
    const upper = `M${x + 25} 1082C${x + 30} 1098 ${x + 30} 1110 ${x + 28} 1122H${x - long}C${x - long - 6} 1108 ${x - long + 6} 1096 ${x - long + 24} 1092C${x - 30} 1088 ${x - 25} 1082 ${x - 23} 1074C${x - 8} 1084 ${x + 10} 1086 ${x + 25} 1082Z`;
    const sole = `M${x - long - 5} 1118C${x - long + 20} 1123 ${x} 1123 ${x + 30} 1117C${x + 32} 1124 ${x + 31} 1131 ${x + 27} 1133H${x - long}C${x - long - 6} 1132 ${x - long - 8} 1124 ${x - long - 5} 1118Z`;
    const mid = x - long * 0.44;
    return (
      p.form(upper, p.lin(ramp(SHOE.light, SHOE.base, SHOE.shade), x - long, 1090, x + 30, 1112), SHOE.shade, {
        w: 14, a: 0.6, dx: -3, dy: -3,
        inner: p.dab(lighten(SHOE.light, 0.4), x - long + 16, 1099, 16, 7, 0.8) + line(`M${x - long + 22} 1093C${x - long + 32} 1100 ${x - long + 34} 1110 ${x - long + 30} 1120`, SHOE.shade, 2, 0.6),
      }) +
      p.form(sole, p.lin(ramp(SHOE.sole, SHOE.soleShade), 0, 1118, 0, 1134), SHOE.soleShade, { w: 5, a: 0.4 }) +
      line(`M${f(mid - 5)} 1099L${f(mid + 9)} 1092M${f(mid + 3)} 1105L${f(mid + 17)} 1094`, SHOE.sole, 3) +
      (loose ? line(`M${f(mid + 12)} 1093C${f(mid + 2)} 1112 ${f(mid - 14)} 1118 ${f(mid - 22)} 1136C${f(mid - 26)} 1143 ${f(mid - 38)} 1140 ${f(mid - 42)} 1136`, SHOE.sole, 2.8) : line(`M${f(mid + 12)} 1093q-9 -10 -14 -2q-1 6 14 2q10 -10 14 -3q0 7 -14 3`, SHOE.sole, 2.4))
    );
  };
  return sock(-45, SOCK.pink) + sock(45, SOCK.mint) + shoe(45, 46, false) + shoe(-45, 58, true);
}

/** The shirt, buttoned one hole out: one collar wing rides up, the front puckers, the tails don't match. */
function shirt(p: Paint): string {
  const under = 'M-52 344C-66 460 -66 560 -64 640C-64 676 -50 690 -30 690C-14 690 -8 678 -6 660L-2 400L-10 394L-46 342Z';
  const over = 'M53 334C62 460 62 560 58 630C58 652 44 664 24 664C6 664 -14 656 -16 642C-10 622 -22 604 -12 584C-4 566 -20 550 -13 530C-4 512 -22 496 -14 476C-6 460 -22 442 -14 424C-9 414 -12 404 -16 394L-6 376L46 330Z';
  const buttons: readonly Xy[] = [[-4, 424], [-5, 476], [-4, 530], [-4, 584], [-6, 640]];
  const button = ([x, y]: Xy): string => disc(x + 0.8, y + 1.2, 5, SHIRT.deep, 0.7) + disc(x, y, 4.6, SHIRT.button) + disc(x - 1.4, y - 1.5, 1.5, '#FFFFFF', 0.8);
  let stripes = '';
  for (let x = -70; x <= 70; x += 13) stripes += `M${x} 330C${x + 4} 440 ${x - 3} 560 ${x} 700`;
  // The cloth pulls away from every button that is in the wrong hole.
  const pucker = buttons
    .map(([x, y]) =>
      p.dab(SHIRT.deep, x + 26, y - 9, 28, 7, 0.42, -20) + p.dab(SHIRT.deep, x + 24, y + 15, 24, 6, 0.36, 28) + p.dab('#FFFFFF', x + 26, y + 3, 24, 8, 0.9) +
      shape(creases([[x + 7, y - 2, x + 44, y - 17, -2], [x + 7, y + 4, x + 38, y + 21, 2]], 1.5), SHIRT.deep, 0.38))
    .join('');
  const tug = [448, 502, 556, 612].map((y) => p.dab(SHIRT.deep, -34, y, 28, 8, 0.5, 14) + shape(creases([[-12, y + 6, -50, y - 6, 2]], 1.5), SHIRT.deep, 0.38)).join('');
  return (
    p.form(under, mix(SHIRT.base, SHIRT.shade, 0.35), SHIRT.deep, {
      w: 22, a: 0.55, dx: 6, dy: -4,
      inner: line(stripes, '#9FB1DE', 2.4, 0.5) + tug + p.dab(DUSK, -58, 500, 16, 180, 0.4) + p.dab(DUSK, -8, 520, 9, 170, 0.35) + disc(-24, 660, 4.4, SHIRT.button) + disc(-25.4, 658.5, 1.4, '#FFFFFF', 0.8),
    }) +
    group('translate(-3 3)', shape(over, SHIRT.deep, 0.4)) +
    p.form(over, p.lin(ramp(SHIRT.light, SHIRT.base, mix(SHIRT.base, SHIRT.shade, 0.7)), -20, 0, 62, 0), SHIRT.shade, {
      w: 18, a: 0.6, dx: -3, dy: -3, glow: 0.5,
      inner:
        group('translate(5 0) rotate(1.5 0 340)', line(stripes, '#A9BBE6', 2.4, 0.55)) + pucker + p.dab(DUSK, 58, 520, 16, 190, 0.42) + p.dab(DUSK, 10, 378, 60, 26, 0.38) + p.dab(SHIRT.deep, 24, 656, 40, 14, 0.5) +
        group('translate(27 588) rotate(-6) scale(0.98)', stain(p)),
      over: line('M4 380C8 440 2 560 2 650', SHIRT.shade, 1.4, 0.5),
    }) +
    buttons.map(button).join('') +
    // An empty buttonhole at the top with nothing to do.
    line('M0 398L12 394', SHIRT.deep, 2.6, 0.9)
  );
}

function collar(p: Paint): string {
  const wing = (d: string, dx: number, fold: string): string =>
    group('translate(2 6)', shape(d, DUSK, 0.24)) + p.form(d, p.lin(ramp(SHIRT.light, SHIRT.base, mix(SHIRT.base, SHIRT.shade, 0.6)), -20, 326, 20, 412), SHIRT.shade, { w: 11, a: 0.55, dx, dy: -2, glow: 0.5, inner: fold });
  // The left wing sits low and tucked in, the right one rides up and pokes out over the cardigan.
  return (
    wing('M-46 330C-44 350 -30 366 -10 374L-31 408C-46 394 -58 370 -57 344C-54 338 -50 333 -46 330Z', 2, p.dab(SHIRT.deep, -20, 382, 20, 10, 0.4, 24)) +
    wing('M46 312C48 334 28 352 -6 364L27 393C46 378 62 356 66 332C60 324 53 317 46 312Z', -2, p.dab(SHIRT.deep, 40, 350, 30, 9, 0.42, -44))
  );
}

/** Cardigan: a back neck band, two open fronts with ribbed edges, a patch pocket. */
function cardigan(p: Paint): string {
  const left = 'M-48 340C-72 352 -106 358 -121 378C-131 396 -124 428 -108 456C-99 500 -94 566 -97 640C-82 648 -68 650 -54 650C-46 560 -34 470 -46 392Z';
  const right = 'M48 336C72 352 106 358 121 378C131 396 124 428 108 456C99 500 94 566 97 640C82 648 64 650 46 650C48 560 44 470 46 392Z';
  const bandL = 'M-50 332C-42 392 -28 470 -47 652L-62 651C-48 520 -46 440 -64 344Z';
  const bandR = 'M50 326C54 392 44 480 40 652L56 652C60 540 66 440 64 340Z';
  const hem = (x0: number, x1: number): string => {
    const d = `M${x0} 632Q${(x0 + x1) / 2} 640 ${x1} 632L${x1} 654Q${(x0 + x1) / 2} 663 ${x0} 654Z`;
    return p.form(d, p.lin(ramp(mix(WOOL.base, WOOL.light, 0.35), WOOL.base, WOOL.shade), x0, 0, x1 + 14, 0), WOOL.shade, { w: 12, a: 0.6, dx: -3, dy: -2, glow: 0.35, inner: ribs([x0, 630], [x1, 630], [0, 34], Math.round((x1 - x0) / 6)) });
  };
  const front = (d: string, x: number, lit: number, folds: string): string =>
    p.form(d, p.lin(ramp(mix(WOOL.base, WOOL.light, lit), WOOL.base, mix(WOOL.base, WOOL.shade, 0.5)), x, 380, x + 60, 640), WOOL.shade, { w: 30, a: 0.7, dx: -7, dy: -4, glow: 0.6, inner: stitches(p, x, 340, 86, 312) + folds });
  // Loose knit: soft ridges down the front, hollows under the arms and at the waist.
  const foldsL =
    p.dab(WOOL.light, -92, 400, 40, 40, 0.7, -20) + p.dab(WOOL.light, -84, 540, 14, 100, 0.55, 2) + p.dab(WOOL.dusk, -66, 560, 9, 90, 0.45, 3) + p.dab(WOOL.dusk, -112, 452, 22, 40, 0.6, -24) +
    p.dab(WOOL.dusk, -80, 470, 34, 7, 0.4, 24) + p.dab(WOOL.dusk, -78, 616, 30, 9, 0.5, -8) + p.dab(WOOL.dusk, -52, 372, 20, 34, 0.5);
  const foldsR =
    p.dab(WOOL.light, 82, 392, 30, 24, 0.55, 22) + p.dab(WOOL.light, 72, 510, 10, 90, 0.4, -2) + p.dab(WOOL.dusk, 104, 520, 20, 170, 0.6) + p.dab(WOOL.dusk, 112, 452, 26, 42, 0.6, 24) +
    p.dab(WOOL.dusk, 84, 474, 32, 7, 0.45, -24) + p.dab(WOOL.dusk, 76, 632, 34, 9, 0.5, 8) + p.dab(WOOL.dusk, 64, 370, 22, 34, 0.6);
  const band = (d: string, x0: number): string => p.form(d, p.lin(ramp(WOOL.light, WOOL.base), x0, 0, x0 + 18, 0), WOOL.shade, { w: 8, a: 0.6, dx: -2, dy: -1, glow: 0.4, inner: line(`M${x0 + 6} 330C${x0 + 14} 440 ${x0 + 12} 540 ${x0 + 1} 660M${x0 + 12} 330C${x0 + 20} 440 ${x0 + 18} 540 ${x0 + 7} 660`, WOOL.deep, 1.6, 0.32) });
  const knob = (x: number, y: number): string => disc(x + 1, y + 1.5, 6, WOOL.deep, 0.6) + disc(x, y, 5.6, '#7A4526') + disc(x - 1.6, y - 1.8, 1.8, '#E0A06A', 0.9);
  return (
    front(left, -126, 0.6, foldsL) + front(right, 40, 0.2, foldsR) +
    hem(-98, -56) + hem(50, 98) +
    band(bandL, -58) + band(bandR, 42) +
    p.form('M58 566Q74 570 88 566L89 612Q73 618 57 613Z', mix(WOOL.base, WOOL.light, 0.25), WOOL.shade, { w: 9, a: 0.7, dx: -2, dy: -2, inner: stitches(p, 54, 578, 40, 44), over: ribs([57, 566], [89, 566], [0, 10], 7) }) +
    knob(-49, 470) + knob(-51, 540) + knob(-54, 608)
  );
}

function neck(p: Paint): string {
  const d = 'M-40 262C-39 300 -40 322 -56 344C-46 370 -20 404 -8 404C10 400 42 364 54 338C40 322 37 300 38 262Z';
  return p.form(d, p.lin(ramp(SKIN.base, mix(SKIN.light, SKIN.base, 0.5), SKIN.base, SKIN.shade), -34, 0, 36, 0), SKIN.deep, {
    w: 14, a: 0.35, dx: -4, dy: 0,
    glow: 0.3,
    inner:
      p.dab(SKIN.deep, 6, 300, 62, 38, 0.85) + p.dab(SKIN.dusk, 32, 322, 22, 50, 0.4) + p.dab(SKIN.shade, 4, 344, 9, 24, 0.7) + p.dab(SKIN.light, -14, 342, 9, 22, 0.6) +
      p.dab(SKIN.shade, -34, 352, 26, 10, 0.5, 40) + p.dab(SKIN.light, -20, 372, 16, 9, 0.5, 40),
  });
}

/* Hands -------------------------------------------------------------------------------------- */

/** A lit finger, wrist or back of a hand, with the shadow it throws on whatever is behind it. */
const skinTube = (p: Paint, nodes: readonly Node[], a = 0.55, cast = 0.7): string => {
  const [x0, y0, w0] = nodes[0] as Node;
  const fill = p.shared('skin', ramp(mix(SKIN.light, SKIN.highlight, 0.3), SKIN.light, SKIN.base), Math.round(x0), Math.round(y0 - w0), Math.round(x0), Math.round(y0 + w0 * 1.5));
  return p.form(tube(nodes), fill, SKIN.shade, { w: 8, a, dx: -1.2, dy: -2.2, steps: 3, cast });
};

/** A short clean nail at the end of a finger pointing along `deg`. */
const nail = (p: Paint, x: number, y: number, deg: number, k = 1): string =>
  p.stamp('nail', `translate(${x} ${y}) rotate(${deg}) scale(${k})`, () => shape('M-5 -3.4C-1 -4.4 4.4 -3.4 5 0C4.4 3.4 -1 4.4 -5 3.4C-6.2 1.6 -6.2 -1.6 -5 -3.4Z', '#EFC09E') + line('M-4 -1.8C0 -2.7 2.6 -2 3.8 -0.6', '#FFEBD8', 1.1, 0.7) + line('M-5.2 -2.6C-6.4 -1 -6.4 1 -5.2 2.6', SKIN.shade, 1, 0.6));

/** His fist around the bouquet, thumb on top, seen from the back; the wrist is at the right. */
function fist(p: Paint): string {
  const finger = (y: number, len: number): string => skinTube(p, [[12, y, 7], [0, y - 1, 7.7], [-len * 0.6, y + 0.5, 7.2], [-len, y + 3, 5.6]]) + p.dab(SKIN.highlight, 0, y - 3, 7, 4, 0.6) + p.dab(SKIN.deep, -len - 2, y + 3, 9, 8, 0.4);
  return (
    skinTube(p, [[48, 9, 13], [28, 6, 16.5], [10, 3, 19]], 0.6) +
    finger(20, 14) + finger(10.5, 19) + finger(0, 21) + finger(-10, 18) +
    p.dab(SKIN.light, 22, -1, 15, 9, 0.7) +
    skinTube(p, [[24, -11, 8], [10, -22, 7.6], [-4, -26, 6.8], [-15, -26, 5.2]]) + nail(p, -13, -27, 182)
  );
}

/** A hand laid flat on his chest, fingers to the left. */
function flatHand(p: Paint): string {
  const finger = (nodes: readonly Node[], deg: number, k: number): string => {
    const [x, y] = nodes[nodes.length - 1] as Node;
    const [bx, by] = nodes[1] as Node;
    return skinTube(p, nodes) + p.dab(SKIN.shade, bx, by + 1, 4, 6, 0.4) + nail(p, x + 1, y - 0.6, deg, k);
  };
  return (
    skinTube(p, [[48, 13, 13], [30, 7, 16.5], [12, 1, 19.5], [0, 0, 18]], 0.6) +
    finger([[4, 14, 6.4], [-11, 17, 6], [-23, 19, 5.4], [-32, 21, 4.2]], 170, 0.86) +
    finger([[0, 5, 7], [-20, 6, 6.7], [-34, 7, 6.1], [-45, 9, 4.7]], 172, 0.96) +
    finger([[0, -5, 7.1], [-21, -6, 6.8], [-37, -7, 6.2], [-49, -7, 4.8]], 180, 1) +
    finger([[4, -14, 6.9], [-16, -18, 6.6], [-31, -21, 6], [-42, -22, 4.7]], 186, 0.96) +
    skinTube(p, [[24, -9, 8.4], [12, -25, 7.6], [0, -35, 6.8], [-10, -40, 5.2]]) + nail(p, -8, -40, 206, 1.02) +
    p.dab(SKIN.light, 14, -4, 17, 10, 0.75) + p.dab(SKIN.highlight, 0, -11, 6, 5, 0.45) + p.dab(SKIN.highlight, -3, -2, 6, 5, 0.45) + p.dab(SKIN.highlight, -3, 8, 6, 4, 0.35)
  );
}

/* Theo ---------------------------------------------------------------------------------------- */

function theo(ctx: ArtContext, mood: Mood): string {
  const p = new Paint(ctx, mood === 'smitten' ? 'him2' : 'him1');
  const at = (inner: string): string => group(`translate(${THEO.x} 0)`, inner);
  const legs = feet(p) + trousers(p);
  const top = neck(p) + shirt(p) + cardigan(p) + collar(p);
  const petal = (x: number, y: number, k: number, deg: number, c: string): string =>
    group(
      `translate(${x} ${y}) rotate(${deg}) scale(${k})`,
      shape('M-2 -15C4 -19 15 -13 15 -3C15 8 6 13 1 19C-5 14 -15 8 -15 -3C-15 -12 -8 -18 -2 -15Z', p.fit(`fallen${c}`, (id) => linear(id, ramp(lighten(c, 0.45), c, darken(c, 0.12)), 0, 0, 0.6, 1))) +
        shape('M1 19C-5 8 -4 -4 -2 -15C6 -6 6 8 1 19Z', darken(c, 0.14), 0.45),
    );
  if (mood === 'waiting') {
    // One arm goes behind his back, where the flowers are not hidden at all. The other hand rubs his neck.
    const secret = group('translate(34 612) rotate(56)', bouquet(p));
    const armL = sleeve(p, [[-98, 388, 28], [-126, 446, 27], [-141, 506, 25], [-132, 560, 24], [-98, 592, 22], [-54, 608, 20]], false);
    const armR =
      skinTube(p, [[96, 312, 15], [72, 304, 16], [48, 302, 15], [18, 306, 12]], 0.8, 0) +
      sleeve(p, [[188, 350, 25], [160, 330, 22], [128, 317, 20], [102, 312, 18]]) +
      sleeve(p, [[82, 404, 30], [134, 388, 28], [186, 355, 25]], false);
    const dropped = group('translate(142 1108) scale(1 0.5)', petal(0, 0, 0.9, 80, PETAL.magenta));
    return p.wrap(at(secret + armL + armR + legs + top + head(p, mood) + dropped));
  }
  const flowers = group('translate(-179 502) rotate(-10)', bouquet(p));
  const upper = sleeve(p, [[-96, 388, 28], [-122, 448, 27], [-128, 516, 25]], false) + sleeve(p, [[96, 388, 28], [126, 446, 26], [141, 508, 24]], false);
  const foreL = sleeve(p, [[-112, 527, 24], [-155, 516, 19]]);
  const foreR = sleeve(p, [[140, 510, 23], [112, 502, 21], [80, 482, 18]]);
  const petals =
    petal(-176, 584, 0.9, 38, PETAL.magenta) + petal(-126, 742, 0.8, -52, PETAL.coral) + petal(-178, 826, 0.8, 74, PETAL.peach) +
    group('translate(-160 1112) scale(1 0.5)', petal(0, 0, 0.9, 100, PETAL.coral));
  const upperBody = upper + top + head(p, mood) + group('translate(38 464) rotate(16)', flatHand(p)) + foreR + flowers + group('translate(-177 506) rotate(8)', fist(p)) + foreL;
  // He leans in, from the hips.
  return p.wrap(at(legs + group('rotate(-3 0 650)', upperBody) + petals));
}

/* The lookout ------------------------------------------------------------------------------- */

/** Where the paving meets the balustrade, and the point its lines run to: the sun, right between the two of them. */
const WALL_FOOT = 872;
const VANISH: Xy = [470, 610];
/** The little table they will end up at. */
const TABLE = { x: 822, top: 742, foot: 938 } as const;

function sky(p: Paint): string {
  const rnd = seeded(12);
  let dots = '';
  for (let i = 0; i < 46; i++) {
    const y = rnd(6, 330) ** 1.02;
    dots += disc(rnd(8, 892), y, rnd(0.9, 2.3), '#FFF6E6', Math.round((1 - y / 380) * 90) / 100);
  }
  const twinkle = ([x, y, r]: readonly [number, number, number]): string =>
    p.dab('#FFF3DC', x, y, r * 2.4, r * 2.4, 0.5) + shape(`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`, '#FFFBEF');
  const cloud = (x: number, y: number, rx: number, ry: number, c: string, a: number): string => p.dab(c, x, y, rx, ry, a);
  return (
    `<rect width="900" height="760" fill="${p.lin([{ o: 0, c: SKY.top }, { o: 0.2, c: SKY.high }, { o: 0.45, c: SKY.mid }, { o: 0.66, c: SKY.low }, { o: 0.84, c: SKY.glow }, { o: 1, c: SKY.sun }], 0, 0, 0, 740)}"/>` +
    p.dab(SKY.sun, VANISH[0], 640, 520, 300, 0.85) +
    dots +
    ([[508, 62, 11], [140, 190, 9], [60, 40, 8], [392, 246, 8], [842, 256, 9], [560, 318, 7]] as const).map(twinkle).join('') +
    // A young moon between them.
    p.dab('#FFF3DC', 462, 128, 92, 92, 0.55) +
    shape('M474 96A34 34 0 1 0 496 146A30 30 0 0 1 474 96Z', p.lin(ramp('#FFFDF4', '#FFE7BE'), 440, 96, 490, 160)) +
    cloud(210, 420, 260, 22, '#FFD9D3', 0.6) +
    cloud(330, 452, 210, 15, '#FFE9D0', 0.6) +
    cloud(700, 384, 280, 24, '#F3B9CB', 0.6) +
    cloud(620, 486, 230, 16, '#FFE4C8', 0.7) +
    cloud(60, 516, 200, 18, '#FFCDBD', 0.6) +
    // The last of the sun.
    p.dab('#FFF3CF', VANISH[0], 584, 190, 150, 0.9) +
    disc(VANISH[0], 588, 50, p.lin(ramp('#FFFBEA', '#FFE6A6', '#FFC98E'), 0, 538, 0, 632))
  );
}

/** Rows of rooftops with their first lamps on, softened by the evening haze. */
function city(p: Paint): string {
  const rnd = seeded(5);
  let lamps = '';
  const row = (base: number, lo: number, hi: number, gap: number): string => {
    let d = `M-10 760V${base}`;
    let x = -10;
    while (x < 910) {
      const w = rnd(26, 54);
      // Lower in the middle, where the sun is going down.
      const h = rnd(lo, hi) * (0.45 + 0.75 * Math.min(1, Math.abs(x + w / 2 - VANISH[0]) / 330));
      const top = base - h;
      const kind = rnd();
      d += `V${f(top)}`;
      if (kind < 0.24) d += `Q${f(x + w / 2)} ${f(top - w * 0.95)} ${f(x + w)} ${f(top)}`;
      else if (kind < 0.5) d += `L${f(x + w / 2)} ${f(top - w * 0.42)}L${f(x + w)} ${f(top)}`;
      else if (kind < 0.62) d += `H${f(x + w * 0.34)}V${f(top - 26)}L${f(x + w * 0.5)} ${f(top - 50)}L${f(x + w * 0.66)} ${f(top - 26)}V${f(top)}H${f(x + w)}`;
      else d += `H${f(x + w)}`;
      for (let wy = top + 9; wy < base + 40; wy += 11) for (let wx = x + 6; wx < x + w - 7; wx += 9) if (rnd() < gap) lamps += `M${f(wx)} ${f(wy)}h3.4v4.6h-3.4Z`;
      x += w;
    }
    return `${d}V760Z`;
  };
  const far = row(640, 40, 120, 0);
  const near = row(676, 26, 96, 0.36);
  return (
    shape(far, p.lin([{ o: 0, c: mix(SKY.haze, SKY.high, 0.25) }, { o: 1, c: SKY.low }], 0, 490, 0, 660), 0.75) +
    shape(near, p.lin([{ o: 0, c: mix(SKY.haze, SKY.dusk, 0.48) }, { o: 1, c: mix(SKY.haze, SKY.glow, 0.35) }], 0, 560, 0, 730)) +
    shape(lamps, '#FFE3A1', 0.9) +
    p.dab(SKY.glow, VANISH[0], 690, 460, 80, 0.75) +
    p.dab('#FFF0C8', VANISH[0], 606, 120, 56, 0.55)
  );
}

/** Stone balustrade across the back, with a hedge below it on the far side. */
function balustrade(p: Paint): string {
  const turned = 'M-9 846V832C-24 806 -22 778 -8 752C-5 740 -5 728 -11 716V696H11V716C5 728 5 740 8 752C22 778 24 806 9 832V846Z';
  const post = (x: number): string =>
    p.stamp('post', `translate(${x} 0)`, () =>
      p.form(turned, p.lin(ramp(mix(SKY.stone, '#FFE9DC', 0.7), SKY.stone, SKY.stoneShade), -18, 0, 22, 0), '#8468A6', { w: 12, a: 0.5, dx: -3, dy: -1, inner: p.dab('#8468A6', 2, 748, 16, 8, 0.6) + p.dab('#8468A6', 2, 838, 18, 10, 0.6) + p.dab('#8468A6', 0, 704, 18, 9, 0.7) + p.dab('#FFF6EC', -9, 796, 6, 26, 0.9) }));
  let posts = '';
  for (let x = 14; x < 900; x += 54) posts += post(x);
  const rail = (y: number, h: number): string =>
    `<rect y="${y}" width="900" height="${h}" fill="${p.lin(ramp(lighten(SKY.stone, 0.45), SKY.stone, SKY.stoneShade), 0, y, 0, y + h)}"/><rect y="${y}" width="900" height="3" fill="#FFF4EA" fill-opacity="0.8"/>`;
  return (
    `<rect y="690" width="900" height="190" fill="${p.lin(ramp('#C09CBC', '#8C74A8'), 0, 690, 0, 870)}"/>` +
    p.dab(SKY.glow, VANISH[0], 712, 330, 60, 0.7) +
    posts +
    rail(674, 26) +
    rail(842, 32) +
    `<rect y="700" width="900" height="9" fill="${SKY.dusk}" fill-opacity="0.22"/>`
  );
}

/** Two pigeons on the rail, one of them combed. They have been through this. */
function pigeons(p: Paint): string {
  const bird = (x: number, dir: 1 | -1, body: string, dim: string, extra: string): string =>
    group(
      `translate(${x} 666) scale(${dir * 1.1} 1.1)`,
      line('M-6 0V8M2 0V8', '#E58A7C', 2.4) +
        p.form('M-20 -12C-30 -10 -40 -5 -47 1C-38 4 -28 4 -21 1C-12 7 8 6 14 -5C20 -14 17 -22 18 -29C18 -39 7 -43 0 -38C-6 -33 -5 -26 -9 -20C-12 -15 -16 -13 -20 -12Z', p.lin(ramp(lighten(body, 0.35), body, dim), -10, -40, 0, 6), dim, { w: 10, a: 0.6, dx: -2 * dir, dy: -3, glow: 0.5 }) +
        shape('M-32 -2C-24 -15 -8 -19 1 -11C-2 1 -16 5 -32 -2Z', dim, 0.55) +
        shape('M17 -32L26 -28L17 -25Z', '#F2A65E') +
        p.dab('#FF8FA8', 11, -25, 7, 5, 0.8) +
        extra,
    );
  return (
    p.dab(DUSK, VANISH[0], 676, 74, 7, 0.4) +
    bird(438, 1, '#FFF4EE', '#C9ACD0', line('M6 -32q3 -4 6 0', '#4A3355', 2)) +
    bird(500, -1, '#A79BCB', '#6F6199', disc(9, -31, 2.4, '#2E2140') + disc(9.8, -31.9, 0.9, '#FFFFFF') + line('M2 -38l-6 -9M6 -40l0 -11M10 -39l6 -8M-24 -11l-9 -7', '#6F6199', 2.4) + leaf(p, 5, -46, 13, -60, '#B5DB74', '#77AE4E', 0.42))
  );
}

/** Paving in perspective, washed with lamplight. */
function floor(p: Paint): string {
  const [vx, vy] = VANISH;
  const at = (x: number, y: number): Xy => [vx + ((x - vx) * (y - vy)) / (1200 - vy), y];
  const rows = [WALL_FOOT, 896, 928, 972, 1032, 1112, 1212];
  let tint = '';
  let joints = '';
  for (let r = 0; r < rows.length - 1; r++) {
    const [y0, y1] = [rows[r] as number, rows[r + 1] as number];
    for (let c = -9; c < 9; c++) if ((r * 5 + c * 3 + 60) % 7 < 2) tint += `M${xy(at(vx + c * 132, y0))}L${xy(at(vx + (c + 1) * 132, y0))}L${xy(at(vx + (c + 1) * 132, y1))}L${xy(at(vx + c * 132, y1))}Z`;
    joints += `M0 ${y1}H900`;
  }
  for (let c = -9; c <= 9; c++) joints += `M${xy(at(vx + c * 132, WALL_FOOT))}L${xy(at(vx + c * 132, 1200))}`;
  return (
    `<rect y="${WALL_FOOT}" width="900" height="${1200 - WALL_FOOT}" fill="${p.lin(ramp('#A98BBE', SKY.floor, '#D8B4C4'), 0, WALL_FOOT, 0, 1200)}"/>` +
    shape(tint, '#9A7BB4', 0.2) +
    line(joints, '#8B6DA6', 2.4, 0.28) +
    group('translate(0 2)', line(joints, '#FFF1EA', 1.6, 0.28)) +
    `<rect y="${WALL_FOOT}" width="900" height="26" fill="${p.lin([{ o: 0, c: SKY.dusk, a: 0.55 }, { o: 1, c: SKY.dusk, a: 0 }], 0, WALL_FOOT, 0, WALL_FOOT + 26)}"/>` +
    p.dab(SKY.glow, 470, 1060, 430, 120, 0.7)
  );
}

/** A bulb on a wire: halo, glass and a bright heart. */
function bulb(p: Paint, x: number, y: number, k: number): string {
  return (
    p.dab(SKY.bulb, x, y + 10 * k, 46 * k, 46 * k, 0.62) +
    `<rect x="${f(x - 3 * k)}" y="${f(y - 3 * k)}" width="${f(6 * k)}" height="${f(8 * k)}" rx="1.5" fill="#6B5590"/>` +
    disc(x, y + 13 * k, 8.4 * k, SKY.bulb, 1, 10 * k) +
    disc(x, y + 13 * k, 5 * k, SKY.bulbCore, 1, 6.4 * k)
  );
}

function stringLights(p: Paint): string {
  const strand = (a: Xy, b: Xy, c: Xy, count: number, k: number): string => {
    const at = (t: number): Xy => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]];
    let bulbs = '';
    for (let i = 0; i < count; i++) {
      const [x, y] = at((i + 0.5) / count);
      bulbs += bulb(p, x, y, k);
    }
    return line(`M${xy(a)}Q${xy(b)} ${xy(c)}`, '#5F4C88', 2.4, 0.8) + bulbs;
  };
  return strand([-20, 226], [220, 250], [420, -20], 7, 0.85) + strand([-20, 60], [420, 330], [920, 40], 13, 1);
}

/** Round bistro table for two: a cloth, a candle and two pink lemonades. The chairs wait on either side. */
function table(p: Paint): string {
  const { x, top, foot } = TABLE;
  const iron = '#6E5C97';
  const mint = '#8ED2C6';
  const chair = (s: 1 | -1): string =>
    group(
      `translate(${x + s * 96} 0) scale(${s} 1)`,
      line('M26 700C34 770 30 800 28 822L36 940M-26 826L-34 940M28 822L20 930M-24 826L-18 930', iron, 6) +
        p.form('M20 694C16 676 44 676 42 696C44 740 40 780 36 806C28 812 24 810 20 806C24 770 24 730 20 694Z', mint, darken(mint, 0.35), { w: 10, a: 0.5 }) +
        p.form('M-36 816C-20 808 20 808 36 816C40 824 36 832 30 832H-32C-40 830 -40 822 -36 816Z', lighten(mint, 0.15), darken(mint, 0.35), { w: 9, a: 0.5 }),
    );
  const cloth = `M${x - 78} ${top}C${x - 80} ${top + 30} ${x - 86} ${top + 52} ${x - 82} ${top + 66}Q${x - 66} ${top + 80} ${x - 52} ${top + 66}Q${x - 34} ${top + 86} ${x - 18} ${top + 70}Q${x} ${top + 90} ${x + 18} ${top + 70}Q${x + 34} ${top + 86} ${x + 52} ${top + 66}Q${x + 66} ${top + 80} ${x + 82} ${top + 66}C${x + 86} ${top + 52} ${x + 80} ${top + 30} ${x + 78} ${top}Z`;
  const glass = (gx: number): string =>
    p.dab('#7E6AA8', gx + 3, top + 3, 16, 5, 0.5) +
    line(`M${gx + 3} ${top - 18}L${gx + 13} ${top - 54}`, '#FFFFFF', 3, 0.9) +
    shape(`M${gx - 12} ${top - 38}L${gx - 9} ${top + 1}Q${gx} ${top + 5} ${gx + 9} ${top + 1}L${gx + 12} ${top - 38}Z`, '#FFFFFF', 0.45) +
    shape(`M${gx - 11} ${top - 28}L${gx - 8} ${top}Q${gx} ${top + 3} ${gx + 8} ${top}L${gx + 11} ${top - 28}Z`, p.fit('drink', (id) => linear(id, ramp('#FFC2B4', '#FF7FA0')))) +
    disc(gx - 11, top - 38, 6.5, '#FFE27A', 1, 7);
  return (
    p.dab('#5C4688', x + 10, foot + 2, 150, 16, 0.55) +
    chair(-1) + chair(1) +
    shape(`M${x - 6} ${top + 40}H${x + 6}L${x + 9} ${foot - 12}C${x + 30} ${foot - 8} ${x + 40} ${foot - 2} ${x + 42} ${foot + 4}H${x - 42}C${x - 40} ${foot - 2} ${x - 30} ${foot - 8} ${x - 9} ${foot - 12}Z`, p.lin(ramp(lighten(iron, 0.3), iron, darken(iron, 0.2)), x - 20, 0, x + 24, 0)) +
    p.form(cloth, p.lin(ramp('#FFF9F0', '#FBE6E4', '#DDBFD6'), x - 80, 0, x + 84, 0), '#A98BBE', {
      w: 14, a: 0.45,
      inner: [-52, -18, 18, 52].map((dx) => p.dab('#A98BBE', x + dx, top + 62, 8, 46, 0.6) + p.dab('#FFFFFF', x + dx - 14, top + 52, 9, 34, 0.7)).join(''),
    }) +
    disc(x, top, 80, '#FFFBF3', 1, 15) +
    disc(x, top + 1, 72, '#FCE9DF', 0.8, 11) +
    p.dab(SKY.bulb, x, top - 26, 96, 74, 0.75) +
    glass(x - 40) + glass(x + 42) +
    `<rect x="${x - 13}" y="${top - 34}" width="26" height="36" rx="7" fill="#FFE9C0" fill-opacity="0.85"/><rect x="${x - 9}" y="${top - 14}" width="18" height="14" rx="4" fill="#FFF8EA"/>` +
    shape(`M${x} ${top - 34}C${x + 7} ${top - 25} ${x + 7} ${top - 16} ${x} ${top - 15}C${x - 7} ${top - 16} ${x - 7} ${top - 25} ${x} ${top - 34}Z`, '#FFB04F') +
    disc(x, top - 20, 2.6, '#FFF6D8', 1, 4)
  );
}

/** An old street lamp at the left: the warm light on both their faces. */
function lamp(p: Paint): string {
  const iron = p.lin(ramp('#8A76B4', '#5D4B88', '#473A70'), 32, 0, 60, 0);
  return (
    p.dab(SKY.bulb, 44, 356, 230, 240, 0.7) +
    p.dab('#5C4688', 52, 908, 60, 9, 0.6) +
    `<rect x="40" y="420" width="9" height="470" fill="${iron}"/><rect x="35" y="560" width="19" height="9" rx="4" fill="${iron}"/><rect x="34" y="436" width="21" height="10" rx="4" fill="${iron}"/>` +
    shape('M38 800H51L56 890Q64 896 66 908H23Q25 896 33 890Z', iron) +
    shape('M16 322H73L62 418H27Z', p.lin([{ o: 0, c: '#FFE7AE' }, { o: 0.6, c: '#FFF6D8' }, { o: 1, c: '#FFC978' }], 0, 322, 0, 418)) +
    p.dab('#FFFFFF', 44, 376, 22, 34, 0.95) +
    line('M16 322L27 418M73 322L62 418M44.5 322V418', '#5D4B88', 3.4, 0.9) +
    shape('M8 324C14 300 32 290 40 286Q44 272 49 286C57 290 75 300 81 324Z', iron) +
    `<rect x="24" y="414" width="41" height="9" rx="4" fill="${iron}"/>`
  );
}

/** A lemon tree in a pot at the right. */
function tree(p: Paint): string {
  const rnd = seeded(44);
  let back = '';
  let front = '';
  for (let i = 0; i < 60; i++) {
    const a = rnd(0, Math.PI * 2);
    const r = Math.sqrt(rnd()) * 74;
    const [x, y] = [856 + Math.cos(a) * r, 584 + Math.sin(a) * r * 0.95];
    const k = Math.max(0, Math.min(4, Math.round(((x + y - 1440) / 150) * 3 + 2)));
    const lit = mix(k % 2 ? '#A9D99A' : '#8CCB95', SKY.dusk, 0.04 + k * 0.09);
    const one = leaf(p, x, y, rnd(34, 48), rnd(-160, -20) + (x < 856 ? -20 : 20), lit, mix(lit, '#4F6E84', 0.42), 0.4);
    if (i < 26) back += one;
    else front += one;
  }
  const lemon = (x: number, y: number): string => disc(x, y, 11, p.fit('lemon', (id) => radial(id, ramp('#FFF3A8', '#FFD44F', '#E8A53C'), 0.36, 0.3, 0.75)), 1, 13);
  return (
    p.dab('#5C4688', 862, 956, 84, 12, 0.6) +
    shape('M850 640C854 720 852 790 850 862H864C864 790 866 720 866 640Z', p.lin(ramp('#A6847E', '#6E5574'), 848, 0, 868, 0)) +
    disc(856, 584, 62, mix(SKY.leafDark, SKY.dusk, 0.25), 1, 58) +
    back + lemon(826, 610) + lemon(884, 566) + front + lemon(852, 634) + lemon(816, 552) +
    p.form('M812 866H904L892 950Q858 960 824 950Z', p.lin(ramp('#F3B29C', '#D98A86', '#A9698A'), 812, 0, 904, 0), '#7C4C78', { w: 18, a: 0.5 }) +
    `<rect x="806" y="854" width="104" height="22" rx="9" fill="${p.lin(ramp('#FFCDB4', '#DB8E8A'), 806, 0, 900, 0)}"/>`
  );
}

function backdrop(ctx: ArtContext): string {
  const p = new Paint(ctx, 'meetBg');
  // Where he stands: a soft contact shadow, falling away from the lamp. Hers walks with her.
  const stand = (x: number, w: number): string => p.dab('#5C4688', x + 26, THEO.ground + 6, w * 1.35, 24, 0.42) + p.dab('#4C3A78', x + 4, THEO.ground, w, 13, 0.75);
  return p.wrap(sky(p) + city(p) + balustrade(p) + pigeons(p) + floor(p) + stringLights(p) + lamp(p) + group('translate(24 -6)', tree(p)) + table(p) + stand(THEO.x - 4, 118));
}

/* The foreground ---------------------------------------------------------------------------- */

/** Flowers and leaves close to us in the bottom corners, a sprig in the top ones, and drifting lights. */
function foreground(ctx: ArtContext): string {
  const p = new Paint(ctx, 'meetFront');
  const bokeh = ([x, y, r, c, a]: readonly [number, number, number, string, number]): string =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.fit(`bokeh${c}`, (id) => radial(id, [{ o: 0, c, a: 0.5 }, { o: 0.78, c, a: 0.62 }, { o: 0.92, c: lighten(c, 0.4), a: 0.85 }, { o: 1, c, a: 0 }]))}" fill-opacity="${a}"/>`;
  const greens: readonly [string, string][] = [['#6FA08E', '#4B7377'], ['#5E8A86', '#435F72'], ['#8DB793', '#5B8780']];
  const bunch = (list: readonly (readonly [number, number, number, number, 0 | 1 | 2])[]): string => list.map(([x, y, len, deg, g]) => leaf(p, x, y, len, deg, ...(greens[g] as [string, string]), 0.3)).join('');
  const bottom =
    bunch([
      [10, 1210, 210, -84, 1], [70, 1214, 176, -62, 1], [-10, 1150, 150, -50, 0], [130, 1216, 128, -38, 0], [40, 1216, 170, -108, 0], [186, 1226, 84, -26, 2], [110, 1220, 120, -84, 2],
      [892, 1210, 220, -98, 1], [828, 1214, 176, -118, 1], [912, 1150, 150, -132, 0], [768, 1216, 122, -142, 0], [866, 1216, 170, -74, 0], [706, 1222, 92, -154, 2], [792, 1220, 116, -96, 2],
      [290, 1224, 88, -40, 0], [350, 1226, 84, -142, 1], [420, 1226, 80, -50, 2], [500, 1226, 84, -132, 0], [570, 1226, 82, -44, 1], [640, 1226, 80, -140, 2],
    ]);
  const blooms =
    sprig(p, 96, 1200, 172, -72, '#A98BDC') + sprig(p, 806, 1204, 176, -106, '#A98BDC') + sprig(p, 846, 1210, 220, -98, '#A98BDC') + sprig(p, 52, 1208, 206, -84, '#A98BDC') +
    rose(p, 34, 1112, 50, '#F27A9A', 10) + daisy(p, 112, 1128, 30, 12, '#FFF7F2', '#D9C6E6') + rose(p, 100, 1182, 44, '#FFB08C', 40) + rose(p, 10, 1190, 42, '#E0578A', 70) + daisy(p, 172, 1184, 24, 0, '#FFF7F2', '#D9C6E6') +
    rose(p, 868, 1106, 52, '#FFA98E', 30) + daisy(p, 790, 1134, 30, 20, '#FFF7F2', '#D9C6E6') + rose(p, 808, 1186, 42, '#F27A9A', 0) + rose(p, 892, 1186, 44, '#E0578A', 55) + daisy(p, 738, 1188, 23, 10, '#FFF7F2', '#D9C6E6') +
    daisy(p, 330, 1196, 19, 0, '#FFF7F2', '#D9C6E6') + daisy(p, 534, 1200, 18, 20, '#FFF7F2', '#D9C6E6');
  const top = bunch([
    [-14, -12, 130, 62, 1], [26, -20, 112, 78, 0], [-16, 40, 104, 40, 0], [78, -18, 88, 60, 2], [-14, 96, 84, 30, 2],
    [914, -12, 130, 118, 1], [872, -20, 112, 100, 0], [916, 40, 104, 140, 0], [820, -18, 88, 118, 2], [914, 96, 84, 150, 2],
  ]);
  // One evening over everybody: lamplight from the left, dusk gathering at the right and below.
  const evening = p.dab('#FFC98A', 90, 380, 460, 520, 0.17) + p.dab(DUSK, 960, 900, 440, 760, 0.12) + p.dab(DUSK, 450, 1240, 760, 300, 0.2);
  return p.wrap(
    evening +
    ([[22, 1010, 40, '#FFD78A', 0.8], [92, 1046, 20, '#FF9DB6', 0.8], [880, 1000, 46, '#FFD78A', 0.75], [820, 1056, 22, '#C9A8F2', 0.8]] as const).map(bokeh).join('') +
      bottom + blooms +
      `<rect y="1090" width="900" height="110" fill="${p.lin([{ o: 0, c: '#5C4688', a: 0 }, { o: 1, c: '#5C4688', a: 0.42 }], 0, 1090, 0, 1200)}"/>` +
      top +
      ([[128, 96, 30, '#FFD78A', 0.6], [56, 150, 18, '#FFC0CC', 0.7], [872, 176, 24, '#FFC0CC', 0.7], [866, 236, 15, '#FFD78A', 0.7]] as const).map(bokeh).join(''),
  );
}

export const meetLayers: LayerDef[] = [
  { id: 'meetBg', z: 0, bounds: () => FULL_STAGE, build: backdrop },
  { id: 'loveWaiting', z: 20, bounds: () => AREA.waiting, build: (c) => theo(c, 'waiting'), detail: 1.3 },
  { id: 'loveSmitten', z: 21, bounds: () => AREA.smitten, build: (c) => theo(c, 'smitten'), detail: 1.3 },
  { id: 'meetFront', z: 90, bounds: () => FULL_STAGE, build: foreground },
];
