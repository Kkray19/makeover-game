/**
 * Natural hair colours as palettes. Fun shades and highlight sets come in the hair milestone.
 *
 * @author Krish Kowli
 */
import type { HairPalette } from '../art/types';

export interface HairColor {
  id: string;
  label: string;
  palette: HairPalette;
}

export const HAIR_COLORS: readonly HairColor[] = [
  {
    id: 'strawberry',
    label: 'Strawberry blonde',
    palette: { base: '#D98A5B', shade: '#B5663D', light: '#EDAE82', shine: '#FFE2C4', line: '#9A5230' },
  },
  {
    id: 'chestnut',
    label: 'Chestnut',
    palette: { base: '#6B3F2A', shade: '#4A2819', light: '#8E5A3E', shine: '#C48F6D', line: '#36190F' },
  },
  {
    id: 'black-silk',
    label: 'Black silk',
    palette: { base: '#2A2230', shade: '#17111E', light: '#4A4056', shine: '#8C84A0', line: '#0F0A14' },
  },
  {
    id: 'espresso',
    label: 'Espresso',
    palette: { base: '#3A2219', shade: '#22110C', light: '#5A3829', shine: '#A47454', line: '#1A0C08' },
  },
  {
    id: 'ink',
    label: 'Ink black',
    palette: { base: '#231A1F', shade: '#130C10', light: '#3E3036', shine: '#7A6670', line: '#0C0608' },
  },
];

export function getHairColor(id: string): HairColor {
  const color = HAIR_COLORS.find((c) => c.id === id);
  if (!color) throw new Error(`Unknown hair colour: ${id}`);
  return color;
}
