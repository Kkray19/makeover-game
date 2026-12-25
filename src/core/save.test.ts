/**
 * Tests for the on-device save: round trip, corruption, old versions, and hostile storage.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { clearSave, defaultSave, loadSave, parseSave, SAVE_KEY, writeSave, type SaveData, type StorageLike } from './save';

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
    const data: SaveData = { ...defaultSave(), girlId: 'anika', done: ['mess', 'primer'], skipped: ['primer'], choices: { lipstick: 'plum-velvet' }, ending: 'meet' };
    expect(writeSave(s, data)).toBe(true);
    expect(loadSave(s)).toEqual(data);
  });

  it('survives corrupt JSON', () => {
    expect(loadSave(memoryStorage({ [SAVE_KEY]: '{not json' }))).toEqual(defaultSave());
  });

  it('starts fresh from another version, the old art test included', () => {
    const artTest = { v: 1, completed: ['pimples'], lipstickId: 'cherry-pop', toneId: 'brown', hairType: 'curly', look: 'play' };
    for (const old of [artTest, { v: 99, girlId: 'anika', done: ['mess'] }]) expect(loadSave(memoryStorage({ [SAVE_KEY]: JSON.stringify(old) }))).toEqual(defaultSave());
  });

  it('repairs wrong field types and unknown values', () => {
    const repaired = parseSave({ v: 2, girlId: 7, done: ['mess', 7, 'mess'], skipped: 'all', choices: { lipstick: 'rosewater', cut: 4 }, ending: 'sequel' });
    expect(repaired).toEqual({ ...defaultSave(), done: ['mess'], choices: { lipstick: 'rosewater' } });
    expect(parseSave({ v: 2, choices: ['a'] })).toEqual(defaultSave());
    expect(parseSave(null)).toEqual(defaultSave());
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
