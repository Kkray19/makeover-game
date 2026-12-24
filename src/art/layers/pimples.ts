/**
 * Pimples for the messy look. The positions come from `geo.pimples`: the pimple remover tool
 * targets exactly these circles. Two comic whoppers, a few ripe ones with a creamy head, some sore
 * red bumps and some tiny ones. Each sits on a soft swollen base in a red flush, tuned by the depth
 * of the skin tone so they read equally well on every girl.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, LayerDef, Pimple, Rect } from '../types';

/** The farthest a flush reaches, as a multiple of the target radius. */
const HALO = 2.1;

type Kind = 'whopper' | 'ripe' | 'sore' | 'tiny';

interface Spot {
  kind: Kind;
  /** Bump size as a multiple of the target radius. */
  size: number;
  /** Where the head sits, as a fraction of the bump radius. */
  head: readonly [number, number];
}

const spot = (kind: Kind, size: number, hx = 0, hy = 0): Spot => ({ kind, size, head: [hx, hy] });

/** One character per entry of `geo.pimples`, in order. */
const SPOTS: readonly Spot[] = [
  spot('ripe', 0.86, 0.1, -0.06),
  spot('whopper', 1.12, -0.08, -0.12),
  spot('tiny', 0.62),
  spot('whopper', 1.14, 0.1, -0.08),
  spot('sore', 0.92),
  spot('ripe', 0.82, -0.12, 0.04),
  spot('sore', 1),
  spot('tiny', 0.7, 0.08, -0.05),
  spot('tiny', 0.6),
  spot('ripe', 0.98, 0.06, 0.02),
  spot('ripe', 0.72, 0.1, 0.08),
  spot('sore', 0.76),
];

/** A lumpy, not-quite-round outline of radius `r`. */
function lump(x: number, y: number, r: number, i: number, rough: number): string {
  const pts = Array.from({ length: 10 }, (_, k) => {
    const a = (k / 10) * Math.PI * 2;
    const rr = r * (1.06 + rough * (0.07 * Math.sin(2 * a + i * 1.7) + 0.045 * Math.sin(3 * a + i * 2.9)));
    return { x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr };
  });
  const at = (k: number): { x: number; y: number } => pts[k % pts.length] ?? { x, y };
  const half = (k: number): string => `${n((at(k).x + at(k + 1).x) / 2)} ${n((at(k).y + at(k + 1).y) / 2)}`;
  return `M${half(0)}${pts.map((_, k) => `Q${n(at(k + 1).x)} ${n(at(k + 1).y)} ${half(k + 1)}`).join('')}Z`;
}

function buildPimples(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const id = (name: string): string => sid(ctx, 'pimples', name);
  // 0 on light skin, 1 on the deepest: slides the flush darker and warmer and the head lighter.
  const depth = Math.max(0, Math.min(1, (0.6 - luminance(skin.base)) / 0.48));

  // On deep skin a true-to-tone bump is brown on brown, so the flush is pushed brighter and more
  // saturated (berry, with a coral twin) and the halo flushes red around it.
  const berry = lighten(darken(mix(skin.pimple, skin.lip, 0.55), -0.62), -0.12);
  const coral = mix(lighten(darken(skin.blush, -0.24), -0.1), berry, 0.42);
  const angry = mix(lighten(skin.pimple, -0.1), coral, 0.95 * depth);
  const sore = mix(mix(skin.pimple, skin.blush, 0.4), berry, depth);
  const flush = mix(lighten(skin.pimple, -0.12), mix(berry, skin.pimple, 0.35), depth);
  const under = mix(darken(skin.pimple, 0.2), skin.deep, 0.2 + 0.45 * depth);
  const lit = mix(skin.highlight, angry, 0.18);
  const cream = lighten(skin.pimpleHead, 0.35 * depth);
  const WHITE = '#FFFFFF';

  // Reddest in the middle, then melting through pink into the swollen skin around it: no hard edge,
  // so it never reads as a bead.
  const skirt = mix(skin.base, flush, 0.62);
  const dome = (name: string, body: string, core: number): string =>
    radial(id(name), [
      { o: 0, c: body },
      { o: core, c: body },
      { o: core + 0.2, c: mix(body, skirt, 0.5), a: 0.92 },
      { o: 0.84, c: skirt, a: 0.5 },
      { o: 0.94, c: skirt, a: 0.14 },
      { o: 1, c: skirt, a: 0 },
    ]);
  const defs =
    // On a short chin the flush would spill onto her neck, so everything stays inside the face.
    `<clipPath id="${id('face')}"><path d="${geo.face.d}"/></clipPath>` +
    radial(id('flush'), [{ o: 0, c: flush, a: 0.85 }, { o: 0.42, c: flush, a: 0.62 }, { o: 0.7, c: flush, a: 0.24 + 0.1 * depth }, { o: 1, c: flush, a: 0 }]) +
    radial(id('base'), [{ o: 0, c: mix(skin.base, flush, 0.6) }, { o: 0.6, c: mix(skin.base, flush, 0.45), a: 0.85 }, { o: 1, c: mix(skin.base, flush, 0.3), a: 0 }]) +
    radial(id('swell'), [{ o: 0, c: lit, a: 0.9 }, { o: 0.5, c: lit, a: 0.42 }, { o: 1, c: lit, a: 0 }]) +
    radial(id('cast'), [{ o: 0, c: under, a: 0.85 }, { o: 0.6, c: under, a: 0.5 }, { o: 1, c: under, a: 0 }]) +
    dome('angry', angry, 0.52) +
    dome('sore', sore, 0.34) +
    radial(id('cream'), [{ o: 0, c: lighten(cream, 0.55) }, { o: 0.5, c: cream }, { o: 0.78, c: mix(cream, angry, 0.24) }, { o: 1, c: mix(cream, under, 0.5) }], 0.5, 0.5, 0.52, 0.38, 0.34) +
    linear(id('spec'), [{ o: 0, c: WHITE, a: 0.9 }, { o: 1, c: WHITE, a: 0.3 }]);

  const oval = (x: number, y: number, rx: number, ry: number, turn: number, fill: string, o = 1): string =>
    `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" transform="rotate(${n(turn)} ${n(x)} ${n(y)})" fill="${fill}"${o < 1 ? ` fill-opacity="${n(o)}"` : ''}/>`;

  /** A creamy head: a ring of sore skin, the dome, a glint. */
  const headOf = (x: number, y: number, r: number, turn: number, i: number): string =>
    oval(x, y + r * 0.12, r * 1.3, r * 1.22, turn, url(id('cast')), 0.75) +
    `<path d="${lump(x, y, r * 0.96, i + 3, 0.7)}" fill="${url(id('cream'))}"/>` +
    oval(x - r * 0.34, y - r * 0.4, r * 0.26, r * 0.15, -38, WHITE, 0.95);

  const draw = (p: Pimple, i: number): string => {
    const { kind, size, head } = SPOTS[i % SPOTS.length] ?? spot('sore', 1);
    const { x, y } = p;
    const r = p.r * size;
    const turn = ((i * 53) % 50) - 25;
    const big = kind === 'whopper';
    const reach = Math.min(p.r * HALO, r * (big ? 1.85 : 2.05));
    const parts = [
      // Flush, swollen base, light on its upper-left slope, shade under the lower right.
      oval(x, y, reach, reach * 0.93, turn, url(id('flush')), kind === 'tiny' ? 0.8 : 1),
      oval(x, y + r * 0.05, r * 1.42, r * 1.34, turn, url(id('base'))),
      oval(x - r * 0.52, y - r * 0.58, r * 0.92, r * 0.72, -45, url(id('swell')), 0.85 - 0.35 * depth),
      oval(x + r * 0.2, y + r * 0.3, r * 1.16, r * 1.06, turn, url(id('cast')), 0.62 + 0.2 * depth),
      `<path d="${lump(x, y, r * 1.1, i, kind === 'sore' ? 1.5 : 1.1)}" fill="${url(id(kind === 'sore' ? 'sore' : 'angry'))}"/>`,
    ];
    const hx = x + head[0] * r;
    const hy = y + head[1] * r;
    if (big) {
      // A volcano: a second swollen ring, a big ripe head and a little buddy on its shoulder.
      const bx = x + r * (head[0] > 0 ? -0.72 : 0.74);
      const by = y + r * 0.62;
      parts.push(
        oval(x - r * 0.3, y - r * 0.42, r * 0.6, r * 0.42, -40, url(id('swell')), 0.8),
        headOf(hx, hy, r * 0.52, turn, i),
        `<path d="${lump(bx, by, r * 0.34, i + 5, 1)}" fill="${url(id('angry'))}"/>`,
        oval(bx - r * 0.06, by - r * 0.08, r * 0.1, r * 0.07, -38, WHITE, 0.7),
        oval(x - r * 0.62, y - r * 0.56, r * 0.2, r * 0.09, -46, url(id('spec'))),
      );
    } else if (kind === 'ripe') {
      parts.push(
        oval(x - r * 0.32, y - r * 0.4, r * 0.5, r * 0.36, -40, url(id('swell')), 0.75),
        headOf(hx, hy, r * 0.44, turn, i),
      );
    } else if (kind === 'sore') {
      // No head yet: just a tender, satin bump.
      parts.push(oval(x - r * 0.26, y - r * 0.32, r * 0.5, r * 0.34, -40, url(id('swell')), 0.95), oval(x - r * 0.34, y - r * 0.42, r * 0.17, r * 0.08, -40, WHITE, 0.55));
    } else {
      parts.push(oval(x - r * 0.3, y - r * 0.36, r * 0.34, r * 0.22, -40, url(id('spec')), 0.8));
    }
    return parts.join('');
  };
  return `<defs>${defs}</defs><g clip-path="${url(id('face'))}">${geo.pimples.map(draw).join('')}</g>`;
}

/** Union of every flush, with a little padding. */
function pimpleBounds({ geo }: ArtContext): Rect {
  const pad = 4;
  const x0 = Math.min(...geo.pimples.map((p) => p.x - p.r * HALO)) - pad;
  const y0 = Math.min(...geo.pimples.map((p) => p.y - p.r * HALO)) - pad;
  const x1 = Math.max(...geo.pimples.map((p) => p.x + p.r * HALO)) + pad;
  const y1 = Math.max(...geo.pimples.map((p) => p.y + p.r * HALO)) + pad;
  return { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1) - Math.floor(x0), h: Math.ceil(y1) - Math.floor(y0) };
}

export const pimpleLayers: LayerDef[] = [{ id: 'pimples', z: 45, bounds: pimpleBounds, build: buildPimples }];
