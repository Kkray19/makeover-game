/**
 * Lipstick shades. Adding a lipstick means adding a line here; the lip art takes its colour from
 * the shade. All names are original.
 *
 * @author Krish Kowli
 */

export interface Lipstick {
  id: string;
  name: string;
  /** `#rrggbb`. */
  color: string;
}

export const LIPSTICKS: readonly Lipstick[] = [
  { id: 'cherry-pop', name: 'Cherry Pop', color: '#D42650' },
  { id: 'rosewater', name: 'Rosewater', color: '#E0607E' },
  { id: 'coral-sunday', name: 'Coral Sunday', color: '#F0664E' },
  { id: 'berry-bliss', name: 'Berry Bliss', color: '#A3236A' },
  { id: 'plum-velvet', name: 'Plum Velvet', color: '#6E2150' },
  { id: 'honey-nude', name: 'Honey Nude', color: '#C2705F' },
];

export function getLipstick(id: string): Lipstick {
  const lipstick = LIPSTICKS.find((l) => l.id === id);
  if (!lipstick) throw new Error(`Unknown lipstick: ${id}`);
  return lipstick;
}
