/**
 * Progress saved on the device (localStorage). Versioned and defensive: a corrupt, old or missing
 * save, or a browser where storage throws (private mode), never breaks the game. No accounts,
 * nothing leaves the phone.
 *
 * @author Krish Kowli
 */

export const SAVE_KEY = 'makeover-game.save';
/** Version 1 was the art test. Its saves have nothing to carry over, so they start fresh. */
export const SAVE_VERSION = 2;

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Where the story is once every step is done. */
export const ENDINGS = ['drive', 'meet', 'photo'] as const;
export type EndingPart = (typeof ENDINGS)[number];

export interface SaveData {
  v: typeof SAVE_VERSION;
  /** Nobody picked yet: the pick screen. */
  girlId: string | null;
  /** Ids of the steps finished so far, skipped ones included. */
  done: string[];
  skipped: string[];
  /** What the player picked: `{ lipstick: 'cherry-pop' }`. */
  choices: Record<string, string>;
  ending: EndingPart;
}

export const defaultSave = (): SaveData => ({ v: SAVE_VERSION, girlId: null, done: [], skipped: [], choices: {}, ending: 'drive' });

const strings = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === 'string'))] : []);

/** Validate unknown JSON into a SaveData, filling anything missing or wrong from the defaults. */
export function parseSave(raw: unknown): SaveData {
  const d = defaultSave();
  if (typeof raw !== 'object' || raw === null) return d;
  const o = raw as Record<string, unknown>;
  if (o.v !== SAVE_VERSION) return d;
  const choices = typeof o.choices === 'object' && o.choices !== null && !Array.isArray(o.choices) ? Object.entries(o.choices) : [];
  return {
    v: SAVE_VERSION,
    girlId: typeof o.girlId === 'string' ? o.girlId : null,
    done: strings(o.done),
    skipped: strings(o.skipped),
    choices: Object.fromEntries(choices.filter((e): e is [string, string] => typeof e[1] === 'string')),
    ending: ENDINGS.find((e) => e === o.ending) ?? d.ending,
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
