/**
 * Body: the base of the neck melting into the chest, a collarbone hint, and a thick terry-cloth
 * spa robe with a shawl collar that crosses in a V. Lit from the upper left like the face.
 *
 * Everything hangs off the bottom of `geo.neck`, so it fits any neck. The robe is fully opaque
 * (hair sits behind it); only the chest skin fades in, and only where the neck is underneath.
 *
 * Soft shading is built from nested strokes (`softLine`), not blur filters, which rasterize
 * unevenly on iOS Safari and lose shading in the preview renderer.
 *
 * @author Krish Kowli
 */
import { darken, lighten, mix } from '../color';
import { STAGE } from '../geometry';
import { PathBuilder, polyBounds, xRangeAt } from '../shapes';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, LayerDef, Point, Rect } from '../types';
import { feather, puff } from './skin';

type Rng = () => number;
type Side = 'left' | 'right';
type Pair = Record<Side, Point[]>;

/** Small seeded generator: the terry loops must land in the same place on every build. */
function seeded(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Path helpers ------------------------------------------------------------------------------ */

const f1 = (v: number): string => String(Math.round(v * 10) / 10);

const toPath = (pts: readonly Point[]): string => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${f1(p.x)} ${f1(p.y)}`).join('');

interface Spot {
  p: Point;
  /** Unit normal, to the left of travel. */
  nx: number;
  ny: number;
}

/** Points along a polyline at steps chosen by `step()`, each with its normal. */
function walk(pts: readonly Point[], step: () => number): Spot[] {
  const out: Spot[] = [];
  let next = 0;
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) continue;
    while (next <= run + len) {
      const t = (next - run) / len;
      out.push({ p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, nx: (b.y - a.y) / len, ny: -(b.x - a.x) / len });
      next += step();
    }
    run += len;
  }
  return out;
}

/** The polyline shifted sideways by `d` (positive = left of travel). */
const shifted = (pts: readonly Point[], d: number): Point[] => walk(pts, () => 11).map(({ p, nx, ny }) => ({ x: p.x + nx * d, y: p.y + ny * d }));

/** A soft towelling edge: small uneven bumps along the line, as path commands after a move. */
function fluffy(pts: readonly Point[], step: number, amp: number, rng: Rng): string {
  const spots = walk(pts, () => step * (0.55 + rng() * 0.9));
  let d = '';
  for (let i = 1; i < spots.length; i++) {
    const a = spots[i - 1];
    const b = spots[i];
    if (!a || !b) continue;
    const h = amp * (0.7 + rng() * 1.6);
    d += `Q${f1((a.p.x + b.p.x) / 2 + b.nx * h)} ${f1((a.p.y + b.p.y) / 2 + b.ny * h)} ${f1(b.p.x)} ${f1(b.p.y)}`;
  }
  const last = pts[pts.length - 1];
  return last ? `${d}L${f1(last.x)} ${f1(last.y)}` : d;
}

const line = (d: string, color: string, w: number, a = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${a}" stroke-linecap="round" stroke-linejoin="round"/>`;

/**
 * Opens a clipped group. The speck in the stage corner is always clipped away; it only stretches
 * the group's box, because the preview renderer panics on a crop that lies far from a clipped group.
 */
const clipped = (id: string, inner: string): string => `<g clip-path="${url(id)}"><path d="M0 0h1v1h-1Z"/>${inner}</g>`;

/* Soft shading ------------------------------------------------------------------------------ */

/** Opacity for each of `steps` nested copies so that, stacked, they rise smoothly to `a`. */
function falloff(a: number, steps: number): number[] {
  let below = 0;
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    const total = a * t * t * (3 - 2 * t);
    const alpha = 1 - (1 - total) / (1 - below);
    below = total;
    return alpha;
  });
}

/** A line with feathered edges. `blur` is the softness in px, like a blur radius. */
export function softLine(id: string, d: string, color: string, w: number, a: number, blur: number, steps = 9): string {
  const outer = w + 3.4 * blur;
  const inner = Math.max(1, w - 3.4 * blur);
  const peak = a * Math.min(1, 0.35 + w / (5.2 * blur));
  const copies = falloff(peak, steps)
    .map((alpha, i) => `<use href="#${id}" stroke-width="${f1(outer - ((outer - inner) * i) / (steps - 1))}" stroke-opacity="${alpha.toFixed(3)}"/>`)
    .join('');
  return `<defs><path id="${id}" d="${d}"/></defs><g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">${copies}</g>`;
}

/* The pattern pieces ------------------------------------------------------------------------ */

interface Pattern {
  cx: number;
  /** Where the neck shape ends; all offsets are measured from here. */
  base: number;
  /** Bottom of the stage, as an offset from `base`. */
  drop: number;
  /** Outer silhouette, collar to hem. */
  shoulder: Pair;
  /** Shawl collar edges, back of the neck to hem. */
  inner: Pair;
  outer: Pair;
  /** Trim line: rides just inside the outer edge, then slips over the fold behind the neck. */
  piping: Pair;
  /** Sleeve seam. */
  seam: Pair;
}

function pattern({ geo }: ArtContext): Pattern {
  const nb = polyBounds(geo.neck.poly);
  const cx = geo.cx;
  const base = nb.y + nb.h;
  const drop = STAGE.h - base;
  const pair = (draw: (b: PathBuilder) => PathBuilder): Pair => {
    const one = (dir: 1 | -1): Point[] => draw(new PathBuilder((p) => ({ x: cx + dir * p.x, y: base + p.y }), 26)).build().poly;
    return { left: one(-1), right: one(1) };
  };
  return {
    cx,
    base,
    drop,
    shoulder: pair((b) => b.moveTo(138, -60).cubicTo(192, -46, 252, -32, 304, 8).cubicTo(360, 50, 394, 128, 406, drop)),
    inner: pair((b) => b.moveTo(112, -86).cubicTo(134, -46, 120, 0, 86, 32).cubicTo(58, 58, 28, 72, 0, 88).cubicTo(-38, 112, -84, 172, -106, drop)),
    outer: pair((b) => b.moveTo(132, -92).cubicTo(182, -86, 212, -40, 206, 10).cubicTo(199, 64, 148, 98, 106, 134).cubicTo(74, 162, 50, 200, 36, drop)),
    piping: pair((b) => b.moveTo(156, -98).cubicTo(182, -70, 196, -32, 189, 8).cubicTo(181, 54, 136, 84, 95, 120).cubicTo(62, 150, 36, 190, 20, drop + 6)),
    seam: pair((b) => b.moveTo(258, -28).cubicTo(238, 26, 236, 110, 262, drop)),
  };
}

/* Terry texture ----------------------------------------------------------------------------- */

const TILE = 156;

/** One square of towelling pile: a jittered carpet of tiny tufts, each leaning its own way. */
function tufts(rng: Rng): string {
  const cols = 16;
  const rows = 18;
  let d = '';
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = ((col + (row % 2) / 2 + (rng() - 0.5) * 0.7) * TILE) / cols;
      const y = ((row + (rng() - 0.5) * 0.6) * TILE) / rows;
      const lean = (rng() - 0.5) * 2.6;
      const len = 1.4 + rng() * 2.2;
      if (rng() < 0.12) continue;
      d += `M${f1(x)} ${f1(y)}l${f1(Math.cos(lean) * len)} ${f1(Math.sin(lean) * len)}`;
    }
  }
  return d;
}

/* Painting ---------------------------------------------------------------------------------- */

interface Tones {
  lit: string;
  base: string;
  half: string;
  shade: string;
  deep: string;
  pit: string;
}

/** Cloth values: cream through a rosy shadow (a little of her flush), so the folds never go grey. */
function tones({ robe, skin }: ArtContext): Tones {
  return {
    lit: lighten(robe.base, 0.8),
    base: robe.base,
    half: mix(robe.base, robe.shade, 0.5),
    shade: mix(robe.shade, skin.blush, 0.09),
    deep: darken(mix(robe.shade, skin.blush, 0.15), 0.15),
    pit: darken(mix(robe.shade, mix(skin.deep, skin.blush, 0.5), 0.5), 0.1),
  };
}

/** Pile over `area` (clip it): each tuft is a shaded stroke with a lit one on its upper-left shoulder. `strength` fades the pile in shade. */
function terry(ctx: ArtContext, t: Tones, area: Rect, strength = 1): string {
  const id = sid(ctx, 'body', 'pile');
  let tiles = '';
  for (let row = 0, y = area.y; y < area.y + area.h; row++, y += TILE) {
    // Shift every other row so the repeat never lines up.
    for (let x = area.x - (row % 2) * TILE * 0.42; x < area.x + area.w; x += TILE) tiles += `<use href="#${id}" x="${f1(x)}" y="${f1(y)}"/>`;
  }
  const coat = (color: string, w: number, a: number, dx: number, dy: number): string =>
    `<g fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${a}" stroke-linecap="round" transform="translate(${dx} ${dy})">${tiles}</g>`;
  return coat(t.deep, 3.2, n(0.3 * strength), 0.9, 1.9) + coat(mix(t.base, t.lit, 0.5), 2.8, n(0.7 * strength), 0, 0);
}

/** Neck base, collarbones and the hollow between them. */
function chest(ctx: ArtContext, pat: Pattern): string {
  const { geo, skin } = ctx;
  const { cx, base } = pat;
  const id = (name: string): string => sid(ctx, 'body', name);
  const at = (dx: number, dy: number): string => `${n(cx + dx)} ${n(base + dy)}`;
  const half = (dy: number): number => {
    const r = xRangeAt(geo.neck.poly, base + dy);
    return r ? (r[1] - r[0]) / 2 : 0;
  };
  const chestTone = mix(skin.base, skin.light, 0.22);
  // The same side tone `skin.ts` gives the neck, so the flare picks up exactly where it stops.
  const edgeTone = mix(skin.base, skin.shade, 0.95);
  const bone = mix(skin.shade, skin.deep, 0.3);
  const ridge = mix(skin.light, skin.highlight, 0.45);
  const top = base - 92;
  const settle = base - 14;
  const melt: readonly [number, number][] = [[0, 0], [0.25, 0.1], [0.5, 0.42], [0.75, 0.82], [1, 1]];

  // The neck flares into the shoulder just inside the collar; same melt as the neck, but opaque.
  const flare = (dir: 1 | -1): string => {
    const h0 = half(-74) - 1.5;
    const h1 = half(-20) - 1.5;
    return `M${at(dir * h0, -76)}C${at(dir * (h0 + 5), -50)} ${at(dir * (h0 + 22), -32)} ${at(dir * 150, -22)}L${at(dir * 150, 34)}L${at(dir * h1, 34)}L${at(dir * h1, -20)}Z`;
  };
  const defs =
    linear(id('fade'), melt.map(([o, a]) => ({ o, c: chestTone, a })), 0, top, 0, settle, true) +
    linear(id('flare'), melt.map(([o, a]) => ({ o, c: mix(edgeTone, chestTone, a) })), 0, top, 0, settle, true) +
    radial(id('dip'), [
      { o: 0, c: bone, a: 0.7 },
      { o: 0.5, c: bone, a: 0.3 },
      { o: 1, c: bone, a: 0 },
    ]) +
    radial(id('cast'), [
      { o: 0, c: mix(skin.shade, skin.deep, 0.45), a: 0.62 },
      { o: 0.4, c: mix(skin.shade, skin.deep, 0.35), a: 0.46 },
      { o: 0.75, c: skin.shade, a: 0.16 },
      { o: 1, c: skin.shade, a: 0 },
    ]) +
    radial(id('glow'), [
      { o: 0, c: skin.light, a: 0.7 },
      { o: 0.55, c: skin.light, a: 0.32 },
      { o: 1, c: skin.light, a: 0 },
    ]) +
    `<clipPath id="${id('neck')}"><path d="${geo.neck.d}"/></clipPath>` +
    `<clipPath id="${id('skin')}"><path d="${geo.neck.d}"/><path d="${flare(-1)}${flare(1)}"/><path d="M${at(-150, -22)}L${at(150, -22)}L${at(110, 130)}L${at(-110, 130)}Z"/></clipPath>` +
    feather(id('f-bone'), bone) +
    feather(id('f-ridge'), ridge);

  // One collarbone: a lit shaft climbing toward the shoulder, a soft shadow under it and a shallow
  // hollow above its outer half.
  const clavicle = (dir: 1 | -1): string => {
    const k = dir < 0 ? 1 : 0.8;
    const dab = (tone: string, dx: number, dy: number, rx: number, ry: number, a: number, deg: number): string =>
      puff(id(tone), cx + dir * dx, base + dy, rx, ry, a, dir * deg);
    return (
      dab('f-bone', 80, 4, 78, 16, 0.32 / k, -17) +
      dab('f-bone', 98, -44, 42, 15, 0.2, -24) +
      dab('f-ridge', 78, -13, 72, 10, 0.5 * k, -19) +
      dab('f-ridge', 36, 0, 26, 9, 0.3 * k, -4)
    );
  };
  const collarCast = (s: Side, w: number, a: number): string =>
    softLine(id(`cast-${s}`), toPath(pat.inner[s].filter((p) => p.y > base - 30 && p.y < base + 96)), bone, w, a, 6, 14);

  return (
    `<defs>${defs}</defs>` +
    clipped(id('neck'), `<rect x="${n(cx - 130)}" y="${n(top)}" width="260" height="${n(base - top)}" fill="${url(id('fade'))}"/>`) +
    `<path d="${flare(-1)}${flare(1)}" fill="${url(id('flare'))}"/>` +
    `<path d="M${at(-108, -12)}L${at(108, -12)}L${at(132, 20)}L${at(70, 120)}L${at(-70, 120)}L${at(-132, 20)}Z" fill="${chestTone}"/>` +
    `<ellipse cx="${n(cx - 16)}" cy="${n(base + 34)}" rx="74" ry="38" fill="${url(id('glow'))}"/>` +
    clipped(
      id('skin'),
      `<ellipse cx="${n(cx + 118)}" cy="${n(base + 24)}" rx="74" ry="62" fill="${url(id('dip'))}" fill-opacity="0.8"/>` +
      `<ellipse cx="${n(cx - 124)}" cy="${n(base + 20)}" rx="56" ry="56" fill="${url(id('dip'))}" fill-opacity="0.55"/>` +
      // The head and neck throw a soft shadow down and to the right, away from the window.
      `<ellipse cx="${n(cx + 52)}" cy="${n(base - 20)}" rx="128" ry="74" fill="${url(id('cast'))}" fill-opacity="0.85" transform="rotate(20 ${n(cx + 52)} ${n(base - 20)})"/>` +
      clavicle(-1) +
      clavicle(1) +
      `<ellipse cx="${n(cx + 1)}" cy="${n(base - 12)}" rx="18" ry="32" fill="${url(id('dip'))}" fill-opacity="0.26"/>` +
      collarCast('left', 22, 0.75) +
      collarCast('right', 16, 0.6),
    )
  );
}

/** How far above the neck base the collar stands behind the neck. */
const BACK_RISE = 106;

/**
 * The inside of the collar where it wraps behind the neck: the same towelling and bumpy edge as the
 * front, falling into shade, with a soft dark contact line where it meets the skin.
 */
function collarBack(ctx: ArtContext, pat: Pattern, side: Side, rng: Rng): string {
  const { geo, skin } = ctx;
  const { cx, base } = pat;
  const id = (name: string): string => sid(ctx, 'body', `${name}-${side}`);
  const t = tones(ctx);
  const dir = side === 'left' ? -1 : 1;
  const at = (dx: number, dy: number): Point => ({ x: cx + dir * dx, y: base + dy });
  const neckAt = (dy: number): number => {
    const r = xRangeAt(geo.neck.poly, base + dy);
    return (r ? (r[1] - r[0]) / 2 : 98) - 0.8;
  };
  const lip = [at(neckAt(-BACK_RISE), -BACK_RISE), at(116, -BACK_RISE + 3), at(136, -96), at(158, -84)];
  const wall = [at(neckAt(-40), -40), at(neckAt(-76), -76), ...lip.slice(0, 1)];
  const area = [...lip, at(158, -8), at(neckAt(-40), -8)];
  const edge = `${toPath([at(neckAt(-40), -8), ...wall])}${fluffy(lip, 8, dir * 2.2, rng)}${toPath([at(158, -8)]).replace('M', 'L')}Z`;
  const contact = mix(darken(t.deep, 0.42), skin.deep, 0.45);
  // Follows the neck down, then out along the slope of the shoulder.
  const neckLine = `${toPath([...lip.slice(0, 1), at(neckAt(-76), -76)])}C${[at(neckAt(-76) + 5, -50), at(neckAt(-76) + 22, -32), at(150, -22)].map((p) => `${f1(p.x)} ${f1(p.y)}`).join(' ')}`;

  return (
    `<defs>` +
    linear(id('back'), [
      { o: 0, c: mix(t.half, t.shade, 0.4) },
      { o: 0.35, c: mix(t.shade, t.deep, 0.45) },
      { o: 1, c: darken(t.deep, 0.16) },
    ], 0, base - BACK_RISE, 0, base - 36, true) +
    `<clipPath id="${id('back-clip')}"><path d="${edge}"/></clipPath></defs>` +
    `<path d="${edge}" fill="${url(id('back'))}"/>` +
    clipped(
      id('back-clip'),
      terry(ctx, t, polyBounds(area), 0.45) +
      softLine(id('back-lip'), toPath(shifted(lip, -dir * 5)), t.base, 7, 0.75, 2.4, 7) +
      softLine(id('back-fold'), toPath(pat.inner[side].filter((p) => p.y < base)), t.pit, 12, 0.55, 5) +
      softLine(id('contact'), neckLine, contact, 9, 0.8, 5, 12),
    )
  );
}

/** One half of the shawl collar: a plump roll with a piped trim and loopy edges. */
function collar(ctx: ArtContext, pat: Pattern, side: Side, rng: Rng): string {
  const id = (name: string): string => sid(ctx, 'body', `${name}-${side}`);
  const t = tones(ctx);
  const { robe } = ctx;
  const inner = pat.inner[side];
  const outer = pat.outer[side];
  // Positive offsets move from either edge into the band, on both sides.
  const dir = side === 'left' ? 1 : -1;
  const fromOuter = (d: number): string => toPath(shifted(outer, dir * d));
  const fromInner = (d: number): string => toPath(shifted(inner, -dir * d));
  const piping = (off: number): string => toPath(shifted(pat.piping[side], dir * off));
  const poly = [...[...inner].reverse(), ...outer];
  const first = poly[0] ?? { x: 0, y: 0 };
  const edge = `M${f1(first.x)} ${f1(first.y)}${fluffy(poly, 9, -dir * 2.4, rng)}Z`;
  const lit = side === 'left';

  return (
    `<defs><clipPath id="${id('band')}"><path d="${edge}"/></clipPath></defs>` +
    `<path d="${edge}" fill="${lit ? t.base : mix(t.base, t.half, 0.6)}"/>` +
    clipped(
      id('band'),
      terry(ctx, t, polyBounds(poly)) +
      softLine(id('roll-1'), fromOuter(2), t.deep, 22, 0.8, 6) +
      softLine(id('roll-2'), fromOuter(20), t.shade, 24, 0.5, 6) +
      softLine(id('roll-3'), fromInner(0), t.shade, lit ? 16 : 26, 0.85, 6) +
      softLine(id('roll-4'), fromInner(32), t.lit, 26, lit ? 0.9 : 0.6, 6) +
      line(piping(1.8), darken(mix(robe.trim, robe.shade, 0.3), 0.24), 9, 0.5) +
      line(piping(0), robe.trim, 8) +
      line(piping(1.4), lighten(robe.trim, 0.6), 2.2, 0.75),
    )
  );
}

/** A cloth fold: a tapered valley with a lit ridge beside it. Offsets are from the neck base. */
interface Fold {
  from: [number, number];
  bend: [number, number];
  to: [number, number];
  w: number;
  /** 0..1 strength. */
  a: number;
}

const FOLDS: Record<Side, readonly Fold[]> = {
  left: [
    { from: [246, 40], bend: [214, 150], to: [120, 262], w: 26, a: 0.75 },
    { from: [238, 118], bend: [222, 190], to: [186, 262], w: 20, a: 0.7 },
    { from: [300, 26], bend: [350, 96], to: [340, 262], w: 26, a: 0.6 },
    { from: [256, 172], bend: [300, 188], to: [340, 246], w: 20, a: 0.45 },
  ],
  right: [
    { from: [244, 58], bend: [206, 146], to: [92, 250], w: 28, a: 0.85 },
    { from: [240, 140], bend: [214, 206], to: [160, 262], w: 20, a: 0.75 },
    { from: [312, 40], bend: [344, 120], to: [322, 262], w: 24, a: 0.75 },
    { from: [256, 138], bend: [292, 168], to: [326, 236], w: 20, a: 0.45 },
  ],
};

/** Robe front on one side: sleeve, seam and soft folds. */
function panel(ctx: ArtContext, pat: Pattern, side: Side, rng: Rng): string {
  const id = (name: string): string => sid(ctx, 'body', `${name}-${side}`);
  const t = tones(ctx);
  const { cx, base, drop } = pat;
  const dir = side === 'left' ? -1 : 1;
  const at = (dx: number, dy: number): string => `${n(cx + dir * dx)} ${n(base + dy)}`;
  const shoulder = pat.shoulder[side];
  const start = shoulder[0] ?? { x: 0, y: 0 };
  // The front runs from the shoulder, down the sleeve, along the hem and back up under the collar.
  const front = [...pat.inner[side]].reverse().filter((p) => p.y > base - 40);
  const outline = `M${f1(start.x)} ${f1(start.y)}${fluffy(shoulder, 10, dir * 2.4, rng)}${toPath(front).replace('M', 'L')}Z`;
  const lit = side === 'left';

  // Nested copies, fat to thin, give each fold a feathered edge.
  const wedge = ({ from, bend, to, w }: Fold, off: number, grow: number): string => {
    const tip = Math.max(0, grow);
    const x = (v: number): number => v + off;
    return (
      `M${at(x(from[0]) - tip, from[1] - tip * 0.6)}Q${at(x(bend[0]) - w * 0.3 - grow, bend[1])} ${at(x(to[0]) - w * 0.6 - grow, to[1])}` +
      `L${at(x(to[0]) + w * 0.6 + grow, to[1])}Q${at(x(bend[0]) + w * 0.4 + grow, bend[1])} ${at(x(from[0]) + tip, from[1] - tip * 0.6)}Z`
    );
  };
  const softFold = (f: Fold, off: number, color: string, a: number): string => {
    const steps = 9;
    const thin = Math.min(9, f.w * 0.32);
    return `<g fill="${color}">${falloff(a, steps)
      .map((alpha, i) => `<path d="${wedge(f, off, 9 - ((9 + thin) * i) / (steps - 1))}" fill-opacity="${alpha.toFixed(3)}"/>`)
      .join('')}</g>`;
  };
  const valleys = FOLDS[side].map((f) => softFold(f, 0, t.deep, f.a)).join('');
  // Each ridge sits on the outer side of its valley.
  const ridges = FOLDS[side].map((f) => softFold(f, f.w * 0.95, t.lit, lit ? 0.7 : 0.5)).join('');
  const seamPts = pat.seam[side];

  return (
    `<defs>` +
    linear(id('cloth'), [
      { o: 0, c: lit ? mix(t.base, t.lit, 0.5) : t.base },
      { o: 0.55, c: lit ? t.base : mix(t.base, t.half, 0.7) },
      { o: 1, c: lit ? t.half : mix(t.half, t.shade, 0.4) },
    ], cx + dir * 180, base - 50, cx + dir * 260, base + drop, true) +
    `<clipPath id="${id('panel')}"><path d="${outline}"/></clipPath></defs>` +
    `<path d="${outline}" fill="${url(id('cloth'))}"/>` +
    clipped(
      id('panel'),
      terry(ctx, t, polyBounds([...shoulder, ...pat.outer[side]])) +
      softLine(id('edge'), toPath(shifted(shoulder, dir * -4)), lit ? t.shade : t.deep, 26, lit ? 0.5 : 0.7, 6) +
      softLine(id('cap'), toPath(shifted(shoulder.filter((p) => p.y < base + 70), dir * -24)), t.lit, 30, lit ? 0.9 : 0.5, 6) +
      ridges +
      valleys +
      softLine(id('tuck'), toPath(shifted(seamPts, 4)), t.deep, 16, 0.6, 6) +
      softLine(id('drape'), toPath(shifted(pat.outer[side], dir * 6)), t.deep, 34, 0.9, 6) +
      line(toPath(seamPts), darken(t.deep, 0.08), 2.4, 0.55),
    )
  );
}

/** A little satin-stitched heart on the chest, in the trim colour. */
function heart(ctx: ArtContext, pat: Pattern): string {
  const { robe } = ctx;
  const thread = mix(robe.trim, robe.shade, 0.12);
  const x = pat.cx + 158;
  const y = pat.base + 150;
  const d = 'M0 11C-16 1 -15 -12 -7 -12C-3 -12 -1 -9 0 -6C1 -9 3 -12 7 -12C15 -12 16 1 0 11Z';
  const stitches = [-9, -5, -1, 3, 7].map((sx) => `M${sx} ${sx < -7 || sx > 5 ? -7 : -8}l3.4 ${sx < -7 || sx > 5 ? 6 : 11}`).join('');
  return (
    `<g transform="translate(${n(x)} ${n(y)}) rotate(9) scale(1.15)">` +
    `<path d="${d}" fill="${tones(ctx).deep}" fill-opacity="0.55" transform="translate(1.2 2)"/>` +
    `<path d="${d}" fill="${thread}"/>` +
    line(stitches, lighten(robe.trim, 0.5), 1.4, 0.7) +
    `</g>`
  );
}

function bodyBounds(pat: Pattern): Rect {
  const b = polyBounds([...pat.shoulder.left, ...pat.shoulder.right, ...pat.outer.left, ...pat.outer.right]);
  const pad = 8;
  const x = Math.max(0, Math.floor(b.x - pad));
  const y = Math.floor(Math.min(b.y, pat.base - BACK_RISE) - pad);
  return { x, y, w: Math.min(STAGE.w, Math.ceil(b.x + b.w + pad)) - x, h: STAGE.h - y };
}

/** Right front first, then the left front laps over it. */
function body(ctx: ArtContext): string {
  const pat = pattern(ctx);
  const rng = seeded(41);
  return (
    `<defs><path id="${sid(ctx, 'body', 'pile')}" d="${tufts(seeded(7))}"/></defs>` +
    collarBack(ctx, pat, 'left', rng) +
    collarBack(ctx, pat, 'right', rng) +
    chest(ctx, pat) +
    panel(ctx, pat, 'right', rng) +
    heart(ctx, pat) +
    collar(ctx, pat, 'right', rng) +
    panel(ctx, pat, 'left', rng) +
    collar(ctx, pat, 'left', rng)
  );
}

export const bodyLayers: LayerDef[] = [
  {
    id: 'body',
    z: 25,
    bounds: (ctx) => bodyBounds(pattern(ctx)),
    build: body,
  },
];
