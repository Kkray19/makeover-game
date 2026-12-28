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
import { LAYER_DEFS, composeSvg, makeContext, PRESET_LAYERS } from './rig';
import { FAST, pixelsOutside } from './testRender';
import { STAGE } from './geometry';
import type { HairType } from './types';
import { checkMarkup } from './validate';

const HAIR_TYPES: HairType[] = ['straight', 'curly', 'coily'];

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
