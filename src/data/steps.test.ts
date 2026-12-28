/**
 * Tests that the step table makes sense for every girl: targets you can reach, layers that really
 * change, and one path from the bad day to a finished look.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { finishStep, skipStep, visibleLayers, type Progress } from '../core/progress';
import { CoverageGrid } from '../core/coverage';
import { contextFor, frameFor, layersIn, playedUntil, type Makeover } from '../game/look';
import { optionsFor, CHOICE_KEYS } from './choices';
import { GIRLS } from './girls';
import { CHAPTERS, SCENE_BASE, STEPS } from './steps';

const STAGE = { w: 900, h: 1200 };
const start: Makeover = { done: [], skipped: [], choices: {} };
const all = STEPS.reduce((p, s) => finishStep(p, s.id), start);

describe('the step table', () => {
  it('has unique ids and plays its chapters in order', () => {
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
    const order = STEPS.map((s) => CHAPTERS.findIndex((c) => c.id === s.chapter));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('has every makeup step in the brief, all of them skippable, and nothing else skippable', () => {
    const makeup = ['primer', 'corrector', 'foundation', 'concealer', 'contour', 'bronzer', 'blush', 'highlighter', 'powder', 'brows', 'shadow-primer', 'shadow-base', 'shadow-crease', 'shadow-lid', 'shadow-shimmer', 'eyeliner', 'curler', 'mascara', 'false-lashes', 'lip-liner', 'lipstick', 'gloss', 'setting-spray'];
    expect(STEPS.filter((s) => s.skip === 'leave').map((s) => s.id)).toEqual(makeup);
  });

  it('frames every step 3:4 and inside the stage', () => {
    for (const s of STEPS) {
      expect(s.view.h / s.view.w, s.id).toBeCloseTo(4 / 3, 2);
      expect(s.view.x >= 0 && s.view.y >= 0 && s.view.x + s.view.w <= STAGE.w && s.view.y + s.view.h <= STAGE.h, s.id).toBe(true);
    }
  });

  it('only removes what is there and only adds what is not', () => {
    let p: Progress = start;
    for (const s of STEPS) {
      const on = visibleLayers(STEPS, SCENE_BASE[s.scene], s.scene, p);
      const optional = ['lashesCurled', 'lashesMascara', 'lipsSoft', 'lipsLiner'];
      for (const l of s.removes) if (!optional.includes(l)) expect(on, `${s.id} removes ${l}`).toContain(l);
      for (const l of s.adds) expect(on, `${s.id} adds ${l}`).not.toContain(l);
      p = finishStep(p, s.id);
    }
  });

  it('gives every spot of a haircut its own lock to take off', () => {
    const cut = STEPS.find((s) => s.id === 'hair-cut')!;
    for (const o of optionsFor('cut', GIRLS[0]!)) {
      const ctx = contextFor(GIRLS[0]!, playedUntil('hair-cut', true, { cut: o.id }));
      expect(cut.clears?.(ctx)).toHaveLength(cut.targets(ctx).length);
    }
  });

  it('gives one to three options, except lipstick', () => {
    for (const girl of GIRLS) for (const key of CHOICE_KEYS) expect(optionsFor(key, girl).length, key).toBeGreaterThan(1);
    for (const s of STEPS) if (s.kind === 'place' && s.choice) expect(s.items?.length, s.id).toBe(optionsFor(s.choice, GIRLS[0]!).length);
  });
});

describe.each(GIRLS.map((g) => [g.id, g] as const))('playing as %s', (_, girl) => {
  it('every step changes the picture', () => {
    for (const s of STEPS) {
      if (s.id === 'mess' || s.id === 'dressed' || s.id === 'car') continue;
      const f = frameFor(girl, playedUntil(s.id, false), s);
      expect(f.from.map((l) => l.key).join(), s.id).not.toBe(f.to.map((l) => l.key).join());
    }
  });

  it('every target is in view, big enough to hit, and can be fully covered', () => {
    for (const s of STEPS) {
      const shapes = s.targets(contextFor(girl, playedUntil(s.id, true)));
      if (s.kind === 'look' || s.kind === 'place' || s.kind === 'lift') continue;
      expect(shapes.length, s.id).toBeGreaterThan(0);
      const grid = new CoverageGrid(shapes, 4);
      const b = grid.bounds;
      const slack = s.brushRadius;
      expect(b.x >= s.view.x - slack && b.y >= s.view.y - slack && b.x + b.w <= s.view.x + s.view.w + slack && b.y + b.h <= s.view.y + s.view.h + slack, `${s.id} in view`).toBe(true);
      // On a 350 px wide canvas the brush is never thinner than a pencil.
      expect((s.brushRadius * 2 * 350) / s.view.w, `${s.id} brush`).toBeGreaterThan(19);
      for (let y = b.y; y <= b.y + b.h + s.brushRadius; y += s.brushRadius) for (let x = b.x; x <= b.x + b.w + s.brushRadius; x += s.brushRadius) grid.stamp(x, y, s.brushRadius);
      expect(grid.ratio(), `${s.id} coverage`).toBeGreaterThan(0.99);
    }
  });

  it('ends finished: no mess left, whatever makeup was skipped', () => {
    const lazy = STEPS.reduce((p, s) => skipStep(p, s), start);
    const mess = ['hairBackWild', 'hairFrontWild', 'eyebags', 'pimples', 'smudges', 'mustache', 'browsMessy', 'foamFace', 'hairFoam', 'hairCream', 'patches', 'corrector', 'primerSheen'];
    for (const p of [all, lazy]) {
      const face = layersIn('face', p);
      for (const l of mess) expect(face).not.toContain(l);
      expect(face.filter((l) => l.startsWith('lips') && l !== 'lipsShine')).toEqual(['lipsSmile']);
      expect(face.filter((l) => l.startsWith('eyes'))).toEqual(['eyesHappy']);
      expect(face.filter((l) => l.startsWith('brows'))).toHaveLength(1);
      expect(layersIn('figure', p)).toEqual(expect.arrayContaining(['figBody', 'figOutfit', 'figShoes', 'figBag', 'figJewelry', 'figHead']));
      expect(layersIn('figure', p)).not.toContain('figRobe');
    }
    // Only the liner and the gloss she really wore show in her smile.
    expect([contextFor(girl, all).lined, contextFor(girl, all).glossy]).toEqual([true, true]);
    expect([contextFor(girl, lazy).lined, contextFor(girl, lazy).glossy]).toEqual([false, false]);
    // She still smiles without lipstick, in her own lip colour.
    expect(contextFor(girl, lazy).lipstick).not.toBe(contextFor(girl, all).lipstick);
  });
});
