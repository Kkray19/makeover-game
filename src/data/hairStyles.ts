/**
 * Haircuts and hair dye. A cut is `HairStyle` data that every hair type honours, so the same cut
 * works on straight, curly and coily hair.
 *
 * @author Krish Kowli
 */
import type { HairPalette, HairStyle } from '../art/types';

export interface Cut {
  id: string;
  name: string;
  icon: string;
  /** The part stays where her own is, so a cut only changes what scissors can change. */
  style: Omit<HairStyle, 'part'>;
}

/** What the blow-dryer reveals: healthy but overgrown, begging for scissors. */
export const grownOut = (own: HairStyle): HairStyle => ({ part: own.part, length: 1.3, fringe: false });

export const CUTS: readonly Cut[] = [
  { id: 'fringe', name: 'Bangs and layers', icon: '✂︎', style: { length: 1, fringe: true } },
  { id: 'shoulder', name: 'Shoulder swing', icon: '✂︎', style: { length: 0.84, fringe: false } },
];

export interface Dye {
  id: string;
  name: string;
  palette: HairPalette;
}

export const DYES: readonly Dye[] = [
  {
    id: 'honey-toffee',
    name: 'Honey Toffee',
    palette: { base: '#9A5E33', shade: '#6B3C1E', light: '#C4864E', shine: '#F0C48A', line: '#4E2A14' },
  },
  {
    id: 'raspberry-fizz',
    name: 'Raspberry Fizz',
    palette: { base: '#A82A5E', shade: '#74173F', light: '#D2508A', shine: '#FFA6C8', line: '#540E2C' },
  },
];

const pick = <T extends { id: string }>(list: readonly T[], id: string | undefined): T => {
  const hit = list.find((x) => x.id === id) ?? list[0];
  if (!hit) throw new Error('Empty list');
  return hit;
};

export const getCut = (id?: string): Cut => pick(CUTS, id);
export const getDye = (id?: string): Dye => pick(DYES, id);
