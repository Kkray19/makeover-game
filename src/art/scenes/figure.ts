/**
 * The dressing room and her full figure: the room, her body from the neck down, the spa robe in full
 * length and the slippers, plus her finished head carried over from the face rig.
 *
 * The body follows the outlines in `FIGURE` exactly, because the clothes are drawn on the same ones.
 * The neck picks up the tones the face rig's neck ends on, so there is no seam under the chin. The
 * robe is the one from the face scene: cream towelling, lilac shade, mint piping, a little heart.
 *
 * Soft shading is nested translucent shapes (`softLine`, `band`, `fold`), never blur filters.
 *
 * @author Krish Kowli
 */
import { darken, lighten, mix } from '../color';
import { FIGURE, FOREARM, HEAD, headToFigure, legShape, onFoot, OPEN_TOE, tilted } from '../figure';
import { FULL_STAGE } from '../layers/common';
import { softLine } from '../layers/body';
import { falloff, feather, neckEdge, puff } from '../layers/skin';
import { PathBuilder, xRangeAt } from '../shapes';
import { linear, n, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, LayerDef, LayerId, Point, Rect } from '../types';

/** Hair that hangs behind her; the rest of the head goes in front of the clothes. */
const BEHIND: readonly LayerId[] = ['hairBackWild', 'hairBackWet', 'hairBackStyled'];
/** Hair that may fall past her neck. */
const LOOSE: readonly LayerId[] = ['hairFrontWild', 'hairFrontWet', 'hairFrontStyled', 'hairFoam', 'hairCream'];
/** The face art's neck spreads out at its foot. Here her shoulders take over, so it is trimmed to what any neckline shows. */
const NECK_ONLY = ((cx) => `M300 0H600V298H${cx + 25}C${cx + 26} 306 ${cx + 29} 314 ${cx + 31} 321L${cx + 25} 336H${cx - 25}L${cx - 31} 321C${cx - 29} 314 ${cx - 26} 306 ${cx - 25} 298H300Z`)(FIGURE.cx);

/**
 * Builds the two head layers from the face rig. `draw` composes face layers into markup; it comes
 * from `rig.ts`, so this file never imports the registry that imports it.
 */
export function headLayers(draw: (ctx: ArtContext, ids: readonly LayerId[]) => string): LayerDef[] {
  const placed = (ctx: ArtContext, ids: readonly LayerId[], uid: string): string =>
    `<g transform="translate(${HEAD.dx} ${HEAD.dy}) scale(${HEAD.scale})">${draw({ ...ctx, uid: `${ctx.uid}-${uid}` }, ids)}</g>`;
  const uses = (c: ArtContext): unknown => [c.headLayers, c.hair, c.lipstick, c.lipLiner, c.lined, c.glossy, c.makeup, c.pose];
  // The whole face stage, shrunk, plus room below for the longest hair and beside it for the tilt.
  const bounds = ({ pose }: ArtContext): Rect => (pose === 'meet' ? { x: 284, y: 8, w: 344, h: 430 } : { x: 304, y: 18, w: 292, h: 418 });
  const head = (c: ArtContext): string => {
    const front = c.headLayers.filter((l) => !BEHIND.includes(l));
    const cut = sid(c, 'figHead', 'neck');
    return `<defs><clipPath id="${cut}"><path d="${NECK_ONLY}"/></clipPath></defs><g clip-path="${url(cut)}">${placed(c, front.filter((l) => !LOOSE.includes(l)), 'hd')}</g>${placed(c, front.filter((l) => LOOSE.includes(l)), 'hf')}`;
  };
  return [
    { id: 'figHairBack', z: 10, bounds, build: (c) => tilted(c, placed(c, c.headLayers.filter((l) => BEHIND.includes(l)), 'hb')), uses, detail: 1.4 },
    { id: 'figHead', z: 60, bounds, build: (c) => tilted(c, head(c)), uses, detail: 1.6 },
  ];
}

/* Drawing helpers --------------------------------------------------------------------------- */

type V = readonly [x: number, y: number];
type Id = (name: string) => string;
type Dir = 1 | -1;

const CX = FIGURE.cx;
const f1 = (v: number): string => String(Math.round(v * 10) / 10);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const at = <T>(list: readonly T[], i: number): T => {
  const v = list[Math.max(0, Math.min(list.length - 1, i))];
  if (v === undefined) throw new Error('Empty list');
  return v;
};

/** Offsets from her centre line to stage points on one side of her. */
const onSide = (dir: Dir, pts: readonly V[]): V[] => pts.map(([dx, y]) => [CX + dir * dx, y]);

/** Writes a path with relative, one-decimal commands (half the markup), carrying the rounding along so nothing drifts. */
function pen(start: V): { to: (cmd: 'l' | 'q' | 'c', ...pts: V[]) => void; end: (tail?: string) => string } {
  const r1 = (v: number): number => Math.round(v * 10) / 10;
  const num = (v: number): string => String(v).replace(/^(-?)0\./, '$1.');
  let [x, y] = [r1(start[0]), r1(start[1])];
  let d = `M${num(x)} ${num(y)}`;
  return {
    to: (cmd, ...pts) => {
      const rel = pts.map(([a, b]): V => [r1(a - x), r1(b - y)]);
      d += cmd + rel.map(([a, b]) => `${num(a)} ${num(b)}`).join(' ').replace(/ -/g, '-');
      const last = at(rel, rel.length - 1);
      [x, y] = [r1(x + last[0]), r1(y + last[1])];
    },
    end: (tail = '') => d + tail,
  };
}

/** The curves of a smooth line through the points: two handles and an end for each step. */
function curves(pts: readonly V[], closed: boolean): [V, V, V][] {
  const len = pts.length;
  const p = (i: number): V => (closed ? at(pts, (i + len) % len) : at(pts, i));
  return Array.from({ length: closed ? len : len - 1 }, (_, i) => {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    return [[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6], c];
  });
}

function spline(pts: readonly V[], closed = false): string {
  const out = pen(at(pts, 0));
  for (const c of curves(pts, closed)) out.to('c', ...c);
  return out.end(closed ? 'Z' : '');
}

/** The same curve as points, for measuring and for following. */
function outlineOf(pts: readonly V[], closed = true): Point[] {
  const b = new PathBuilder(undefined, 8).moveTo(at(pts, 0)[0], at(pts, 0)[1]);
  for (const [h1, h2, e] of curves(pts, closed)) b.cubicTo(h1[0], h1[1], h2[0], h2[1], e[0], e[1]);
  return b.build().poly;
}

type Joint = readonly [x: number, y: number, r: number];

/** A tapered, round-ended tube around a spine: fingers and toes. */
function tube(spine: readonly Joint[]): string {
  const dirAt = (i: number): V => {
    const a = at(spine, i - 1);
    const b = at(spine, i + 1);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  };
  const side = (s: Dir): V[] => spine.map(([x, y, r], i) => {
    const [ux, uy] = dirAt(i);
    return [x - s * uy * r, y + s * ux * r];
  });
  const last = spine.length - 1;
  const [x, y, r] = at(spine, last);
  const [ux, uy] = dirAt(last);
  const cap = (s: Dir): V => [x + ux * r * 0.78 - s * uy * r * 0.7, y + uy * r * 0.78 + s * ux * r * 0.7];
  return spline([...side(1), cap(1), [x + ux * r * 1.06, y + uy * r * 1.06], cap(-1), ...side(-1).reverse()], true);
}

const stroke = (d: string, color: string, w: number, a = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${a}" stroke-linecap="round" stroke-linejoin="round"/>`;

const inside = (id: string, inner: string): string => `<g clip-path="${url(id)}">${inner}</g>`;
/** Defines an outline once, to be painted by `filled` and clipped to by `inside`. */
const outline = (id: string, d: string): string => `<defs><path id="${id}-o" d="${d}"/><clipPath id="${id}"><use href="#${id}-o"/></clipPath></defs>`;
const filled = (id: string, fill: string): string => `<use href="#${id}-o" fill="${fill}"/>`;
const clip = (id: string, ...ds: string[]): string => `<clipPath id="${id}">${ds.map((d) => `<path d="${d}"/>`).join('')}</clipPath>`;

/** Bell-shaped falloff: no visible core and no visible edge. */
const fade = (c: string, a: number, plateau = 0): Stop[] =>
  [0, 0.12, 0.25, 0.38, 0.5, 0.62, 0.74, 0.86, 1].map((t) => ({ o: plateau + (1 - plateau) * t, c, a: a * (1 - t * t) ** 2 }));

const oval = (id: string, cx: number, cy: number, rx: number, ry: number, a = 1): string =>
  `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${url(id)}" fill-opacity="${n(a)}"/>`;

interface Band {
  from: number;
  to: number;
  /** Outermost and innermost strip, as fractions across the limb (0 = left edge, 1 = right edge). */
  wide: V;
  core: V;
  color: string;
  a: number;
  /** How wide it opens along the limb, top to bottom: 0 is closed, 1 is full. */
  ramp: readonly V[];
}

/** Shading that hugs a limb: strips measured across its own outlines, nested so the edge melts. Flat fills only: stacked gradients print a woven grid. */
function band(outlines: readonly (readonly Point[])[], b: Band, steps = 8): string {
  const rows = Math.max(4, Math.round((b.to - b.from) / 26));
  const open = (o: number): number => {
    const i = Math.max(1, b.ramp.findIndex(([at]) => at >= o));
    const [[o0, v0], [o1, v1]] = [at(b.ramp, i - 1), at(b.ramp, i)];
    return lerp(v0, v1, (o - o0) / (o1 - o0 || 1));
  };
  const spans = Array.from({ length: rows + 1 }, (_, i) => {
    const y = lerp(b.from, b.to, i / rows);
    const hits = outlines.map((o) => xRangeAt(o, y)).filter((r) => r !== null);
    return { y, v: open(i / rows), x: [Math.min(...hits.map((r) => r[0])), Math.max(...hits.map((r) => r[1]))] as const };
  }).filter((r) => Number.isFinite(r.x[0]));
  const middle = (b.core[0] + b.core[1]) / 2;
  const strip = (t0: number, t1: number): string => {
    const edge = (t: number): V[] => spans.map(({ y, v, x }) => [lerp(x[0], x[1], lerp(middle, t, v)), Math.round(y)]);
    return `${spline([...edge(t0), ...edge(t1).reverse()], true)}`;
  };
  const copies = falloff(b.a, steps)
    .map((a, i) => {
      const k = i / (steps - 1);
      return `<path d="${strip(lerp(b.wide[0], b.core[0], k), lerp(b.wide[1], b.core[1], k))}" fill-opacity="${a.toFixed(3)}"/>`;
    })
    .join('');
  return `<g fill="${b.color}">${copies}</g>`;
}

/* The room ---------------------------------------------------------------------------------- */

/** The spa's own colours, with wood and gold added. */
const ROOM = {
  glow: '#EFE6F3',
  wall: '#DDD2EA',
  dusk: '#C7BADD',
  deep: '#AC9DCB',
  shadow: '#8E7DB0',
  trim: '#F6EFF4',
  floor: '#EAD3CD',
  floorShade: '#CFB0B4',
  goldLight: '#FFEBC0',
  gold: '#E8BE72',
  goldShade: '#B98549',
  mint: '#A9DDD2',
  blush: '#F3C6CF',
  cream: '#FFF8F0',
  leafLight: '#C4DCC3',
  leaf: '#9CC3A6',
  leafDark: '#76A38C',
  bulb: '#FFD793',
  warmth: '#FFDFB4',
} as const;

const { w: W, h: H } = FULL_STAGE;
const FLOOR_Y = 992;
const RUG = { cx: CX, cy: 1130, rx: 196, ry: 56 } as const;
const MIRROR = { half: 200, frame: 15, spring: 208, foot: 978 } as const;

const arch = (half: number, foot: number): string =>
  `M${CX - half} ${foot}V${MIRROR.spring}A${half} ${half} 0 0 1 ${CX + half} ${MIRROR.spring}V${foot}Z`;

/** Panelled lilac wall, lit from a window at the upper left. The clothes hang on the two side panels. */
function wall(id: Id): string {
  const panel = (x: number, w: number, lit: number): string => {
    const box = (inset: number): string => {
      const [l, t, r, b] = [x + inset, 188 + inset, x + w - inset, 862 - inset];
      const c = 26;
      return `M${l} ${t + c}Q${l + c} ${t + c} ${l + c} ${t}H${r - c}Q${r - c} ${t + c} ${r} ${t + c}V${b - c}Q${r - c} ${b - c} ${r - c} ${b}H${l + c}Q${l + c} ${b - c} ${l} ${b - c}Z`;
    };
    return (
      `<path d="${box(0)}" fill="${ROOM.glow}" fill-opacity="${lit}"/>` +
      `<g transform="translate(1.5 2.5)">${stroke(box(0), ROOM.shadow, 3, 0.26)}</g>` +
      stroke(box(0), '#ffffff', 3.4, 0.62) +
      stroke(box(13), ROOM.shadow, 1.6, 0.2) +
      `<g transform="translate(1 1.4)">${stroke(box(13), '#ffffff', 1.6, 0.5)}</g>`
    );
  };
  return (
    `<defs>` +
    linear(id('wall'), [{ o: 0, c: ROOM.glow }, { o: 0.45, c: ROOM.wall }, { o: 1, c: ROOM.dusk }], 60, 0, 480, FLOOR_Y, true) +
    radial(id('beam'), fade('#ffffff', 0.6)) +
    `</defs>` +
    `<rect width="${W}" height="${H}" fill="${url(id('wall'))}"/>` +
    panel(28, 178, 0.4) +
    panel(694, 178, 0.22) +
    [[96, 80, 0.75], [214, 34, 0.6]].map(([x = 0, w = 0, a = 0]) => `<ellipse cx="${x}" cy="250" rx="${w}" ry="620" fill="${url(id('beam'))}" fill-opacity="${a}" transform="rotate(20 ${x} 250)"/>`).join('')
  );
}

/** Warm wooden boards running away from us, under a cream skirting board. */
function floor(id: Id): string {
  const rows = [FLOOR_Y, 1010, 1034, 1064, 1102, 1148, H];
  let seams = '';
  let joints = '';
  let sheen = '';
  rows.slice(1, -1).forEach((y, i) => {
    seams += `M0 ${y}H${W}`;
    if (i > 1) sheen += `M0 ${y + 2}H${W}`;
    const top = at(rows, i);
    const gap = 250 + i * 34;
    for (let x = -120 + ((i * 137) % 220); x < W + 60; x += gap) joints += `M${f1(x)} ${top}L${f1(x + (x - CX) * 0.03 * (1 + i * 0.35))} ${y}`;
  });
  return (
    `<defs>` +
    linear(id('floor'), [{ o: 0, c: mix(ROOM.floor, ROOM.shadow, 0.24) }, { o: 0.2, c: mix(ROOM.floor, ROOM.floorShade, 0.25) }, { o: 1, c: ROOM.floor }], 0, FLOOR_Y, 0, H, true) +
    linear(id('skirt'), [{ o: 0, c: ROOM.trim }, { o: 0.75, c: mix(ROOM.trim, ROOM.dusk, 0.35) }, { o: 1, c: mix(ROOM.trim, ROOM.dusk, 0.8) }]) +
    radial(id('pool'), fade('#FFF3E4', 0.75)) +
    `</defs>` +
    `<rect y="${FLOOR_Y - 46}" width="${W}" height="46" fill="${url(id('skirt'))}"/>` +
    `<path d="M0 ${FLOOR_Y - 45}H${W}" stroke="#ffffff" stroke-width="3" stroke-opacity="0.9"/><path d="M0 ${FLOOR_Y - 34}H${W}" stroke="${ROOM.shadow}" stroke-width="1.6" stroke-opacity="0.28"/>` +
    `<rect y="${FLOOR_Y}" width="${W}" height="${H - FLOOR_Y}" fill="${url(id('floor'))}"/>` +
    `<path d="${seams}${joints}" fill="none" stroke="${mix(ROOM.floorShade, ROOM.shadow, 0.3)}" stroke-width="2" stroke-opacity="0.42"/>` +
    `<path d="${sheen}" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-opacity="0.4"/>` +
    oval(id('pool'), 300, 1080, 420, 110, 0.8)
  );
}

/** A tall arched mirror. Seen from here her own reflection hides behind her, so the glass stays calm. */
function mirror(id: Id): string {
  const { half, frame, foot } = MIRROR;
  const outer = arch(half + frame, foot + 14);
  const glass = arch(half, foot);
  const spark = ([x, y, r, a]: readonly [number, number, number, number]): string => oval(id('halo'), CX + x, y, r, r, a);
  return (
    `<defs>` +
    linear(id('frame'), [{ o: 0, c: ROOM.goldLight }, { o: 0.3, c: ROOM.gold }, { o: 0.62, c: mix(ROOM.gold, ROOM.goldLight, 0.45) }, { o: 1, c: ROOM.goldShade }], CX - half, 80, CX + half, foot, true) +
    linear(id('glass'), [
      { o: 0, c: '#F1E8F6' },
      { o: 0.3, c: '#DCCFEB' },
      { o: 0.68, c: '#BDADD9' },
      { o: 1, c: '#AD9CCD' },
    ], CX - 60, 0, CX + 60, foot, true) +
    linear(id('deep'), [{ o: 0, c: mix(ROOM.floor, ROOM.deep, 0.62), a: 0.9 }, { o: 1, c: mix(ROOM.floor, ROOM.deep, 0.34) }]) +
    linear(id('sheen'), [{ o: 0, c: '#ffffff', a: 0.5 }, { o: 0.55, c: '#ffffff', a: 0.2 }, { o: 1, c: '#ffffff', a: 0 }], 0, 40, 0, 860, true) +
    linear(id('cast'), [{ o: 0, c: ROOM.shadow, a: 0 }, { o: 0.5, c: ROOM.shadow, a: 0.34 }, { o: 1, c: ROOM.shadow, a: 0.42 }]) +
    clip(id('glass-clip'), glass) +
    `</defs>` +
    [14, 9, 5].map((s) => `<path d="${outer}" fill="${ROOM.shadow}" fill-opacity="0.13" transform="translate(${s} ${s * 0.7})"/>`).join('') +
    `<path d="${outer}" fill="${url(id('frame'))}"/>` +
    stroke(arch(half + frame - 3, foot).slice(0, -1), '#FFF6DE', 2.4, 0.85) +
    `<path d="${glass}" fill="${url(id('glass'))}"/>` +
    inside(
      id('glass-clip'),
      `<rect x="${CX - half}" y="904" width="${half * 2}" height="${foot - 904}" fill="${url(id('deep'))}"/>` +
      `<path d="M${CX - half} 904h${half * 2}" stroke="${ROOM.trim}" stroke-width="7" stroke-opacity="0.5"/>` +
      ([[-168, 96, 46, 0.5], [-120, 52, 34, 0.42], [150, 78, 44, 0.5], [181, 142, 36, 0.4], [-188, 170, 30, 0.38]] as const).map(spark).join('') +
      `<path d="M${CX - 250} 640L${CX + 60} -40H${CX + 136}L${CX - 250} 806Z" fill="${url(id('sheen'))}"/>` +
      `<path d="M${CX - 250} 862L${CX + 164} -40H${CX + 186}L${CX - 250} 910Z" fill="${url(id('sheen'))}" fill-opacity="0.8"/>` +
      `<path d="M${CX + 70} ${foot}L${CX + 230} 610V760L${CX + 134} ${foot}Z" fill="#ffffff" fill-opacity="0.1"/>` +
      stroke(arch(half + 1, foot + 20), ROOM.shadow, 9, 0.2) +
      stroke(arch(half, foot + 20), darken(ROOM.goldShade, 0.1), 2.6, 0.7),
    ) +
    `<rect x="${CX - half - frame - 7}" y="${foot - 2}" width="${(half + frame + 7) * 2}" height="16" rx="6" fill="${url(id('frame'))}"/>` +
    `<path d="M${CX - half - frame} ${foot + 2}h${(half + frame) * 2}" stroke="#FFF6DE" stroke-width="2.4" stroke-linecap="round" stroke-opacity="0.85"/>` +
    `<rect x="${CX - half - frame}" y="${foot + 14}" width="${(half + frame) * 2 + 16}" height="22" fill="${url(id('cast'))}" fill-opacity="0.7"/>`
  );
}

/** A gold rail on the wall with an empty velvet hanger: this is where the clothes wait. */
function rail(id: Id, cx: number): string {
  const y = 250;
  const half = 66;
  const bracket = (x: number): string =>
    `<path d="M${x} ${y - 26}V${y}" stroke="${ROOM.goldShade}" stroke-width="7" stroke-linecap="round"/><path d="M${x - 1.4} ${y - 26}V${y - 3}" stroke="${ROOM.goldLight}" stroke-width="2.4" stroke-linecap="round"/>` +
    `<circle cx="${x}" cy="${y - 28}" r="8.5" fill="${ROOM.goldShade}"/><circle cx="${x - 0.8}" cy="${y - 29}" r="7" fill="${ROOM.gold}"/><circle cx="${x - 2.6}" cy="${y - 31.4}" r="2.4" fill="#FFF6DE"/>`;
  const hanger = `M${cx} 279C${cx - 14} 284 ${cx - 44} 293 ${cx - 57} 303C${cx - 61} 307 ${cx - 58} 312 ${cx - 53} 310C${cx - 38} 303 ${cx - 16} 298 ${cx} 298C${cx + 16} 298 ${cx + 38} 303 ${cx + 53} 310C${cx + 58} 312 ${cx + 61} 307 ${cx + 57} 303C${cx + 44} 293 ${cx + 14} 284 ${cx} 279Z`;
  return (
    `<g transform="translate(7 11)" opacity="0.22"><path d="M${cx - half} ${y}H${cx + half}" stroke="${ROOM.shadow}" stroke-width="9" stroke-linecap="round"/><path d="${hanger}" fill="${ROOM.shadow}"/></g>` +
    bracket(cx - half + 12) +
    bracket(cx + half - 12) +
    `<rect x="${cx - half}" y="${y - 5}" width="${half * 2}" height="10" rx="5" fill="${url(id('rail'))}"/>` +
    [-1, 1].map((d) => `<circle cx="${cx + d * (half + 3)}" cy="${y}" r="8.5" fill="${ROOM.goldShade}"/><circle cx="${cx + d * (half + 3) - 0.8}" cy="${y - 0.8}" r="7.2" fill="${ROOM.gold}"/><circle cx="${cx + d * (half + 3) - 2.6}" cy="${y - 3}" r="2.4" fill="#FFF6DE"/>`).join('') +
    stroke(`M${cx - 7} 252C${cx - 9} 241 ${cx + 8} 240 ${cx + 7} 251C${cx + 6} 260 ${cx} 260 ${cx} 270V282`, ROOM.goldShade, 3.4) +
    stroke(`M${cx - 7} 252C${cx - 9} 241 ${cx + 8} 240 ${cx + 7} 251C${cx + 6} 260 ${cx} 260 ${cx} 270V282`, ROOM.goldLight, 1.3) +
    `<path d="${hanger}" fill="${url(id('hanger'))}"/>` +
    stroke(`M${cx - 51} 302C${cx - 36} 293 ${cx - 14} 287 ${cx} 284.5C${cx + 14} 287 ${cx + 36} 293 ${cx + 51} 302`, '#ffffff', 2.2, 0.55)
  );
}

/** A gold peg on a little round plate. The bags to choose from hang on these. */
function peg(id: Id, cx: number): string {
  const y = 446;
  return (
    oval(id('foot'), cx + 7, y + 13, 24, 20, 0.7) +
    `<circle cx="${cx}" cy="${y}" r="17" fill="${ROOM.goldShade}"/><circle cx="${cx - 0.8}" cy="${y - 1}" r="15.4" fill="${url(id('rail'))}"/>` +
    `<circle cx="${cx}" cy="${y}" r="11" fill="none" stroke="${ROOM.goldShade}" stroke-width="1.6" stroke-opacity="0.6"/>` +
    `<circle cx="${cx + 1}" cy="${y + 2}" r="8.6" fill="${ROOM.goldShade}"/><circle cx="${cx}" cy="${y + 0.6}" r="7.6" fill="${ROOM.gold}"/><circle cx="${cx - 2.4}" cy="${y - 2}" r="2.6" fill="#FFF6DE"/>`
  );
}

/** Warm bulbs on two loose swags across the top corners. */
function stringLights(id: Id): string {
  const swags: readonly { a: V; dip: V; b: V; count: number }[] = [
    { a: [-24, 40], dip: [118, 208], b: [262, 52], count: 7 },
    { a: [638, 52], dip: [782, 208], b: [924, 40], count: 7 },
  ];
  let wires = '';
  let bulbs = '';
  for (const { a, dip, b, count } of swags) {
    wires += `M${a[0]} ${a[1]}Q${dip[0]} ${dip[1]} ${b[0]} ${b[1]}`;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.7) / (count + 0.4);
      const q = (k: 0 | 1): number => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * dip[k] + t * t * b[k];
      const [x, y] = [q(0), q(1)];
      const lean = (t - 0.5) * -26;
      bulbs +=
        oval(id('halo'), x, y + 15, 40, 40, 0.66) +
        `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(lean)})"><path d="M-3.6 0h7.2v7h-7.2Z" fill="${ROOM.goldShade}"/>` +
        `<path d="M-3.6 6.5C-9 12 -9.5 21 0 28C9.5 21 9 12 3.6 6.5Z" fill="${url(id('bulb'))}"/><path d="M-3.6 11C-5.4 14 -5 18 -3 20" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/></g>`;
    }
  }
  const pins = [[262, 52], [638, 52]].map(([x = 0, y = 0]) => `<circle cx="${x}" cy="${y}" r="7.5" fill="${ROOM.goldShade}"/><circle cx="${x - 0.8}" cy="${y - 0.8}" r="6.2" fill="${ROOM.gold}"/><circle cx="${x - 2.4}" cy="${y - 2.6}" r="2" fill="#FFF6DE"/>`).join('');
  return stroke(wires, mix(ROOM.leafDark, ROOM.shadow, 0.35), 3, 0.9) + pins + bulbs;
}

interface Leaf {
  at: V;
  /** Direction in degrees (-90 is straight up), length, and how far the tip droops to its side. */
  deg: number;
  len: number;
  bend: number;
  tone: 'back' | 'mid' | 'front';
}

/** A broad glossy leaf: two halves in light and shade, a pale midrib and a few veins. */
function leaf(id: Id, l: Leaf): string {
  const { len, bend } = l;
  const w = len * 0.24;
  const tip = `${f1(len)} ${f1(bend)}`;
  const rib = `C${f1(len * 0.35)} ${f1(-bend * 0.25)} ${f1(len * 0.7)} ${f1(bend * 0.1)} ${tip}`;
  const half = (s: Dir): string => `M0 0C${f1(len * 0.18)} ${f1(s * w * 1.15 - bend * 0.2)} ${f1(len * 0.68)} ${f1(s * w * 1.25 + bend * 0.2)} ${tip}C${f1(len * 0.7)} ${f1(bend * 0.1)} ${f1(len * 0.35)} ${f1(-bend * 0.25)} 0 0Z`;
  const veins = [0.3, 0.47, 0.64]
    .map((k) => {
      const y = bend * (k * k * 0.9 - 0.12 * (1 - k));
      return `M${f1(len * k)} ${f1(y)}l${f1(len * 0.1)} ${f1(-w * 0.62)}M${f1(len * k)} ${f1(y)}l${f1(len * 0.1)} ${f1(w * 0.62)}`;
    })
    .join('');
  return (
    `<g transform="translate(${l.at[0]} ${l.at[1]}) rotate(${l.deg})"><path d="${half(1)}" fill="${url(id(`leaf-${l.tone}-b`))}"/><path d="${half(-1)}" fill="${url(id(`leaf-${l.tone}-a`))}"/>` +
    `<path d="${veins}" fill="none" stroke="${ROOM.leafDark}" stroke-width="1.2" stroke-linecap="round" stroke-opacity="0.3"/>` +
    `<path d="M0 0${rib}" fill="none" stroke="${lighten(ROOM.leafLight, 0.4)}" stroke-width="2" stroke-linecap="round" stroke-opacity="0.85"/></g>`
  );
}

/** A potted plant in the left corner. */
function plant(id: Id): string {
  const leaves: Leaf[] = [
    { at: [36, 978], deg: -108, len: 158, bend: -16, tone: 'back' },
    { at: [44, 978], deg: -66, len: 150, bend: 20, tone: 'back' },
    { at: [50, 980], deg: -36, len: 116, bend: 24, tone: 'back' },
    { at: [30, 980], deg: -140, len: 116, bend: -18, tone: 'back' },
    { at: [40, 978], deg: -88, len: 142, bend: 10, tone: 'mid' },
    { at: [46, 980], deg: -52, len: 122, bend: 22, tone: 'mid' },
    { at: [34, 980], deg: -122, len: 118, bend: -18, tone: 'mid' },
    { at: [52, 982], deg: -20, len: 84, bend: 22, tone: 'mid' },
    { at: [42, 980], deg: -74, len: 98, bend: 12, tone: 'front' },
    { at: [36, 981], deg: -104, len: 88, bend: -12, tone: 'front' },
    { at: [48, 982], deg: -42, len: 78, bend: 16, tone: 'front' },
  ];
  const tint = (tone: Leaf['tone'], lit: string, dim: string): string => {
    // The room's haze sets the back leaves back.
    const far = tone === 'back' ? 0.34 : 0;
    const ramp = (c: string): Stop[] => [{ o: 0, c: mix(mix(c, ROOM.leafDark, 0.75), ROOM.dusk, far * 0.6) }, { o: 0.5, c: mix(c, ROOM.dusk, far) }, { o: 1, c: mix(lighten(c, 0.22), ROOM.dusk, far) }];
    return linear(id(`leaf-${tone}-a`), ramp(lit), 0, 0, 1, 0) + linear(id(`leaf-${tone}-b`), ramp(dim), 0, 0, 1, 0);
  };
  return (
    `<defs>${tint('back', ROOM.leaf, ROOM.leafDark)}${tint('mid', mix(ROOM.leafLight, ROOM.leaf, 0.45), ROOM.leaf)}${tint('front', ROOM.leafLight, mix(ROOM.leafLight, ROOM.leaf, 0.7))}</defs>` +
    oval(id('foot'), 48, 1072, 74, 16, 1) +
    leaves.map((l) => leaf(id, l)).join('') +
    `<path d="M-4 984H86L76 1062Q74 1074 62 1074H20Q8 1074 6 1062Z" fill="${url(id('pot'))}"/>` +
    `<path d="M-2 992H85L84 1000Q42 1010 -1 1000Z" fill="${ROOM.shadow}" fill-opacity="0.2"/>` +
    `<rect x="-10" y="974" width="102" height="21" rx="8" fill="${url(id('pot'))}"/>` +
    `<path d="M4 980H84" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-opacity="0.7"/>`
  );
}

/** Two hat boxes tied with ribbon in the right corner. */
function hatBoxes(id: Id): string {
  const box = (x: number, y: number, w: number, h: number, fill: string, ribbon: string): string => {
    const ry = w * 0.1;
    const mid = x + w / 2;
    const side = `M${x + 4} ${y}V${y + h}A${w / 2 - 4} ${ry} 0 0 0 ${x + w - 4} ${y + h}V${y}Z`;
    const lid = `M${x} ${y - 6}V${y + 13}A${w / 2} ${ry} 0 0 0 ${x + w} ${y + 13}V${y - 6}Z`;
    return (
      `<path d="${side}" fill="${url(id(fill))}"/>` +
      `<path d="M${mid - 9} ${y}V${y + h + ry - 0.5}h18V${y}Z" fill="${ribbon}"/>` +
      `<path d="M${x + 4} ${y + 14}A${w / 2 - 4} ${ry} 0 0 0 ${x + w - 4} ${y + 14}V${y + 21}A${w / 2 - 4} ${ry} 0 0 1 ${x + 4} ${y + 21}Z" fill="${ROOM.shadow}" fill-opacity="0.24"/>` +
      `<path d="${lid}" fill="${url(id(fill))}"/><path d="M${mid - 9} ${y}V${y + 13 + ry - 0.5}h18V${y}Z" fill="${lighten(ribbon, 0.15)}"/>` +
      `<ellipse cx="${mid}" cy="${y - 6}" rx="${w / 2}" ry="${n(ry)}" fill="${lighten(fill === 'box-a' ? ROOM.blush : ROOM.cream, 0.35)}"/>`
    );
  };
  return (
    oval(id('foot'), 862, 1078, 92, 17, 1) +
    box(796, 1006, 128, 58, 'box-a', ROOM.cream) +
    box(806, 932, 108, 54, 'box-b', ROOM.mint) +
    `<path d="M860 926C842 902 818 906 822 918C826 930 846 930 860 926C874 930 894 930 898 918C902 906 878 902 860 926Z" fill="${ROOM.mint}"/>` +
    `<path d="M860 926C846 914 834 912 830 917M860 926C874 914 886 912 890 917" fill="none" stroke="${mix(ROOM.mint, ROOM.shadow, 0.35)}" stroke-width="2.2" stroke-linecap="round"/>` +
    `<ellipse cx="860" cy="925" rx="6.5" ry="5.5" fill="${mix(ROOM.mint, ROOM.leafDark, 0.25)}"/>`
  );
}

/** A tufted velvet pouf on gold feet. The shoes to choose from sit on these. */
function pouf(id: Id, cx: number, tone: 'mint' | 'blush'): string {
  const c = ROOM[tone];
  const y = 1006;
  const rx = 88;
  const deep = mix(c, ROOM.shadow, 0.46);
  const seat = `M${cx - rx} ${y + 12}C${cx - rx - 6} ${y - 8} ${cx - rx + 22} ${y - 20} ${cx} ${y - 20}C${cx + rx - 22} ${y - 20} ${cx + rx + 6} ${y - 8} ${cx + rx} ${y + 12}C${cx + rx} ${y + 30} ${cx + 44} ${y + 38} ${cx} ${y + 38}C${cx - 44} ${y + 38} ${cx - rx} ${y + 30} ${cx - rx} ${y + 12}Z`;
  const drum = `M${cx - rx + 5} ${y + 14}C${cx - rx + 2} ${y + 40} ${cx - rx + 5} ${y + 58} ${cx - rx + 9} ${y + 68}C${cx - 46} ${y + 88} ${cx + 46} ${y + 88} ${cx + rx - 9} ${y + 68}C${cx + rx - 5} ${y + 58} ${cx + rx - 2} ${y + 40} ${cx + rx - 5} ${y + 14}Z`;
  const pleats = [-62, -38, -13, 13, 38, 62]
    .map((dx) => stroke(`M${cx + dx * 0.98} ${f1(y + 40 - Math.abs(dx) * 0.13)}Q${cx + dx * 1.05} ${y + 58} ${cx + dx} ${f1(y + 80 - Math.abs(dx) * 0.13)}`, deep, 2.6, 0.55) + stroke(`M${cx + dx * 0.98 + 4} ${f1(y + 42 - Math.abs(dx) * 0.13)}Q${cx + dx * 1.05 + 4} ${y + 58} ${cx + dx + 4} ${f1(y + 78 - Math.abs(dx) * 0.13)}`, lighten(c, 0.6), 2.2, 0.5))
    .join('');
  const foot = (dx: number): string => `<path d="M${cx + dx - 6} ${y + 74}h12l-3 25q-3 3 -6 0Z" fill="${ROOM.goldShade}"/><path d="M${cx + dx - 4} ${y + 74}h4l-1.5 25h-1.5Z" fill="${ROOM.goldLight}"/>`;
  return (
    `<defs>` +
    linear(id(`seat-${tone}`), [{ o: 0, c: lighten(c, 0.62) }, { o: 0.45, c: lighten(c, 0.2) }, { o: 1, c: mix(c, ROOM.shadow, 0.16) }], cx - 40, y - 22, cx + 24, y + 38, true) +
    linear(id(`drum-${tone}`), [{ o: 0, c: mix(c, ROOM.shadow, 0.12) }, { o: 0.28, c: lighten(c, 0.22) }, { o: 0.7, c: mix(c, ROOM.shadow, 0.14) }, { o: 1, c: deep }], cx - rx, 0, cx + rx, 0, true) +
    `</defs>` +
    oval(id('foot'), cx + 6, y + 97, 104, 17, 1) +
    foot(-60) +
    foot(60) +
    foot(0) +
    `<path d="${drum}" fill="${url(id(`drum-${tone}`))}"/>${pleats}` +
    `<path d="M${cx - rx + 4} ${y + 20}C${cx - 60} ${y + 52} ${cx + 60} ${y + 52} ${cx + rx - 4} ${y + 20}V${y + 32}C${cx + 60} ${y + 56} ${cx - 60} ${y + 56} ${cx - rx + 4} ${y + 32}Z" fill="${ROOM.shadow}" fill-opacity="0.26"/>` +
    `<path d="${seat}" fill="${url(id(`seat-${tone}`))}"/>` +
    stroke(`M${cx - rx + 2} ${y + 16}C${cx - 60} ${y + 38} ${cx + 60} ${y + 38} ${cx + rx - 2} ${y + 16}`, ROOM.gold, 3, 0.95) +
    stroke(`M${cx - 58} ${y - 4}C${cx - 40} ${y - 13} ${cx - 16} ${y - 15} ${cx + 4} ${y - 15}`, '#ffffff', 5, 0.42) +
    [[-30, 6], [30, 6], [0, -3]].map(([dx = 0, dy = 0]) => `<ellipse cx="${cx + dx}" cy="${y + dy}" rx="4.2" ry="2.6" fill="${deep}"/><ellipse cx="${cx + dx - 0.6}" cy="${y + dy - 0.8}" rx="2.8" ry="1.5" fill="${lighten(c, 0.45)}"/>`).join('')
  );
}

/** Small seeded generator: tufts and loops must land in the same place on every build. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The round fluffy rug she stands on. */
function rug(id: Id): string {
  const rng = seeded(19);
  const { cx, cy, rx, ry } = RUG;
  const loops = (k: number, amp: number, count: number): string => {
    let d = '';
    const pt = (i: number, r: number): V => {
      const t = (i / count) * Math.PI * 2;
      return [cx + Math.cos(t) * (rx * k + r), cy + Math.sin(t) * (ry * k + r * 0.7)];
    };
    for (let i = 0; i < count; i++) {
      const a = pt(i, 0);
      const m = pt(i + 0.5, amp * (0.8 + rng() * 0.6));
      const b = pt(i + 1, 0);
      d += `${i === 0 ? `M${f1(a[0])} ${f1(a[1])}` : ''}Q${f1(m[0])} ${f1(m[1])} ${f1(b[0])} ${f1(b[1])}`;
    }
    return `${d}Z`;
  };
  let lit = '';
  let dim = '';
  for (let i = 0; i < 420; i++) {
    const t = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.92;
    const [x, y] = [cx + Math.cos(t) * rx * r, cy + Math.sin(t) * ry * r];
    const tuft = `M${f1(x)} ${f1(y)}q${f1((rng() - 0.5) * 4)} -3 ${f1((rng() - 0.5) * 6)} -4.5`;
    if (i % 2 === 0) lit += tuft;
    else dim += tuft;
  }
  const mint = ROOM.mint;
  return (
    `<defs>` +
    radial(id('rug'), [{ o: 0, c: lighten(mint, 0.42) }, { o: 0.6, c: lighten(mint, 0.18) }, { o: 1, c: mint }], 0.4, 0.34, 0.72) +
    radial(id('stand'), fade(mix(ROOM.shadow, ROOM.leafDark, 0.25), 0.85)) +
    `</defs>` +
    oval(id('foot'), cx + 8, cy + 12, rx * 1.16, ry * 1.3, 0.9) +
    `<path d="${loops(1, 9, 84)}" fill="${mix(mint, ROOM.shadow, 0.34)}" transform="translate(0 9)"/>` +
    `<path d="${loops(1, 9, 84)}" fill="${ROOM.cream}"/>` +
    `<path d="${loops(0.9, 6, 74)}" fill="${mix(mint, ROOM.shadow, 0.16)}" fill-opacity="0.6"/>` +
    `<path d="${loops(0.885, 6, 74)}" fill="${url(id('rug'))}"/>` +
    stroke(dim, mix(mint, ROOM.shadow, 0.4), 2, 0.26) +
    stroke(lit, '#ffffff', 2, 0.5) +
    // Her own soft shadow, falling away from the window.
    oval(id('stand'), cx + 26, cy + 14, 132, 26, 0.55) +
    oval(id('stand'), cx - 26, cy + 12, 36, 11, 0.9) +
    oval(id('stand'), cx + 47, cy + 16, 38, 11, 0.95)
  );
}

function room(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'roomBg', name);
  return (
    `<defs>` +
    radial(id('halo'), fade(ROOM.warmth, 0.95)) +
    radial(id('foot'), fade(ROOM.shadow, 0.6)) +
    radial(id('bulb'), [{ o: 0, c: '#FFFBEE' }, { o: 0.45, c: '#FFE7B4' }, { o: 1, c: '#F9BE6C' }], 0.45, 0.5, 0.62) +
    linear(id('rail'), [{ o: 0, c: ROOM.goldLight }, { o: 0.45, c: ROOM.gold }, { o: 1, c: ROOM.goldShade }]) +
    linear(id('hanger'), [{ o: 0, c: lighten(ROOM.blush, 0.35) }, { o: 0.5, c: ROOM.blush }, { o: 1, c: mix(ROOM.blush, ROOM.shadow, 0.3) }], 0, 0, 0.6, 1) +
    linear(id('pot'), [{ o: 0, c: mix(ROOM.cream, ROOM.dusk, 0.12) }, { o: 0.35, c: ROOM.cream }, { o: 1, c: mix(ROOM.blush, ROOM.shadow, 0.24) }], 0, 0, 1, 0.2) +
    linear(id('box-a'), [{ o: 0, c: ROOM.blush }, { o: 0.3, c: lighten(ROOM.blush, 0.35) }, { o: 1, c: mix(ROOM.blush, ROOM.shadow, 0.36) }], 0, 0, 1, 0) +
    linear(id('box-b'), [{ o: 0, c: mix(ROOM.cream, ROOM.dusk, 0.2) }, { o: 0.3, c: ROOM.cream }, { o: 1, c: mix(ROOM.cream, ROOM.dusk, 0.85) }], 0, 0, 1, 0) +
    `</defs>` +
    wall(id) +
    floor(id) +
    mirror(id) +
    rail(id, 150) +
    rail(id, 750) +
    peg(id, 132) +
    peg(id, 768) +
    stringLights(id) +
    plant(id) +
    hatBoxes(id) +
    rug(id) +
    pouf(id, 240, 'mint') +
    pouf(id, 660, 'blush')
  );
}

/* Her body ---------------------------------------------------------------------------------- */

/** Where the head art's neck ends. */
const NECK_FOOT = headToFigure({ x: CX, y: 960 }).y;
const SLIP_TOP = 398;
const SLIP_HEM = 734;

interface Flesh {
  base: string;
  lit: string;
  hi: string;
  shade: string;
  dark: string;
  line: string;
}

/** `base` is the tone the face scene's chest settles on. */
const flesh = ({ skin }: ArtContext): Flesh => ({
  base: mix(skin.base, skin.light, 0.22),
  lit: mix(skin.light, skin.highlight, 0.2),
  hi: mix(skin.light, skin.highlight, 0.7),
  shade: mix(skin.shade, skin.base, 0.15),
  dark: mix(skin.shade, skin.deep, 0.4),
  line: mix(skin.deep, skin.shade, 0.12),
});

/** A hand in its own space: the wrist at 0 0, the fingers down, the thumb on the left. Fingers run from the index to the little one. */
interface Hand {
  back: readonly V[];
  thumb: readonly Joint[];
  fingers: readonly (readonly Joint[])[];
}

/** At rest beside her, seen from the thumb side: the fingers curl in a soft hook that a bag handle runs through. */
const SOFT: Hand = {
  back: [[-5, -12], [-7.5, 1], [-9, 13], [-7.8, 26], [-3, 36], [5, 38], [12.6, 34], [14.4, 26], [11.4, 12], [7.3, 0], [5, -12]],
  thumb: [[-2.6, 5, 4.4], [-9, 18, 4.8], [-12.8, 30, 4], [-12.6, 41.5, 2.9]],
  fingers: [
    [[1.4, 29, 4.4], [0.8, 42.5, 4], [-3.4, 53, 3.4], [-9.6, 58, 2.7]],
    [[5.8, 30, 4.3], [6.6, 45.5, 4], [2.8, 57.5, 3.4], [-3.4, 63.5, 2.7]],
    [[8.6, 25, 3.7], [11.4, 43, 3.7], [8.8, 56.8, 3.2], [3, 64, 2.5]],
    [[10.2, 20, 3], [14.6, 37, 3.2], [14.2, 50, 2.7], [9.8, 57.6, 2.1]],
  ],
};

/** Laid flat, seen from the back. */
const FLAT: Hand = {
  back: [[-5, -12], [-7.2, 0], [-9.8, 13], [-12.6, 24], [-12, 34], [0, 37], [11, 33], [13.4, 24], [10.6, 11], [7.2, 0], [5, -12]],
  thumb: [[-6.6, 7, 5.2], [-13.4, 17, 4.6], [-18.6, 27, 3.8], [-21, 36.5, 2.8]],
  fingers: [
    [[-8.4, 30, 4.2], [-10.4, 45, 3.8], [-10.8, 57, 3.3], [-9.6, 67.5, 2.6]],
    [[-1.7, 32, 4.3], [-1.9, 49, 3.9], [-1.4, 62, 3.4], [0, 73, 2.6]],
    [[4.9, 31, 4], [6.2, 46.5, 3.7], [6.8, 59, 3.2], [7.2, 69, 2.5]],
    [[10.4, 27, 3.5], [14, 39.5, 3.1], [15.4, 49.5, 2.7], [15.6, 58, 2.1]],
  ],
};

/** Puts a hand on a wrist: `deg` turns the fingers from straight down, `flip` mirrors it. */
function onWrist({ back, thumb, fingers }: Hand, wrist: V, deg: number, flip: Dir): Hand {
  const a = (deg * Math.PI) / 180;
  const move = (x: number, y: number): V => [wrist[0] + flip * x * Math.cos(a) - y * Math.sin(a), wrist[1] + flip * x * Math.sin(a) + y * Math.cos(a)];
  const spine = (s: readonly Joint[]): Joint[] => s.map(([x, y, r]) => [...move(x, y), r]);
  return { back: back.map(([x, y]) => move(x, y)), thumb: spine(thumb), fingers: fingers.map(spine) };
}

/** The hand hanging at her side. */
const restingHand = (dir: Dir): Hand => {
  const { wrist } = dir < 0 ? FIGURE.left : FIGURE.right;
  return onWrist(SOFT, [wrist.x, wrist.y], -dir * FOREARM, dir);
};

const TOES: readonly (readonly Joint[])[] = [
  [[16.4, 1098, 7.6], [14.6, 1122, 7.2], [14.6, 1131.5, 6.3]],
  [[24.6, 1098, 6], [26.6, 1125, 5.1], [26.7, 1133, 4.5]],
  [[32, 1096, 6], [35.4, 1122, 4.7], [35.9, 1130, 4.2]],
  [[38.6, 1094, 5.6], [43.4, 1117, 4.4], [44.3, 1125, 3.9]],
  [[43, 1096, 4.4], [50.2, 1111, 4], [51.4, 1118.5, 3.5]],
];
const FOOT: readonly V[] = [[16, 1062], [13.6, 1077], [9.4, 1093], [7.6, 1109], [9.6, 1121], [20, 1125], [34, 1123], [46, 1115], [51, 1104], [46.4, 1092], [38.4, 1083], [32.8, 1076], [30, 1062]];

const joints = (dir: Dir, spine: readonly Joint[]): Joint[] => spine.map(([dx, y, r]) => [CX + dir * dx, y, r]);

/** A painted nail at the end of a digit. */
function nail(ctx: ArtContext, spine: readonly Joint[], len: number, wide: number, reach: number): string {
  const [x, y] = at(spine, spine.length - 1);
  const [px, py] = at(spine, spine.length - 2);
  const a = Math.atan2(y - py, x - px);
  const { color } = ctx.nails;
  const w = wide / 2;
  const d = `M${n(-w)} ${n(-len * 0.34)}C${n(-w * 0.9)} ${n(-len * 0.62)} ${n(w * 0.9)} ${n(-len * 0.62)} ${n(w)} ${n(-len * 0.34)}C${n(w * 1.1)} ${n(len * 0.2)} ${n(w * 0.6)} ${n(len * 0.5)} 0 ${n(len * 0.5)}C${n(-w * 0.6)} ${n(len * 0.5)} ${n(-w * 1.1)} ${n(len * 0.2)} ${n(-w)} ${n(-len * 0.34)}Z`;
  return (
    `<g transform="translate(${n(x + Math.cos(a) * reach)} ${n(y + Math.sin(a) * reach)}) rotate(${n((a * 180) / Math.PI - 90)})"><path d="${d}" fill="${darken(color, 0.22)}" transform="translate(0.4 0.5)"/><path d="${d}" fill="${color}"/>` +
    `<path d="M${n(-w * 0.4)} ${n(-len * 0.26)}L${n(-w * 0.34)} ${n(len * 0.1)}" stroke="#ffffff" stroke-width="${n(wide * 0.2)}" stroke-linecap="round" stroke-opacity="0.8"/></g>`
  );
}

/** The four fingers and the thumb, each lit from the upper left, so every one stands apart from the next. The back of the hand belongs to the arm. */
function digits(ctx: ArtContext, layer: LayerId, name: string, { fingers, thumb }: Hand): string {
  const id: Id = (part) => sid(ctx, layer, `${name}-${part}`);
  const s = flesh(ctx);
  return [...[...fingers].reverse(), thumb]
    .map((spine, i) => {
      const own = id(`${i}`);
      // Shading starts past the root, so each finger grows out of the hand.
      const along = (k: number): string => spline(spine.map(([x, y, r], j) => {
        const [nx, ny] = at(spine, j + 1);
        const t = j === 0 ? 0.34 : 0;
        return [lerp(x, nx, t) + k * r * 0.8, lerp(y, ny, t) + k * r * 0.6] as const;
      }));
      const little = i === 0;
      return (
        outline(own, tube(spine)) +
        filled(own, s.base) +
        inside(own, softLine(`${own}-s`, along(1.05), s.dark, 2.2, 0.95, 1, 6) + softLine(`${own}-l`, along(-0.4), s.lit, 1.8, 0.95, 0.8, 4)) +
        nail(ctx, spine, little ? 5.8 : 7, little ? 3.5 : 4.3, 0.5)
      );
    })
    .join('');
}

/** One arm on the `FIGURE` outline, running into the back of the hand: a rounded shoulder, a soft elbow, a slim wrist. */
function arm(ctx: ArtContext, dir: Dir): string {
  const side = dir < 0 ? FIGURE.left : FIGURE.right;
  const id: Id = (name) => sid(ctx, 'figBody', `arm${dir}-${name}`);
  const s = flesh(ctx);
  const lit = dir < 0;
  const { elbow, wrist } = side;
  const hand = restingHand(dir);
  const back = spline(hand.back, true);
  const outlines = [side.arm.poly, outlineOf(hand.back)];
  const end = wrist.y + 36;
  // On her far arm the outer edge is in shade; on the near one it is the edge against her body.
  const far = band(outlines, { from: lit ? 392 : 344, to: end, wide: [0.44, 1.12], core: [0.96, 1.12], color: s.dark, a: 0.85, ramp: [[0, 0], [0.16, 0.8], [0.6, 1], [0.86, 0.85], [1, 0.9]] }, 11);
  const near = band(outlines, { from: lit ? 346 : 396, to: end, wide: [-0.12, 0.3], core: [-0.12, 0.02], color: s.shade, a: 0.7, ramp: [[0, 0], [0.2, 0.8], [0.8, 1], [1, 0.5]] }, 7);
  const glow = band(outlines, { from: lit ? 344 : 372, to: end - 6, wide: [0.06, 0.66], core: [0.3, 0.36], color: s.lit, a: lit ? 0.95 : 0.8, ramp: [[0, 0], [0.12, 1], [0.36, 1], [0.48, 0.55], [0.6, 1], [0.84, 0.75], [1, 0]] }, 9);
  const drawn =
    `<path d="${side.arm.d}" fill="${s.base}"/><path d="${back}" fill="${s.base}"/>` +
    inside(
      id('clip'),
      glow + near + far +
      // The bend of the elbow, the wrist bone and the hollow of the palm.
      puff(id('f-dark'), elbow.x - dir * 9, elbow.y + 7, 10, 6, 0.3, dir * 24) +
      puff(id('f-lit'), elbow.x + dir * 5, elbow.y - 4, 8, 10, lit ? 0.6 : 0.3) +
      puff(id('f-lit'), wrist.x + dir * 4, wrist.y - 5, 4, 5, 0.35) +
      puff(id('f-dark'), wrist.x - dir * 1, wrist.y + 40, 9, 15, 0.8),
    );
  const defs = `<defs>${clip(id('clip'), side.arm.d, back)}${feather(id('f-dark'), s.dark)}${feather(id('f-lit'), s.lit)}</defs>`;
  const shoulder = `<path d="${spline(onSide(dir, [[52, 327], [74, 332.5], [88, 340], [98, 348.5], [92, 372], [72, 400], [64, 396], [60, 350]]), true)}" fill="${s.base}"/>`;
  if (dir < 0 && ctx.pose === 'meet') {
    // Only down to the elbow: the rest is in front of her dress.
    const upper = `<defs><clipPath id="${id('upper')}"><rect x="280" y="300" width="200" height="${elbow.y - 300}"/><circle cx="${elbow.x}" cy="${elbow.y}" r="12"/></clipPath></defs>`;
    return defs + upper + shoulder + inside(id('upper'), drawn);
  }
  return defs + shoulder + drawn + (dir < 0 ? digits(ctx, 'figBody', 'hand', hand) : '');
}

/** Her far arm bent across her, hand on her heart. */
function heartArm(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'figFront', `heart-${name}`);
  const s = flesh(ctx);
  const { elbow } = FIGURE.left;
  const wrist: V = [CX - 30, 438];
  const hand = onWrist(FLAT, wrist, -102, -1);
  const back = spline(hand.back, true);
  const spine: readonly Joint[] = [[...wrist, 7.3], [CX - 58, 449, 9.2], [CX - 88, 463, 11.4], [CX - 108, 475, 12.2], [elbow.x, elbow.y, 12]];
  const limb = tube(spine);
  const along = (k: number): string => spline(spine.map(([x, y, r]) => [x + k * r * 0.42, y + k * r * 0.9] as const));
  const palm = (dx: number, dy: number): string => spline([...hand.back.slice(2, 9), ...hand.back.slice(2, 3)].map(([x, y]) => [x + dx, y + dy] as const));
  return (
    `<defs>${clip(id('clip'), limb, back)}${clip(id('dress'), FIGURE.torso.d)}${feather(id('f-lit'), s.lit)}${feather(id('f-dark'), s.dark)}</defs>` +
    // Its shadow on her dress.
    inside(id('dress'), softLine(id('cast'), spline([[CX + 34, 436], [CX + 4, 444], [CX - 26, 454], [CX - 66, 470], [CX - 96, 482]]), '#6B2A55', 20, 0.3, 6, 8)) +
    `<path d="${limb}" fill="${s.base}"/><path d="${back}" fill="${s.base}"/>` +
    inside(
      id('clip'),
      softLine(id('low'), along(1), s.dark, 9, 0.9, 4, 9) +
      softLine(id('top'), along(-0.4), s.lit, 6, 0.9, 3, 7) +
      softLine(id('palm-low'), palm(2, 5), s.dark, 3, 0.4, 2, 6) +
      puff(id('f-lit'), CX - 12, 428, 16, 7, 0.8, -12) +
      puff(id('f-dark'), elbow.x + 16, elbow.y - 18, 14, 4, 0.4, -30),
    ) +
    digits(ctx, 'figFront', 'heart', hand)
  );
}

/** A bare foot with painted toes, pointing straight at us: `onFoot` puts it where she stands. */
function bareFoot(ctx: ArtContext, layer: LayerId, dir: Dir): string {
  const id: Id = (name) => sid(ctx, layer, `foot${dir}-${name}`);
  const s = flesh(ctx);
  const sole = onSide(dir, FOOT);
  const foot = spline(sole, true);
  const ankle = CX + dir * 23;
  const toes = TOES.map((t) => joints(dir, t));
  const toe = (spine: readonly Joint[], i: number): string => {
    const name = id(`toe${i}`);
    const [x, y, r] = at(spine, 1);
    return (
      outline(name, tube(spine)) +
      filled(name, s.base) +
      inside(name, softLine(id(`toe${i}-s`), spline(spine.map(([a, b, c]) => [a + c * 1.05, b] as const)), s.dark, r * 0.8, 0.8, 1.2, 5) + puff(id('f-lit'), x - r * 0.3, y + 1, r * 0.75, r * 1.5, 0.9))
    );
  };
  const gaps = [0, 1, 2, 3]
    .map((i) => {
      const [ax, ay, ar] = at(at(toes, i), 1);
      const [bx, by, br] = at(at(toes, i + 1), 1);
      const [x, y] = [lerp(ax, bx, ar / (ar + br)), lerp(ay, by, ar / (ar + br))];
      return stroke(`M${f1(x - dir * 0.5)} ${f1(y - 3)}Q${f1(x)} ${f1(y)} ${f1(x + dir * 0.3)} ${f1(y + 4)}`, s.line, 1.2, 0.6);
    })
    .join('');
  return (
    `<defs>${feather(id('f-lit'), s.lit)}${feather(id('f-dark'), s.dark)}${clip(id('foot-clip'), foot)}` +
    // It melts into the shin above it, and into the toes along the slant of their roots.
    linear(id('foot'), [{ o: 0, c: s.base, a: 0 }, { o: 0.3, c: s.base }, { o: 0.77, c: s.base }, { o: 1, c: s.base, a: 0 }], CX + dir * 26, 1064, CX + dir * 34, 1124, true) +
    `</defs>` +
    [4, 3, 2, 1, 0].map((i) => toe(at(toes, i), i)).join('') +
    `<path d="${foot}" fill="${url(id('foot'))}"/>` +
    inside(
      id('foot-clip'),
      band([outlineOf(sole)], { from: 1080, to: 1120, wide: [0.5, 1.12], core: [0.96, 1.12], color: s.dark, a: 0.75, ramp: [[0, 0.1], [0.4, 1], [1, 0.3]] }, 7) +
      // Ankle bones, then the instep running down to the toes.
      puff(id('f-dark'), ankle - dir * 9 + 2, 1085, 6, 7, 0.26) +
      puff(id('f-lit'), ankle - dir * 9 - 1, 1079, 5, 6, 0.4) +
      puff(id('f-dark'), ankle + dir * 10 + 2, 1091, 7, 7, 0.28) +
      puff(id('f-lit'), ankle + dir * 9 - 1, 1084, 5, 6, 0.4) +
      puff(id('f-lit'), ankle + dir * 4 - 3, 1102, 8, 20, 0.8, dir * -16) +
      puff(id('f-dark'), ankle + dir * 12 + 2, 1121, 22, 5, 0.36, dir * -14),
    ) +
    gaps +
    toes.map((t, i) => nail(ctx, t, i === 0 ? 8.4 : 5.6 - i * 0.35, i === 0 ? 7.2 : 5 - i * 0.35, i === 0 ? 0.6 : 0.8)).join('')
  );
}

/** One leg on the `FIGURE` outline, with a kneecap, a full calf and a slim ankle. */
function leg(ctx: ArtContext, dir: Dir): string {
  const { d, poly } = legShape(ctx.pose, dir);
  const id: Id = (name) => sid(ctx, 'figBody', `leg${dir}-${name}`);
  const s = flesh(ctx);
  const lit = dir < 0;
  const { knee } = dir < 0 ? FIGURE.left : FIGURE.right;
  const across = (y: number, t: number): number => {
    const [l, r] = xRangeAt(poly, y) ?? [knee.x, knee.x];
    return lerp(l, r, t);
  };
  return (
    `<defs>${feather(id('f-lit'), s.lit)}${feather(id('f-hi'), s.hi)}${feather(id('f-dark'), s.dark)}${feather(id('f-flush'), ctx.skin.blush)}` +
    clip(id('clip'), d) +
    `</defs>` +
    `<path d="${d}" fill="${s.base}"/>` +
    inside(
      id('clip'),
      band([poly], { from: 700, to: 1088, wide: [0.04, 0.7], core: [0.3, 0.36], color: s.lit, a: lit ? 0.95 : 0.8, ramp: [[0, 0.8], [0.42, 0.9], [0.52, 0.6], [0.64, 1], [0.86, 0.8], [1, 0.3]] }, 9) +
      band([poly], { from: 700, to: 1088, wide: [-0.12, 0.28], core: [-0.12, 0.02], color: s.shade, a: lit ? 0.6 : 0.8, ramp: [[0, 1], [0.85, 0.9], [1, 0.5]] }, 7) +
      band([poly], { from: 700, to: 1088, wide: [0.42, 1.12], core: [0.96, 1.12], color: s.dark, a: 0.85, ramp: [[0, 1], [0.48, 0.85], [0.66, 1], [0.88, 0.9], [1, 0.5]] }, 11) +
      // Knee: a soft cap catching the light, a shadow tucked under it on both sides.
      puff(id('f-flush'), knee.x, knee.y - 4, 15, 13, 0.1) +
      puff(id('f-lit'), knee.x - 2, knee.y - 5, 11, 12, 0.7) +
      [-1, 1].map((k) => puff(id('f-dark'), knee.x + k * 10, knee.y + 13, 9, 6, 0.42, k * -34)).join('') +
      // The calf: full on the lit side, hollow where it narrows to the ankle, and the shin catching the light.
      puff(id('f-lit'), across(956, 0.34), 956, 9, 40, 0.5) +
      puff(id('f-dark'), across(1034, 0.86), 1034, 7, 36, 0.35) +
      puff(id('f-hi'), across(990, 0.38), 990, 3.4, 66, 0.5, dir * 2),
    ) +
    onFoot(ctx.pose, dir, bareFoot(ctx, 'figBody', dir))
  );
}

/** Shoulders and chest as one surface: the neck's own gradient melting into the chest tone. Arms go on top. */
function chest(ctx: ArtContext): string {
  const { skin } = ctx;
  const id: Id = (name) => sid(ctx, 'figBody', `chest-${name}`);
  const s = flesh(ctx);
  // The same gradient the face rig's neck is painted with, brought down to figure size.
  const neckHalf = 75.5 * HEAD.scale;
  return (
    `<defs>` +
    linear(id('neck'), [
      { o: 0, c: neckEdge(skin, -1) },
      { o: 0.16, c: mix(skin.base, skin.shade, 0.18) },
      { o: 0.36, c: mix(skin.base, skin.light, 0.55) },
      { o: 0.58, c: mix(skin.base, skin.light, 0.26) },
      { o: 0.8, c: mix(skin.base, skin.shade, 0.42) },
      { o: 1, c: neckEdge(skin, 1) },
    ], CX - neckHalf, 0, CX + neckHalf, 0, true) +
    radial(id('melt'), [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => ({ o: 0.52 + 0.48 * t, c: s.base, a: t * t * (3 - 2 * t) })), 0, 0, 1, undefined, undefined, true)
      .replace('<radialGradient ', `<radialGradient gradientTransform="translate(${CX} ${n(NECK_FOOT - 7)}) scale(56 40)" `) +
    `</defs>` +
    `<path d="${FIGURE.torso.d}" fill="${url(id('neck'))}"/><path d="${FIGURE.torso.d}" fill="${url(id('melt'))}"/>`
  );
}

/** Collarbones and the round of the shoulders, painted across chest and arms together, then the plain cream slip. */
function slip(ctx: ArtContext): string {
  const { skin, robe } = ctx;
  const id: Id = (name) => sid(ctx, 'figBody', `slip-${name}`);
  const s = flesh(ctx);
  const y0 = NECK_FOOT;
  const shape = `M${CX - 72} ${SLIP_TOP}Q${CX} ${SLIP_TOP + 10} ${CX + 72} ${SLIP_TOP}L${CX + 84} ${SLIP_TOP + 40}V${SLIP_HEM}Q${CX} ${SLIP_HEM + 8} ${CX - 84} ${SLIP_HEM}V${SLIP_TOP + 40}Z`;
  const cloth = mix(robe.base, robe.shade, 0.18);
  const dim = mix(robe.shade, ROOM.shadow, 0.42);
  const clavicle = (dir: Dir): string => {
    const k = dir < 0 ? 1 : 0.8;
    const dab = (tone: string, dx: number, dy: number, rx: number, ry: number, a: number, deg: number): string => puff(id(tone), CX + dir * dx, y0 + dy, rx, ry, a, dir * deg);
    return (
      dab('f-bone', 36, 11, 30, 6, 0.62 / k, -10) +
      dab('f-bone', 44, -2, 22, 5, 0.3, -12) +
      dab('f-lit', 38, 5, 28, 4.4, 0.95 * k, -10) +
      dab('f-lit', 12, 8, 8, 4, 0.7 * k, -4) +
      // Where the arm meets the chest.
      dab('f-bone', 71, 72, 5, 18, 0.7, 10)
    );
  };
  return (
    `<defs>` +
    linear(id('cloth'), [{ o: 0, c: lighten(cloth, 0.5) }, { o: 0.5, c: cloth }, { o: 1, c: mix(cloth, dim, 0.6) }], CX - 70, 0, CX + 84, 0, true) +
    feather(id('f-bone'), mix(skin.shade, skin.deep, 0.26)) +
    feather(id('f-lit'), s.lit) +
    clip(id('skin'), FIGURE.torso.d, FIGURE.left.arm.d, FIGURE.right.arm.d) +
    clip(id('clip'), FIGURE.torso.d, legShape(ctx.pose, -1).d, legShape(ctx.pose, 1).d, `M${CX - 14} 640H${CX + 14}V${SLIP_HEM + 10}H${CX - 14}Z`) +
    `</defs>` +
    inside(
      id('skin'),
      puff(id('f-lit'), CX - 18, 364, 58, 26, 0.7) +
      puff(id('f-lit'), CX - 80, 346, 20, 13, 0.7, -30) +
      puff(id('f-lit'), CX + 76, 344, 16, 9, 0.5, 28) +
      clavicle(-1) +
      clavicle(1) +
      puff(id('f-bone'), CX + 0.5, y0 + 9, 6, 7, 0.6),
    ) +
    inside(
      id('clip'),
      `<path d="${shape}" fill="${url(id('cloth'))}"/>` +
      stroke(`M${CX - 72} ${SLIP_TOP + 3}Q${CX} ${SLIP_TOP + 13} ${CX + 72} ${SLIP_TOP + 3}`, lighten(cloth, 0.7), 5) +
      stroke(`M${CX - 72} ${SLIP_TOP + 8}Q${CX} ${SLIP_TOP + 18} ${CX + 72} ${SLIP_TOP + 8}`, dim, 1.4, 0.5) +
      stroke(`M${CX - 50} 516Q${CX} 528 ${CX + 50} 516`, dim, 3, 0.4) +
      stroke(`M${CX - 84} ${SLIP_HEM - 6}Q${CX} ${SLIP_HEM + 2} ${CX + 84} ${SLIP_HEM - 6}`, dim, 1.6, 0.6),
    )
  );
}

function figure(ctx: ArtContext): string {
  return leg(ctx, -1) + leg(ctx, 1) + chest(ctx) + arm(ctx, -1) + arm(ctx, 1) + slip(ctx);
}

/* Towelling --------------------------------------------------------------------------------- */

/** The room's lilac, bounced into every shadow on the white cloth. */
const ROBE_SHADE = '#A99CC8';

interface Tones {
  lit: string;
  base: string;
  half: string;
  shade: string;
  deep: string;
  pit: string;
}

/** The same cloth values as the robe in the face scene. */
function tones({ robe, skin }: ArtContext): Tones {
  const cool = mix(robe.shade, ROBE_SHADE, 0.55);
  return {
    lit: lighten(robe.base, 0.85),
    base: mix(robe.base, lighten(ROBE_SHADE, 0.8), 0.25),
    half: mix(robe.base, cool, 0.42),
    shade: lighten(cool, 0.12),
    deep: mix(cool, ROBE_SHADE, 0.45),
    pit: darken(mix(ROBE_SHADE, mix(skin.deep, skin.blush, 0.4), 0.3), 0.16),
  };
}

const TILE = 78;

/** One square of pile: tiny tufts, each leaning its own way. */
function tufts(): string {
  const rng = seeded(7);
  let d = '';
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 14; col++) {
      const x = ((col + (row % 2) / 2 + (rng() - 0.5) * 0.7) * TILE) / 14;
      const y = ((row + (rng() - 0.5) * 0.6) * TILE) / 16;
      const lean = (rng() - 0.5) * 2.6;
      const len = 0.8 + rng() * 1.3;
      if (rng() < 0.12) continue;
      d += `M${f1(x)} ${f1(y)}l${f1(Math.cos(lean) * len)} ${f1(Math.sin(lean) * len)}`;
    }
  }
  return d;
}

function pile(id: Id, t: Tones, area: Rect, strength = 1): string {
  let tiles = '';
  for (let row = 0, y = area.y; y < area.y + area.h; row++, y += TILE) {
    for (let x = area.x - (row % 2) * TILE * 0.42; x < area.x + area.w; x += TILE) tiles += `<use href="#${id('pile')}" x="${Math.round(x)}" y="${Math.round(y)}"/>`;
  }
  const coat = (color: string, w: number, a: number, dx: number, dy: number): string =>
    `<g fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${n(a * strength)}" stroke-linecap="round" transform="translate(${dx} ${dy})">${tiles}</g>`;
  return coat(t.deep, 1.9, 0.17, 0.5, 1) + coat(mix(t.base, t.lit, 0.6), 1.7, 0.48, 0, 0);
}

/** Flattens a smooth line through the points, evenly spaced, so edges can follow it. */
function sample(pts: readonly V[], step: number): V[] {
  const poly = outlineOf(pts, false);
  const out: V[] = [];
  let next = 0;
  let run = 0;
  for (let i = 1; i < poly.length; i++) {
    const [q, r] = [at(poly, i - 1), at(poly, i)];
    const len = Math.hypot(r.x - q.x, r.y - q.y);
    while (len > 0 && next <= run + len) {
      const t = (next - run) / len;
      out.push([lerp(q.x, r.x, t), lerp(q.y, r.y, t)]);
      next += step;
    }
    run += len;
  }
  out.push(at(pts, pts.length - 1));
  return out;
}

/** Shifts a line sideways: positive is to the left of travel. */
function shifted(pts: readonly V[], d: number): V[] {
  return pts.map((p, i) => {
    const [a, b] = [at(pts, i - 1), at(pts, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] + ((b[1] - a[1]) / len) * d, p[1] - ((b[0] - a[0]) / len) * d];
  });
}

function lines(pts: readonly V[]): string {
  const out = pen(at(pts, 0));
  for (const p of pts.slice(1)) out.to('l', p);
  return out.end();
}

/** A towelling edge: small rounded loops along a line (positive `amp` bulges to the left of travel). */
function fluffy(pts: readonly V[], step: number, amp: number, rng: () => number): string {
  const spots = sample(pts, step);
  const wave = shifted(spots, 1).map(([x, y], i): V => {
    const [bx, by] = at(spots, i);
    const h = i % 2 === 0 ? amp * (0.7 + rng() * 0.6) : -amp * 0.35;
    return [bx + (x - bx) * h, by + (y - by) * h];
  });
  const out = pen(at(spots, 0));
  for (let i = 1; i < wave.length - 1; i++) {
    const [a, b] = [at(wave, i), at(wave, i + 1)];
    out.to('q', a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  out.to('l', at(spots, spots.length - 1));
  return out.end();
}

const joined = (...parts: string[]): string => `${parts.map((p, i) => (i === 0 ? p : p.replace('M', 'L'))).join('')}Z`;

/**
 * A fold: a crisp crease from `a` through `m` to `b`, its shadow melting away over `w` (negative = to
 * the left). An `open` fold runs into the hem; the others close again and fade at both ends.
 */
interface Fold {
  a: V;
  m: V;
  b: V;
  w: number;
  k: number;
  open?: boolean;
}

function fold(id: string, t: Tones, f: Fold, lit: number): string {
  const wedge = (w: number): string => {
    const out = pen(f.a);
    out.to('q', f.m, f.b);
    if (f.open) out.to('l', [f.b[0] + w, f.b[1]]);
    out.to('q', [f.m[0] + w * (f.open ? 0.62 : 2), f.m[1]], f.a);
    return out.end();
  };
  const ramp: readonly V[] = f.open ? [[0, 0], [0.18, 0.3], [0.45, 0.9], [0.75, 0.9], [1, 0.4]] : [[0, 0], [0.25, 0.7], [0.5, 1], [0.75, 0.7], [1, 0]];
  const side = (name: string, color: string, w: number, a: number, steps: number): string =>
    `<defs>${linear(`${id}${name}`, ramp.map(([o, k]) => ({ o, c: color, a: k })), f.a[0], f.a[1], f.b[0], f.b[1], true)}</defs>` +
    `<g fill="${url(`${id}${name}`)}">${falloff(a, steps)
      .map((alpha, i) => `<path d="${wedge(w * (1 - (i / steps) * 0.94))}" fill-opacity="${alpha.toFixed(3)}"/>`)
      .join('')}</g>`;
  // A long fold is a soft roll of thick cloth: its crease is blurred, not cut.
  const roll = f.open ? softLine(`${id}s`, `M${f1(f.a[0])} ${f1(f.a[1] + 40)}Q${f1(f.m[0])} ${f1(f.m[1])} ${f1(f.b[0])} ${f1(f.b[1])}`, mix(t.deep, t.lit, 0.5), 5, 0.55, 3, 7) : '';
  return side('l', t.lit, -f.w * 0.8, lit, 4) + side('d', t.deep, f.w, f.k, f.open ? 8 : 6) + roll;
}

/* The robe ---------------------------------------------------------------------------------- */

const HEM_Y = 962;
const BELT_Y = 512;

/** Offsets from her centre line, one side at a time. The left front laps over the right one. */
const ROBE = {
  shoulder: [[42, 297], [60, 303], [84, 311], [102, 323], [113, 342]],
  sleeveOuter: [[113, 342], [121.5, 368], [130.5, 408], [140, 450], [149, 491], [153, 534], [155, 572], [156, 598]],
  sleeveInner: [[108, 602], [108, 570], [105, 529], [100, 488], [90, 449], [80, 418], [72, 393]],
  seam: [[84, 312], [78, 340], [75, 372], [72, 404]],
  flank: [[72, 396], [70, 430], [66, 470], [61, 504], [62, 522], [74, 556], [90, 604], [101, 664], [108, 740], [113, 850], [118, HEM_Y - 4]],
  cuffTop: [[107, 566], [122, 571], [142, 569], [158, 562]],
  cuffBottom: [[160, 607], [149, 614], [133, 617], [117, 616], [104, 612]],
} as const satisfies Record<string, readonly V[]>;

const COLLAR = {
  innerUnder: [[31, 284], [38, 297], [42, 312], [36, 327], [22, 340], [6, 353], [-10, 372], [-24, 410], [-30, BELT_Y]],
  innerOver: [[31, 284], [38, 297], [42, 312], [36, 327], [22, 340], [6, 353], [-10, 372], [-23, 408], [-29, 456], [-31, BELT_Y]],
  outerUnder: [[31, 284], [46, 285], [61, 292], [69, 308], [66, 331], [57, 360], [51, 400], [47, 450], [39, BELT_Y]],
  outerOver: [[31, 284], [46, 285], [61, 292], [69, 308], [66, 331], [55, 360], [44, 394], [28, 446], [2, BELT_Y]],
} as const satisfies Record<string, readonly V[]>;

/** Mint piping along a line: a soft edge below it and a thread of light on top. */
function piping(id: string, pts: readonly V[], trim: string): string {
  const coat = (color: string, w: number, a: number, shift: string): string => `<use href="#${id}" stroke="${color}" stroke-width="${w}" stroke-opacity="${a}"${shift}/>`;
  return (
    `<defs><path id="${id}" d="${spline(pts)}"/></defs><g fill="none" stroke-linecap="round">` +
    coat(darken(mix(trim, ROBE_SHADE, 0.4), 0.18), 4, 0.5, ' transform="translate(.5 .7)"') +
    coat(trim, 3.4, 1, '') +
    coat(lighten(trim, 0.6), 1, 0.8, ' transform="translate(-.4 -.5)"') +
    `</g>`
  );
}

/** One sleeve: a soft tube that breaks at the elbow, with a plump turned-back cuff. */
function sleeve(ctx: ArtContext, id: Id, t: Tones, dir: Dir): string {
  const rng = seeded(dir < 0 ? 31 : 32);
  const lit = dir < 0;
  const s = (name: string): string => id(`sl${dir}-${name}`);
  const p = (pts: readonly V[]): V[] => onSide(dir, pts);
  const outer = [...p(ROBE.shoulder).slice(2), ...p(ROBE.sleeveOuter).slice(1)];
  const inner = p(ROBE.sleeveInner);
  const shape = joined(fluffy(outer, 6, dir * 1.2, rng), fluffy(inner, 6, dir * 1.2, rng), lines(p([[72, 393], [73, 369], [76, 340]])));
  const cuffShape = joined(
    fluffy(p(ROBE.cuffTop), 6, dir * 1.4, rng),
    lines(p([[160.5, 572], [162, 590]])),
    fluffy(p(ROBE.cuffBottom), 6, dir * 1.4, rng),
    lines(p([[103, 595], [105, 578]])),
  );
  const edge = sample(outer, 14);
  const body = sample(inner, 14);
  const x = (dx: number): number => CX + dir * dx;
  const folds: Fold[] = [
    { a: [x(82), 404], m: [x(103), 436], b: [x(128), 492], w: dir * 9, k: 0.75 },
    { a: [x(101), 474], m: [x(116), 486], b: [x(138), 480], w: dir * -5, k: 0.55 },
    { a: [x(104), 492], m: [x(134), 512], b: [x(139), 566], w: dir * -11, k: 0.85 },
    { a: [x(105), 498], m: [x(118), 512], b: [x(121), 548], w: dir * -6, k: 0.5 },
    { a: [x(102), 350], m: [x(114), 392], b: [x(122), 435], w: dir * 6, k: 0.5 },
  ];
  const trim = shifted(sample(p(ROBE.cuffTop), 14), dir * -6);
  return (
    outline(s('clip'), shape) +
    outline(s('cuff'), cuffShape) +
    `<defs>` +
    linear(s('cloth'), [{ o: 0, c: lit ? mix(t.base, t.lit, 0.7) : t.base }, { o: 0.5, c: t.base }, { o: 1, c: mix(t.base, t.half, lit ? 0.4 : 0.8) }], 0, 320, 0, 606, true) +
    `</defs>` +
    filled(s('clip'), url(s('cloth'))) +
    inside(
      s('clip'),
      pile(id, t, { x: lit ? 285 : 520, y: 306, w: 96, h: 306 }) +
      softLine(s('in'), lines(body), lit ? t.deep : t.shade, lit ? 16 : 12, lit ? 0.85 : 0.6, 6, 7) +
      softLine(s('out'), lines(edge), t.deep, lit ? 8 : 18, lit ? 0.35 : 0.9, 5, 7) +
      softLine(s('cap'), lines(shifted(edge, dir * (lit ? -15 : -20))), t.lit, 15, lit ? 0.95 : 0.7, 5, 6) +
      folds.map((f, i) => fold(s(`f${i}`), t, f, lit ? 0.9 : 0.7)).join('') +
      softLine(s('under'), lines(shifted(sample(p(ROBE.cuffTop), 8), dir * 1)), t.deep, 9, 0.9, 4, 6) +
      softLine(s('tuck'), lines(shifted(sample(p(ROBE.seam), 8), 0)), t.deep, 5, 0.7, 3, 7),
    ) +
    stroke(lines(sample(p(ROBE.seam), 8)), t.deep, 1.3, 0.75) +
    filled(s('cuff'), lit ? mix(t.base, t.lit, 0.5) : t.base) +
    inside(
      s('cuff'),
      pile(id, t, { x: lit ? 285 : 548, y: 560, w: 68, h: 62 }) +
      softLine(s('cuff-r'), lines(p(lit ? [[106, 568], [103, 592], [104, 615]] : [[160, 566], [163, 590], [157, 615]])), t.deep, 15, 0.85, 6, 7) +
      softLine(s('cuff-b'), lines(sample(p(ROBE.cuffBottom), 8)), t.deep, 8, 0.8, 4, 6) +
      softLine(s('cuff-l'), lines(p(lit ? [[147, 580], [146, 601]] : [[118, 582], [116, 601]])), t.lit, 12, 0.95, 5, 7) +
      piping(s('trim'), trim, ctx.robe.trim),
    )
  );
}

/** Bodice and skirt. The right half goes down first, then the left front laps over it. */
function front(ctx: ArtContext, id: Id, t: Tones, dir: Dir): string {
  const rng = seeded(dir < 0 ? 51 : 52);
  const over = dir < 0;
  const s = (name: string): string => id(`fr${dir}-${name}`);
  const p = (pts: readonly V[]): V[] => onSide(dir, pts);
  const x = (dx: number): number => CX + dir * dx;
  const flank = p(ROBE.flank);
  // How far this front reaches past her centre line, belt to hem.
  const lap: readonly V[] = over ? [[-31, BELT_Y], [-34, 640], [-40, 800], [-47, HEM_Y + 4]] : [[-20, BELT_Y], [-20, HEM_Y]];
  const hem = p(
    over
      ? [[118, HEM_Y - 5], [102, HEM_Y + 3], [84, HEM_Y - 1], [62, HEM_Y + 8], [38, HEM_Y + 9], [20, HEM_Y + 4], [-6, HEM_Y + 10], [-30, HEM_Y + 8], [-47, HEM_Y + 4]]
      : [[118, HEM_Y - 5], [104, HEM_Y + 1], [86, HEM_Y - 2], [66, HEM_Y + 5], [40, HEM_Y + 5], [-20, HEM_Y + 5]],
  );
  const shape = joined(
    lines(p([[40, 296]])),
    fluffy(p(ROBE.shoulder), 6, dir * 1.2, rng),
    lines(p([[104, 372]])),
    fluffy(flank, 6.5, dir * 1.3, rng),
    fluffy(hem, 6.5, dir * 1.3, rng),
    lines([...sample(p(lap), 20)].reverse()),
    lines(p([[-14, 400], [0, 372], [22, 350], [42, 334], [50, 316], [48, 300]])),
  );
  const lit = over;
  const folds: Fold[] = over
    ? [
        { a: [x(63), 402], m: [x(56), 456], b: [x(26), 504], w: 9, k: 0.42 },
        { a: [x(48), 526], m: [x(74), 690], b: [x(84), HEM_Y + 8], w: 46, k: 0.6, open: true },
        { a: [x(6), 534], m: [x(14), 700], b: [x(20), HEM_Y + 10], w: 40, k: 0.42, open: true },
        { a: [x(60), 552], m: [x(90), 640], b: [x(98), 760], w: 11, k: 0.6 },
        { a: [x(26), 540], m: [x(34), 610], b: [x(38), 720], w: 9, k: 0.5 },
      ]
    : [
        { a: [x(64), 402], m: [x(60), 456], b: [x(46), 504], w: -8, k: 0.55 },
        { a: [x(50), 526], m: [x(74), 690], b: [x(86), HEM_Y + 8], w: 34, k: 0.7, open: true },
        { a: [x(60), 548], m: [x(94), 640], b: [x(102), 780], w: 8, k: 0.5 },
      ];
  const band0 = over ? sample(p([[-31, BELT_Y], [-34, 640], [-40, 800], [-47, HEM_Y + 8]]), 16) : [];
  const trimLine = over ? shifted(band0, -14) : [];
  return (
    outline(s('clip'), shape) +
    `<defs>` +
    linear(s('cloth'), [{ o: 0, c: lit ? mix(t.base, t.lit, 0.6) : t.base }, { o: 0.6, c: lit ? t.base : mix(t.base, t.half, 0.6) }, { o: 1, c: mix(t.base, t.half, lit ? 0.7 : 1) }], x(60), 330, x(90), HEM_Y, true) +
    `</defs>` +
    filled(s('clip'), url(s('cloth'))) +
    inside(
      s('clip'),
      pile(id, t, { x: over ? 330 : 430, y: 300, w: over ? 170 : 140, h: 680 }) +
      softLine(s('edge'), lines(sample(flank, 16)), t.deep, lit ? 12 : 26, lit ? 0.5 : 0.9, 7, 8) +
      (lit ? softLine(s('glow'), lines(shifted(sample(flank.slice(5), 16), 22)), t.lit, 22, 0.95, 7, 7) : '') +
      folds.map((f, i) => fold(s(`f${i}`), t, f, lit ? 0.95 : 0.75)).join('') +
      // The arm's own shadow on her side.
      softLine(s('arm'), lines(p([[84, 340], [74, 400], [70, 450], [62, 500]])), t.deep, 11, 0.8, 5, 7) +
      softLine(s('drop'), lines(shifted(sample(p(over ? COLLAR.outerOver : COLLAR.outerUnder), 12), dir * (over ? 1.5 : 3))), t.deep, 9, over ? 0.85 : 1, 5, 8) +
      // Gathered under the belt.
      softLine(s('belt'), lines(p([[66, BELT_Y + 17], [30, BELT_Y + 23], [-34, BELT_Y + 23]])), t.deep, 12, 0.95, 6, 7) +
      stroke(`M${x(122)} ${HEM_Y - 15}Q${x(60)} ${HEM_Y - 5} ${x(-50)} ${HEM_Y - 5}`, t.deep, 1.5, 0.42) +
      softLine(s('hem'), lines(sample(hem, 9)), t.deep, 8, 0.7, 5, 7) +
      (over
        ? softLine(s('roll'), lines(shifted(band0, -6)), t.lit, 12, 0.95, 4, 6) +
          piping(s('trim'), trimLine, ctx.robe.trim)
        : softLine(s('lap'), lines([[CX + 38, BELT_Y], [CX + 41, 640], [CX + 47, 800], [CX + 55, HEM_Y + 6]]), mix(t.pit, t.deep, 0.55), 14, 0.72, 7, 9)),
    )
  );
}

/** One half of the shawl collar: a plump roll with mint piping. */
function collar(ctx: ArtContext, id: Id, t: Tones, dir: Dir): string {
  const rng = seeded(dir < 0 ? 61 : 62);
  const over = dir < 0;
  const s = (name: string): string => id(`co${dir}-${name}`);
  const inner = sample(onSide(dir, over ? COLLAR.innerOver : COLLAR.innerUnder), 7);
  const outer = sample(onSide(dir, over ? COLLAR.outerOver : COLLAR.outerUnder), 7);
  const shape = joined(fluffy(outer, 5.5, dir * 1.3, rng), fluffy([...inner].reverse(), 5.5, dir * 1.3, rng));
  const lit = over;
  return (
    outline(s('clip'), shape) +
    filled(s('clip'), lit ? t.base : mix(t.base, t.half, 0.5)) +
    inside(
      s('clip'),
      pile(id, t, { x: 380, y: 286, w: 140, h: 236 }) +
      softLine(s('o'), lines(outer), t.deep, lit ? 6 : 9, 0.75, 3, 6) +
      softLine(s('i'), lines(inner), t.shade, lit ? 6 : 11, lit ? 0.75 : 0.95, 3.5, 6) +
      softLine(s('l'), lines(shifted(inner, dir * 13)), t.lit, 11, lit ? 1 : 0.8, 3.5, 6) +
      // The left lapel's shadow falls on the right one.
      (over ? '' : softLine(s('lap'), lines(sample(onSide(-1, COLLAR.innerOver.slice(5)), 8)), t.deep, 13, 0.95, 6, 7)) +
      piping(s('trim'), shifted(sample(onSide(dir, over ? COLLAR.outerOver : COLLAR.outerUnder), 16), dir * -6.5), ctx.robe.trim) +
      // The roll turns away behind her neck.
      softLine(s('top'), lines(onSide(dir, [[26, 284], [48, 281], [66, 288]])), t.deep, 8, 0.6, 5, 6),
    )
  );
}

/** The inside of the collar standing behind her neck. */
function collarBack(id: Id, t: Tones): string {
  const rng = seeded(71);
  const top = fluffy([[CX - 43, 292], [CX - 26, 284.5], [CX, 282], [CX + 26, 284.5], [CX + 43, 292]], 5.5, 1.3, rng);
  // Its lower edge is the slope where her neck runs into the shoulder.
  const slope: readonly V[] = [[45, 323], [37, 318], [30, 310], [25.5, 298], [24, 290]];
  const shape = joined(top, lines(onSide(1, slope)), lines([...onSide(-1, slope)].reverse()));
  return (
    `<defs>${linear(id('back'), [{ o: 0, c: mix(t.half, t.shade, 0.4) }, { o: 0.4, c: mix(t.shade, t.deep, 0.5) }, { o: 1, c: darken(t.deep, 0.14) }], 0, 283, 0, 316, true)}</defs>` +
    `<path d="${shape}" fill="${url(id('back'))}"/>`
  );
}

/** A soft mint belt tied in a bow, its ends hanging. */
function belt(ctx: ArtContext, id: Id, t: Tones): string {
  const mint = ctx.robe.trim;
  const deep = mix(darken(mint, 0.26), ROBE_SHADE, 0.22);
  const pale = lighten(mint, 0.5);
  const y = BELT_Y;
  const bx = CX - 14;
  const strap = `M${CX - 63} ${y - 11}Q${CX} ${y + 1} ${CX + 63} ${y - 11}Q${CX + 67} ${y + 2} ${CX + 64} ${y + 13}Q${CX} ${y + 26} ${CX - 64} ${y + 13}Q${CX - 67} ${y + 2} ${CX - 63} ${y - 11}Z`;
  const q = (d: Dir) => (dx: number, dy: number): string => `${f1(bx + d * dx)} ${f1(y + 6 + dy)}`;
  const loop = (d: Dir): string => {
    const o = q(d);
    return `M${o(2, -5)}C${o(10, -20)} ${o(34, -27)} ${o(45, -16)}C${o(52, -8)} ${o(50, 9)} ${o(41, 13)}C${o(30, 17)} ${o(14, 11)} ${o(2, 6)}Z`;
  };
  // The far side of each loop, seen through the opening.
  const hollow = (d: Dir): string => {
    const o = q(d);
    return `M${o(15, -2)}C${o(24, -14)} ${o(38, -17)} ${o(43, -9)}C${o(46, -2)} ${o(42, 6)} ${o(36, 7)}C${o(28, 8)} ${o(20, 4)} ${o(15, -2)}Z`;
  };
  const tail = (d: Dir, len: number): string => {
    const o = q(d);
    return `M${o(-4, 2)}C${o(1, len * 0.3)} ${o(9, len * 0.6)} ${o(8, len)}L${o(26, len + (d < 0 ? 4 : -3))}C${o(25, len * 0.62)} ${o(19, len * 0.3)} ${o(8, 2)}Z`;
  };
  const tails: readonly [Dir, number][] = [[1, 118], [-1, 98]];
  return (
    `<defs>` +
    linear(id('strap'), [{ o: 0, c: pale }, { o: 0.4, c: mint }, { o: 1, c: deep }], 0, y - 10, 0, y + 22, true) +
    linear(id('loop'), [{ o: 0, c: lighten(mint, 0.62) }, { o: 0.5, c: lighten(mint, 0.14) }, { o: 1, c: mix(mint, deep, 0.7) }], 0.2, 0, 0.6, 1) +
    linear(id('hollow'), [{ o: 0, c: darken(mint, 0.34) }, { o: 1, c: darken(mint, 0.14) }]) +
    linear(id('tail'), [{ o: 0, c: deep }, { o: 0.25, c: mint }, { o: 1, c: lighten(mint, 0.22) }], 0, y + 10, 0, y + 120, true) +
    `</defs>` +
    `<path d="${strap}" fill="${url(id('strap'))}"/>` +
    stroke(`M${CX - 61} ${y - 6}Q${CX} ${y + 6} ${CX + 61} ${y - 6}`, lighten(mint, 0.7), 1.6, 0.8) +
    stroke(`M${CX - 61} ${y + 8}Q${CX} ${y + 20} ${CX + 61} ${y + 8}`, deep, 1.4, 0.6) +
    tails.map(([d, len]) => {
      const o = q(d);
      return (
        [4, 2.5, 1].map((k) => `<path d="${tail(d, len)}" fill="${t.pit}" fill-opacity="0.09" transform="translate(${k} ${k * 1.2})"/>`).join('') +
        `<path d="${tail(d, len)}" fill="${url(id('tail'))}"/>` +
        stroke(`M${o(2, 12)}C${o(7, len * 0.34)} ${o(14, len * 0.6)} ${o(14, len - 5)}`, lighten(mint, 0.65), 3, 0.55) +
        stroke(`M${o(9, 10)}C${o(18, len * 0.34)} ${o(23, len * 0.6)} ${o(23.5, len - 6)}`, deep, 1.6, 0.4) +
        stroke(`M${o(9.5, len - 5)}L${o(25, len + (d < 0 ? 0 : -8))}`, deep, 1.4, 0.55)
      );
    }).join('') +
    ([1, -1] as const).map((d) => {
      const o = q(d);
      return (
        [4, 2.5, 1].map((k) => `<path d="${loop(d)}" fill="${t.pit}" fill-opacity="0.09" transform="translate(${k} ${k * 1.3})"/>`).join('') +
        `<path d="${loop(d)}" fill="${url(id('loop'))}"/><path d="${hollow(d)}" fill="${url(id('hollow'))}"/>` +
        stroke(`M${o(9, -8)}C${o(18, -18)} ${o(32, -21)} ${o(41, -15)}`, '#ffffff', 2, 0.6) +
        stroke(`M${o(5, 3)}Q${o(12, 6)} ${o(20, 9)}`, deep, 1.4, 0.5)
      );
    }).join('') +
    `<rect x="${bx - 8}" y="${y - 4}" width="19" height="20" rx="8" fill="${deep}" fill-opacity="0.45"/><rect x="${bx - 9.5}" y="${y - 5}" width="19" height="20" rx="8" fill="${url(id('loop'))}"/>` +
    stroke(`M${bx - 5} ${y}V${y + 7}`, '#ffffff', 2.4, 0.65) +
    stroke(`M${bx + 3.5} ${y - 1}Q${bx + 1.5} ${y + 5} ${bx + 3.5} ${y + 11}`, deep, 1.3, 0.45)
  );
}

/** A patch pocket on her hip and the little heart on her chest. */
function details(ctx: ArtContext, id: Id, t: Tones): string {
  const { trim } = ctx.robe;
  const pocket = `M${CX - 84} 604L${CX - 42} 611L${CX - 41} 655Q${CX - 42} 664 ${CX - 51} 663L${CX - 81} 658Q${CX - 90} 656 ${CX - 89} 647Z`;
  const heart = 'M0 11C-16 1 -15 -12 -7 -12C-3 -12 -1 -9 0 -6C1 -9 3 -12 7 -12C15 -12 16 1 0 11Z';
  const thread = darken(trim, 0.05);
  return (
    `<defs>${linear(id('pocket'), [{ o: 0, c: mix(t.base, t.lit, 0.7) }, { o: 1, c: mix(t.base, t.half, 0.4) }])}${clip(id('pocket-clip'), pocket)}</defs>` +
    [3.5, 2.2, 1].map((k) => `<path d="${pocket}" fill="${t.deep}" fill-opacity="0.26" transform="translate(${k} ${k * 1.2})"/>`).join('') +
    `<path d="${pocket}" fill="${url(id('pocket'))}"/>` +
    inside(id('pocket-clip'), pile(id, t, { x: CX - 92, y: 602, w: 54, h: 64 }) + softLine(id('pocket-s'), `M${CX - 42} 606L${CX - 41} 655Q${CX - 42} 664 ${CX - 51} 663L${CX - 88} 658`, t.deep, 7, 0.75, 4, 6)) +
    stroke(`M${CX - 84} 611L${CX - 42} 618`, trim, 3.2) +
    stroke(`M${CX - 84} 610.4L${CX - 42} 617.4`, lighten(trim, 0.6), 1, 0.75) +
    `<g transform="translate(${CX + 58} 409) rotate(6) scale(0.68)"><path d="${heart}" fill="${t.deep}" fill-opacity="0.55" transform="translate(1.2 2.2)"/><path d="${heart}" fill="${thread}"/>` +
    stroke([-9, -5, -1, 3, 7].map((sx) => `M${sx} ${sx < -7 || sx > 5 ? -7 : -8}l3.4 ${sx < -7 || sx > 5 ? 6 : 11}`).join(''), lighten(trim, 0.5), 1.5, 0.7) +
    `</g>`
  );
}

function robe(ctx: ArtContext): string {
  const id: Id = (name) => sid(ctx, 'figRobe', name);
  const t = tones(ctx);
  const s = flesh(ctx);
  const skinCast = mix(s.dark, ctx.skin.deep, 0.4);
  const legs = ([-1, 1] as const).map((d) => legShape(ctx.pose, d).d);
  const wrists = ([-1, 1] as const).map((d) => spline(restingHand(d).back, true));
  return (
    `<defs><path id="${id('pile')}" d="${tufts()}"/>` +
    clip(id('on-chest'), FIGURE.torso.d) +
    clip(id('on-skin'), ...legs, ...wrists) +
    `</defs>` +
    collarBack(id, t) +
    // The robe's own shadow on her chest, wrists and shins.
    inside(id('on-chest'), ([-1, 1] as const).map((d) => softLine(id(`neck${d}`), lines(sample(onSide(d, COLLAR.innerOver.slice(1, 6)), 8)), skinCast, 8, d < 0 ? 0.7 : 0.5, 4, 7)).join('')) +
    inside(
      id('on-skin'),
      softLine(id('shins'), `M${CX - 110} ${HEM_Y + 8}Q${CX} ${HEM_Y + 14} ${CX + 110} ${HEM_Y + 8}`, skinCast, 18, 0.85, 7, 8) +
      ([-1, 1] as const).map((d) => softLine(id(`wrist${d}`), lines(onSide(d, [[103, 616], [133, 620], [161, 612]])), skinCast, 7, 0.8, 3.5, 6)).join(''),
    ) +
    front(ctx, id, t, 1) +
    collar(ctx, id, t, 1) +
    front(ctx, id, t, -1) +
    details(ctx, id, t) +
    collar(ctx, id, t, -1) +
    sleeve(ctx, id, t, 1) +
    sleeve(ctx, id, t, -1) +
    belt(ctx, id, t)
  );
}

/* Slippers ---------------------------------------------------------------------------------- */

/** Blush fluff across the instep, painted toes peeking out over a soft sole. */
function slipper(id: Id, dir: Dir): string {
  const rng = seeded(dir < 0 ? 81 : 82);
  const s = (name: string): string => id(`${name}${dir}`);
  const pink = ROOM.blush;
  const dim = mix(pink, ROOM.shadow, 0.42);
  const p = (pts: readonly V[]): V[] => onSide(dir, pts);
  const outerSole = p([[2, 1108], [3, 1128], [8, 1144], [19, 1151], [34, 1149.5], [48, 1141], [57, 1126], [59, 1108]]);
  const innerSole = p([[56, 1112], [54.5, 1119], [48, 1127], [40, 1132.5], [31, 1136], [21, 1136.8], [12, 1136.5], [7, 1130], [6, 1112]]);
  const puffy: readonly V[] = [[4, 1103], [5, 1092], [13, 1083], [26, 1079], [41, 1081], [54, 1088], [61, 1100], [57, 1110], [44, 1113], [29, 1117.5], [13, 1118], [5, 1113]];
  const outline = [...p(puffy), ...p(puffy).slice(0, 1)];
  const loops = sample(outline, 5.5);
  const [mx, my] = [CX + dir * 32, 1098];
  const fur = loops
    .map(([x, y], i) => {
      const [ux, uy] = [(x - mx) / 30, (y - my) / 24];
      const len = 4 + rng() * 4;
      const [tx, ty] = [x + ux * len, y + uy * len];
      const next = at(loops, (i + 1) % loops.length);
      return `${i === 0 ? `M${f1(x)} ${f1(y)}` : ''}Q${f1(tx)} ${f1(ty)} ${f1((x + next[0]) / 2 + ux)} ${f1((y + next[1]) / 2 + uy)}Q${f1(tx + (next[0] - x) * 0.7)} ${f1(ty + (next[1] - y) * 0.7)} ${f1(next[0])} ${f1(next[1])}`;
    })
    .join('');
  let lit = '';
  let dark = '';
  for (let i = 0; i < 54; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.95;
    const [x, y] = [mx + Math.cos(a) * r * 25, my + Math.sin(a) * r * 16];
    const hair = `M${f1(x)} ${f1(y)}q${f1(Math.cos(a) * 3 + rng() * 2 - 1)} ${f1(Math.sin(a) * 3 - 1)} ${f1(Math.cos(a) * 6 + rng() * 3 - 1.5)} ${f1(Math.sin(a) * 5 + 1.5)}`;
    if (Math.cos(a) + Math.sin(a) < 0.35) lit += hair;
    else dark += hair;
  }
  return (
    `<defs>` +
    radial(s('puff'), [{ o: 0, c: lighten(pink, 0.78) }, { o: 0.5, c: lighten(pink, 0.34) }, { o: 0.85, c: pink }, { o: 1, c: mix(pink, dim, 0.5) }], 0.36, 0.28, 0.78) +
    linear(s('sole'), [{ o: 0, c: ROOM.cream }, { o: 0.6, c: mix(ROOM.cream, pink, 0.5) }, { o: 1, c: dim }], 0, 1118, 0, 1152, true) +
    `</defs>` +
    `<path d="${spline(outerSole)}L${spline(innerSole).slice(1)}Z" fill="${url(s('sole'))}"/>` +
    stroke(spline(outerSole.slice(1, 7)), dim, 1.4, 0.5) +
    `<path d="${fur}Z" fill="${dim}" fill-opacity="0.45" transform="translate(1 4)"/>` +
    `<path d="${fur}Z" fill="${url(s('puff'))}"/>` +
    stroke(dark, dim, 1.5, 0.45) +
    stroke(lit, '#ffffff', 1.6, 0.75)
  );
}

/** Her toes on the footbed of an open shoe, from its front edge on. */
function openToes(ctx: ArtContext): string {
  if (ctx.shoes.style !== 'heels') return '';
  const [[u0, y0], [u1, y1], [u2, y2]] = OPEN_TOE;
  return ([-1, 1] as const)
    .map((d) => {
      const id = sid(ctx, 'figFront', `open${d}`);
      return onFoot(ctx.pose, d, `<defs>${clip(id, `M${CX + d * u0} ${y0}Q${CX + d * u1} ${y1} ${CX + d * u2} ${y2}L${CX + d * 68} 1150H${CX - d * 4}Z`)}</defs>${inside(id, bareFoot(ctx, 'figFront', d))}`);
    })
    .join('');
}

export const figureLayers: LayerDef[] = [
  { id: 'roomBg', z: 0, bounds: () => FULL_STAGE, build: room },
  { id: 'figBody', z: 20, bounds: () => ({ x: 288, y: 280, w: 324, h: 872 }), build: figure, uses: (c) => [c.nails.color, c.pose], detail: 1.3 },
  {
    id: 'figSlippers',
    z: 31,
    bounds: () => ({ x: 378, y: 1064, w: 160, h: 102 }),
    build: (ctx) => {
      const id: Id = (name) => sid(ctx, 'figSlippers', name);
      return onFoot(ctx.pose, -1, slipper(id, -1)) + onFoot(ctx.pose, 1, slipper(id, 1));
    },
  },
  { id: 'figRobe', z: 40, bounds: () => ({ x: 282, y: 274, w: 336, h: 728 }), build: robe, detail: 1.3 },
  // Whatever of her is in front of her clothes and her bag: her fingers, her toes in open shoes, and in the `meet` pose her arm.
  {
    id: 'figFront',
    z: 85,
    bounds: ({ pose }) => (pose === 'meet' ? { x: 300, y: 390, w: 320, h: 760 } : { x: 380, y: 612, w: 236, h: 538 }),
    build: (c) => openToes(c) + (c.pose === 'meet' ? heartArm(c) : '') + digits(c, 'figFront', 'hand', restingHand(1)),
    uses: (c) => [c.nails.color, c.shoes.style, c.pose],
    detail: 1.6,
  },
];
