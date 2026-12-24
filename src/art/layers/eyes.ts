/**
 * Eyes: sclera, iris, pupil and sparkles. (Blockout: replace with real art.)
 *
 * @author Krish Kowli
 */
import { n, sid, url } from '../svg';
import type { ArtContext, Eye, LayerDef } from '../types';

export const EYES_AREA = { x: 250, y: 430, w: 400, h: 170 };

function eye(ctx: ArtContext, e: Eye): string {
  const clip = sid(ctx, 'eyes', `clip-${e.side}`);
  const iris = ctx.eye.iris;
  return (
    `<defs><clipPath id="${clip}"><path d="${e.opening.d}"/></clipPath></defs>` +
    `<g clip-path="${url(clip)}"><path d="${e.opening.d}" fill="#FFFFFF"/>` +
    `<circle cx="${n(e.iris.cx)}" cy="${n(e.iris.cy)}" r="${n(e.iris.r)}" fill="${iris}"/>` +
    `<circle cx="${n(e.iris.cx)}" cy="${n(e.iris.cy)}" r="${n(e.iris.r * 0.45)}" fill="#1b1018"/></g>`
  );
}

export const eyeLayers: LayerDef[] = [
  {
    id: 'eyes',
    z: 55,
    bounds: () => EYES_AREA,
    build: (ctx) => eye(ctx, ctx.geo.eyes.left) + eye(ctx, ctx.geo.eyes.right),
  },
];
