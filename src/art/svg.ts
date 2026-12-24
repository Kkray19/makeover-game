/**
 * SVG string helpers shared by every layer: unique ids, gradients, mirroring and the `<svg>`
 * wrapper. Layers return inner markup; only `svgDocument` adds the root element.
 *
 * @author Krish Kowli
 */
import { r2 } from './shapes';
import type { ArtContext, Rect } from './types';

export const n = r2;

/** A unique SVG id for this rig + layer + name. Always use this for gradients, clips, masks, filters. */
export const sid = (ctx: ArtContext, layer: string, name: string): string => `${ctx.uid}-${layer}-${name}`;

/** `url(#id)` reference. */
export const url = (id: string): string => `url(#${id})`;

export interface Stop {
  /** Offset 0..1. */
  o: number;
  /** `#rrggbb`. */
  c: string;
  /** Opacity 0..1 (default 1). */
  a?: number;
}

const stopsXml = (stops: readonly Stop[]): string =>
  stops
    .map((s) => `<stop offset="${n(s.o)}" stop-color="${s.c}"${s.a === undefined ? '' : ` stop-opacity="${n(s.a)}"`}/>`)
    .join('');

/** Linear gradient. Default is top to bottom over the shape's bounding box. */
export function linear(
  id: string,
  stops: readonly Stop[],
  x1 = 0,
  y1 = 0,
  x2 = 0,
  y2 = 1,
  userSpace = false,
): string {
  const units = userSpace ? ' gradientUnits="userSpaceOnUse"' : '';
  return `<linearGradient id="${id}" x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"${units}>${stopsXml(stops)}</linearGradient>`;
}

/** Radial gradient. Default is centred on the shape's bounding box. */
export function radial(
  id: string,
  stops: readonly Stop[],
  cx = 0.5,
  cy = 0.5,
  r = 0.5,
  fx?: number,
  fy?: number,
  userSpace = false,
): string {
  const units = userSpace ? ' gradientUnits="userSpaceOnUse"' : '';
  const focus = fx === undefined || fy === undefined ? '' : ` fx="${n(fx)}" fy="${n(fy)}"`;
  return `<radialGradient id="${id}" cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"${focus}${units}>${stopsXml(stops)}</radialGradient>`;
}

/** Wrap markup in a group mirrored across the face centre line (x = `cx`). */
export const mirrored = (cx: number, inner: string): string =>
  `<g transform="translate(${n(cx * 2)} 0) scale(-1 1)">${inner}</g>`;

/** Wrap inner markup in a standalone `<svg>` showing `view`, rendered at `widthPx` wide. */
export function svgDocument(inner: string, view: Rect, widthPx: number): string {
  const heightPx = (widthPx * view.h) / view.w;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `viewBox="${n(view.x)} ${n(view.y)} ${n(view.w)} ${n(view.h)}" width="${n(widthPx)}" height="${n(heightPx)}">${inner}</svg>`
  );
}
