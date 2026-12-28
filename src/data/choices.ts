/**
 * Everything the player gets to pick, as one table. Each choice belongs to a step (`steps.ts`) and
 * shows up as buttons, or as the things you drag onto her.
 *
 * @author Krish Kowli
 */
import type { Girl } from '../art/types';
import { CUTS, DYES } from './hairStyles';
import { LIPSTICKS } from './lipsticks';
import { BLUSHES, CONCEALERS, FOUNDATIONS, SHADOW_PALETTES, type Shade } from './makeup';
import { NAIL_ARTS, POLISHES } from './nails';
import { BAGS, JEWELRY, OUTFITS, SHOES } from './outfits';
import { getTone } from './skinTones';

export type ChoiceKey = 'cut' | 'dye' | 'foundation' | 'concealer' | 'blush' | 'shadow' | 'lipstick' | 'polish' | 'nailArt' | 'outfit' | 'shoes' | 'bag' | 'jewelry';
export type Choices = Partial<Record<ChoiceKey, string>>;

export interface Option {
  id: string;
  name: string;
  /** Button colour; options without one show their icon. */
  color?: string;
  icon?: string;
}

const shades = (list: readonly Shade[], girl: Girl): Option[] => list.map((s) => ({ id: s.id, name: s.name, color: s.color(getTone(girl.toneId)) }));

const OPTIONS: Record<ChoiceKey, (girl: Girl) => Option[]> = {
  cut: () => CUTS.map(({ id, name, icon }) => ({ id, name, icon })),
  dye: () => DYES.map((d) => ({ id: d.id, name: d.name, color: d.palette.base })),
  foundation: (g) => shades(FOUNDATIONS, g),
  concealer: (g) => shades(CONCEALERS, g),
  blush: (g) => shades(BLUSHES, g),
  shadow: (g) => shades(SHADOW_PALETTES, g),
  lipstick: () => LIPSTICKS.map(({ id, name, color }) => ({ id, name, color })),
  polish: () => POLISHES.map(({ id, name, color }) => ({ id, name, color })),
  nailArt: () => NAIL_ARTS.map(({ id, name, icon }) => ({ id, name, icon })),
  outfit: () => OUTFITS.map(({ id, name, main }) => ({ id, name, color: main })),
  shoes: () => SHOES.map(({ id, name, color }) => ({ id, name, color })),
  bag: () => BAGS.map(({ id, name, color }) => ({ id, name, color })),
  jewelry: () => JEWELRY.map(({ id, name, color }) => ({ id, name, color })),
};

export const CHOICE_KEYS = Object.keys(OPTIONS) as ChoiceKey[];

export const optionsFor = (key: ChoiceKey, girl: Girl): Option[] => OPTIONS[key](girl);

/** The picked option, or the first one when nothing (or nonsense) is saved. */
export function chosen(key: ChoiceKey, choices: Choices, girl: Girl): string {
  const list = optionsFor(key, girl);
  return list.find((o) => o.id === choices[key])?.id ?? list[0]?.id ?? '';
}
