/**
 * Lip liner: a neat pencil line around `geo.mouth.whole`, a shade deeper than the lipstick, feathered
 * a little way into the lips so they look lined but not filled. It sits on the bare lips and is later
 * covered by the lipstick, which shares the same outline, so it never strays past that edge.
 *
 * @author Krish Kowli
 */
import { darken, lighten, mix } from '../color';
import { padRect, polyBounds } from '../shapes';
import { linear, n, sid, url } from '../svg';
import type { ArtContext, LayerDef, Point } from '../types';
import { apart } from './eyeMakeup';
import { vivid } from './eyes';
import { ownLips } from './lips';

const pt = (p: Point): string => `${n(p.x)} ${n(p.y)}`;

/** A closed pencil stroke that follows the outline: `out` px outside it, `weight` px inside. */
function pencil(poly: readonly Point[], out: number, weight: (p: Point) => number): string {
  const pts = poly.filter((p, i) => {
    const q = poly[(i + 1) % poly.length] as Point;
    return Math.hypot(p.x - q.x, p.y - q.y) > 0.01;
  });
  const count = pts.length;
  const offset = (px: (p: Point) => number): Point[] =>
    pts.map((p, i) => {
      const a = pts[(i + count - 1) % count] as Point;
      const b = pts[(i + 1) % count] as Point;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      // The outline runs clockwise on screen, so its inward normal is on the right-hand side.
      return { x: p.x - ((b.y - a.y) / len) * px(p), y: p.y + ((b.x - a.x) / len) * px(p) };
    });
  const loop = (ring: readonly Point[]): string => `M${ring.map(pt).join('L')}Z`;
  return loop(offset(() => -out)) + loop(offset(weight).reverse());
}

/** A shade deeper than the lipstick, and deeper still while that would melt into her lips or skin. */
function lineTone({ lipLiner, skin }: ArtContext): string {
  const shades = [0.2, 0.32, 0.45, 0.55].map((k) => vivid(darken(lipLiner, k), 0.3));
  const own = ownLips(skin);
  const shows = (c: string): number => Math.min(apart(c, own), apart(c, skin.base));
  return shades.find((c) => shows(c) >= 0.32) ?? shades.reduce((a, b) => (shows(b) > shows(a) ? b : a));
}

function build(ctx: ArtContext): string {
  const { mouth } = ctx.geo;
  const id = (name: string): string => sid(ctx, 'lipsLiner', name);
  const box = polyBounds(mouth.whole.poly);
  const line = lineTone(ctx);
  const wash = mix(line, ctx.lipLiner, 0.6);
  // Heavier under the lower lip and at the bow, finer at the corners, like a real pencil.
  const weight = (p: Point): number => 1.2 + 1.7 * (1 - (Math.abs(p.x - mouth.cx) / (mouth.w / 2)) ** 3);
  const steps = 9;
  const feather = Array.from({ length: steps }, (_, i) => {
    const w = 3 + (17 * (i + 0.5)) / steps;
    return `<path d="${mouth.whole.d}" stroke-width="${n(w)}"/>`;
  }).join('');
  return (
    `<defs><clipPath id="${id('clip')}"><path d="${mouth.whole.d}"/></clipPath>` +
    linear(id('line'), [{ o: 0, c: lighten(line, 0.08) }, { o: 0.5, c: line }, { o: 1, c: darken(line, 0.1) }], 0, box.y, 0, box.y + box.h, true) +
    `</defs>` +
    `<g clip-path="${url(id('clip'))}"><g fill="none" stroke="${wash}" stroke-opacity="0.13" stroke-linejoin="round">${feather}</g></g>` +
    `<path d="${pencil(mouth.whole.poly, 1.2, weight)}" fill="${url(id('line'))}"/>`
  );
}

export const lipLinerLayers: LayerDef[] = [
  { id: 'lipsLiner', z: 71, bounds: ({ geo }) => padRect(polyBounds(geo.mouth.whole.poly), 6), build, uses: (c) => c.lipLiner, detail: 2.6 },
];
