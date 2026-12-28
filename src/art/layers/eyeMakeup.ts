/**
 * Eye makeup, one layer per step, so a look builds up under the finger: a matte primer, a soft wash,
 * a smoky crease, a satin lid, a shimmer, then liner and three sets of lashes (curled, mascara,
 * false). Everything is drawn from the smiling lids (`lidsOf(eye, 'happy')`), so it fits every eye.
 *
 * @author Krish Kowli
 */
import { darken, hexToRgb, lighten, luminance, mix, rgbToHex } from '../color';
import { linear, n, radial, sid, url, type Stop } from '../svg';
import type { ArtContext, Eye, LayerDef, LayerId, Point, Rect } from '../types';
import {
  clamp01,
  curveThrough,
  eyeFrame,
  hairPath,
  joyOf,
  lashCurl,
  lashLean,
  lidLine,
  lidsOf,
  lowerLid,
  outward,
  r1,
  ribbon,
  sampleLine,
  seeded,
  shift,
  smoothstep,
  softRibbon,
  vivid,
  type Lids,
  type Sample,
} from './eyes';

/** Tight round the ink on every face, and even around the middle: each half of `lashes` is dragged on its own. */
const SHADOW_AREA: Rect = { x: 226, y: 420, w: 448, h: 134 };
const INK_AREA: Rect = { x: 246, y: 432, w: 408, h: 108 };

const bell = (t: number, power = 0.7): number => Math.sin(Math.PI * clamp01(t)) ** power;
/** Rises from the inner corner and stays up over the outer half, where the wing takes over. */
const rise = (t: number): number => Math.sin((Math.PI / 2) * clamp01(t / 0.42)) ** 0.8;
/** Where along the lid a patch leaves the eye and heads straight for the tip of its wing. */
const LEAVE = 0.8;
const lerp = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

const bothEyes = (ctx: ArtContext, draw: (ctx: ArtContext, e: Eye) => string): string =>
  draw(ctx, ctx.geo.eyes.left) + draw(ctx, ctx.geo.eyes.right);

// ---------------------------------------------------------------------------------------------
// The lid as a canvas
// ---------------------------------------------------------------------------------------------

/** Her lid from the lashes up, plus the space beyond the outer corner where shadow wings out. */
interface Canvas {
  e: Eye;
  lids: Lids;
  at: (x: number, y: number) => Point;
  lash: Sample[];
  fold: Sample[];
}

function canvasOf(ctx: ArtContext, e: Eye): Canvas {
  const lids = lidsOf(e, 'happy', ctx);
  return { e, lids, at: eyeFrame(e), lash: sampleLine(lids.upper, 10, e.side), fold: sampleLine(lids.fold, 10, e.side) };
}

/** How far a patch of shadow reaches, as profiles along the lid (0 = inner corner, 1 = outer). */
interface Reach {
  /** Height as a share of the way from the lashes to the fold. */
  lid: (t: number) => number;
  /** Extra px above that. */
  above: (t: number) => number;
  /** Px past the inner and the outer corner, and how many degrees the outer point lifts. */
  inner: number;
  wing: number;
  lift: number;
  /** Px the paint hangs below the outer corner. */
  drop: number;
}

/** Outline of a patch `k` of the way from its solid core (0) to where it has faded out (1). */
function patch(c: Canvas, core: Reach, edge: Reach, k: number): string {
  const { lids, at, lash, fold } = c;
  const top = (r: Reach): Point[] =>
    lash.filter((s) => s.t <= LEAVE).map((s, i) => {
      const f = fold[i] as Sample;
      const p = lerp(s.p, f.p, r.lid(s.t));
      return { x: p.x + f.up.x * r.above(s.t), y: p.y + f.up.y * r.above(s.t) };
    });
  const tips = (r: Reach): { nose: Point; wing: Point; under: Point; heel: Point } => {
    const a = (r.lift * Math.PI) / 180;
    const o = lids.corner;
    return {
      nose: at(lids.inner.x - r.inner, lids.inner.y - r.inner * 0.2),
      wing: at(o.x + Math.cos(a) * r.wing, o.y - Math.sin(a) * r.wing),
      under: at(o.x + r.wing * 0.3, o.y + r.drop),
      heel: at(o.x - 24, o.y + r.drop * 0.3 - 1),
    };
  };
  const a = tips(core);
  const b = tips(edge);
  const upper = top(edge);
  const crown = top(core).map((p, i) => lerp(p, upper[i] as Point, k)).slice(1);
  const start = lerp(a.nose, b.nose, k);
  const pts = [start, ...crown, lerp(a.wing, b.wing, k), lerp(a.under, b.under, k), lerp(a.heel, b.heel, k)];
  // Back along the lashes, tucked under the eyeball, which is painted on top.
  const back = [...lash].reverse().slice(1).map((s) => shift(s, -6 * bell(s.t, 0.5)));
  return `M${r1(start.x)} ${r1(start.y)}${curveThrough(pts)}L${back.map((p) => `${r1(p.x)} ${r1(p.y)}`).join('L')}Z`;
}

/** Airbrushed paint: nested translucent patches from core to edge, close enough to melt together. */
function airbrush(c: Canvas, core: Reach, edge: Reach, fill: string, alpha: number, steps = 14): string {
  const a = 1 - (1 - alpha) ** (1 / steps);
  const paths = Array.from({ length: steps }, (_, i) => {
    const k = 0.5 - Math.sin(Math.asin(1 - (2 * i + 1) / steps) / 3);
    return `<path d="${patch(c, core, edge, k)}"/>`;
  });
  return `<g fill="${fill}" fill-opacity="${a.toFixed(4)}">${paths.join('')}</g>`;
}

/** A gradient that runs along the eye, from just inside the inner corner to the tip of the wing. */
function along(c: Canvas, id: string, stops: readonly Stop[]): string {
  const { e, at } = c;
  const a = at(-0.62 * e.w, 0);
  const b = at(0.8 * e.w, -0.3 * e.h);
  return linear(id, stops, a.x, a.y, b.x, b.y, true);
}

// ---------------------------------------------------------------------------------------------
// Colours that show on every skin
// ---------------------------------------------------------------------------------------------

/** The skin the makeup sits on. */
const ground = (ctx: ArtContext): string => mix(ctx.skin.base, ctx.skin.light, 0.35);

/** How different two colours look, 0 (same) to about 3 (black and white). */
export function apart(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return Math.sqrt(2 * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + 3 * (b1 - b2) ** 2) / 255;
}

/** Pushes a shade away from her skin tone, keeping its character, until it clearly stands out. */
function pops(shade: string, skin: string, gap: number): string {
  const s = hexToRgb(shade);
  const g = hexToRgb(skin);
  let out = shade;
  for (let k = 1; k < 9 && apart(out, skin) < gap; k += 0.25) {
    out = rgbToHex([g[0] + (s[0] - g[0]) * k, g[1] + (s[1] - g[1]) * k, g[2] + (s[2] - g[2]) * k]);
  }
  return out;
}

/** Lifts a greyish shade towards a clean one, so a contour looks smoky and never bruised. */
function clean(shade: string): string {
  const rgb = hexToRgb(shade);
  const top = Math.max(...rgb, 1);
  return vivid(shade, Math.max(0.25, 1.15 - (1.6 * (top - Math.min(...rgb))) / top));
}

// ---------------------------------------------------------------------------------------------
// Eyeshadow, step by step
// ---------------------------------------------------------------------------------------------

/** A smooth matte veil from the lashes to the brow bone, a shade brighter than her skin. */
function primer(ctx: ArtContext, e: Eye): string {
  const c = canvasOf(ctx, e);
  const tone = mix(ctx.skin.light, ctx.skin.highlight, 0.95 - 0.72 * luminance(ctx.skin.base));
  const core: Reach = { lid: () => 1, above: (t) => (1 + 5 * t) * rise(t), inner: 0, wing: 6, lift: 34, drop: -1 };
  const edge: Reach = { lid: () => 1, above: (t) => (18 + 13 * t) * rise(t), inner: 10, wing: 36, lift: 32, drop: 6 };
  return airbrush(c, core, edge, tone, 0.92);
}

/** One soft wash over the whole lid, past the crease and winging out. */
function base(ctx: ArtContext, e: Eye): string {
  const c = canvasOf(ctx, e);
  const { smooth } = c.lids;
  const id = sid(ctx, 'shadowBase', `wash-${e.side}`);
  const tone = pops(vivid(ctx.makeup.shadow, 0.2), ground(ctx), 0.46);
  const core: Reach = { lid: () => 1, above: (t) => (1 + 5 * t + 4 * smooth) * rise(t), inner: 0, wing: 9, lift: 34, drop: -2 };
  const edge: Reach = { lid: () => 1, above: (t) => (15 + 13 * t + 2 * smooth) * rise(t), inner: 9, wing: 35, lift: 35, drop: 2 };
  const fade = along(c, id, [{ o: 0, c: lighten(tone, 0.12), a: 0.75 }, { o: 0.3, c: tone }, { o: 0.8, c: darken(tone, 0.05) }, { o: 1, c: darken(tone, 0.06), a: 0.7 }]);
  return `<defs>${fade}</defs>${airbrush(c, core, edge, url(id), 0.86)}`;
}

/** Depth: the fold, a smoky outer corner, and a little of the same under the outer lower lashes. */
function crease(ctx: ArtContext, e: Eye): string {
  const c = canvasOf(ctx, e);
  const { smooth } = c.lids;
  const id = (name: string): string => sid(ctx, 'shadowCrease', `${name}-${e.side}`);
  const tone = pops(clean(ctx.makeup.shadowCrease), ground(ctx), 0.55 + 1.5 * Math.min(0.33, luminance(ctx.skin.base)));
  const line = c.fold.map((s): Sample => ({ ...s, p: shift(s, 2 + 4 * smooth + 2 * s.t) }));
  const reach = (t: number): number => (5 + 8 * smoothstep(0.2, 0.85, t)) * bell(t, 0.5);
  const core: Reach = { lid: (t) => smoothstep(0.66, 0.97, t), above: (t) => 3 * smoothstep(0.6, 0.9, t), inner: 0, wing: 10, lift: 33, drop: 0 };
  const edge: Reach = { lid: (t) => 1.05 * smoothstep(0.48, 0.82, t), above: (t) => 15 * smoothstep(0.4, 0.8, t), inner: 0, wing: 32, lift: 34, drop: 1 };
  const arc = along(c, id('arc'), [{ o: 0.12, c: tone, a: 0 }, { o: 0.32, c: tone, a: 0.75 }, { o: 0.5, c: tone }]);
  const outer = along(c, id('v'), [{ o: 0.5, c: tone, a: 0 }, { o: 0.7, c: tone, a: 0.9 }, { o: 0.88, c: tone }, { o: 1, c: tone, a: 0.7 }]);
  const lower = sampleLine(c.lids.lower, 12, e.side);
  return (
    `<defs>${arc}${outer}</defs>` +
    softRibbon(line, reach, (t) => reach(t) * 0.8, url(id('arc')), 0.88, 12) +
    airbrush(c, core, edge, url(id('v')), 0.86) +
    softRibbon(lower, () => 2, (t) => 9 * smoothstep(0.3, 0.8, t) * (1 - 0.85 * smoothstep(0.84, 1, t)), tone, 0.72, 9)
  );
}

/** Colour pressed on the lid itself, exactly as the button shows it: satin, lit in the middle, crisp along the fold. */
function lid(ctx: ArtContext, e: Eye): string {
  const c = canvasOf(ctx, e);
  const { smooth } = c.lids;
  const id = (name: string): string => sid(ctx, 'shadowLid', `${name}-${e.side}`);
  const tone = ctx.makeup.shadowLid;
  const core: Reach = { lid: () => 1, above: (t) => (-1.5 + 7 * smooth) * bell(t, 0.5), inner: 0, wing: 0, lift: 0, drop: -2 };
  const edge: Reach = { lid: () => 1, above: (t) => (2.5 + 8 * smooth) * bell(t, 0.5), inner: 4, wing: 3, lift: 20, drop: 0 };
  const satin = along(c, id('satin'), [
    { o: 0, c: lighten(tone, 0.25), a: 0.92 },
    { o: 0.2, c: tone },
    { o: 0.42, c: lighten(tone, 0.3) },
    { o: 0.6, c: tone },
    { o: 0.74, c: darken(tone, 0.08), a: 0.75 },
    { o: 0.84, c: darken(tone, 0.12), a: 0 },
  ]);
  return `<defs>${satin}</defs>${airbrush(c, core, edge, url(id('satin')), 0.96, 6)}`;
}

/** A four-point glint. */
const glint = (p: Point, r: number, turn = 0): string => {
  const at = (deg: number, k: number): string => {
    const a = ((deg + turn) * Math.PI) / 180;
    return `${n(p.x + Math.cos(a) * r * k)} ${n(p.y + Math.sin(a) * r * k)}`;
  };
  return `M${at(-90, 1)}Q${at(-45, 0.14)} ${at(0, 0.72)}Q${at(45, 0.14)} ${at(90, 1)}Q${at(135, 0.14)} ${at(180, 0.72)}Q${at(225, 0.14)} ${at(-90, 1)}Z`;
};

/** Sparkle on the middle of the lid and the inner corner, with a dusting of glitter. */
function shimmer(ctx: ArtContext, e: Eye): string {
  const c = canvasOf(ctx, e);
  const { at, lids, lash, fold } = c;
  const { smooth } = lids;
  const id = (name: string): string => sid(ctx, 'shadowShimmer', `${name}-${e.side}`);
  const tone = ctx.makeup.shimmer;
  // The glow is the lid shade turned to foil, so the colour she just pressed on still shows.
  const foil = mix(tone, ctx.makeup.shadowLid, 0.3);
  const spot = (t: number, up: number): Point => {
    const i = Math.min(9, Math.floor(t * 10));
    const on = (line: readonly Sample[]): Point => lerp((line[i] as Sample).p, (line[i + 1] as Sample).p, t * 10 - i);
    const p = lerp(on(lash), on(fold), up);
    return { x: p.x, y: p.y - 3 * smooth };
  };
  const mid = spot(0.5, 0.55);
  const nose = at(lids.inner.x + e.w * 0.02, lids.inner.y - e.h * 0.08);
  const rnd = seeded(e.side === 'left' ? 5 : 9);
  // Glitter: dense over the pupil, thinning out to both sides and up past the fold.
  const dust = Array.from({ length: 46 }, () => {
    const p = spot(0.5 + (rnd() + rnd() - 1) * 0.36, 0.12 + 1.35 * rnd());
    return `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(rnd(0.55, 1.35))}"/>`;
  }).join('');
  const stars = (k: number): string => glint(spot(0.37, 0.58), 9 * k) + glint(spot(0.63, 0.5), 6.5 * k, 10) + glint(nose, 6.5 * k, -8);
  const glow = (name: string, a: number): string =>
    radial(id(name), [{ o: 0, c: lighten(foil, 0.45), a }, { o: 0.5, c: foil, a: a * 0.8 }, { o: 1, c: foil, a: 0 }]);
  const tilt = (Math.atan2((lash[6] as Sample).p.y - (lash[4] as Sample).p.y, (lash[6] as Sample).p.x - (lash[4] as Sample).p.x) * 180) / Math.PI;
  return (
    `<defs>${glow('lid', 0.86)}${glow('nose', 0.8)}</defs>` +
    `<ellipse cx="${n(mid.x)}" cy="${n(mid.y)}" rx="${n(e.w * 0.23)}" ry="${n(11 + smooth)}" transform="rotate(${n(tilt)} ${n(mid.x)} ${n(mid.y)})" fill="${url(id('lid'))}"/>` +
    `<circle cx="${n(nose.x)}" cy="${n(nose.y)}" r="${n(e.w * 0.08)}" fill="${url(id('nose'))}"/>` +
    `<g fill="${lighten(tone, 0.75)}" fill-opacity="0.95">${dust}</g>` +
    `<path d="${stars(1.3)}" fill="${vivid(darken(tone, 0.08), 0.9)}" fill-opacity="0.75"/><path d="${stars(1)}" fill="#FFFFFF"/>`
  );
}

// ---------------------------------------------------------------------------------------------
// Liner
// ---------------------------------------------------------------------------------------------

const inkTone = (ctx: ArtContext): string => darken(ctx.makeup.liner, 0.34);

function liner(ctx: ArtContext, e: Eye): string {
  const ink = inkTone(ctx);
  const wing = lidLine(e, { inner: 0.8, outer: 3.8, wing: 23 + e.tilt, lift: 37 - 8 * lidsOf(e, 'happy').smooth, join: 0.8, dip: 2.7 }, 'happy');
  const lower = sampleLine(lowerLid(e, 'happy', ctx), 18, e.side);
  const smudge = ribbon(lower, () => 0.4, (t) => 0.1 + 1.4 * smoothstep(0.55, 0.9, t) * (1 - 0.7 * smoothstep(0.92, 1, t)));
  return `<path d="${smudge}" fill="${ink}" fill-opacity="0.7"/><path d="${wing}" fill="${ink}"/>`;
}

// ---------------------------------------------------------------------------------------------
// Lashes
// ---------------------------------------------------------------------------------------------

/** Where her own lashes grow. Curled and mascara share these, so nothing jumps when one becomes the other. */
const ROOTS = [0.11, 0.2, 0.29, 0.37, 0.46, 0.55, 0.64, 0.73, 0.81, 0.9];

interface LashStyle {
  /** Length at the inner corner and at the longest point. */
  from: number;
  to: number;
  width: number;
  /** Curl, as a multiple of her natural one. */
  curl: number;
  /** Extra degrees upright. */
  stand: number;
}

/** One lash at `t` along the lid, `size` and `lean` to vary it. */
function lashAt(e: Eye, lids: Lids, line: readonly Sample[], t: number, st: LashStyle, size = 1, lean = 0): string {
  const root = shift(line[Math.round(t * 100)] as Sample, 0.6 + 1.4 * t);
  const len = (st.from + (st.to - st.from) * smoothstep(0.08, 0.88, t)) * size;
  const deg = lashLean(t, lids.smooth) + st.stand * smoothstep(0.35, 0.9, t) + lean;
  return hairPath(root, outward(e, deg), len, st.width * (0.62 + 0.5 * t) * (0.6 + 0.4 * size), lashCurl(e, lids.smooth) * st.curl);
}

/** Her own lashes, swept up by the curler. */
function curled(ctx: ArtContext, e: Eye): string {
  const lids = lidsOf(e, 'happy');
  const line = sampleLine(lids.upper, 100, e.side);
  const st: LashStyle = { from: 11, to: 19, width: 3.3, curl: 2.1, stand: 6 };
  return `<path d="${ROOTS.map((t) => lashAt(e, lids, line, t, st)).join('')}" fill="${inkTone(ctx)}"/>`;
}

/** The same lashes coated: longer, thicker, blacker. */
function coated(ctx: ArtContext, e: Eye): string {
  const lids = lidsOf(e, 'happy');
  const line = sampleLine(lids.upper, 100, e.side);
  const st: LashStyle = { from: 14, to: 27, width: 3.5, curl: 1.9, stand: 6 };
  const main = ROOTS.map((t) => lashAt(e, lids, line, t, st)).join('');
  const fill = ROOTS.slice(0, -1).map((t) => lashAt(e, lids, line, t + 0.045, st, 0.64)).join('');
  return `<path d="${main}${fill}" fill="${inkTone(ctx)}"/>`;
}

/** A strip of false lashes: a fine band, then a dense, even fan that sweeps out. */
function falsies(ctx: ArtContext, e: Eye): string {
  const lids = lidsOf(e, 'happy');
  const line = sampleLine(lids.upper, 100, e.side);
  const ink = inkTone(ctx);
  const st: LashStyle = { from: 15, to: 38, width: 3.3, curl: 1.8, stand: 7 };
  const count = 17;
  let fan = '';
  for (let i = 0; i < count; i++) {
    const t = 0.1 + (0.87 * i) / (count - 1);
    fan += lashAt(e, lids, line, t, st, i % 2 ? 1 : 0.86);
    if (i < count - 1) fan += lashAt(e, lids, line, t + 0.027, st, 0.66);
  }
  const strip = line.filter((_, i) => i % 8 === 4);
  const ends = (t: number): number => smoothstep(0.03, 0.12, t) * (1 - smoothstep(0.9, 0.97, t));
  const band = ribbon(strip, (t) => 0.5 + (0.9 + 1.7 * t) * ends(t), (t) => 0.5 + 0.8 * ends(t));
  const root = softRibbon(strip, (t) => (3 + 7 * t) * ends(t), () => 0, ink, 0.5, 5);
  return `${root}<g fill="${ink}"><path d="${band}"/><path d="${fan}"/></g>`;
}

// ---------------------------------------------------------------------------------------------
// Layers
// ---------------------------------------------------------------------------------------------

type Draw = (ctx: ArtContext, e: Eye) => string;

const shadow = (id: LayerId, z: number, draw: Draw, uses?: LayerDef['uses']): LayerDef => ({
  id,
  z,
  detail: 2,
  bounds: () => SHADOW_AREA,
  build: (ctx) => bothEyes(ctx, draw),
  ...(uses ? { uses } : {}),
});
const inked = (id: LayerId, z: number, draw: Draw, uses?: LayerDef['uses']): LayerDef => ({ id, z, detail: 2, bounds: () => INK_AREA, build: (ctx) => bothEyes(ctx, draw), ...(uses ? { uses } : {}) });

export const eyeMakeupLayers: LayerDef[] = [
  shadow('shadowPrimer', 49, primer),
  shadow('shadowBase', 50, base, (c) => c.makeup.shadow),
  shadow('shadowCrease', 51, crease, (c) => [c.makeup.shadowCrease, joyOf(c)]),
  shadow('shadowLid', 52, lid, (c) => c.makeup.shadowLid),
  shadow('shadowShimmer', 53, shimmer, (c) => [c.makeup.shimmer, c.makeup.shadowLid]),
  inked('eyeliner', 58, liner, joyOf),
  inked('lashesCurled', 59, curled),
  inked('lashesMascara', 60, coated),
  inked('lashes', 61, falsies),
];
