/**
 * The art gate for everything that is not her face: limbs, nails, the full figure, clothes, the car,
 * the meeting, the drive and the finger tools. Same rules: valid markup, inside its bounds, and a
 * layer must own up (`uses`) to every player choice that changes it.
 *
 * @author Krish Kowli
 */
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { CHOICE_KEYS, optionsFor } from '../data/choices';
import { getGirl, GIRLS } from '../data/girls';
import { SCENE_BASE, STEPS } from '../data/steps';
import { contextFor, playedUntil } from '../game/look';
import { getLayerDef, LAYER_DEFS, SCENE_LAYERS } from './rig';
import { DRIVE_STRIPS } from './scenes/drive';
import { FAST, pixelsOutside } from './testRender';
import { TOOL_ARTS } from './tools';
import { STAGE } from './geometry';
import { checkMarkup } from './validate';

const OTHER = Object.entries(SCENE_LAYERS).filter(([scene]) => scene !== 'face').flatMap(([, defs]) => defs);
const END = playedUntil('car', true);

describe.each(GIRLS)('scenes for $name', (girl) => {
  const ctx = contextFor(girl, END, 't');
  it.each(OTHER.map((l) => l.id))('layer %s is valid, renders and fits its bounds', (id) => {
    const def = getLayerDef(id);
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

describe('player choices', () => {
  const girl = getGirl('anika');
  const base = contextFor(girl, END);
  const variants = CHOICE_KEYS.flatMap((key) => optionsFor(key, girl).map((o) => ({ label: `${key}=${o.id}`, ctx: contextFor(girl, { ...END, choices: { [key]: o.id } }) })));
  it.each([...LAYER_DEFS, ...OTHER].map((l) => l.id))('layer %s declares every choice that changes it', (id) => {
    const def = getLayerDef(id);
    const plain = def.build(base);
    const key = JSON.stringify(def.uses?.(base));
    const missed = variants.filter((v) => def.build(v.ctx) !== plain && JSON.stringify(def.uses?.(v.ctx)) === key).map((v) => v.label);
    expect(missed).toEqual([]);
  });
  it('both options of every outfit choice fit their bounds', () => {
    for (const v of variants) for (const id of ['figOutfit', 'figShoes', 'figBag', 'figJewelry', 'carBack', 'carFront'] as const) {
      const def = getLayerDef(id);
      expect(pixelsOutside(def.build(v.ctx), def.bounds(v.ctx)), `${id} ${v.label}`).toBeLessThan(6);
    }
  });
});

describe('registry', () => {
  it('has a unique z for every layer in a scene, and one owner per id', () => {
    for (const defs of Object.values(SCENE_LAYERS)) expect(new Set(defs.map((d) => d.z)).size).toBe(defs.length);
    const ids = Object.values(SCENE_LAYERS).flatMap((defs) => defs.map((d) => d.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('steps and scenes only name layers of their own scene', () => {
    for (const s of STEPS) for (const id of [...s.adds, ...s.removes]) expect(SCENE_LAYERS[s.scene].map((d) => d.id), s.id).toContain(id);
    for (const [scene, ids] of Object.entries(SCENE_BASE)) for (const id of ids) expect(SCENE_LAYERS[scene as keyof typeof SCENE_LAYERS].map((d) => d.id)).toContain(id);
  });
});

describe('drive scenery', () => {
  const ctx = contextFor(getGirl('anika'), END, 't');
  it.each(DRIVE_STRIPS.map((s) => [s.id, s] as const))('strip %s is valid and repeats without a seam', (_id, s) => {
    const inner = s.build(ctx);
    expect(checkMarkup(inner)).toEqual([]);
    const k = 0.5;
    const { width, height, pixels } = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${s.w} ${s.h}" width="${s.w * k}" height="${s.h * k}">${inner}</svg>`, FAST).render();
    let off = 0;
    for (let y = 0; y < height; y++) for (let c = 0; c < 4; c++) if (Math.abs((pixels[y * width * 4 + c] ?? 0) - (pixels[(y * width + width - 1) * 4 + c] ?? 0)) > 26) off++;
    expect(off).toBeLessThan(height * 0.04 * 4);
  });
});

describe('tool art', () => {
  it('every tool a step names exists', () => {
    const ids = new Set(TOOL_ARTS.map((t) => t.id));
    expect(ids.size).toBe(TOOL_ARTS.length);
    for (const s of STEPS) if (s.tool) expect(ids.has(s.tool), s.id).toBe(true);
  });
  it.each(TOOL_ARTS.map((t) => [t.id, t] as const))('%s is valid and its tip is inside its bounds', (_id, tool) => {
    expect(checkMarkup(tool.build('t', '#D42650'))).toEqual([]);
    expect(tool.tip.x).toBeGreaterThanOrEqual(tool.bounds.x);
    expect(tool.tip.x).toBeLessThanOrEqual(tool.bounds.x + tool.bounds.w);
    expect(tool.tip.y).toBeGreaterThanOrEqual(tool.bounds.y);
    expect(tool.tip.y).toBeLessThanOrEqual(tool.bounds.y + tool.bounds.h);
  });
});
