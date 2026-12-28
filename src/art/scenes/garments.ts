/**
 * Clothes, shoes, bags and jewelry on the full figure. Everything hangs on the outlines in `FIGURE`
 * and takes its colours from the data, so a new outfit in an existing cut is a data entry.
 *
 * Cloth is built from fold lines: curves from the seam to the hem, left to right. `drape` closes them
 * into one piece with a rounded hem, then shades each flute between two folds like a cone lit from
 * the upper left: bright just past the fold, melting into shade at the next one.
 *
 * @author Krish Kowli
 */
import { darken, hexToRgb, lighten, luminance, mix, rgbToHex } from '../color';
import { FIGURE, HEAD, headToFigure, onFoot, OPEN_TOE, tilted } from '../figure';
import { polyBounds, pointInPoly } from '../shapes';
import { linear, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, LayerDef, Point } from '../types';
import { falloff, feather, puff } from '../layers/skin';

type XY = readonly [number, number];
/** A cubic curve: start, two handles, end. */
type Curve = readonly [XY, XY, XY, XY];
type Ids = (name: string) => string;

const CX = FIGURE.cx;

/* Colour ------------------------------------------------------------------------------------ */

const PLUM = '#7A3F8F';

/** Light to dark tones of one fabric. Shadows lean to plum on strong colours and to warm lilac on pale ones. */
interface Ramp {
  lit: string;
  base: string;
  half: string;
  shade: string;
  deep: string;
}

/** The colour multiplied by itself: darker, but richer instead of dirtier. */
const rich = (c: string): string => rgbToHex(hexToRgb(c).map((v) => (v * v) / 255) as [number, number, number]);
/** The brightest version of the same hue. */
const vivid = (c: string): string => {
  const rgb = hexToRgb(c);
  const top = Math.max(...rgb, 1);
  return rgbToHex(rgb.map((v) => (v * 255) / top) as [number, number, number]);
};

function ramp(c: string): Ramp {
  const pale = luminance(c) > 0.72;
  const dark = pale ? mix(mix(c, '#C98A60', 0.55), '#8C76C0', 0.42) : darken(mix(rich(c), PLUM, 0.34), 0.08);
  const lit = pale ? mix(c, '#FFF8EC', 0.75) : mix(mix(c, vivid(c), 0.5), '#FFF8EC', 0.36);
  return { lit, base: c, half: mix(c, dark, 0.26), shade: mix(c, dark, 0.58), deep: mix(c, dark, 0.96) };
}

/* Path helpers ------------------------------------------------------------------------------ */

const f1 = (v: number): string => String(Math.round(v * 10) / 10);
const p2 = ([x, y]: XY): string => `${f1(x)} ${f1(y)}`;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixXY = (a: XY, b: XY, t: number): XY => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const mixCurve = (a: Curve, b: Curve, t: number): Curve => [mixXY(a[0], b[0], t), mixXY(a[1], b[1], t), mixXY(a[2], b[2], t), mixXY(a[3], b[3], t)];
const down = (c: Curve): string => `C${p2(c[1])} ${p2(c[2])} ${p2(c[3])}`;
const up = (c: Curve): string => `C${p2(c[2])} ${p2(c[1])} ${p2(c[0])}`;
/** A point past the end of a curve, straight on. */
const past = (c: Curve, len: number): XY => {
  const [dx, dy] = [c[3][0] - c[2][0], c[3][1] - c[2][1]];
  const k = len / (Math.hypot(dx, dy) || 1);
  return [c[3][0] + dx * k, c[3][1] + dy * k];
};
/** Draws the strip between two curves as a path. */
type Strip = (a: Curve, b: Curve) => string;
const between: Strip = (a, b) => `M${p2(a[0])}${down(a)}L${p2(b[3])}${up(b)}Z`;
/** A fold run `ext` past the hem. Long skirt folds do fine with whole pixels, which keeps the markup small. */
const panel = (ext: number, fine = false): Strip => (a, b) => {
  const r = fine ? p2 : ([x, y]: XY): string => `${Math.round(x)} ${Math.round(y)}`;
  return `M${r(a[0])}C${r(a[1])} ${r(a[2])} ${r(a[3])}L${r(past(a, ext))}L${r(past(b, ext))}L${r(b[3])}C${r(b[2])} ${r(b[1])} ${r(b[0])}Z`;
};
/** Only the last stretch above the hem: all that shows of an underskirt. */
const edge = (ext: number): Strip => (a, b) => `M${p2(along(a, 0.7))}L${p2(past(a, ext))}L${p2(past(b, ext))}L${p2(along(b, 0.7))}Z`;

function along(c: Curve, t: number): XY {
  const u = 1 - t;
  const f = (i: 0 | 1): number => u * u * u * c[0][i] + 3 * u * u * t * c[1][i] + 3 * u * t * t * c[2][i] + t * t * t * c[3][i];
  return [f(0), f(1)];
}

/** Offsets from the body's centre line, so patterns can be written like a tailor's: how far out, how far down. */
const at = (dx: number, y: number): XY => [CX + dx, y];
const flip = (c: Curve): Curve => c.map(([x, y]) => [2 * CX - x, y] as const) as unknown as Curve;
const curve = (...p: [number, number, number, number, number, number, number, number]): Curve => [at(p[0], p[1]), at(p[2], p[3]), at(p[4], p[5]), at(p[6], p[7])];

const stroke = (d: string, color: string, w: number, a = 1, cap: 'round' | 'butt' = 'round'): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${a}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
/** A trim that ends square, for edges that stop at a seam. */
const trimmed = (d: string, color: string, w: number, a = 1): string => stroke(d, color, w, a, 'butt');
const fill = (d: string, paint: string, a = 1): string => `<path d="${d}" fill="${paint}"${a === 1 ? '' : ` fill-opacity="${a}"`}/>`;

/** The speck in the corner is always clipped away; the preview renderer panics on far-off clipped groups without it. */
const clipped = (id: string, inner: string): string => `<g clip-path="${url(id)}"><path d="M0 0h1v1h-1Z"/>${inner}</g>`;
const clipDef = (id: string, d: string): string => `<clipPath id="${id}"><path d="${d}"/></clipPath>`;

/** Small seeded generator: a scattered pattern must land in the same place on every build. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Cloth ------------------------------------------------------------------------------------- */

/** Shade with one crisp edge along `crisp` that melts away toward `soft`. */
const melt = (crisp: Curve, soft: Curve, paint: string, a: number, steps = 6, strip: Strip = between): string =>
  `<g fill="${paint}">${falloff(a, steps).map((o, i) => `<path d="${strip(crisp, mixCurve(crisp, soft, 1 - i / steps))}" fill-opacity="${o.toFixed(2)}"/>`).join('')}</g>`;

/** A soft band of light between two folds, centred at `mid` (0..1 across). */
const sheen = (l: Curve, r: Curve, mid: number, half: number, paint: string, a: number, steps = 5, strip: Strip = between): string =>
  `<g fill="${paint}">${falloff(a, steps)
    .map((o, i) => {
      const w = half * (1 - i / steps);
      return `<path d="${strip(mixCurve(l, r, mid - w), mixCurve(l, r, mid + w))}" fill-opacity="${o.toFixed(2)}"/>`;
    })
    .join('')}</g>`;

/** Fold lines fanned between two silhouette edges. `us` are 0..1 across; the middle hangs `arc` lower at the hem. */
function fan(left: Curve, right: Curve, us: readonly number[], arc: number, sway = 0): Curve[] {
  return us.map((u) => {
    const c = mixCurve(left, right, u);
    const belly = 1 - (2 * u - 1) ** 2;
    const move = (q: XY, dx: number, dy: number): XY => [q[0] + dx * belly, q[1] + dy * belly];
    return [move(c[0], 0, 5), move(c[1], sway * 0.3, 6), move(c[2], sway, arc * 0.6), move(c[3], -sway * 0.7, arc)];
  });
}

interface Drape {
  id: Ids;
  name: string;
  /** Left to right. */
  folds: readonly Curve[];
  /** How far each flute's hem bulges below its folds. */
  drop: (i: number) => number;
  paint: string;
  dark: string;
  light: string;
  /** 0..1 strength of the fold shading, per flute. */
  deep?: number | ((i: number) => number);
  /** How far across a flute its shade melts, 0..1. */
  reach?: number;
  steps?: number;
  /** How the shading strips are cut: whole folds by default. */
  cutTo?: (ext: number) => Strip;
  /** Prints on the cloth, under the fold shading. */
  print?: string;
  /** Anything over the shading, still inside the piece. */
  over?: string;
}

/** The hem alone, right to left, as path commands from the last fold's end. */
function hemOf(folds: readonly Curve[], drop: (i: number) => number): string {
  let d = '';
  for (let i = folds.length - 2; i >= 0; i--) {
    const l = folds[i];
    const r = folds[i + 1];
    if (!l || !r) continue;
    const tip = (c: Curve, side: number): XY => {
      const [hx, hy] = [c[3][0] - c[2][0], c[3][1] - c[2][1]];
      const len = Math.hypot(hx, hy) || 1;
      const k = drop(i) * (side < 0 ? 1.55 : 1.05);
      const w = (r[3][0] - l[3][0]) * (side < 0 ? -0.12 : 0.3);
      return [c[3][0] + (hx / len) * k + w, c[3][1] + (hy / len) * k];
    };
    d += `C${p2(tip(r, -1))} ${p2(tip(l, 1))} ${p2(l[3])}`;
  }
  return d;
}

function outlineOf(folds: readonly Curve[], drop: (i: number) => number): string {
  const first = folds[0];
  const last = folds[folds.length - 1];
  if (!first || !last) return '';
  return `M${folds.map((c) => p2(c[0])).join('L')}${down(last)}${hemOf(folds, drop)}${up(first)}Z`;
}

const hemLine = (folds: readonly Curve[], drop: (i: number) => number): string => {
  const last = folds[folds.length - 1];
  return last ? `M${p2(last[3])}${hemOf(folds, drop)}` : '';
};

function drape(o: Drape): string {
  const { folds, dark, light, deep = 1, reach = 0.72, steps = 6, cutTo = panel } = o;
  const d = outlineOf(folds, o.drop);
  const clip = o.id(`${o.name}-clip`);
  const flutes = folds.slice(0, -1).map((l, i) => {
    const r = folds[i + 1] ?? l;
    const a = typeof deep === 'number' ? deep : deep(i);
    const strip = cutTo(o.drop(i) + 4);
    return a ? melt(r, mixCurve(r, l, reach), dark, 0.82 * a, steps, strip) + sheen(l, r, 0.24, 0.22, light, 0.75 * a, Math.max(3, steps - 4), strip) : '';
  });
  return `<defs>${clipDef(clip, d)}</defs>${fill(d, o.paint)}${clipped(clip, (o.print ?? '') + flutes.join('') + (o.over ?? ''))}`;
}

/** Shadow one piece throws on the piece below it. */
const cast = (id: string, d: string, color: string, dy: number, a: number, steps = 5): string =>
  `<defs><path id="${id}" d="${d}"/></defs><g fill="${color}">${falloff(a, steps).map((o, i) => `<use href="#${id}" transform="translate(${f1(2 * (1 - i / steps))} ${f1(dy * (1 - i / steps))})" fill-opacity="${o.toFixed(3)}"/>`).join('')}</g>`;

/* Small motifs ------------------------------------------------------------------------------ */

const sparkle = (x: number, y: number, r: number): string => {
  const q = r * 0.16;
  return `M${f1(x)} ${f1(y - r)}Q${f1(x + q)} ${f1(y - q)} ${f1(x + r)} ${f1(y)}Q${f1(x + q)} ${f1(y + q)} ${f1(x)} ${f1(y + r)}Q${f1(x - q)} ${f1(y + q)} ${f1(x - r)} ${f1(y)}Q${f1(x - q)} ${f1(y - q)} ${f1(x)} ${f1(y - r)}Z`;
};

/** A plump five-pointed star with rounded tips. */
function star(x: number, y: number, r: number, deg = 0): string {
  const pts = Array.from({ length: 10 }, (_, i): XY => {
    const a = ((deg - 90 + i * 36) * Math.PI) / 180;
    const k = i % 2 === 0 ? r : r * 0.54;
    return [x + Math.cos(a) * k, y + Math.sin(a) * k];
  });
  const mid = (i: number, t: number): XY => mixXY(pts[(i + 10) % 10] ?? [x, y], pts[(i + 1) % 10] ?? [x, y], t);
  let d = `M${p2(mid(9, 0.72))}`;
  for (let i = 0; i < 10; i++) d += i % 2 === 0 ? `Q${p2(pts[i] ?? [x, y])} ${p2(mid(i, 0.28))}` : `L${p2(pts[i] ?? [x, y])}L${p2(mid(i, 0.72))}`;
  return `${d}Z`;
}

/** Many round dots as one path: dots of three sizes, from `r` up. */
const dots = (spots: readonly XY[], r: number, color: string, a: number): string =>
  [0, 1, 2].map((k) => stroke(spots.filter((_, i) => i % 3 === k).map(([x, y]) => `M${f1(x)} ${f1(y)}h.1`).join(''), color, r * (1 + k * 0.42) * 2, a)).join('');

/** Points scattered inside a polygon at least `gap` apart; `keep` thins them out. */
function scatter(poly: readonly Point[], gap: number, seed: number, keep: (x: number, y: number) => number = () => 1): XY[] {
  const rng = seeded(seed);
  const b = polyBounds(poly);
  const out: XY[] = [];
  for (let i = 0; i < 1400; i++) {
    const x = b.x + rng() * b.w;
    const y = b.y + rng() * b.h;
    if (rng() > keep(x, y) || !pointInPoly(poly, x, y)) continue;
    if (out.every(([px, py]) => Math.hypot(px - x, py - y) > gap)) out.push([x, y]);
  }
  return out;
}

const polyOf = (l: Curve, r: Curve): Point[] => {
  const ts = [0, 0.2, 0.4, 0.6, 0.8, 1];
  return [...ts.map((t) => along(l, t)), ...[...ts].reverse().map((t) => along(r, t))].map(([x, y]) => ({ x, y }));
};

/* Paints both outfits share ----------------------------------------------------------------- */

const vertical = (id: string, stops: readonly Stop[], y0: number, y1: number): string => linear(id, stops, 0, y0, 0, y1, true);

/** Flat tones and soft dabs of one fabric, under ids starting with `k`. */
const fabric = (id: Ids, k: string, r: Ramp): string =>
  linear(id(`${k}-dark`), [{ o: 0, c: r.shade }, { o: 1, c: r.deep }]) +
  linear(id(`${k}-light`), [{ o: 0, c: r.lit }, { o: 1, c: r.lit, a: 0.7 }]) +
  feather(id(`${k}-glow`), r.lit) +
  feather(id(`${k}-dusk`), r.deep);

/** A gather or crease: one crisp line, shade melting to one side and light to the other. */
function crease(id: Ids, k: string, x0: number, y0: number, x1: number, y1: number, bow: number, w: number, a: number): string {
  const g = curve(x0, y0, lerp(x0, x1, 0.4) + bow, lerp(y0, y1, 0.3), lerp(x0, x1, 0.8) + bow, lerp(y0, y1, 0.7), x1, y1);
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [nx, ny] = [(y1 - y0) / len, -(x1 - x0) / len];
  const side = (d: number): Curve => [g[0], [g[1][0] + nx * d * 0.7, g[1][1] + ny * d * 0.7], [g[2][0] + nx * d, g[2][1] + ny * d], [g[3][0] + nx * d * 0.5, g[3][1] + ny * d * 0.5]];
  return melt(g, side(-w * 0.7), url(id(`${k}-light`)), a * 0.75, 3) + melt(g, side(w), url(id(`${k}-dark`)), a, 4);
}

/* Sunset Twirl: the dress ------------------------------------------------------------------- */

const TWIRL_L = curve(-52, 522, -104, 576, -118, 692, -190, 790);
const TWIRL_R = curve(52, 522, 104, 582, 116, 688, 176, 801);

function dress(c: ArtContext): string {
  const id: Ids = (name) => sid(c, 'figOutfit', name);
  const { main, second, accent } = c.outfit;
  const m = ramp(main);
  const s = ramp(second);
  const warm = mix(rich(second), main, 0.5);

  // Three layers of skirt, each a little longer and paler than the one above.
  const top = fan(TWIRL_L, TWIRL_R, [0, 0.12, 0.31, 0.44, 0.63, 0.76, 0.9, 1], 40, 22);
  const mid = fan(curve(-50, 540, -98, 594, -120, 706, -196, 812), curve(50, 540, 98, 594, 118, 702, 181, 823), [0, 0.08, 0.2, 0.36, 0.5, 0.58, 0.72, 0.84, 0.94, 1], 42, 18);
  const low = fan(curve(-46, 560, -92, 614, -116, 726, -187, 829), curve(46, 560, 92, 614, 114, 720, 174, 840), [0, 0.1, 0.17, 0.27, 0.41, 0.54, 0.67, 0.78, 0.88, 1], 43, 14);
  const topDrop = (i: number): number => [16, 25, 18, 25, 19, 20, 12][i] ?? 18;
  const midDrop = (i: number): number => [10, 16, 21, 17, 11, 19, 16, 13, 9][i] ?? 14;
  const midD = outlineOf(mid, midDrop);
  const topD = outlineOf(top, topDrop);

  const defs =
    `<defs>` +
    fabric(id, 'm', m) +
    fabric(id, 's', { ...s, shade: warm, deep: mix(warm, main, 0.4) }) +
    vertical(id('ombre'), [{ o: 0, c: main }, { o: 0.45, c: main }, { o: 0.8, c: mix(main, second, 0.62) }, { o: 1, c: second }], 520, 858) +
    vertical(id('fold-dark'), [{ o: 0, c: m.deep, a: 0 }, { o: 0.16, c: m.deep, a: 0.6 }, { o: 0.45, c: m.deep, a: 0.95 }, { o: 0.75, c: m.shade }, { o: 1, c: mix(main, warm, 0.5) }], 524, 862) +
    vertical(id('fold-light'), [{ o: 0, c: m.lit, a: 0 }, { o: 0.2, c: m.lit, a: 0.35 }, { o: 0.6, c: mix(m.lit, second, 0.25), a: 0.85 }, { o: 1, c: accent }], 524, 862) +
    vertical(id('mid-paint'), [{ o: 0, c: second }, { o: 1, c: mix(second, accent, 0.45) }], 802, 882) +
    vertical(id('low-paint'), [{ o: 0, c: mix(second, accent, 0.6) }, { o: 1, c: mix(accent, '#FFFFFF', 0.35) }], 822, 902) +
    linear(id('side'), [{ o: 0, c: m.lit, a: 0.3 }, { o: 0.35, c: m.lit, a: 0 }, { o: 0.6, c: m.deep, a: 0 }, { o: 1, c: m.deep, a: 0.45 }], CX - 150, 0, CX + 165, 0, true) +
    linear(id('bodice'), [{ o: 0, c: mix(main, m.lit, 0.3) }, { o: 0.45, c: main }, { o: 1, c: m.shade }], CX - 80, 340, CX + 84, 470, true) +
    linear(id('satin'), [{ o: 0, c: s.lit }, { o: 0.45, c: second }, { o: 1, c: warm }]) +
    linear(id('satin-x'), [{ o: 0, c: s.lit }, { o: 0.5, c: second }, { o: 1, c: warm }], 0, 0, 1, 0.4) +
    `</defs>`;

  // Glitter falls down the skirt and gathers at the hem.
  const field = polyOf(TWIRL_L, TWIRL_R).map((q) => ({ x: lerp(CX, q.x, 0.96), y: q.y + (q.y > 762 ? 34 : 0) }));
  const falling = (_x: number, y: number): number => Math.max(0, (y - 570) / 275) ** 1.5;
  const stars = scatter(field, 27, 8, falling);
  const dust = scatter(field, 11, 11, (x, y) => (stars.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 11) ? 0 : falling(x, y)));
  const gleam = mix(accent, '#FFFFFF', 0.25);
  const over =
    `<rect x="250" y="500" width="400" height="420" fill="${url(id('side'))}"/>` +
    fill(stars.map(([x, y], i) => sparkle(x, y, 6 + (i % 3) * 2.2)).join(''), gleam) +
    dots(dust, 1.3, gleam, 0.75);

  const skirt =
    drape({ id, name: 'low', folds: low, drop: () => 13, paint: url(id('low-paint')), dark: mix(second, main, 0.15), light: '#FFFFFF', deep: 0.7, steps: 4, cutTo: edge, over: cast(id('fall-mid'), midD, warm, 13, 0.55) }) +
    drape({ id, name: 'mid', folds: mid, drop: midDrop, paint: url(id('mid-paint')), dark: warm, light: mix(accent, '#FFFFFF', 0.4), deep: 0.8, steps: 5, cutTo: edge, over: cast(id('fall-top'), topD, mix(main, warm, 0.4), 15, 0.75) }) +
    stroke(hemLine(mid, midDrop), mix(accent, '#FFFFFF', 0.5), 2, 0.9) +
    drape({ id, name: 'top', folds: top, drop: topDrop, paint: url(id('ombre')), dark: url(id('fold-dark')), light: url(id('fold-light')), steps: 11, over }) +
    stroke(hemLine(top, topDrop), accent, 2.6);

  return defs + skirt + [-1, 1].map((k) => flutter(id, m, k as 1 | -1)).join('') + bodice(c, id, m) + sash(id, s, warm);
}

/** Wrap bodice: the left front crosses over the right, with soft gathers running into the waist. */
function bodice(c: ArtContext, id: Ids, m: Ramp): string {
  const neckR = curve(58, 324, 52, 354, 34, 380, 4, 392);
  const under = `M${p2(neckR[0])}L${p2(at(88, 337))}${down(curve(88, 337, 95, 360, 82, 384, 75, 400))}${down(curve(75, 400, 75, 440, 52, 482, 53, 532))}L${p2(at(-20, 532))}C${p2(at(-30, 460))} ${p2(at(-22, 400))} ${p2(neckR[3])}${up(neckR)}Z`;
  const neck = curve(-58, 324, -50, 372, -4, 384, 26, 424);
  const wrap = curve(26, 424, 42, 446, 50, 480, 53, 532);
  const over = `M${p2(neck[0])}${down(neck)}${down(wrap)}L${p2(at(-53, 532))}C${p2(at(-52, 482))} ${p2(at(-75, 440))} ${p2(at(-75, 400))}C${p2(at(-82, 384))} ${p2(at(-95, 360))} ${p2(at(-88, 337))}Z`;
  const trim = `M${p2(neck[0])}${down(neck)}${down(wrap)}`;
  return (
    `<defs>${clipDef(id('under'), under)}${clipDef(id('over'), over)}</defs>` +
    fill(under, mix(m.base, m.shade, 0.4)) +
    clipped(id('under'), puff(id('m-glow'), CX + 62, 372, 26, 34, 0.35) + crease(id, 'm', 70, 352, 44, 476, 6, 15, 0.5) + crease(id, 'm', 48, 372, 46, 450, 2, 10, 0.35) + puff(id('m-dusk'), CX + 80, 448, 26, 84, 0.65)) +
    trimmed(`M${p2(neckR[0])}${down(neckR)}`, mix(c.outfit.second, m.base, 0.2), 4.5) +
    trimmed(`M${p2(neckR[0])}${down(neckR)}`, c.outfit.accent, 1.6, 0.6) +
    clipped(id('under'), cast(id('fall-wrap'), over, m.deep, 9, 0.7)) +
    fill(over, url(id('bodice'))) +
    clipped(
      id('over'),
      puff(id('m-glow'), CX - 40, 394, 44, 42, 0.7) +
        puff(id('m-dusk'), CX - 62, 488, 28, 54, 0.5) +
        puff(id('m-dusk'), CX + 26, 520, 60, 30, 0.4) +
        crease(id, 'm', -66, 372, 34, 520, 8, 15, 0.55) +
        crease(id, 'm', -70, 418, 14, 526, 4, 14, 0.6) +
        crease(id, 'm', -38, 366, 44, 500, 10, 13, 0.5) +
        crease(id, 'm', -66, 460, -10, 530, 0, 12, 0.55),
    ) +
    clipped(id('over'), trimmed(trim, m.deep, 9, 0.3)) +
    trimmed(trim, c.outfit.second, 4.5) +
    trimmed(trim, c.outfit.accent, 1.6, 0.9)
  );
}

/** A short flutter sleeve that ripples over the shoulder. */
function flutter(id: Ids, m: Ramp, k: 1 | -1): string {
  const right: Curve[] = [
    curve(66, 392, 72, 404, 76, 408, 77, 412),
    curve(76, 378, 86, 392, 93, 406, 93, 420),
    curve(82, 360, 98, 376, 109, 398, 110, 420),
    curve(80, 340, 104, 350, 124, 380, 127, 410),
    curve(56, 324, 98, 318, 134, 344, 144, 390),
  ];
  const folds = k === 1 ? right : right.map(flip).reverse();
  const paint = id(`flutter-${k}`);
  const drop = (): number => 11;
  return (
    `<defs>${vertical(paint, [{ o: 0, c: mix(m.base, m.half, k === 1 ? 0.7 : 0) }, { o: 1, c: k === 1 ? mix(m.base, m.lit, 0.1) : mix(m.base, m.lit, 0.35) }], 330, 420)}</defs>` +
    cast(id(`fall-sleeve-${k}`), outlineOf(folds, drop), m.deep, 7, 0.24) +
    drape({ id, name: `sleeve-${k}`, folds, drop, paint: url(paint), dark: url(id('m-dark')), light: url(id('m-light')), deep: k === 1 ? 0.75 : 0.65, steps: 5, cutTo: (ext) => panel(ext, true) }) +
    stroke(hemLine(folds, drop), mix(m.lit, '#FFFFFF', 0.25), 2, 0.9)
  );
}

/** A soft bow around a knot at (`kx`, `ky`): two loops, two tails, one pinched knot. */
function bow(id: Ids, name: string, kx: number, ky: number, k: number, warm: string, deep: string, light: string, tails: readonly [number, number, number, number][]): string {
  const q = (x: number, y: number): string => p2([kx + x * k, ky + y * k]);
  const satin = url(id('satin'));
  const loops = [[-1, 56, 34, -8], [1, 48, 30, 1]].map(([side = 1, w = 0, h = 0, lean = 0], i) => {
    const x = (t: number): number => side * w * t;
    const d = `M${q(0, -4)}C${q(x(0.35), -h * 0.9 + lean)} ${q(x(0.95), -h + lean)} ${q(x(1), -h * 0.2 + lean)}C${q(x(1.02), h * 0.55 + lean)} ${q(x(0.5), h * 0.72 + lean)} ${q(0, 7)}Z`;
    const hole = `M${q(side * 9, 0)}C${q(x(0.42), -h * 0.3 + lean)} ${q(x(0.78), -h * 0.46 + lean)} ${q(x(0.87), -h * 0.08 + lean)}C${q(x(0.8), h * 0.26 + lean)} ${q(x(0.45), h * 0.3 + lean)} ${q(side * 9, 0)}Z`;
    const clip = id(`${name}-loop-${i}`);
    return (
      `<defs>${clipDef(clip, d)}</defs>` + cast(id(`${name}-fall-${i}`), d, warm, 6 * k, 0.45, 4) + fill(d, satin) + fill(hole, deep, 0.75) +
      clipped(clip, stroke(`M${q(x(0.1), -9 + lean * 0.4)}C${q(x(0.4), -h * 0.72 + lean)} ${q(x(0.72), -h * 0.78 + lean)} ${q(x(0.86), -h * 0.5 + lean)}`, light, 4.5 * k, 0.8) + stroke(`M${q(side * 6, 3)}Q${q(x(0.4), h * 0.42 + lean)} ${q(x(0.66), h * 0.5 + lean)}`, warm, 2.4 * k, 0.8))
    );
  });
  const ribbons = tails.map(([dx, len, w, bend], i) => {
    const l = `${q(dx * 0.2 + bend, len * 0.35)} ${q(dx * 0.5 - bend, len * 0.6)} ${q(dx, len)}`;
    const d = `M${q(-5, 2)}C${l}L${q(dx + w * 0.5, len - 9)}L${q(dx + w, len + 3)}C${q(dx * 0.5 + w - bend, len * 0.62)} ${q(dx * 0.2 + w * 0.8 + bend, len * 0.35)} ${q(8, 2)}Z`;
    const vein = (t: number): string => `M${q(0, 6)}C${q(dx * 0.2 + w * t + bend, len * 0.35)} ${q(dx * 0.5 + w * t - bend, len * 0.6)} ${q(dx + w * t, len - 4)}`;
    return cast(id(`${name}-fall-tail-${i}`), d, warm, 7 * k, 0.5, 4) + fill(d, url(id('satin-x'))) + stroke(vein(0.26), light, 3 * k, 0.6) + stroke(vein(0.66), warm, 2.2 * k, 0.5);
  });
  const knot = `M${q(-10, -9)}C${q(-13, 0)} ${q(-12, 8)} ${q(-8, 12)}C${q(-2, 15)} ${q(6, 14)} ${q(10, 10)}C${q(13, 2)} ${q(12, -6)} ${q(9, -10)}C${q(3, -13)} ${q(-5, -13)} ${q(-10, -9)}Z`;
  return ribbons.join('') + loops.join('') + cast(id(`${name}-fall-knot`), knot, warm, 4 * k, 0.5, 3) + fill(knot, satin) + stroke(`M${q(-4, -8)}C${q(-6, 0)} ${q(-5, 6)} ${q(-3, 10)}M${q(4, -9)}C${q(6, -2)} ${q(6, 4)} ${q(4, 9)}`, warm, 1.8 * k, 0.8);
}

/** Satin sash with a big soft bow on her hip. */
function sash(id: Ids, s: Ramp, warm: string): string {
  const band = `M${p2(at(-56, 502))}Q${p2(at(0, 512))} ${p2(at(56, 502))}C${p2(at(54, 516))} ${p2(at(55, 526))} ${p2(at(60, 538))}Q${p2(at(0, 550))} ${p2(at(-60, 538))}C${p2(at(-55, 526))} ${p2(at(-54, 516))} ${p2(at(-56, 502))}Z`;
  const line = (y: number, dy: number, color: string, w: number, a: number): string => stroke(`M${p2(at(-62, y))}Q${p2(at(6, y + dy))} ${p2(at(62, y - 1))}`, color, w, a);
  return (
    `<defs>${clipDef(id('sash'), band)}</defs>` +
    cast(id('fall-sash'), band, warm, 8, 0.35, 4) +
    fill(band, url(id('satin'))) +
    clipped(id('sash'), line(511, 11, s.lit, 5, 0.7) + line(516, 11, warm, 2.6, 0.6) + line(529, 11, warm, 2.6, 0.6) + line(524, 11, s.lit, 4, 0.5) + puff(id('s-dusk'), CX + 62, 520, 34, 32, 0.6)) +
    bow(id, 'bow', CX - 26, 524, 1.06, warm, mix(warm, s.deep, 0.5), s.lit, [[-32, 128, 24, 10], [8, 154, 23, -10]])
  );
}

/* Picnic Pop: blouse and skirt -------------------------------------------------------------- */

const MIDI_L = curve(-55, 520, -100, 588, -118, 716, -166, 852);
const MIDI_R = curve(55, 520, 100, 590, 116, 714, 160, 854);

function set(c: ArtContext): string {
  const id: Ids = (name) => sid(c, 'figOutfit', name);
  const { main, second, accent } = c.outfit;
  const m = ramp(main);
  const s = ramp(second);
  const a = ramp(accent);

  const defs =
    `<defs>` +
    fabric(id, 'm', m) +
    fabric(id, 's', s) +
    vertical(id('skirt'), [{ o: 0, c: mix(second, s.lit, 0.08) }, { o: 1, c: mix(second, s.lit, 0.16) }], 520, 890) +
    vertical(id('fold-dark'), [{ o: 0, c: s.deep, a: 0.35 }, { o: 0.2, c: s.deep, a: 0.8 }, { o: 1, c: s.deep }], 520, 890) +
    vertical(id('fold-light'), [{ o: 0, c: s.lit, a: 0.1 }, { o: 0.35, c: s.lit, a: 0.7 }, { o: 1, c: s.lit, a: 0.85 }], 520, 890) +
    linear(id('side'), [{ o: 0, c: s.lit, a: 0.2 }, { o: 0.3, c: s.lit, a: 0 }, { o: 0.6, c: s.deep, a: 0 }, { o: 1, c: s.deep, a: 0.5 }], CX - 150, 0, CX + 155, 0, true) +
    linear(id('band'), [{ o: 0, c: mix(second, s.lit, 0.35) }, { o: 0.4, c: second }, { o: 1, c: s.shade }], 0, 0, 1, 0.3) +
    linear(id('cotton'), [{ o: 0, c: m.lit }, { o: 0.5, c: main }, { o: 1, c: m.half }], CX - 80, 330, CX + 84, 500, true) +
    radial(id('button'), [{ o: 0, c: a.lit }, { o: 0.5, c: accent }, { o: 1, c: a.shade }], 0.36, 0.3, 0.75) +
    `</defs>`;
  return defs + midi(c, id, s) + blouse(id, m, a);
}

const button = (id: Ids, x: number, y: number, r: number, ink: string): string =>
  `<circle cx="${f1(x + 0.8)}" cy="${f1(y + 2)}" r="${f1(r + 0.6)}" fill="${ink}" fill-opacity="0.45"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${url(id('button'))}"/>` +
  `<g fill="${ink}" fill-opacity="0.8"><circle cx="${f1(x - r * 0.28)}" cy="${f1(y)}" r="${f1(r * 0.16)}"/><circle cx="${f1(x + r * 0.28)}" cy="${f1(y)}" r="${f1(r * 0.16)}"/></g>`;

/** High-waisted midi skirt: soft box pleats, a buttoned front, tossed daisies and a scalloped lace edge. */
function midi(c: ArtContext, id: Ids, s: Ramp): string {
  const { main, accent } = c.outfit;
  const folds = fan(MIDI_L, MIDI_R, [0, 0.14, 0.3, 0.44, 0.56, 0.7, 0.86, 1], 34, 5);
  const drop = (i: number): number => [9, 13, 12, 6, 12, 13, 9][i] ?? 10;
  const lace = fan(curve(-52, 540, -96, 600, -118, 730, -168, 868), curve(52, 540, 96, 600, 116, 728, 162, 870), Array.from({ length: 16 }, (_, i) => i / 15), 38, 5);
  const d = outlineOf(folds, drop);

  // Daisies tossed over the cloth, with crumbs of cream between them.
  const petals = Array.from({ length: 5 }, (_, i) => `<ellipse cy="-5.4" rx="3.9" ry="4.9" transform="rotate(${i * 72})"/>`).join('');
  const daisy = `<g id="${id('daisy')}"><g fill="${accent}">${petals}</g><circle r="3.1" fill="${main}"/></g>`;
  const field = polyOf(MIDI_L, MIDI_R).map((q) => ({ x: lerp(CX, q.x, 0.98), y: q.y + (q.y > 800 ? 40 : 0) }));
  const placket = (x: number): boolean => Math.abs(x - CX) < 21;
  const blooms = scatter(field, 33, 5, (x, y) => (placket(x) || y < 545 ? 0 : 1));
  const crumbs = scatter(field, 15, 23, (x, y) => (placket(x) || blooms.some(([bx, by]) => Math.hypot(bx - x, by - y) < 16) ? 0 : 1));
  const tossed = blooms.map(([x, y], i) => `<use href="#${id('daisy')}" transform="translate(${f1(x)} ${f1(y)}) rotate(${(i * 47) % 360}) scale(${f1(1 + (i % 3) * 0.15)})"/>`).join('');
  const print =
    `<defs>${daisy}</defs><g id="${id('tossed')}">${tossed}</g>` +
    dots(crumbs, 1.2, main, 0.75);

  // Ric-rac just above the hem, and a buttoned front.
  const wave = fan(MIDI_L, MIDI_R, Array.from({ length: 57 }, (_, i) => i / 56), 34, 5).map((f, i): XY => {
    const [x, y] = along(f, 0.965);
    return [x, y + (i % 2 ? 3.2 : -3.2)];
  });
  const [pl, pr] = [folds[3], folds[4]];
  const front = pl && pr
    ? stroke(`M${p2(pl[0])}${down(pl)}`, s.deep, 2, 0.5) + stroke(`M${p2(mixCurve(pl, pr, 0.14)[0])}${down(mixCurve(pl, pr, 0.14))}M${p2(mixCurve(pl, pr, 0.86)[0])}${down(mixCurve(pl, pr, 0.86))}`, s.lit, 1.4, 0.7) +
      [0.13, 0.31, 0.49, 0.66, 0.83].map((t) => button(id, ...along(mixCurve(pl, pr, 0.5), t), 6.8, s.deep)).join('')
    : '';
  const over = `<use href="#${id('tossed')}" opacity="0.72"/><rect x="260" y="500" width="380" height="420" fill="${url(id('side'))}"/>${stroke(`M${wave.map(p2).join('L')}`, main, 2.8)}${front}`;

  const band = `M${p2(at(-54, 494))}Q${p2(at(0, 503))} ${p2(at(54, 494))}L${p2(at(58, 526))}Q${p2(at(0, 537))} ${p2(at(-58, 526))}Z`;
  const pocket = (k: 1 | -1): string => `M${p2(at(28 * k, 532))}C${p2(at(34 * k, 566))} ${p2(at(56 * k, 586))} ${p2(at(88 * k, 590))}`;
  return (
    drape({ id, name: 'lace', folds: lace, drop: () => 9, paint: main, dark: ramp(main).shade, light: '#FFFFFF', deep: 0.6, steps: 3, cutTo: edge, over: cast(id('fall-midi'), d, ramp(main).deep, 11, 0.85) }) +
    drape({ id, name: 'midi', folds, drop, paint: url(id('skirt')), dark: url(id('fold-dark')), light: url(id('fold-light')), reach: 0.62, steps: 10, deep: (i) => (i === 3 ? 0 : 0.95), print, over: over + [1, -1].map((k) => stroke(pocket(k as 1 | -1), s.deep, 5, 0.4) + stroke(pocket(k as 1 | -1), main, 2.6)).join('') }) +
    fill(band, url(id('band'))) +
    stroke(`M${p2(at(-57, 522))}Q${p2(at(0, 533))} ${p2(at(57, 522))}`, s.lit, 1.4, 0.7) +
    stroke(`M${p2(at(-58, 527))}Q${p2(at(0, 538))} ${p2(at(58, 527))}`, s.deep, 2.4, 0.45)
  );
}

/** Cream blouse: round collar, puff sleeves, tied in a knot at the waist. */
function blouse(id: Ids, m: Ramp, a: Ramp): string {
  // The neckline sits under the collar, so no skin shows between the two.
  const body =
    `M${p2(at(-34, 306))}C${p2(at(-54, 312))} ${p2(at(-74, 322))} ${p2(at(-90, 335))}C${p2(at(-96, 360))} ${p2(at(-84, 384))} ${p2(at(-77, 402))}C${p2(at(-78, 440))} ${p2(at(-70, 474))} ${p2(at(-60, 506))}` +
    `C${p2(at(-48, 520))} ${p2(at(-26, 516))} ${p2(at(-6, 500))}L${p2(at(6, 500))}C${p2(at(26, 517))} ${p2(at(48, 520))} ${p2(at(60, 506))}` +
    `C${p2(at(70, 474))} ${p2(at(78, 440))} ${p2(at(77, 402))}C${p2(at(84, 384))} ${p2(at(96, 360))} ${p2(at(90, 335))}C${p2(at(74, 322))} ${p2(at(54, 312))} ${p2(at(34, 306))}C${p2(at(38, 326))} ${p2(at(24, 344))} ${p2(at(0, 353))}C${p2(at(-24, 344))} ${p2(at(-38, 326))} ${p2(at(-34, 306))}Z`;
  const tail = (k: 1 | -1, dx: number, len: number): string =>
    `M${p2(at(2 * k, 498))}C${p2(at(16 * k, 506))} ${p2(at((dx + 10) * k, 500 + len * 0.45))} ${p2(at((dx + 8) * k, 500 + len))}C${p2(at((dx - 8) * k, 500 + len * 1.02))} ${p2(at(8 * k, 500 + len * 0.62))} ${p2(at(-4 * k, 508))}Z`;
  const wing = (k: 1 | -1): string =>
    `M${p2(at(27 * k, 296))}C${p2(at(46 * k, 300))} ${p2(at(75 * k, 318))} ${p2(at(76 * k, 344))}C${p2(at(76 * k, 366))} ${p2(at(54 * k, 380))} ${p2(at(34 * k, 382))}C${p2(at(16 * k, 383))} ${p2(at(4 * k, 374))} ${p2(at(-1 * k, 356))}C${p2(at(20 * k, 346))} ${p2(at(35 * k, 332))} ${p2(at(33 * k, 316))}C${p2(at(32 * k, 308))} ${p2(at(29 * k, 302))} ${p2(at(27 * k, 296))}Z`;
  const seam = (k: 1 | -1): string => `M${p2(at(56 * k, 314))}C${p2(at(66 * k, 322))} ${p2(at(71 * k, 338))} ${p2(at(69 * k, 349))}C${p2(at(62 * k, 366))} ${p2(at(46 * k, 374))} ${p2(at(33 * k, 375.5))}C${p2(at(20 * k, 376))} ${p2(at(12 * k, 372))} ${p2(at(9 * k, 364))}`;
  const knot = `M${p2(at(-11, 492))}C${p2(at(-16, 500))} ${p2(at(-14, 512))} ${p2(at(-7, 516))}C${p2(at(0, 520))} ${p2(at(9, 518))} ${p2(at(13, 510))}C${p2(at(16, 502))} ${p2(at(13, 493))} ${p2(at(8, 489))}C${p2(at(2, 486))} ${p2(at(-6, 487))} ${p2(at(-11, 492))}Z`;
  const rays: [number, number, number, number, number, number, number][] = [
    [-70, 420, -10, 502, 2, 13, 0.7],
    [-72, 462, -16, 506, 4, 11, 0.75],
    [-44, 398, -5, 496, 6, 12, 0.55],
    [68, 424, 10, 502, -2, -13, 0.75],
    [72, 466, 16, 506, -4, -11, 0.8],
    [42, 402, 6, 496, -6, -12, 0.6],
  ];
  return (
    [-1, 1].map((k) => puffSleeve(id, m, a, k as 1 | -1)).join('') +
    `<defs>${clipDef(id('blouse'), body)}${[-1, 1].map((k) => clipDef(id(`wing-${k}`), wing(k as 1 | -1))).join('')}</defs>` +
    cast(id('fall-blouse'), body, m.deep, 7, 0.4) +
    fill(body, url(id('cotton'))) +
    clipped(
      id('blouse'),
      puff(id('m-dusk'), CX + 84, 440, 34, 96, 0.75) +
        puff(id('m-dusk'), CX - 86, 450, 22, 90, 0.55) +
        rays.map((r) => crease(id, 'm', ...r)).join('') +
        stroke(`M${p2(at(5, 366))}C${p2(at(8, 410))} ${p2(at(8, 450))} ${p2(at(4, 500))}`, m.deep, 2, 0.75) +
        stroke(`M${p2(at(-9, 372))}C${p2(at(-8, 410))} ${p2(at(-8, 450))} ${p2(at(-6, 500))}`, m.shade, 1.4, 0.8) +
        [-1, 1].map((k) => cast(id(`fall-wing-${k}`), wing(k as 1 | -1), m.deep, 9, 0.5)).join(''),
    ) +
    [398, 430, 462].map((y) => button(id, CX - 1, y, 5.4, m.deep)).join('') +
    [tail(-1, 34, 62), tail(1, 26, 74)].map((d, i) => cast(id(`fall-tie-${i}`), d, darken(m.deep, 0.35), 7, 0.5, 4) + fill(d, url(id('cotton')))).join('') +
    stroke(`M${p2(at(-8, 510))}Q${p2(at(-28, 526))} ${p2(at(-34, 552))}M${p2(at(10, 512))}Q${p2(at(22, 532))} ${p2(at(28, 562))}`, m.shade, 2.4, 0.9) +
    cast(id('fall-knot'), knot, m.deep, 5, 0.6, 4) +
    fill(knot, url(id('m-knot'))) +
    `<defs>${linear(id('m-knot'), [{ o: 0, c: m.lit }, { o: 0.5, c: m.base }, { o: 1, c: m.shade }], 0.1, 0, 0.8, 1)}</defs>` +
    stroke(`M${p2(at(-5, 491))}Q${p2(at(-8, 503))} ${p2(at(-3, 514))}M${p2(at(6, 490))}Q${p2(at(8, 502))} ${p2(at(5, 514))}`, m.shade, 1.8, 0.9) +
    ([-1, 1] as const)
      .map((k) => fill(wing(k), k === 1 ? mix(m.lit, m.half, 0.35) : m.lit) + clipped(id(`wing-${k}`), puff(id('m-dusk'), CX + k * 30, 300, 26, 20, 0.6) + puff(id('m-dusk'), CX + k * 78, 346, 12, 40, 0.3) + stroke(`M${p2(at(27 * k, 294))}C${p2(at(40 * k, 316))} ${p2(at(36 * k, 338))} ${p2(at(0, 358))}`, m.shade, 2.4, 0.45)) + stroke(seam(k), a.base, 2.4))
      .join('')
  );
}

/** A round puff gathered at the shoulder and into a ribbon cuff. */
function puffSleeve(id: Ids, m: Ramp, a: Ramp, k: 1 | -1): string {
  const q = (x: number, y: number): string => p2(at(x * k, y));
  const d = `M${q(58, 322)}C${q(92, 316)} ${q(138, 332)} ${q(146, 372)}C${q(150, 398)} ${q(138, 416)} ${q(122, 424)}L${q(80, 422)}C${q(70, 412)} ${q(68, 396)} ${q(70, 380)}Z`;
  const cuff = `M${q(76, 416)}Q${q(100, 428)} ${q(124, 416)}L${q(125, 428)}Q${q(101, 441)} ${q(77, 429)}Z`;
  const frill: Curve[] = [curve(76, 424, 75, 430, 73, 436, 72, 440), curve(86, 427, 86, 434, 85, 440, 85, 445), curve(97, 429, 98, 436, 98, 442, 98, 447), curve(109, 428, 111, 435, 112, 440, 113, 445), curve(125, 423, 128, 430, 130, 435, 132, 439)];
  const folds = k === 1 ? frill : frill.map(flip).reverse();
  const clip = id(`puff-${k}`);
  // Gathers fan out from the shoulder seam and up from the cuff.
  const gathers = [
    [80, 332, 128, 386, 8],
    [72, 344, 108, 388, 6],
    [92, 420, 88, 372, -4],
    [106, 422, 114, 366, 2],
    [118, 418, 136, 376, 5],
  ].map(([x0 = 0, y0 = 0, x1 = 0, y1 = 0, b = 0]) => crease(id, 'm', x0 * k, y0, x1 * k, y1, b * k, 9 * k, 0.6));
  return (
    `<defs>${clipDef(clip, d)}${radial(id(`puff-paint-${k}`), [{ o: 0, c: m.lit }, { o: 0.45, c: m.base }, { o: 1, c: k === 1 ? m.shade : m.half }], CX + k * 104 - 12, 356, 78, CX + k * 104 - 20, 346, true)}</defs>` +
    drape({ id, name: `frill-${k}`, folds, drop: () => 5, paint: m.base, dark: m.shade, light: m.lit, deep: 0.8, steps: 3, cutTo: (ext) => panel(ext, true) }) +
    cast(id(`fall-puff-${k}`), d, m.deep, 6, 0.3, 4) +
    fill(d, url(id(`puff-paint-${k}`))) +
    clipped(clip, gathers.join('') + puff(id('m-dusk'), CX + k * 100, 430, 40, 22, 0.55)) +
    fill(cuff, a.base) +
    stroke(`M${q(80, 420)}Q${q(100, 430)} ${q(121, 420)}`, a.lit, 2.2, 0.9) +
    stroke(`M${q(78, 429)}Q${q(101, 440)} ${q(124, 428)}`, a.shade, 1.6, 0.7)
  );
}

const outfit = (c: ArtContext): string => (c.outfit.cut === 'dress' ? dress(c) : set(c));

/* Shoes ------------------------------------------------------------------------------------- */

const shoes = (c: ArtContext): string => {
  const id: Ids = (name) => sid(c, 'figShoes', name);
  const r = ramp(c.shoes.color);
  const a = ramp(c.shoes.accent);
  const defs =
    `<defs>` +
    linear(id('upper'), [{ o: 0, c: r.lit }, { o: 0.45, c: r.base }, { o: 1, c: r.shade }], 0, 0, 0.7, 1) +
    linear(id('sole'), [{ o: 0, c: r.base }, { o: 1, c: r.shade }]) +
    linear(id('cork'), [{ o: 0, c: a.lit }, { o: 0.45, c: a.base }, { o: 1, c: mix(a.base, r.base, 0.7) }], 0, 0, 0.25, 1) +
    linear(id('foam'), [{ o: 0, c: r.lit }, { o: 0.5, c: r.base }, { o: 1, c: r.shade }]) +
    linear(id('metal'), [{ o: 0, c: r.half }, { o: 0.14, c: r.base }, { o: 0.36, c: mix(r.lit, '#FFFFFF', 0.35) }, { o: 0.6, c: mix(r.base, r.lit, 0.35) }, { o: 1, c: r.half }], 0, 0, 1, 0.12) +
    feather(id('shine'), '#FFFFFF') +
    feather(id('ground'), '#5B3F78') +
    feather(id('hollow'), mix(a.deep, r.deep, 0.5)) +
    linear(id('bed'), [{ o: 0, c: mix(a.base, r.base, 0.35) }, { o: 0.6, c: a.base }, { o: 1, c: a.lit }]) +
    linear(id('trim'), [{ o: 0, c: a.lit }, { o: 0.5, c: a.base }, { o: 1, c: a.shade }], 0, 0, 0.7, 1) +
    `</defs>`;
  return defs + ([-1, 1] as const).map((k) => onFoot(c.pose, k, c.shoes.style === 'heels' ? sandal(id, r, a, k) : sneaker(id, r, a, k))).join('');
};

/** Under both soles, so they stand on whatever is below them. */
const contact = (id: Ids, k: 1 | -1): string => puff(id('ground'), CX + k * 33, 1146, 38, 8, 0.42);

/** A strap wrapping over a rounded form: ends at (`u0`, `y0`) and (`u1`, `y1`), middle lifted by `rise`. */
function strap(id: Ids, r: Ramp, k: 1 | -1, u0: number, y0: number, u1: number, y1: number, rise: number, w: number): string {
  const q = (u: number, y: number): string => p2(at(u * k, y));
  const mid = (u0 + u1) / 2;
  const top = (y0 + y1) / 2 - rise * 2;
  const d = `M${q(u0, y0)}Q${q(mid, top)} ${q(u1, y1)}L${q(u1, y1 + w)}Q${q(mid, top + w)} ${q(u0, y0 + w)}Z`;
  return (
    cast(id(`strap-${k}-${Math.round(y0)}`), d, r.deep, 3.5, 0.55, 3) +
    fill(d, url(id('metal'))) +
    stroke(`M${q(u0 + 1, y0 + w - 0.6)}Q${q(mid, top + w - 0.6)} ${q(u1 - 1, y1 + w - 0.6)}`, r.deep, 1, 0.55) +
    stroke(`M${q(u0 + 3, y0 + w * 0.3)}Q${q(mid, top + w * 0.3)} ${q(u1 - 3, y1 + w * 0.3)}`, '#FFFFFF', 1.2, 0.6)
  );
}

/** Strappy platform sandal: a soft footbed, wide straps and an open toe. Her toes lie on the footbed, drawn by `figFront`. */
function sandal(id: Ids, r: Ramp, a: Ramp, k: 1 | -1): string {
  const q = (u: number, y: number): string => p2(at(u * k, y));
  const charm = star(CX + k * 30, 1103, 8.6, k * 8);
  const sole = `M${q(3, 1106)}C${q(0.4, 1122)} ${q(0.6, 1136)} ${q(6.5, 1143)}C${q(14, 1149.5)} ${q(37, 1149.5)} ${q(48, 1142)}C${q(59, 1134)} ${q(62.5, 1120)} ${q(56, 1104)}Z`;
  const bed = `M${q(5, 1104)}C${q(2.6, 1122)} ${q(4.6, 1134)} ${q(11, 1138.6)}C${q(20, 1142.6)} ${q(36, 1141)} ${q(46.4, 1134.6)}C${q(56, 1128)} ${q(59.6, 1117)} ${q(54, 1102)}Z`;
  // The straps follow the rounded sides of her foot.
  const upper = `M${q(OPEN_TOE[0][0] - 0.6, OPEN_TOE[0][1] + 2)}C${q(3.4, 1106)} ${q(5.4, 1090)} ${q(9.6, 1074)}Q${q(23, 1066)} ${q(36.6, 1074)}C${q(44, 1083)} ${q(54, 1092)} ${q(OPEN_TOE[2][0] + 1.4, OPEN_TOE[2][1] + 2)}Q${q(30, 1132)} ${q(OPEN_TOE[0][0] - 0.6, OPEN_TOE[0][1] + 2)}Z`;
  const [clip, sides] = [id(`bed-${k}`), id(`sides-${k}`)];
  return (
    contact(id, k) +
    fill(sole, url(id('cork'))) +
    `<defs>${clipDef(clip, bed)}${clipDef(sides, upper)}</defs>` +
    fill(bed, url(id('bed'))) +
    // The hollow under the straps, and the edge that holds her foot.
    clipped(clip, puff(id('hollow'), CX + k * 29, 1110, 40, 20, 0.85, k * -8) + stroke(bed, r.shade, 3.4, 0.35)) +
    stroke(`M${q(4.2, 1112)}C${q(3.2, 1128)} ${q(5.6, 1136)} ${q(12, 1139.6)}C${q(21, 1143.4)} ${q(37, 1141.6)} ${q(47, 1135.4)}C${q(55, 1129)} ${q(59, 1120)} ${q(57, 1110)}`, r.base, 2) +
    fill(`M${q(8, 1090)}Q${q(27, 1078)} ${q(46, 1087)}L${q(55, 1106)}Q${q(28, 1122)} ${q(4.4, 1112)}Z`, r.shade) +
    clipped(
      sides,
      strap(id, r, k, 6, 1075, 42, 1076, -4, 6.6) +
        fill(`M${q(20, 1083)}L${q(27, 1083)}L${q(30, 1094)}L${q(21, 1094)}Z`, url(id('metal'))) +
        strap(id, r, k, 3, 1091.5, 52, 1087, 4.4, 7.4) +
        strap(id, r, k, 1, 1099.5, 57, 1093.5, 2.2, 8.2) +
        strap(id, r, k, OPEN_TOE[0][0] - 3, OPEN_TOE[0][1] - 9.6, OPEN_TOE[2][0] + 3, OPEN_TOE[2][1] - 9.6, -2.6, 10) +
        // The straps turn away at the outer side.
        puff(id('hollow'), CX + k * 58, 1098, 13, 24, 0.5),
    ) +
    `<rect x="${f1(CX + k * 32 - 3.4)}" y="1076" width="6.8" height="7.6" rx="2" fill="none" stroke="${a.lit}" stroke-width="1.8"/>` +
    cast(id(`charm-${k}`), charm, r.deep, 3, 0.6, 3) +
    fill(charm, url(id('trim'))) +
    stroke(charm, r.deep, 0.8, 0.45)
  );
}

/** Chunky sneaker on a cloud of a sole, with a frilly sock peeking out. */
function sneaker(id: Ids, r: Ramp, a: Ramp, k: 1 | -1): string {
  const q = (u: number, y: number): string => p2(at(u * k, y));
  const upper = `M${q(9, 1074)}C${q(5, 1092)} ${q(1, 1108)} ${q(2, 1132)}L${q(63, 1132)}C${q(64, 1112)} ${q(54, 1092)} ${q(38, 1074)}Z`;
  const sole = `M${q(2, 1123)}C${q(0.6, 1129)} ${q(0.6, 1140)} ${q(4, 1144)}C${q(6, 1152)} ${q(17, 1153)} ${q(21, 1147)}C${q(26, 1154)} ${q(39, 1154)} ${q(43, 1147)}C${q(48, 1153)} ${q(60, 1151)} ${q(62, 1143)}C${q(69, 1139)} ${q(69, 1128)} ${q(64, 1123)}C${q(50, 1133)} ${q(14, 1133)} ${q(2, 1123)}Z`;
  const toe = `M${q(4, 1129)}C${q(6, 1112)} ${q(20, 1106)} ${q(34, 1106)}C${q(50, 1106)} ${q(61, 1115)} ${q(62, 1129)}C${q(46, 1136)} ${q(16, 1136)} ${q(4, 1129)}Z`;
  const tongue = `M${q(13, 1072)}C${q(17, 1065)} ${q(31, 1065)} ${q(35, 1072)}L${q(43, 1108)}L${q(17, 1109)}Z`;
  const frill = [9, 16, 23.5, 31, 38].map((u, i): Curve => curve((13 + i * 5.4) * k, 1061 - 0.3 * (i - 2) ** 2, (12.5 + i * 5.6) * k, 1063, u * k, 1066, u * k, 1070));
  const sock = k === 1 ? frill : [...frill].reverse();
  const lace = (y: number, i: number): string => {
    const d = `M${q(12.5 + i * 1.2, y + 1)}Q${q(25 + i * 1.8, y - 4)} ${q(37.5 + i * 2.6, y)}`;
    return stroke(d, r.shade, 5.4, 0.7) + stroke(d, a.base, 3.8) + stroke(`M${q(16 + i * 1.2, y - 1.2)}Q${q(24 + i * 1.8, y - 3.6)} ${q(31 + i * 2.2, y - 2.4)}`, a.lit, 1.2);
  };
  // A little bow in the laces.
  const [bx, by] = [CX + k * 24, 1081];
  const loop = (m: 1 | -1): string => `M${f1(bx)} ${by}C${f1(bx + m * 5)} ${by - 8} ${f1(bx + m * 14)} ${by - 8} ${f1(bx + m * 13)} ${by - 1}C${f1(bx + m * 12)} ${by + 5} ${f1(bx + m * 5)} ${by + 4} ${f1(bx)} ${by}Z`;
  const clip = id(`toe-${k}`);
  return (
    `<defs>${clipDef(clip, toe)}</defs>` +
    contact(id, k) +
    drape({ id, name: `sock-${k}`, folds: sock, drop: () => 4, paint: a.lit, dark: a.base, light: '#FFFFFF', deep: 0.8, steps: 3, cutTo: (ext) => panel(ext, true) }) +
    fill(upper, url(id('upper'))) +
    fill(tongue, r.lit) +
    stroke(tongue, r.shade, 1.4, 0.8) +
    fill(`M${q(50, 1090)}C${q(57, 1098)} ${q(61, 1108)} ${q(62, 1118)}L${q(56, 1112)}Q${q(54, 1100)} ${q(47, 1092)}Z`, a.base, 0.9) +
    fill(toe, url(id('trim'))) +
    clipped(clip, puff(id('shine'), CX + k * 32 - 9, 1114, 17, 6, 0.95, -8)) +
    stroke(`M${q(4, 1126)}C${q(7, 1112)} ${q(20, 1106)} ${q(34, 1106)}C${q(50, 1106)} ${q(60, 1114)} ${q(62, 1126)}`, r.lit, 1.4, 0.9) +
    [1100, 1091.5].map((y, i) => lace(y, 1 - i)).join('') +
    stroke(`M${bx} ${by}Q${f1(bx - 5)} ${by + 5} ${f1(bx - 8)} ${by + 10}M${bx} ${by}Q${f1(bx + 4)} ${by + 5} ${f1(bx + 8)} ${by + 9}`, a.shade, 2.4) +
    ([-1, 1] as const).map((m) => cast(id(`lace-${k}-${m}`), loop(m), r.shade, 3, 0.7, 3) + fill(loop(m), url(id('trim')))).join('') +
    `<circle cx="${bx}" cy="${by}" r="3.2" fill="${a.base}"/>` +
    fill(sole, url(id('foam'))) +
    stroke(`M${q(2.6, 1133)}C${q(16, 1141)} ${q(50, 1141)} ${q(66, 1132)}`, a.base, 2.6, 0.9) +
    stroke(`M${q(3, 1126)}C${q(16, 1134)} ${q(48, 1134)} ${q(62, 1126)}`, '#FFFFFF', 1.8, 0.9)
  );
}

/* Bags -------------------------------------------------------------------------------------- */

const GRIP = FIGURE.right.grip;

/** Drawn hanging from 0 0, the point where the handle runs through her fingers. */
const bag = (c: ArtContext): string => {
  const id: Ids = (name) => sid(c, 'figBag', name);
  const r = ramp(c.bag.color);
  const a = ramp(c.bag.accent);
  const defs =
    `<defs>` +
    fabric(id, 'r', r) +
    linear(id('r-weave'), [{ o: 0, c: r.lit }, { o: 0.55, c: r.base }, { o: 1, c: r.half }]) +
    linear(id('gold'), [{ o: 0, c: a.lit }, { o: 0.5, c: a.base }, { o: 1, c: a.shade }], 0, 0, 0.8, 1) +
    linear(id('satin'), [{ o: 0, c: a.lit }, { o: 0.45, c: a.base }, { o: 1, c: a.shade }]) +
    linear(id('satin-x'), [{ o: 0, c: a.lit }, { o: 0.5, c: a.base }, { o: 1, c: a.shade }], 0, 0, 1, 0.4) +
    radial(id('body'), [{ o: 0, c: r.lit }, { o: 0.35, c: r.base }, { o: 0.75, c: r.half }, { o: 1, c: r.shade }], 0.32, 0.4, 0.75) +
    `</defs>`;
  return `${defs}<g transform="translate(${GRIP.x} ${GRIP.y})">${c.bag.style === 'crescent' ? moonBag(id, r, a) : basket(id, r, a)}</g>`;
};

/** A crescent-moon bag on a short gold chain, with a star charm. */
function moonBag(id: Ids, r: Ramp, a: Ramp): string {
  const moon = 'M-56 104C-72 146 -46 208 2 208C50 208 74 146 58 104C56 96 47 96 45 104C38 132 22 146 1 146C-20 146 -36 132 -43 104C-45 96 -54 96 -56 104Z';
  // The links sit evenly along the chain, one round, one bead.
  const chain = ([-1, 1] as const).map((k) => {
    const line: Curve = [[0, 0], [k * 30, 10], [k * 48, 58], [k * 50, 103]];
    return Array.from({ length: 13 }, (_, i) => {
      const [x, y] = along(line, i / 12);
      if (i === 0 && k === 1) return '';
      return i % 2 ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="3.4" fill="${url(id('gold'))}"/>` : `<circle cx="${f1(x)}" cy="${f1(y)}" r="4.8" fill="none" stroke="${a.shade}" stroke-width="3.6"/><circle cx="${f1(x)}" cy="${f1(y - 0.4)}" r="4.8" fill="none" stroke="${a.base}" stroke-width="2.6"/>`;
    }).join('');
  });
  return (
    `<defs>${clipDef(id('moon'), moon)}</defs>` +
    stroke('M-50 103C-48 58 -30 10 0 0C30 10 48 58 50 103', a.shade, 2) +
    chain.join('') +
    cast(id('fall-moon'), moon, r.deep, 5, 0.25, 3) +
    fill(moon, url(id('body'))) +
    clipped(id('moon'), puff(id('r-dusk'), 20, 212, 70, 34, 0.8) + puff(id('r-glow'), -36, 154, 16, 36, 0.55, 22)) +
    stroke('M-57 118C-62 152 -42 192 -14 201', r.lit, 2.4, 0.7) +
    stroke('M-46 110C-38 140 -20 152 1 152C22 152 40 140 48 110', a.base, 4.5) +
    stroke('M-45 110C-37 138 -19 150 1 150', a.lit, 1.6) +
    [[-34, 168, 5.5], [-16, 190, 4], [24, 190, 6], [43, 158, 5], [38, 176, 3]].map(([x = 0, y = 0, s = 0]) => fill(sparkle(x, y, s), a.lit, 0.95)).join('') +
    stroke('M1 152V164', a.shade, 2) +
    fill(star(1, 174, 14, 10), url(id('gold')))
  );
}

/** A little wicker basket of strawberries with a ribbon on the handle. */
function basket(id: Ids, r: Ramp, a: Ramp): string {
  const body = 'M-54 146C-52 170 -48 192 -42 206Q0 219 42 206C48 192 52 170 54 146Q0 159 -54 146Z';
  const hoop = 'M-48 146C-52 58 -34 0 0 0C34 0 52 58 48 146';
  // Willow rods pass over and under: each row is shifted by half a stitch.
  const weave = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 10 }, (_, i) => {
      const half = 53 - row * 3;
      const t = (i + (row % 2 ? 0.5 : 0)) / 9;
      const x = Math.sin((t - 0.5) * Math.PI * 0.94) * half;
      const w = 16.4 * Math.max(0.4, Math.cos((t - 0.5) * Math.PI * 0.84));
      const y = 152 + row * 13.4 + 9.5 * (1 - (x / 54) ** 2);
      return `<rect x="${f1(x - w / 2)}" y="${f1(y)}" width="${f1(w)}" height="12.2" rx="4.2"/>`;
    }).join(''),
  ).join('');
  const berry = (x: number, y: number, s: number, deg: number): string =>
    `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${s})"><path d="M0 15C-15 6 -16 -8 -7 -10C-3 -11 3 -11 7 -10C16 -8 15 6 0 15Z" fill="${url(id('fruit'))}"/>` +
    `<g fill="#FFF0C8"><circle cx="-6" cy="-3" r="1.1"/><circle cx="0" cy="-1" r="1.1"/><circle cx="6" cy="-4" r="1.1"/><circle cx="-3" cy="5" r="1.1"/><circle cx="4" cy="5" r="1.1"/></g>` +
    `<path d="M-10 -8Q-7 -14 -2 -12Q0 -17 2 -12Q8 -14 10 -8Q5 -8 4 -5Q1 -9 0 -4Q-2 -9 -4 -5Q-5 -8 -10 -8Z" fill="${url(id('leaf'))}"/></g>`;
  const rim = (dy: number): string => `M-55 ${f1(145 + dy)}Q0 ${f1(159 + dy)} 55 ${f1(145 + dy)}`;
  return (
    `<defs>${clipDef(id('wicker'), body)}${linear(id('leaf'), [{ o: 0, c: '#9CCB78' }, { o: 1, c: '#4E9A63' }])}${radial(id('fruit'), [{ o: 0, c: a.lit }, { o: 0.4, c: a.base }, { o: 1, c: a.shade }], 0.34, 0.3, 0.75)}</defs>` +
    stroke(hoop, r.deep, 10.5) + stroke(hoop, r.base, 8) + `<path d="${hoop}" fill="none" stroke="${r.half}" stroke-width="8" stroke-dasharray="2.2 7"/>` + stroke(hoop, r.lit, 2, 0.7) +
    fill('M-46 146C-40 122 40 122 46 146Q0 160 -46 146Z', r.deep) +
    berry(-15, 126, 1.15, -8) + berry(16, 125, 1.15, 12) + berry(-32, 136, 1.25, -24) + berry(33, 135, 1.25, 22) + berry(1, 134, 1.45, 3) +
    fill(body, mix(r.shade, r.deep, 0.6)) +
    clipped(id('wicker'), `<g fill="${url(id('r-weave'))}">${weave}</g>` + puff(id('r-dusk'), 50, 182, 36, 52, 0.75) + puff(id('r-glow'), -24, 176, 20, 26, 0.55)) +
    stroke(rim(1.4), r.deep, 10) + stroke(rim(0), r.base, 7.6) + `<path d="${rim(0)}" fill="none" stroke="${r.half}" stroke-width="7.6" stroke-dasharray="2.2 7"/>` + stroke(rim(-1.8), r.lit, 1.8, 0.9) +
    stroke('M-41 207Q0 220 41 207', r.deep, 6) + stroke('M-41 206Q0 219 41 206', r.base, 4.2) +
    bow(id, 'bow', -43, 88, 0.52, a.shade, a.deep, a.lit, [[-14, 62, 22, 4], [16, 72, 20, -4]])
  );
}

/* Jewelry ----------------------------------------------------------------------------------- */

interface Jewels {
  defs: string;
  /** Half a necklace runs down `half` and is mirrored at `cx`; `k` is its size. Without the pendant and with it. */
  strand: (half: Curve, cx: number, k: number) => string;
  /** The piece at the middle of the necklace. */
  pendant: (x: number, y: number, k: number) => string;
  /** One earring, hanging from its hook at `x`, `y`. */
  drop: (x: number, y: number, k: number) => string;
}

/** Both sets, for wearing and for the card. */
function jewels(c: ArtContext, layer: 'figJewelry' | 'jewelryCard'): Jewels {
  const id: Ids = (name) => sid(c, layer, name);
  const r = ramp(c.jewelry.color);
  const a = ramp(c.jewelry.accent);
  const defs =
    `<defs>` +
    radial(id('pearl'), [{ o: 0, c: '#FFFFFF' }, { o: 0.35, c: r.lit }, { o: 0.75, c: r.half }, { o: 1, c: r.shade }], 0.36, 0.32, 0.72) +
    linear(id('gold'), [{ o: 0, c: a.lit }, { o: 0.5, c: a.base }, { o: 1, c: a.shade }], 0, 0, 0.8, 1) +
    linear(id('star'), [{ o: 0, c: r.lit }, { o: 0.5, c: r.base }, { o: 1, c: r.shade }], 0, 0, 0.8, 1) +
    radial(id('gem'), [{ o: 0, c: '#FFFFFF' }, { o: 0.4, c: a.base }, { o: 1, c: a.shade }], 0.36, 0.32, 0.75) +
    `</defs>`;
  const ball = (x: number, y: number, rad: number, paint: string): string => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rad)}" fill="${url(id(paint))}"/>`;
  const both = (half: Curve, cx: number): string => `M${p2(half[0])}${down(half)}${up(half.map(([x, y]) => [2 * cx - x, y] as const) as unknown as Curve)}`;
  if (c.jewelry.style === 'pearls') {
    return {
      defs,
      strand: (half, cx, k) => {
        // Bead by bead up from the middle, touching, a little smaller each time.
        const beads: [XY, number][] = [];
        let [t, rad] = [1, 5.6 * k];
        while (t > 0 && beads.length < 24) {
          const here = along(half, t);
          beads.unshift([here, rad]);
          const next = Math.max(3.5 * k, rad - 0.24 * k);
          let s = t;
          while (s > 0 && Math.hypot(along(half, s)[0] - here[0], along(half, s)[1] - here[1]) < (rad + next) * 0.96) s -= 0.004;
          [t, rad] = [s, next];
        }
        return beads.map(([[x, y], size]) => ball(x, y, size, 'pearl') + (x === cx ? '' : ball(2 * cx - x, y, size, 'pearl'))).join('');
      },
      pendant: (x, y, k) => ball(x, y + 8.6 * k, 2.6 * k, 'gold') + ball(x, y + 18 * k, 8 * k, 'pearl') + ball(x, y + 10.4 * k, 1.8 * k, 'gold'),
      drop: (x, y, k) => stroke(`M${f1(x)} ${f1(y)}V${f1(y + 9 * k)}`, a.shade, 1.8 * k) + ball(x, y, 3.4 * k, 'gold') + ball(x, y + 14.6 * k, 7.4 * k, 'pearl') + ball(x, y + 7.8 * k, 2.2 * k, 'gold'),
    };
  }
  const charm = (x: number, y: number, s: number, deg = 0): string => `<path d="${star(x, y, s, deg)}" fill="${url(id('star'))}" stroke="${r.shade}" stroke-width="${f1(s * 0.06)}" stroke-opacity="0.7"/>`;
  return {
    defs,
    strand: (half, cx, k) => {
      const [x, y] = along(half, 0.76);
      const line = both(half, cx);
      return stroke(line, r.deep, 3 * k, 0.85) + stroke(line, mix(r.base, r.lit, 0.4), 1.7 * k) + `<path d="${line}" fill="none" stroke="${r.lit}" stroke-width="${f1(2.6 * k)}" stroke-linecap="round" stroke-dasharray="0.1 ${f1(4.6 * k)}"/>` + charm(x, y + 1.5 * k, 7.4 * k, -16) + charm(2 * cx - x, y + 1.5 * k, 7.4 * k, 16);
    },
    pendant: (x, y, k) => charm(x, y + 9 * k, 14.5 * k) + ball(x, y + 9.4 * k, 4.6 * k, 'gem'),
    drop: (x, y, k) => stroke(`M${f1(x)} ${f1(y + 6 * k)}V${f1(y + 15 * k)}`, r.shade, 1.8 * k) + charm(x, y + 3 * k, 9.4 * k) + ball(x, y + 18 * k, 5 * k, 'gem'),
  };
}

/** Her ear between the curls: she tucks her hair back when she puts earrings on. Drawn on the face rig, for the viewer's right side. */
function tuckedEar(c: ArtContext, id: Ids): string {
  const { skin, hair, geo } = c;
  const { d, poly } = geo.ears.right;
  const b = polyBounds(poly);
  const q = (u: number, v: number): string => p2([b.x + u * b.w, b.y + v * b.h]);
  const lock = `M${q(-0.3, -0.62)}C${q(0.5, -0.66)} ${q(1.5, -0.3)} ${q(1.42, 0.62)}C${q(1.4, 0.86)} ${q(1.24, 1)} ${q(1.1, 1.08)}C${q(1.3, 0.66)} ${q(1.06, 0.3)} ${q(0.62, 0.24)}C${q(0.3, 0.2)} ${q(0.02, 0.26)} ${q(-0.24, 0.4)}Z`;
  const strand = (t: number): string => `M${q(-0.26, lerp(-0.54, 0.32, t))}C${q(lerp(0.5, 0.36, t), lerp(-0.56, 0.18, t))} ${q(lerp(1.42, 1.02, t), lerp(-0.26, 0.24, t))} ${q(lerp(1.34, 1.14, t), lerp(0.6, 0.8, t))}`;
  return (
    `<defs>` +
    linear(id('ear'), [{ o: 0, c: mix(skin.shade, skin.deep, 0.25) }, { o: 0.45, c: mix(skin.base, skin.shade, 0.4) }, { o: 1, c: mix(skin.base, skin.light, 0.35) }], b.x - 6, b.y + b.h * 0.6, b.x + b.w, b.y + b.h * 0.4, true) +
    linear(id('lock'), [{ o: 0, c: hair.shade }, { o: 0.35, c: hair.base }, { o: 0.6, c: hair.light }, { o: 1, c: hair.shade }], 0, 0, 0.7, 1) +
    feather(id('nest'), hair.shade) +
    `</defs>` +
    puff(id('nest'), b.x + b.w * 0.62, b.y + b.h * 0.66, b.w * 0.95, b.h * 0.72, 0.95) +
    fill(d, url(id('ear'))) +
    fill(`M${q(0, 0.42)}C${q(0.3, 0.3)} ${q(0.72, 0.36)} ${q(0.66, 0.56)}C${q(0.62, 0.7)} ${q(0.44, 0.72)} ${q(0.38, 0.84)}C${q(0.2, 0.86)} ${q(0.02, 0.8)} ${q(0, 0.7)}Z`, mix(skin.shade, skin.deep, 0.55), 0.7) +
    stroke(`M${q(0.86, 0.36)}C${q(0.94, 0.56)} ${q(0.84, 0.76)} ${q(0.66, 0.88)}`, mix(skin.light, skin.highlight, 0.4), b.w * 0.07, 0.8) +
    fill(lock, url(id('lock'))) +
    [0.12, 0.34, 0.56, 0.8].map((t, i) => stroke(strand(t), i % 2 ? hair.line : hair.shine, b.w * 0.045, i % 2 ? 0.5 : 0.6)).join('')
  );
}

/** Around her neck and gone behind it; an earring from each lobe. */
const jewelry = (c: ArtContext): string => {
  const id: Ids = (name) => sid(c, 'figJewelry', name);
  const { defs, strand, pendant, drop } = jewels(c, 'figJewelry');
  const half = curve(-26, 294, -27.5, 320, -17, 339, 0, 339);
  const cxRig = c.geo.cx;
  const ear = c.geo.ears.right.poly;
  const lobe = headToFigure(ear.reduce((a, b) => (b.y > a.y ? b : a)));
  const line = `M${p2(half[0])}${down(half)}${up(flip(half))}`;
  const shadow = mix(c.skin.shade, c.skin.deep, 0.6);
  return (
    defs +
    `<defs>${clipDef(id('neck'), FIGURE.torso.d)}<clipPath id="${id('beside')}"><path d="M0 0H900V900H0Z${c.geo.face.d}" clip-rule="evenodd"/></clipPath></defs>` +
    tilted(
      c,
      clipped(id('neck'), [7, 4.5].map((w) => `<g transform="translate(1.4 3.4)">${stroke(line, shadow, w, 0.24)}</g>`).join('') + strand(half, CX, 1)) +
      pendant(CX, 339, 1) +
      `<g transform="translate(${HEAD.dx} ${HEAD.dy}) scale(${HEAD.scale})"><g clip-path="${url(id('beside'))}">${tuckedEar(c, id)}<g transform="translate(${2 * cxRig} 0) scale(-1 1)">${tuckedEar(c, (name) => id(`l-${name}`))}</g></g></g>` +
      [lobe.x + 1.6, 2 * CX - lobe.x - 1.6].map((x) => drop(x, lobe.y - 2.4, 1)).join(''),
    )
  );
};

/** The set on a velvet card, while it waits to be picked. */
function jewelryCard(c: ArtContext): string {
  const id: Ids = (name) => sid(c, 'jewelryCard', name);
  const { defs, strand, pendant, drop } = jewels(c, 'jewelryCard');
  const velvet = '#C4608B';
  const half = curve(-33, 522, -34, 560, -20, 577, 0, 577);
  const box = (inset: number, rx: number, paint: string, extra = ''): string => `<rect x="${394 + inset}" y="${503 + inset}" width="${112 - inset * 2}" height="${142 - inset * 2}" rx="${rx}" fill="${paint}"${extra}/>`;
  const line = `M${p2(half[0])}${down(half)}${up(flip(half))}`;
  return (
    defs +
    `<defs>${linear(id('card'), [{ o: 0, c: '#FFFDF8' }, { o: 1, c: '#F6E3DC' }])}${radial(id('velvet'), [{ o: 0, c: lighten(velvet, 0.26) }, { o: 0.6, c: velvet }, { o: 1, c: mix(velvet, PLUM, 0.35) }], 0.34, 0.24, 0.95)}</defs>` +
    `<g transform="translate(1 3)">${box(0, 15, '#7D5C97', ' fill-opacity="0.35"')}</g>` +
    box(0, 15, url(id('card'))) +
    box(5.4, 11, '#E8BE72') +
    box(7, 10, url(id('velvet'))) +
    `<g transform="translate(1.6 3.4)">${stroke(line, mix(velvet, PLUM, 0.75), 9, 0.4)}</g>` +
    strand(half, CX, 1.12) +
    pendant(CX, 577, 1.12) +
    [-1, 1].map((k) => `<circle cx="${CX + k * 33}" cy="521" r="4" fill="#B98549"/><circle cx="${CX + k * 33 - 0.6}" cy="520.2" r="3" fill="#FFE3A0"/>` + drop(CX + k * 30, 598, 1.3)).join('')
  );
}

export const garmentLayers: LayerDef[] = [
  { id: 'figShoes', z: 32, bounds: () => ({ x: 374, y: 1054, w: 168, h: 112 }), build: shoes, uses: (c) => [c.shoes, c.pose], detail: 1.8 },
  { id: 'figOutfit', z: 45, bounds: () => ({ x: 245, y: 290, w: 394, h: 640 }), build: outfit, uses: (c) => c.outfit, detail: 1.2 },
  { id: 'figJewelry', z: 65, bounds: ({ pose }) => (pose === 'meet' ? { x: 336, y: 150, w: 236, h: 230 } : { x: 346, y: 160, w: 208, h: 214 }), build: jewelry, uses: (c) => [c.jewelry, c.hair, c.pose], detail: 2 },
  { id: 'jewelryCard', z: 66, bounds: () => ({ x: 390, y: 500, w: 120, h: 150 }), build: jewelryCard, uses: (c) => c.jewelry, detail: 1.8 },
  { id: 'figBag', z: 80, bounds: () => ({ x: 518, y: 644, w: 144, h: 234 }), build: bag, uses: (c) => c.bag, detail: 1.4 },
];
