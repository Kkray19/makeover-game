/**
 * Tests for the makeover rules: order, skipping, going back, layers, repair and the shuffle.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { applied, finishStep, nextStep, repairProgress, shuffle, skipStep, undoStep, visibleLayers, type StepRule } from './progress';

const STEPS: StepRule[] = [
  { id: 'foam', scene: 'face', adds: ['foam'], removes: [], skip: 'auto' },
  { id: 'rinse', scene: 'face', adds: [], removes: ['foam', 'dirt'], skip: 'auto' },
  { id: 'primer', scene: 'face', adds: ['sheen'], removes: [], skip: 'leave' },
  { id: 'powder', scene: 'face', adds: ['velvet'], removes: ['sheen'], skip: 'leave', skipRemoves: ['sheen'] },
  { id: 'shave', scene: 'legs', adds: [], removes: ['hair'], skip: 'auto' },
];
const step = (id: string): StepRule => STEPS.find((s) => s.id === id) as StepRule;
const none = { done: [], skipped: [] };
const upTo = (...done: string[]) => ({ done, skipped: [] });

describe('step order', () => {
  it('starts at the first step and ends with none left', () => {
    expect(nextStep(STEPS, none)?.id).toBe('foam');
    expect(nextStep(STEPS, upTo('foam', 'rinse'))?.id).toBe('primer');
    expect(nextStep(STEPS, upTo(...STEPS.map((s) => s.id)))).toBeNull();
  });

  it('finishing twice counts once and keeps other data', () => {
    const p = { ...upTo('foam'), girlId: 'anika' };
    expect(finishStep(p, 'foam')).toBe(p);
    expect(finishStep(p, 'rinse')).toEqual({ done: ['foam', 'rinse'], skipped: [], girlId: 'anika' });
  });
});

describe('skipping', () => {
  it('leaves makeup off, but story steps just happen', () => {
    const p = skipStep(skipStep(none, step('foam')), step('primer'));
    expect(p).toEqual({ done: ['foam', 'primer'], skipped: ['primer'] });
    expect(applied(p, 'foam')).toBe(true);
    expect(applied(p, 'primer')).toBe(false);
    expect(applied(p, 'powder')).toBe(false);
  });

  it('does not turn a finished step into a skipped one', () => {
    const p = upTo('primer');
    expect(skipStep(p, step('primer'))).toBe(p);
  });
});

describe('going back', () => {
  it('takes back the last step, skipped or not', () => {
    expect(undoStep({ done: ['foam', 'primer'], skipped: ['primer'] })).toEqual({ done: ['foam'], skipped: [] });
    expect(undoStep(upTo('foam', 'rinse'))).toEqual(upTo('foam'));
    expect(undoStep(none)).toBe(none);
  });
});

describe('layers on screen', () => {
  const face = (p: Parameters<typeof visibleLayers>[3]) => visibleLayers(STEPS, ['skin', 'dirt'], 'face', p);

  it('plays finished steps back in order', () => {
    expect(face(none)).toEqual(['skin', 'dirt']);
    expect(face(upTo('foam'))).toEqual(['skin', 'dirt', 'foam']);
    expect(face(upTo('foam', 'rinse', 'primer'))).toEqual(['skin', 'sheen']);
    expect(face(upTo('foam', 'rinse', 'primer', 'powder'))).toEqual(['skin', 'velvet']);
  });

  it('a skipped step adds nothing but still clears up after others', () => {
    expect(face({ done: ['foam', 'rinse', 'primer', 'powder'], skipped: ['powder'] })).toEqual(['skin']);
    expect(face({ done: ['foam', 'rinse', 'primer'], skipped: ['primer'] })).toEqual(['skin']);
  });

  it('ignores other scenes', () => {
    expect(visibleLayers(STEPS, ['leg', 'hair'], 'legs', upTo('foam', 'rinse'))).toEqual(['leg', 'hair']);
    expect(visibleLayers(STEPS, ['leg', 'hair'], 'legs', upTo('shave'))).toEqual(['leg']);
  });
});

describe('repairing a save', () => {
  it('keeps the run before the first gap and drops unknown ids', () => {
    expect(repairProgress(STEPS, { done: ['ghost', 'foam', 'primer', 'rinse', 'shave'], skipped: ['primer', 'shave', 'ghost'] })).toEqual({ done: ['foam', 'rinse', 'primer'], skipped: ['primer'] });
    expect(repairProgress(STEPS, upTo('rinse'))).toEqual(none);
  });
});

describe('shuffle', () => {
  it('keeps everyone and leaves the original alone', () => {
    const girls = ['a', 'b', 'c', 'd', 'e'];
    expect(shuffle(girls).sort()).toEqual(girls);
    expect(girls).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(shuffle(girls, () => 1)).toHaveLength(5);
  });

  it('puts everyone last about equally often', () => {
    let seed = 7;
    const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const last: Record<string, number> = {};
    for (let i = 0; i < 5000; i++) {
      const id = shuffle(['a', 'b', 'c', 'd', 'e'], random)[4] as string;
      last[id] = (last[id] ?? 0) + 1;
    }
    for (const n of Object.values(last)) expect(Math.abs(n - 1000)).toBeLessThan(120);
  });
});
