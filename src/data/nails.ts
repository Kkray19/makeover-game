/**
 * Nail polish colours and nail art. Names are original.
 *
 * @author Krish Kowli
 */
import type { NailLook } from '../art/types';

export interface Polish {
  id: string;
  name: string;
  color: string;
  accent: string;
}

export const POLISHES: readonly Polish[] = [
  { id: 'love-letter', name: 'Love Letter', color: '#E4366B', accent: '#FFE1EA' },
  { id: 'pool-party', name: 'Pool Party', color: '#2FB5AE', accent: '#FFF3C4' },
];

export const NAIL_ARTS: readonly { id: NailLook['art']; name: string; icon: string }[] = [
  { id: 'hearts', name: 'Hearts', icon: '♥' },
  { id: 'daisies', name: 'Daisies', icon: '✿' },
];

export const getPolish = (id?: string): Polish => {
  const hit = POLISHES.find((p) => p.id === id) ?? POLISHES[0];
  if (!hit) throw new Error('No polishes');
  return hit;
};
