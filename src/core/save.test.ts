/**
 * Tests for the on-device save: round trip, corruption, old versions, and hostile storage.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { clearSave, defaultSave, loadSave, parseSave, SAVE_KEY, writeSave, type StorageLike } from './save';

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

const throwing: StorageLike = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('quota');
  },
  removeItem: () => {
    throw new Error('denied');
  },
};

describe('save', () => {
  it('returns defaults when nothing is saved', () => {
    expect(loadSave(memoryStorage())).toEqual(defaultSave());
  });

  it('round trips a save', () => {
    const s = memoryStorage();
    const data = { ...defaultSave(), completed: ['pimples'], lipstickId: 'plum-velvet', toneId: 'black', hairType: 'coily' as const, look: 'finished' as const };
    expect(writeSave(s, data)).toBe(true);
    expect(loadSave(s)).toEqual(data);
  });

  it('survives corrupt JSON', () => {
    expect(loadSave(memoryStorage({ [SAVE_KEY]: '{not json' }))).toEqual(defaultSave());
  });

  it('ignores a save from another version', () => {
    expect(loadSave(memoryStorage({ [SAVE_KEY]: JSON.stringify({ v: 99, completed: ['pimples'] }) }))).toEqual(defaultSave());
  });

  it('repairs wrong field types and unknown enum values', () => {
    const repaired = parseSave({ v: 1, completed: ['pimples', 7, 'pimples'], lipstickId: 5, toneId: 'asian', hairType: 'spiky', look: 'finished' });
    expect(repaired.completed).toEqual(['pimples']);
    expect(repaired.lipstickId).toBe(defaultSave().lipstickId);
    expect(repaired.toneId).toBe('asian');
    expect(repaired.hairType).toBe(defaultSave().hairType);
    expect(repaired.look).toBe('finished');
  });

  it('never throws when storage refuses (private mode, quota)', () => {
    expect(loadSave(throwing)).toEqual(defaultSave());
    expect(writeSave(throwing, defaultSave())).toBe(false);
    expect(() => clearSave(throwing)).not.toThrow();
  });

  it('copes with no storage at all', () => {
    expect(loadSave(undefined)).toEqual(defaultSave());
    expect(writeSave(undefined, defaultSave())).toBe(false);
  });

  it('clears a save', () => {
    const s = memoryStorage();
    writeSave(s, defaultSave());
    clearSave(s);
    expect(s.data[SAVE_KEY]).toBeUndefined();
  });
});
