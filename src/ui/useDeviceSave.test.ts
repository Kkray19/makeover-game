/**
 * Tests that a save from an older build of the game still opens.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { defaultSave } from '../core/save';
import { STEPS } from '../data/steps';
import { reconcile } from './useDeviceSave';

const everything = STEPS.map((s) => s.id);

describe('reconcile', () => {
  it('keeps a good save as it is', () => {
    const save = { ...defaultSave(), girlId: 'anika', done: everything, choices: { lipstick: 'cherry-pop' }, ending: 'photo' as const };
    expect(reconcile(save)).toEqual(save);
  });

  it('sends an unknown or not yet playable girl back to the pick screen', () => {
    for (const girlId of ['nobody', 'poppy', null]) expect(reconcile({ ...defaultSave(), girlId, done: ['mess'] })).toEqual(defaultSave());
  });

  it('drops steps and choices the data no longer has, and leaves the ending until the steps are done', () => {
    const save = { ...defaultSave(), girlId: 'anika', done: ['mess', 'old-step', 'face-foam', 'gloss'], skipped: ['old-step'], choices: { lipstick: 'cherry-pop', perfume: 'rose' }, ending: 'photo' as const };
    expect(reconcile(save)).toEqual({ ...defaultSave(), girlId: 'anika', done: ['mess', 'face-foam'], choices: { lipstick: 'cherry-pop' }, ending: 'drive' });
  });
});
