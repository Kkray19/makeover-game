/**
 * Pimples for the messy look. The positions come from `geo.pimples`: the pimple remover tool
 * targets exactly these circles. Shiny little bumps, half of them with a creamy head, tuned by the
 * depth of the skin tone so they read equally well on every girl.
 *
 * @author Krish Kowli
 */
import { darken, lighten, luminance, mix } from '../color';
import { linear, n, radial, sid, url } from '../svg';
import type { ArtContext, LayerDef, Pimple, Rect } from '../types';

const HALO = 1.8;

/** Which spots carry a creamy head, and how the light sits on each bump. */
const HAS_HEAD = [true, false, true, true, false, true, false, false, true, true, false, true];

/** A not-quite-round bump outline. */
function bumpPath(p: Pimple, i: number): string {
  const pts = Array.from({ length: 10 }, (_, k) => {
    const a = (k / 10) * Math.PI * 2;
    const r = p.r * (1.09 + 0.045 * Math.sin(2 * a + i * 1.7) + 0.025 * Math.sin(3 * a + i * 2.9));
    return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
  });
  const at = (k: number): { x: number; y: number } => pts[k % pts.length] ?? p;
  const half = (k: number): string => `${n((at(k).x + at(k + 1).x) / 2)} ${n((at(k).y + at(k + 1).y) / 2)}`;
  return `M${half(0)}${pts.map((_, k) => `Q${n(at(k + 1).x)} ${n(at(k + 1).y)} ${half(k + 1)}`).join('')}Z`;
}

function buildPimples(ctx: ArtContext): string {
  const { geo, skin } = ctx;
  const id = (name: string): string => sid(ctx, 'pimples', name);
  // 0 on light skin, 1 on the deepest: slides the halo darker and warmer and the head lighter.
  const depth = Math.max(0, Math.min(1, (0.6 - luminance(skin.base)) / 0.48));

  // On deep skin a true-to-tone bump is brown on brown, so the flush is pushed brighter and more
  // saturated (berry, with a coral twin) and the halo flushes red around it.
  const berry = lighten(darken(mix(skin.pimple, skin.lip, 0.55), -0.62), -0.12);
  const coral = mix(lighten(darken(skin.blush, -0.24), -0.1), berry, 0.42);
  const angry = mix(skin.pimple, coral, 0.95 * depth);
  const pink = mix(mix(mix(skin.pimple, skin.blush, 0.45), skin.light, 0.08), berry, depth);
  const halo = mix(skin.pimple, mix(berry, skin.pimple, 0.45), depth);
  const under = mix(darken(skin.pimple, 0.14), skin.deep, 0.25 + 0.4 * depth);
  const head = lighten(skin.pimpleHead, 0.35 * depth);
  const rim = lighten(mix(skin.highlight, coral, 0.2), 0.22);
  const white = '#FFFFFF';
  const glint = 1 + 0.4 * depth;

  // Two bump tones, so the crop does not look stamped: one angry, one a little pinker. The body
  // melts into the skin all round; a separate offset light gives it the dome.
  const bump = (name: string, body: string): string =>
    radial(id(name), [
      { o: 0, c: body },
      { o: 0.58, c: body },
      { o: 0.78, c: mix(body, under, 0.25), a: 0.94 },
      { o: 0.91, c: mix(body, under, 0.45), a: 0.5 },
      { o: 1, c: under, a: 0 },
    ]) +
    radial(id(`${name}Lit`), [
      { o: 0, c: mix(body, skin.highlight, 0.58 + 0.1 * depth), a: 0.95 },
      { o: 0.4, c: mix(body, skin.highlight, 0.42 + 0.1 * depth), a: 0.62 },
      { o: 1, c: mix(body, skin.highlight, 0.3), a: 0 },
    ]);
  const defs =
    radial(id('halo'), [{ o: 0, c: halo, a: 0.66 }, { o: 0.45, c: halo, a: 0.56 + 0.12 * depth }, { o: 0.72, c: halo, a: 0.22 + 0.15 * depth }, { o: 1, c: halo, a: 0 }]) +
    radial(id('swell'), [{ o: 0, c: skin.highlight, a: 0.85 }, { o: 0.55, c: skin.highlight, a: 0.4 }, { o: 1, c: skin.highlight, a: 0 }]) +
    radial(id('cast'), [{ o: 0, c: under, a: 0.95 }, { o: 0.62, c: under, a: 0.62 }, { o: 1, c: under, a: 0 }]) +
    bump('bumpA', angry) +
    bump('bumpB', pink) +
    radial(id('head'), [{ o: 0, c: lighten(head, 0.6) }, { o: 0.42, c: head }, { o: 0.68, c: mix(head, angry, 0.22) }, { o: 1, c: mix(head, angry, 0.7), a: 0 }], 0.5, 0.5, 0.5, 0.42, 0.36) +
    linear(id('spec'), [{ o: 0, c: white, a: 0.95 }, { o: 1, c: white, a: 0.4 }]);

  const spots = geo.pimples.map((p, i) => {
    const { x, y, r } = p;
    const lean = ((i * 37) % 24) - 12;
    const tone = i % 3 === 1 ? 'bumpB' : 'bumpA';
    const hasHead = HAS_HEAD[i % HAS_HEAD.length] ?? false;
    const parts = [
      `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * HALO)}" fill="${url(id('halo'))}"/>`,
      // Raised skin: light on the upper-left slope, shade on the lower right.
      `<circle cx="${n(x - r * 0.42)}" cy="${n(y - r * 0.46)}" r="${n(r * 0.98)}" fill="${url(id('swell'))}" fill-opacity="${n(0.75 - 0.2 * depth)}"/>`,
      `<ellipse cx="${n(x + r * 0.14)}" cy="${n(y + r * 0.26)}" rx="${n(r * 1.08)}" ry="${n(r * 1.02)}" fill="${url(id('cast'))}"/>`,
      `<path d="${bumpPath(p, i)}" fill="${url(id(tone))}"/>`,
      `<circle cx="${n(x - r * 0.24)}" cy="${n(y - r * 0.28)}" r="${n(r * 0.66)}" fill="${url(id(`${tone}Lit`))}"/>`,
    ];
    if (depth > 0.2) {
      // A warm lit rim around the upper-left shoulder lifts the bump off deeper skin.
      const arc = (k: number, a: number): string => `${n(x + Math.cos((a * Math.PI) / 180) * r * k)} ${n(y + Math.sin((a * Math.PI) / 180) * r * k)}`;
      const [out, inn] = [n(r * 0.92), n(r * 1.08)];
      parts.push(
        `<path d="M${arc(0.92, 162)}A${out} ${out} 0 0 1 ${arc(0.92, 296)}A${inn} ${inn} 0 0 0 ${arc(0.92, 162)}Z" fill="${rim}" fill-opacity="${n(0.6 * depth)}"/>`,
      );
    }
    const spec = (sx: number, sy: number, rx: number, ry: number): string =>
      `<ellipse cx="${n(sx)}" cy="${n(sy)}" rx="${n(rx * glint)}" ry="${n(ry * glint)}" transform="rotate(${-38 + lean} ${n(sx)} ${n(sy)})" fill="${url(id('spec'))}"/>`;
    if (hasHead) {
      // Creamy head: a small soft dome that melts into the bump, with its own glint.
      const hr = r * (0.5 + (i % 3) * 0.05);
      const hy = y - r * 0.04;
      parts.push(
        `<ellipse cx="${n(x)}" cy="${n(hy)}" rx="${n(hr)}" ry="${n(hr * 0.92)}" transform="rotate(${lean * 2} ${n(x)} ${n(hy)})" fill="${url(id('head'))}"/>`,
        spec(x - r * 0.5, y - r * 0.48, r * 0.2, r * 0.1),
        `<circle cx="${n(x - hr * 0.22)}" cy="${n(hy - hr * 0.26)}" r="${n(hr * 0.16)}" fill="${white}" fill-opacity="0.9"/>`,
      );
    } else {
      parts.push(spec(x - r * 0.3, y - r * 0.36, r * 0.25, r * 0.15), `<circle cx="${n(x - r * 0.02)}" cy="${n(y - r * 0.52)}" r="${n(r * 0.06)}" fill="${white}" fill-opacity="0.75"/>`);
    }
    return parts.join('');
  });
  return `<defs>${defs}</defs>${spots.join('')}`;
}

/** Union of every halo, with a little padding. */
function pimpleBounds({ geo }: ArtContext): Rect {
  const pad = 4;
  const x0 = Math.min(...geo.pimples.map((p) => p.x - p.r * HALO)) - pad;
  const y0 = Math.min(...geo.pimples.map((p) => p.y - p.r * HALO)) - pad;
  const x1 = Math.max(...geo.pimples.map((p) => p.x + p.r * HALO)) + pad;
  const y1 = Math.max(...geo.pimples.map((p) => p.y + p.r * HALO)) + pad;
  return { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1) - Math.floor(x0), h: Math.ceil(y1) - Math.floor(y0) };
}

export const pimpleLayers: LayerDef[] = [{ id: 'pimples', z: 45, bounds: pimpleBounds, build: buildPimples }];
