/**
 * Progress saved on the device (localStorage). Versioned and defensive: a corrupt, old or missing
 * save, or a browser where storage throws (private mode), never breaks the game. No accounts,
 * nothing leaves the phone.
 *
 * @author Krish Kowli
 */

export const SAVE_KEY = 'makeover-game.save';
export const SAVE_VERSION = 1;

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface SaveData {
  v: typeof SAVE_VERSION;
  /** Ids of the steps finished so far. */
  completed: string[];
  /** Chosen lipstick shade id. */
  lipstickId: string;
  /** Art-test demo choices. */
  toneId: string;
  hairType: 'straight' | 'curly' | 'coily';
  look: 'play' | 'finished';
}

export const defaultSave = (): SaveData => ({
  v: SAVE_VERSION,
  completed: [],
  lipstickId: 'cherry-pop',
  toneId: 'brown',
  hairType: 'curly',
  look: 'play',
});

const HAIR_TYPES = ['straight', 'curly', 'coily'];
const LOOKS = ['play', 'finished'];

/** Validate unknown JSON into a SaveData, filling anything missing or wrong from the defaults. */
export function parseSave(raw: unknown): SaveData {
  const d = defaultSave();
  if (typeof raw !== 'object' || raw === null) return d;
  const o = raw as Record<string, unknown>;
  if (o.v !== SAVE_VERSION) return d;
  return {
    v: SAVE_VERSION,
    completed: Array.isArray(o.completed) ? [...new Set(o.completed.filter((x): x is string => typeof x === 'string'))] : d.completed,
    lipstickId: typeof o.lipstickId === 'string' ? o.lipstickId : d.lipstickId,
    toneId: typeof o.toneId === 'string' ? o.toneId : d.toneId,
    hairType: typeof o.hairType === 'string' && HAIR_TYPES.includes(o.hairType) ? (o.hairType as SaveData['hairType']) : d.hairType,
    look: typeof o.look === 'string' && LOOKS.includes(o.look) ? (o.look as SaveData['look']) : d.look,
  };
}

export function loadSave(storage: StorageLike | undefined, key = SAVE_KEY): SaveData {
  try {
    const text = storage?.getItem(key);
    return text ? parseSave(JSON.parse(text)) : defaultSave();
  } catch {
    return defaultSave();
  }
}

/** Returns false when the browser refused (private mode, quota). The game carries on either way. */
export function writeSave(storage: StorageLike | undefined, data: SaveData, key = SAVE_KEY): boolean {
  try {
    storage?.setItem(key, JSON.stringify(data));
    return storage !== undefined;
  } catch {
    return false;
  }
}

export function clearSave(storage: StorageLike | undefined, key = SAVE_KEY): void {
  try {
    storage?.removeItem(key);
  } catch {
    /* nothing to clear */
  }
}

/** `window.localStorage`, or undefined where even touching it throws. */
export function deviceStorage(): StorageLike | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
