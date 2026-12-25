/**
 * Rendering helpers for the art gate tests.
 *
 * @author Krish Kowli
 */
import { Resvg } from '@resvg/resvg-js';
import { STAGE } from './geometry';
import type { Rect } from './types';

const SCALE = 0.3;
/** No system font scan: the art has no text, and the scan dominates render time. */
export const FAST = { font: { loadSystemFonts: false } };

/** Count visible pixels of `inner` (drawn on the full stage) that fall outside `bounds`. */
export function pixelsOutside(inner: string, bounds: Rect): number {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${STAGE.w} ${STAGE.h}" width="${STAGE.w * SCALE}" height="${STAGE.h * SCALE}">${inner}</svg>`;
  const { width, height, pixels } = new Resvg(svg, FAST).render();
  const x0 = Math.floor(bounds.x * SCALE) - 1;
  const y0 = Math.floor(bounds.y * SCALE) - 1;
  const x1 = Math.ceil((bounds.x + bounds.w) * SCALE) + 1;
  const y1 = Math.ceil((bounds.y + bounds.h) * SCALE) + 1;
  let outside = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
      if ((pixels[(y * width + x) * 4 + 3] ?? 0) > 12) outside++;
    }
  }
  return outside;
}
