/**
 * Clothes, accessories and the car that goes with each outfit. All original, no real brands.
 * Adding an outfit in an existing cut means adding an entry here, car included.
 *
 * @author Krish Kowli
 */
import type { Accessory, CarLook, Outfit } from '../art/types';

export interface OutfitEntry extends Outfit {
  /** Her car: same colours, matching mood. */
  car: CarLook;
}

export const OUTFITS: readonly OutfitEntry[] = [
  {
    id: 'sunset-twirl',
    name: 'Sunset Twirl',
    cut: 'dress',
    main: '#F0627E',
    second: '#FFB27A',
    accent: '#FFE9C9',
    car: { style: 'convertible', body: '#F0627E', second: '#FFE9C9', accent: '#FFB27A' },
  },
  {
    id: 'picnic-pop',
    name: 'Picnic Pop',
    cut: 'set',
    main: '#FFF4DC',
    second: '#2E9C95',
    accent: '#F6B73C',
    car: { style: 'bubble', body: '#2E9C95', second: '#FFF4DC', accent: '#F6B73C' },
  },
];

export const SHOES: readonly Accessory[] = [
  { id: 'gold-sandals', name: 'Gold sandals', style: 'heels', color: '#E9B65A', accent: '#FFF0C8' },
  { id: 'cloud-sneakers', name: 'Cloud sneakers', style: 'sneakers', color: '#FFFFFF', accent: '#F58FA8' },
];

export const BAGS: readonly Accessory[] = [
  { id: 'moon-bag', name: 'Moon bag', style: 'crescent', color: '#8E6BC4', accent: '#F4D27A' },
  { id: 'berry-basket', name: 'Berry basket', style: 'basket', color: '#D9A566', accent: '#E4506E' },
];

export const JEWELRY: readonly Accessory[] = [
  { id: 'pearl-set', name: 'Pearls', style: 'pearls', color: '#FFF8F0', accent: '#E9B65A' },
  { id: 'star-set', name: 'Little stars', style: 'stars', color: '#F2C14E', accent: '#8FE0D4' },
];

const pick = <T extends { id: string }>(list: readonly T[], id: string | undefined): T => {
  const hit = list.find((x) => x.id === id) ?? list[0];
  if (!hit) throw new Error('Empty list');
  return hit;
};

export const getOutfit = (id?: string): OutfitEntry => pick(OUTFITS, id);
export const getShoes = (id?: string): Accessory => pick(SHOES, id);
export const getBag = (id?: string): Accessory => pick(BAGS, id);
export const getJewelry = (id?: string): Accessory => pick(JEWELRY, id);
