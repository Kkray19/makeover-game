/**
 * The art gate. For every layer, for every girl and hair type: the markup is valid and
 * self-contained, it renders, and nothing is drawn outside the layer's declared bounds (anything
 * outside would be clipped away in the game).
 *
 * @author Krish Kowli
 */
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { GIRLS } from '../data/girls';
import { STAGE } from './geometry';
import { LAYER_DEFS, composeSvg, makeContext, PRESET_LAYERS } from './rig';
import { pimpleTool, lipstickTool } from './tools';
import type { HairType, Rect } from './types';
import { checkMarkup } from './validate';

const HAIR_TYPES: HairType[] = ['straight', 'curly', 'coily'];
const SCALE = 0.3;
/** No system font scan: the art has no text, and the scan dominates render time. */
const FAST = { font: { loadSystemFonts: false } };

/** Count visible pixels of `svgInner` (drawn on the full stage) that fall outside `bounds`. */
function pixelsOutside(inner: string, bounds: Rect): number {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAGE.w} ${STAGE.h}" width="${STAGE.w * SCALE}" height="${STAGE.h * SCALE}">${inner}</svg>`;
  const img = new Resvg(svg, FAST).render();
  const { width, height, pixels } = img;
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

describe.each(GIRLS)('art for $name', (girl) => {
  describe.each(HAIR_TYPES)('with %s hair', (hairType) => {
    const ctx = makeContext(girl, { hairType, uid: 't' });

    it.each(LAYER_DEFS.map((l) => l.id))('layer %s is valid, renders and fits its bounds', (id) => {
      const def = LAYER_DEFS.find((l) => l.id === id);
      if (!def) throw new Error(id);
      const markup = def.build(ctx);
      expect(checkMarkup(markup)).toEqual([]);
      const b = def.bounds(ctx);
      expect(b.w).toBeGreaterThan(0);
      expect(b.h).toBeGreaterThan(0);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(STAGE.w);
      expect(b.y + b.h).toBeLessThanOrEqual(STAGE.h);
      expect(pixelsOutside(markup, b)).toBeLessThan(6);
    });
  });
});

describe('composition', () => {
  const ctx = makeContext(GIRLS[0] ?? (() => { throw new Error('no girls'); })(), { uid: 'c' });

  it.each(['messy', 'finished'] as const)('the %s look composes with unique ids and renders', (preset) => {
    const svg = composeSvg(ctx, PRESET_LAYERS[preset]);
    expect(checkMarkup(svg)).toEqual([]);
    expect(() => new Resvg(svg, FAST).render()).not.toThrow();
  });

  it('every preset layer id exists in the registry', () => {
    const known = new Set(LAYER_DEFS.map((l) => l.id));
    for (const preset of Object.values(PRESET_LAYERS)) for (const id of preset) expect(known.has(id)).toBe(true);
  });

  it('has a unique z for every layer', () => {
    const zs = LAYER_DEFS.map((l) => l.z);
    expect(new Set(zs).size).toBe(zs.length);
  });
});

describe('tool art', () => {
  it.each([pimpleTool, lipstickTool])('$id is valid and its tip is inside its bounds', (tool) => {
    expect(checkMarkup(tool.build('t', '#D42650'))).toEqual([]);
    expect(tool.tip.x).toBeGreaterThanOrEqual(tool.bounds.x);
    expect(tool.tip.x).toBeLessThanOrEqual(tool.bounds.x + tool.bounds.w);
    expect(tool.tip.y).toBeGreaterThanOrEqual(tool.bounds.y);
    expect(tool.tip.y).toBeLessThanOrEqual(tool.bounds.y + tool.bounds.h);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${tool.bounds.x} ${tool.bounds.y} ${tool.bounds.w} ${tool.bounds.h}" width="${tool.bounds.w}" height="${tool.bounds.h}">${tool.build('t', '#D42650')}</svg>`;
    expect(() => new Resvg(svg, FAST).render()).not.toThrow();
  });
});
