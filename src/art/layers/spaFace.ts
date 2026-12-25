/**
 * Spa day on her face: the last traces of a bad morning (toothpaste, frosting, a gold star sticker),
 * uneven redness that foundation evens out later, a thick mask of foam with a beard, and a pair of
 * hydrogel eye patches. Everything is placed from her own geometry, so it fits all five faces.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { pointInPoly, polyBounds } from '../shapes';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, Eye, Geometry, LayerDef, Point, Rect } from '../types';
import { eyeFrame, lowerLid, ribbon, sampleLine, seeded, shift, smoothstep, type Sample } from './eyes';
import { feather, puff } from './skin';

type Random = (lo?: number, hi?: number) => number;

const WHITE = '#FFFFFF';

/** A smooth closed path through the middles of a ring of points. */
function ringPath(pts: readonly Point[]): string {
  const at = (i: number): Point => pts[i % pts.length] as Point;
  const mid = (i: number): string => `${n((at(i).x + at(i + 1).x) / 2)} ${n((at(i).y + at(i + 1).y) / 2)}`;
  return `M${mid(0)}${pts.map((_, i) => `Q${n(at(i + 1).x)} ${n(at(i + 1).y)} ${mid(i + 1)}`).join('')}Z`;
}

/** 0 on light skin, 1 on the deepest. */
const depthOf = (ctx: ArtContext): number => Math.max(0, Math.min(1, (0.6 - luminance(ctx.skin.base)) / 0.48));

/** Everything here stays on her face, whatever its shape. */
const onFace = (ctx: ArtContext, layer: string, defs: string, marks: string): string => {
  const clip = sid(ctx, layer, 'face');
  return `<defs>${defs}<clipPath id="${clip}"><path d="${ctx.geo.face.d}"/></clipPath></defs><g clip-path="${url(clip)}">${marks}</g>`;
};

// ---------------------------------------------------------------------------------------------
// Uneven skin
// ---------------------------------------------------------------------------------------------

/** Soft blotches on the cheeks, nose, chin and brow, and a tired cast between them. Foundation takes it away. */
function unevenSkin(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const { cx, cheeks, nose, mouth } = geo;
  const depth = depthOf(ctx);
  const id = (name: string): string => sid(ctx, 'unevenSkin', name);
  const rnd = seeded(12);
  // On deep skin redness is a warm berry, lit from inside; a dark red would read as a shadow.
  const red = mix(mix(skin.blush, skin.pimple, 0.3), lighten(mix(skin.blush, skin.pimple, 0.35), 0.06), depth);
  const dull = mix(skin.shade, '#A98AB4', 0.3);
  const k = 0.27 + 0.2 * depth;
  const marks: string[] = [];
  const zone = (x: number, y: number, rx: number, ry: number, a: number, count: number, lean = 0): void => {
    marks.push(puff(id('red'), x, y, rx, ry, a * k, lean));
    for (let i = 0; i < count; i++) {
      const t = rnd(0, Math.PI * 2);
      const far = rnd(0.35, 0.95);
      const r = rnd(0.26, 0.5) * Math.min(rx, ry);
      marks.push(puff(id('red'), x + Math.cos(t) * rx * far, y + Math.sin(t) * ry * far, r * rnd(1, 1.5), r, a * k * rnd(0.35, 0.7), rnd(-40, 40)));
    }
  };
  marks.push(
    puff(id('dull'), cx - 74, mouth.cy + 8, 64, 74, 0.2, 12),
    puff(id('dull'), cx + 74, mouth.cy + 8, 64, 74, 0.2, -12),
    puff(id('dull'), cx, 366, 170, 46, 0.24),
  );
  zone(cheeks.left.x - 2, cheeks.left.y + 6, 76, 56, 1, 13, 14);
  zone(cheeks.right.x + 2, cheeks.right.y + 6, 76, 56, 1, 13, -14);
  zone(cx, nose.tipY - 8, nose.wingHalf + 14, 32, 1.05, 4);
  zone(cx, mouth.cy + mouth.lowerH + 27, 52, 26, 0.95, 7);
  zone(cx, 390, 62, 30, 0.62, 6);
  return onFace(ctx, 'unevenSkin', feather(id('red'), red) + feather(id('dull'), dull), marks.join(''));
}

function unevenBounds({ geo }: ArtContext): Rect {
  const b = polyBounds(geo.face.poly);
  return { x: Math.floor(b.x) - 2, y: 316, w: Math.ceil(b.w) + 4, h: Math.ceil(b.y + b.h) + 2 - 316 };
}

// ---------------------------------------------------------------------------------------------
// Smudges
// ---------------------------------------------------------------------------------------------

/** A squirt of striped mint toothpaste that missed, just under the corner of her mouth. */
function toothpaste(ctx: ArtContext): string {
  const { cx, mouth } = ctx.geo;
  const x = cx + mouth.w * 0.46;
  const y = 733;
  // One fat squiggle, stroked again and again: rim, paste, stripes, gloss.
  const squiggle = `M${n(x - 17)} ${y - 18}C${n(x - 9)} ${y - 28} ${n(x + 4)} ${y - 22} ${n(x + 1)} ${y - 11}C${n(x - 2)} ${y - 1} ${n(x + 11)} ${y - 6} ${n(x + 12)} ${y + 1}C${n(x + 13)} ${y + 6} ${n(x + 9)} ${y + 8} ${n(x + 11)} ${y + 11}`;
  const run = (color: string, w: number, o = 1, dx = 0, dy = 0): string =>
    `<path d="${squiggle}" transform="translate(${dx} ${dy})" stroke="${color}" stroke-width="${w}"${o < 1 ? ` stroke-opacity="${o}"` : ''}/>`;
  const drop = (dx: number, dy: number, r: number): string =>
    `<circle cx="${n(x + dx + 0.8)}" cy="${n(y + dy + 1.8)}" r="${r + 0.4}" fill="${ctx.skin.deep}" fill-opacity="0.35"/>` +
    `<circle cx="${n(x + dx)}" cy="${n(y + dy)}" r="${r}" fill="#8FE6D3"/><circle cx="${n(x + dx - r * 0.3)}" cy="${n(y + dy - r * 0.35)}" r="${n(r * 0.42)}" fill="${WHITE}"/>`;
  return (
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    run(ctx.skin.deep, 15, 0.38, 1.5, 4) +
    run('#45B5A1', 18) +
    run('#A3EBD9', 14.6, 1, -0.6, -1) +
    run('#F1FFFB', 9.4, 1, -0.6, -1.2) +
    run('#5AD0BB', 3.4, 1, 0.3, 0.4) +
    `<path d="M${n(x - 16)} ${y - 21.6}Q${n(x - 10)} ${y - 26.6} ${n(x - 4)} ${y - 23}M${n(x + 5)} ${y - 7}Q${n(x + 10)} ${y - 7} ${n(x + 12)} ${y - 3}" stroke="${WHITE}" stroke-width="2.8"/></g>` +
    drop(-11, 1, 3.4) +
    drop(-2, 11, 2.2)
  );
}

/** A finger-swipe of bubblegum-pink frosting, sprinkles and all, in the gap between two cheek pimples. */
function frosting(ctx: ArtContext, id: (name: string) => string): string {
  const [a, b] = [ctx.geo.pimples[3], ctx.geo.pimples[4]];
  if (!a || !b) return '';
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const u = { x: (b.y - a.y) / len, y: -(b.x - a.x) / len };
  const mid = { x: a.x * 0.45 + b.x * 0.55, y: a.y * 0.45 + b.y * 0.55 };
  // `d` runs along the swipe, up towards her nose; `off` runs across it.
  const at = (d: number, off: number): Point => ({ x: mid.x + u.x * d - u.y * off, y: mid.y + u.y * d + u.x * off });
  const ring = (pts: ReadonlyArray<readonly [number, number]>): string => ringPath(pts.map(([d, off]) => at(d, off)));
  // A fat dollop where the finger landed, dragged out into three ragged streaks.
  const whole = ring([
    [-53, 1], [-52, 12], [-43, 21], [-30, 21.5], [-18, 16.5], [-6, 15], [8, 14.5], [22, 15], [30, 13.5], [30, 10.5], [20, 8.5], [30, 7.5], [44, 6.5], [46, 2.5], [40, 1], [26, 0], [22, -2], [32, -3.5], [33, -7.5], [24, -9], [8, -11.5], [-6, -13], [-18, -15], [-32, -18.5], [-46, -13],
  ]);
  const ridge = (pts: ReadonlyArray<readonly [number, number]>, color: string, w: number, o: number): string => {
    const p = pts.map(([d, off]) => at(d, off));
    const [p0, p1, p2] = p as [Point, Point, Point];
    return `<path d="M${n(p0.x)} ${n(p0.y)}Q${n(p1.x)} ${n(p1.y)} ${n(p2.x)} ${n(p2.y)}" stroke="${color}" stroke-width="${w}" stroke-opacity="${o}"/>`;
  };
  const sprinkles: ReadonlyArray<readonly [number, number, number, string]> = [
    [-41, 9, 40, '#FFE27A'], [-33, -7, -35, '#6FE0C8'], [-24, 6, 80, WHITE], [-11, -4, 15, '#FFE27A'], [0, 6.5, -55, '#B996FF'], [13, -2, 35, '#6FE0C8'],
  ];
  const bits = sprinkles.map(([d, off, turn, color]) => {
    const p = at(d, off);
    const bar = (dx: number, dy: number, w: number, c: string, o: number): string =>
      `<path d="M-3.8 0H3.8" transform="translate(${n(p.x + dx)} ${n(p.y + dy)}) rotate(${turn})" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}"/>`;
    return bar(0.8, 1.7, 4.8, '#A8246A', 0.5) + bar(0, 0, 4.6, color, 1);
  });
  return (
    `<path d="${whole}" transform="translate(1.5 4)" fill="${ctx.skin.deep}" fill-opacity="0.38"/>` +
    `<path d="${whole}" transform="translate(0.6 1.6)" fill="#D8398A"/>` +
    `<path d="${whole}" fill="${url(id('pink'))}"/>` +
    `<g fill="none" stroke-linecap="round">` +
    ridge([[-36, 13], [-6, 9], [26, 10]], '#D93B88', 1.8, 0.5) +
    ridge([[-22, -1], [6, 0.5], [40, 3]], '#D93B88', 1.8, 0.5) +
    ridge([[-34, -12], [-14, -9], [14, -6.5]], '#FFE3F0', 3.2, 0.95) +
    ridge([[-46, 1], [-47, -4], [-42, -8.5]], '#FFE3F0', 3.2, 0.95) +
    ridge([[-18, 4], [2, 4.6], [22, 5.6]], '#FFC4E0', 2.4, 0.9) +
    bits.join('') +
    `</g>`
  );
}

/** The star goes in the middle of her forehead. A wild straight fringe hangs right there, so then it is on her cheek. */
function starSpot({ geo, hair }: ArtContext): Point {
  const cheek = geo.pimples[5];
  if (hair.type !== 'straight' || !cheek) return { x: geo.cx - 10, y: 350 };
  const y = cheek.y + 43;
  return { x: Math.min(cheek.x + 9, geo.cx + geo.faceHalfWidthAt(y) - 32), y };
}

/** A gold star sticker for trying, a little crooked. */
function goldStar(ctx: ArtContext, id: (name: string) => string): string {
  const { x, y } = starSpot(ctx);
  const R = 19;
  const tip = (i: number, r: number): string => {
    const a = ((i * 36 - 90) * Math.PI) / 180;
    return `${n(Math.cos(a) * r)} ${n(Math.sin(a) * r)}`;
  };
  const star = `M${Array.from({ length: 10 }, (_, i) => tip(i, i % 2 ? R * 0.52 : R)).join('L')}Z`;
  // The shaded half of every point gives it a folded, foil look.
  const facets = Array.from({ length: 5 }, (_, i) => `M0 0L${tip(i * 2, R)}L${tip(i * 2 + 1, R * 0.52)}Z`).join('');
  return (
    `<g transform="translate(${n(x)} ${n(y)}) rotate(-13)" stroke-linejoin="round">` +
    `<path d="${star}" transform="translate(2 4)" fill="${ctx.skin.deep}" stroke="${ctx.skin.deep}" stroke-width="10" opacity="0.32"/>` +
    `<path d="${star}" fill="${WHITE}" stroke="${WHITE}" stroke-width="10"/>` +
    `<path d="${star}" fill="${url(id('gold'))}" stroke="${url(id('gold'))}" stroke-width="3"/>` +
    `<path d="${facets}" fill="#D98A1E" fill-opacity="0.32"/>` +
    `<circle cx="-4.4" cy="-1.4" r="1.9" fill="#7A3E12"/><circle cx="4.4" cy="-1.4" r="1.9" fill="#7A3E12"/>` +
    `<path d="M-4 3Q0 7.4 4 3" fill="none" stroke="#7A3E12" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="M-11.6 -5.6L-5.6 -6.4" fill="none" stroke="${WHITE}" stroke-width="2.4" stroke-linecap="round"/></g>`
  );
}

function smudges(ctx: ArtContext): string {
  const id = (name: string): string => sid(ctx, 'smudges', name);
  const defs =
    linear(id('pink'), [{ o: 0, c: '#FF9CCB' }, { o: 0.5, c: '#FF78B6' }, { o: 1, c: '#EE4F9A' }], 0.2, 0, 0.6, 1) +
    linear(id('gold'), [{ o: 0, c: '#FFE98A' }, { o: 0.5, c: '#FFC93C' }, { o: 1, c: '#F2A21E' }], 0, 0, 1, 1);
  return onFace(ctx, 'smudges', defs, goldStar(ctx, id) + frosting(ctx, id) + toothpaste(ctx));
}

function smudgeBounds(ctx: ArtContext): Rect {
  const { geo } = ctx;
  const star = starSpot(ctx);
  const x = Math.floor(Math.min(...geo.pimples.slice(3, 5).map((p) => p.x))) - 48;
  const top = Math.floor(Math.min(star.y - 32, 588));
  return { x, y: top, w: Math.ceil(Math.max(geo.cx + geo.mouth.w * 0.46 + 26, star.x + 32)) - x, h: 760 - top };
}

// ---------------------------------------------------------------------------------------------
// Eye patches
// ---------------------------------------------------------------------------------------------

/** One patch in eye space: hugs the lower lid, fullest under the inner half, tapering up past the outer corner. */
function patchShape(e: Eye): { d: string; top: Sample[]; bottom: Sample[] } {
  const at = eyeFrame(e);
  const lid = sampleLine(lowerLid(e), 16, e.side);
  const top = lid.map((q) => shift(q, -(5 + 2 * Math.sin(Math.PI * q.t))));
  const under = [
    [-0.63, 0.3], [-0.6, 0.55], [-0.48, 0.77], [-0.3, 0.9], [-0.1, 0.95], [0.12, 0.9], [0.32, 0.75], [0.49, 0.54], [0.62, 0.3], [0.66, 0.14], [0.6, 0.07],
  ].map(([u, v]) => at((u ?? 0) * e.w, (v ?? 0) * e.h));
  const inner = at(-0.565 * e.w, 0.2 * e.h);
  const ring = [inner, ...top.slice(2, -1).filter((_, i) => i % 2 === 0), ...[...under].reverse()];
  return { d: ringPath(ring), top: sampleLine([inner, ...top.slice(1)], 16, e.side), bottom: sampleLine(under.slice(0, -1), 16, e.side) };
}

/** A plump little heart around (x, y). */
const heart = (x: number, y: number, r: number): string =>
  `M${n(x)} ${n(y + r)}C${n(x - r * 1.5)} ${n(y)} ${n(x - r * 1.05)} ${n(y - r * 1.15)} ${n(x)} ${n(y - r * 0.4)}C${n(x + r * 1.05)} ${n(y - r * 1.15)} ${n(x + r * 1.5)} ${n(y)} ${n(x)} ${n(y + r)}Z`;

function patch(ctx: ArtContext, e: Eye, id: (name: string) => string): string {
  const { d, top, bottom } = patchShape(e);
  const s = e.side === 'right' ? 1 : -1;
  // A line inside the gel, `k` of the way from the lid to the lower edge.
  const across = (k: number): Sample[] =>
    sampleLine(top.map((q, i) => { const b = bottom[i] as Sample; return { x: q.p.x + (b.p.x - q.p.x) * k, y: q.p.y + (b.p.y - q.p.y) * k }; }), 24, e.side);
  const stripe = (k: number, from: number, to: number, w: number): string => {
    const part = across(k).filter((q) => q.t >= from && q.t <= to).map((q) => q.p);
    const bell = (t: number): number => w * Math.sin(Math.PI * t) ** 0.62;
    return ribbon(sampleLine(part, 14, e.side), bell, bell);
  };
  // Light comes from the left on both sides of her face.
  const [g0, g1] = s < 0 ? [0.42, 0.88] : [0.1, 0.54];
  const seal = (across(0.56)[s < 0 ? 8 : 17] as Sample).p;
  const rnd = seeded(e.side === 'right' ? 7 : 19);
  const flecks = Array.from({ length: 9 }, () => {
    const p = across(rnd(0.34, 0.86))[Math.round(rnd(0.12, 0.84) * 24)] as Sample;
    const r = rnd(1, 2.2);
    return `M${n(p.p.x)} ${n(p.p.y - r)}l${n(r)} ${n(r)}l${n(-r)} ${n(r)}l${n(-r)} ${n(-r)}Z`;
  }).join('');
  const clip = id(`clip-${e.side}`);
  return (
    `<clipPath id="${clip}"><path d="${d}"/></clipPath>` +
    `<path d="${d}" transform="translate(1 5)" fill="${ctx.skin.deep}" fill-opacity="0.14"/>` +
    `<path d="${d}" transform="translate(0.5 2.5)" fill="${darken(ctx.skin.deep, 0.12)}" fill-opacity="0.3"/>` +
    `<path d="${d}" fill="${url(id('gel'))}"/>` +
    `<g clip-path="${url(clip)}">` +
    `<path d="${d}" fill="none" stroke="#D9707F" stroke-opacity="0.5" stroke-width="5"/>` +
    `<path d="${stripe(0.9, 0.12, 0.86, 3.4)}" fill="#FFE7C4" fill-opacity="0.75"/>` +
    `<path d="${flecks}" fill="#FFF0C2"/>` +
    `</g>` +
    `<path d="${heart(seal.x + 0.6, seal.y + 1.4, 7)}" fill="#C9606E" fill-opacity="0.55"/><path d="${heart(seal.x, seal.y, 7)}" fill="${url(id('gold'))}"/>` +
    `<path d="${d}" fill="none" stroke="#FFF1EC" stroke-opacity="0.75" stroke-width="1.4"/>` +
    `<path d="${stripe(0.28, g0, g1, 4.6)}" fill="${WHITE}" fill-opacity="0.92"/>`
  );
}

function patches(ctx: ArtContext): string {
  const { eyes } = ctx.geo;
  const id = (name: string): string => sid(ctx, 'patches', name);
  const defs = linear(id('gel'), [{ o: 0, c: '#FFD8DC' }, { o: 0.42, c: '#FBB3BD' }, { o: 0.74, c: '#F3A08F' }, { o: 1, c: '#F2C07C' }], 0.2, 0, 0.75, 1) + linear(id('gold'), [{ o: 0, c: '#FFF6D2' }, { o: 0.5, c: '#FFD982' }, { o: 1, c: '#E9A94C' }], 0, 0, 1, 1);
  return `<defs>${defs}</defs>${patch(ctx, eyes.left, id)}${patch(ctx, eyes.right, id)}`;
}

/** The game cuts this layer in half at the centre line, so the area is symmetric around it. */
function patchBounds({ geo }: ArtContext): Rect {
  const e = geo.eyes.right;
  const half = Math.ceil(e.cx - geo.cx + e.w * 0.72);
  return { x: geo.cx - half, y: Math.floor(e.cy - 4), w: half * 2, h: Math.ceil(e.h * 0.98) + 14 };
}

// ---------------------------------------------------------------------------------------------
// Foam mask
// ---------------------------------------------------------------------------------------------

interface Puff extends Point {
  r: number;
}

interface Oval {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/** Foam tones: white tops, lilac hollows. */
const FOAM = { top: WHITE, body: '#F8F4FF', side: '#E6DBFA', deep: '#C9B8EE', line: '#A48FDA' };

/** Just above the hairline: the front hair hides where the foam stops. */
const FOAM_TOP = 266;

const circlePath = (p: Puff): string => `M${n(p.x - p.r)} ${n(p.y)}a${n(p.r)} ${n(p.r)} 0 1 0 ${n(p.r * 2)} 0a${n(p.r)} ${n(p.r)} 0 1 0 ${n(-p.r * 2)} 0Z`;

const ovalPath = (o: Oval): string =>
  `M${n(o.cx - o.rx)} ${n(o.cy)}a${n(o.rx)} ${n(o.ry)} 0 1 0 ${n(o.rx * 2)} 0a${n(o.rx)} ${n(o.ry)} 0 1 0 ${n(-o.rx * 2)} 0Z`;

const ovalRing = (o: Oval, count: number): Point[] =>
  Array.from({ length: count }, (_, k): Point => {
    const a = (k / count) * Math.PI * 2;
    return { x: o.cx + Math.cos(a) * o.rx, y: o.cy + Math.sin(a) * o.ry };
  });

/** Roughly how far a point is outside an oval, negative inside. */
const outside = (x: number, y: number, o: Oval): number => (Math.hypot((x - o.cx) / o.rx, (y - o.cy) / o.ry) - 1) * Math.min(o.rx, o.ry);

interface FoamShape {
  /** The outer edge, from a little above the hairline round to the tip of the beard. */
  rim: Point[];
  /** Eyes with their brows, nostrils and mouth stay open. */
  holes: Oval[];
  /** Distance to the nearest edge of the foam, positive inside it. */
  depth: (x: number, y: number) => number;
}

/** Where the foam goes: over her face, spilling past the jaw, with a beard under the chin. */
function foamShape(geo: Geometry): FoamShape {
  const { cx, nose, mouth, brows } = geo;
  const face = polyBounds(geo.face.poly);
  const chinY = face.y + face.h;
  const jaw = geo.faceHalfWidthAt(chinY - 92);
  const outer = Math.abs(brows.right.tail.x - cx) - 2;
  const inner = 27;
  const beard = (x: number, y: number): boolean => {
    const v = (y - (chinY - 70)) / 172;
    return v > 0 && v < 1 && Math.abs(x - cx) < jaw * 1.04 * (1 - v ** 2.1) ** 0.62;
  };
  const eye = (s: 1 | -1): Oval => ({ cx: cx + (s * (outer + inner)) / 2, cy: 488, rx: (outer - inner) / 2, ry: 82 });
  const holes: Oval[] = [
    eye(-1),
    eye(1),
    { cx, cy: nose.nostrilY + 5, rx: nose.wingHalf + 1, ry: 13 },
    { cx, cy: mouth.cy + (mouth.lowerH - mouth.upperH) / 2 + 5, rx: mouth.w / 2 + 7, ry: (mouth.lowerH + mouth.upperH) / 2 + 2 },
  ];
  const covers = (x: number, y: number): boolean => {
    if (y < FOAM_TOP) return false;
    if (beard(x, y)) return true;
    const spill = 4 + 12 * smoothstep(560, 700, y);
    return pointInPoly(geo.face.poly, x - Math.sign(x - cx) * spill, y);
  };
  const rim = Array.from({ length: 96 }, (_, i): Point => {
    const a = (i / 96) * Math.PI * 2;
    let lo = 0;
    let hi = 420;
    for (let k = 0; k < 12; k++) {
      const m = (lo + hi) / 2;
      if (covers(cx + Math.cos(a) * m, 560 + Math.sin(a) * m)) lo = m;
      else hi = m;
    }
    return { x: cx + Math.cos(a) * lo, y: 560 + Math.sin(a) * lo };
  });
  const depth = (x: number, y: number): number => {
    const toRim = Math.min(...rim.map((p) => Math.hypot(p.x - x, p.y - y)));
    return Math.min(pointInPoly(rim, x, y) ? toRim : -toRim, ...holes.map((o) => outside(x, y, o)));
  };
  return { rim, holes, depth };
}

/** Puffs strung along every edge, so the foam ends in soft scallops and never in a cut line. */
function edgePuffs(shape: FoamShape, cx: number, rnd: Random): Puff[] {
  const out: Puff[] = [];
  const walk = (ring: readonly Point[], centre: Point, lo: number, hi: number, side: 1 | -1): void => {
    let next = 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length] as Point;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      while (next < len) {
        const r = rnd(lo, hi) * (side < 0 ? 1 + 0.35 * smoothstep(700, 840, a.y) : 1);
        const p = { x: a.x + ((b.x - a.x) * next) / len, y: a.y + ((b.y - a.y) * next) / len };
        const k = (side * (r - 3)) / (Math.hypot(p.x - centre.x, p.y - centre.y) || 1);
        if (side > 0 || p.y > FOAM_TOP + 24) out.push({ x: p.x + (p.x - centre.x) * k, y: p.y + (p.y - centre.y) * k, r });
        next += r * rnd(1.05, 1.4);
      }
      next -= len;
    });
  };
  walk(shape.rim, { x: cx, y: 560 }, 10, 22, -1);
  shape.holes.forEach((o, i) => walk(ovalRing(o, 48), { x: o.cx, y: o.cy }, i < 2 ? 8 : 7, i < 2 ? 21 : 17, 1));
  return out;
}

/** Fills the middle with lumps: big mounds first, then smaller ones between them. */
function innerPuffs(shape: FoamShape, area: Rect, rnd: Random): Puff[] {
  const placed: Puff[] = [];
  const pass = (tries: number, lo: number, hi: number, gap: number): void => {
    for (let i = 0; i < tries; i++) {
      const x = rnd(area.x, area.x + area.w);
      const y = rnd(area.y, area.y + area.h);
      const r = Math.min(rnd(lo, hi), shape.depth(x, y) + 1);
      if (r >= lo && placed.every((q) => Math.hypot(q.x - x, q.y - y) > (q.r + r) * gap)) placed.push({ x, y, r });
    }
  };
  pass(500, 30, 46, 0.78);
  pass(900, 15, 28, 0.62);
  return placed;
}

/** A big glossy soap bubble: clear in the middle, a pink and mint sheen near the rim. */
function bubble(id: (name: string) => string, { x, y, r }: Puff): string {
  const arc = (from: number, to: number, k: number): string => {
    const at = (deg: number): string => `${n(x + Math.cos((deg * Math.PI) / 180) * r * k)} ${n(y + Math.sin((deg * Math.PI) / 180) * r * k)}`;
    return `M${at(from)}A${n(r * k)} ${n(r * k)} 0 0 1 ${at(to)}`;
  };
  return (
    `<circle cx="${n(x + r * 0.12)}" cy="${n(y + r * 0.2)}" r="${n(r * 1.02)}" fill="${FOAM.line}" fill-opacity="0.22"/>` +
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${url(id('bubble'))}" stroke="${FOAM.line}" stroke-opacity="0.75" stroke-width="1.6"/>` +
    `<path d="${arc(20, 80, 0.8)}" fill="none" stroke="#8FE3D2" stroke-width="${n(r * 0.13)}" stroke-opacity="0.85" stroke-linecap="round"/>` +
    `<path d="${arc(196, 262, 0.72)}" fill="none" stroke="${WHITE}" stroke-width="${n(r * 0.2)}" stroke-linecap="round"/>` +
    `<circle cx="${n(x + r * 0.42)}" cy="${n(y + r * 0.38)}" r="${n(r * 0.1)}" fill="${WHITE}"/>`
  );
}

/** Tiny bubbles caught between the lumps: rings with a glint, all in one path. */
function froth(shape: FoamShape, lumps: readonly Puff[], area: Rect, rnd: Random): string {
  let rings = '';
  let glints = '';
  for (let i = 0, count = 0; i < 700 && count < 64; i++) {
    const p = { x: rnd(area.x, area.x + area.w), y: rnd(area.y + 40, area.y + area.h), r: rnd(2.2, 5.6) };
    // They gather in the hollows, never on top of a mound.
    if (shape.depth(p.x, p.y) < 8 || lumps.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < q.r * 0.82)) continue;
    rings += circlePath(p);
    glints += circlePath({ x: p.x - p.r * 0.3, y: p.y - p.r * 0.35, r: p.r * 0.3 });
    count++;
  }
  return `<path d="${rings}" fill="#EFE7FD" stroke="${FOAM.line}" stroke-opacity="0.6" stroke-width="1.1"/><path d="${glints}" fill="${WHITE}"/>`;
}

function foamFace(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const id = (name: string): string => sid(ctx, 'foamFace', name);
  const rnd = seeded(41);
  const shape = foamShape(geo);
  const edge = edgePuffs(shape, geo.cx, rnd);
  const lumps = innerPuffs(shape, foamBounds(ctx), rnd);
  const body = ringPath(shape.rim) + shape.holes.map(ovalPath).join('');
  const scallops = edge.map(circlePath).join('');
  // Light comes from the upper left, so lumps are laid down from the lower right: each one casts onto the next.
  const order = [...edge, ...lumps].map((p) => ({ p, k: p.x + p.y + rnd(-60, 60) })).sort((a, b) => b.k - a.k);
  const defs =
    radial(id('puff'), [{ o: 0, c: FOAM.top }, { o: 0.5, c: FOAM.top }, { o: 0.72, c: FOAM.body }, { o: 0.9, c: FOAM.side }, { o: 1, c: FOAM.deep }], 0.38, 0.34, 0.68) +
    radial(id('bubble'), [{ o: 0, c: WHITE, a: 0.55 }, { o: 0.5, c: '#EDE4FF', a: 0.6 }, { o: 0.78, c: '#D9C8FA', a: 0.8 }, { o: 0.92, c: '#F6BFE0', a: 0.95 }, { o: 1, c: '#B79FE8' }], 0.44, 0.42, 0.6) +
    feather(id('hollow'), FOAM.line) +
    `<path id="${id('scallops')}" d="${scallops}"/>` +
    `<clipPath id="${id('all')}"><path d="${body}" clip-rule="evenodd"/><use href="#${id('scallops')}"/></clipPath>`;
  // The face underneath still shows as form: the shaded side of the nose, under the cheeks and lip, the turn of the jaw.
  const { cx, nose, mouth } = geo;
  const face = polyBounds(geo.face.poly);
  const chinY = face.y + face.h;
  const half = geo.faceHalfWidthAt(600);
  const form =
    puff(id('hollow'), cx + 35, 552, 21, 62, 0.62, -8) +
    puff(id('hollow'), cx - 40, 562, 13, 48, 0.3, 8) +
    puff(id('hollow'), cx + half * 0.62, 690, 80, 32, 0.58, -48) +
    puff(id('hollow'), cx - half * 0.66, 694, 66, 25, 0.4, 48) +
    puff(id('hollow'), cx, mouth.cy + mouth.lowerH + 31, 66, 16, 0.5) +
    puff(id('hollow'), cx + half * 0.98, 600, 34, 150, 0.5, 8) +
    puff(id('hollow'), cx + 26, chinY + 62, 130, 44, 0.5, -12) +
    puff(id('hollow'), cx, nose.nostrilY + 24, 60, 9, 0.2);
  const spots: Puff[] = [
    { x: cx + 74, y: 352, r: 21 },
    { x: cx + 106, y: 372, r: 11 },
    { x: cx - half * 0.72, y: 618, r: 24 },
    { x: cx - half * 0.5, y: 646, r: 12 },
    { x: cx + half * 0.6, y: 640, r: 17 },
    { x: cx + 24, y: 590, r: 13 },
    { x: cx - 62, y: chinY + 4, r: 19 },
    { x: cx + 44, y: chinY + 34, r: 25 },
    { x: cx + 14, y: chinY + 52, r: 12 },
  ];
  const shadow = mix(skin.deep, '#6B4A8E', 0.35);
  const drop = (dx: number, dy: number, a: number): string => `<use href="#${id('scallops')}" transform="translate(${dx} ${dy})" fill="${shadow}" fill-opacity="${a}"/>`;
  return (
    `<defs>${defs}</defs>` +
    drop(2, 7, 0.12) +
    drop(1, 4, 0.2) +
    `<path d="${body}" fill="${FOAM.body}" fill-rule="evenodd"/>` +
    `<g fill="${url(id('puff'))}">${order.map(({ p }) => `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.r)}"/>`).join('')}</g>` +
    `<g clip-path="${url(id('all'))}">${form}</g>` +
    froth(shape, [...edge, ...lumps], foamBounds(ctx), rnd) +
    spots.map((b) => bubble(id, b)).join('')
  );
}

const foamBounds = ({ geo }: ArtContext): Rect => {
  const b = polyBounds(geo.face.poly);
  return { x: Math.floor(b.x) - 16, y: 250, w: Math.ceil(b.w) + 32, h: Math.ceil(b.y + b.h) + 112 - 250 };
};

export const spaFaceLayers: LayerDef[] = [
  { id: 'unevenSkin', z: 24, bounds: unevenBounds, build: unevenSkin },
  { id: 'smudges', z: 46, bounds: smudgeBounds, build: smudges },
  { id: 'patches', z: 66, bounds: patchBounds, build: patches },
  { id: 'foamFace', z: 76, bounds: foamBounds, build: foamFace },
];
