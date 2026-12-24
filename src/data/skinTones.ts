/**
 * The five skin tones as hand-tuned colour ramps. Shadows run warm and saturated, highlights run
 * pink-warm, and the blemish and eye-bag colours are tuned per tone so they read on every skin.
 *
 * @author Krish Kowli
 */
import type { SkinPalette } from '../art/types';

export interface SkinTone {
  id: string;
  label: string;
  palette: SkinPalette;
  /** Default finished-look makeup for this tone. */
  makeup: { blush: string; shadow: string; liner: string; lipstickId: string };
}

export const SKIN_TONES: readonly SkinTone[] = [
  {
    id: 'very-fair',
    label: 'Very fair',
    palette: {
      base: '#F9DCCB',
      light: '#FFEDE2',
      highlight: '#FFF8F2',
      shade: '#EDB9A6',
      deep: '#D99A8C',
      blush: '#F4868F',
      lip: '#E98A8E',
      lipDeep: '#C96A72',
      pimple: '#E5636B',
      pimpleHead: '#FFF3E0',
      eyebag: '#BFA0C4',
    },
    makeup: { blush: '#F7869A', shadow: '#E3A6B8', liner: '#4A2F3B', lipstickId: 'rosewater' },
  },
  {
    id: 'tan-white',
    label: 'Tan white',
    palette: {
      base: '#F0BE98',
      light: '#FAD7B8',
      highlight: '#FFE8D2',
      shade: '#DE9E78',
      deep: '#C57F5C',
      blush: '#EF8A78',
      lip: '#D77F76',
      lipDeep: '#B25B58',
      pimple: '#D6504F',
      pimpleHead: '#FFEBD2',
      eyebag: '#A98499',
    },
    makeup: { blush: '#F2806E', shadow: '#C98A7E', liner: '#3E261E', lipstickId: 'coral-sunday' },
  },
  {
    id: 'asian',
    label: 'Asian',
    palette: {
      base: '#F5D2AC',
      light: '#FDE5C8',
      highlight: '#FFF1DC',
      shade: '#E3B088',
      deep: '#C99068',
      blush: '#F2958A',
      lip: '#DE8A82',
      lipDeep: '#B8605E',
      pimple: '#DB5B55',
      pimpleHead: '#FFF1D6',
      eyebag: '#AE8C93',
    },
    makeup: { blush: '#F58C86', shadow: '#D79A92', liner: '#2E2024', lipstickId: 'cherry-pop' },
  },
  {
    id: 'brown',
    label: 'Brown',
    palette: {
      base: '#C58A5C',
      light: '#DBA578',
      highlight: '#EBBE94',
      shade: '#A96E43',
      deep: '#8A5230',
      blush: '#D9695A',
      lip: '#A95F52',
      lipDeep: '#7F3E3A',
      pimple: '#B2453C',
      pimpleHead: '#F3D2B0',
      eyebag: '#6F4A4F',
    },
    makeup: { blush: '#D95F55', shadow: '#A8604E', liner: '#2B1812', lipstickId: 'berry-bliss' },
  },
  {
    id: 'black',
    label: 'Black',
    palette: {
      base: '#8A5238',
      light: '#A56A4B',
      highlight: '#BD8260',
      shade: '#6C3E2A',
      deep: '#4F2B1D',
      blush: '#B95A4B',
      lip: '#7E4040',
      lipDeep: '#5B2A2E',
      pimple: '#8E3A33',
      pimpleHead: '#E2B79C',
      eyebag: '#3E2530',
    },
    makeup: { blush: '#C2554A', shadow: '#7C3F36', liner: '#1D0F0C', lipstickId: 'plum-velvet' },
  },
];

export function getTone(id: string): SkinTone {
  const tone = SKIN_TONES.find((t) => t.id === id);
  if (!tone) throw new Error(`Unknown skin tone: ${id}`);
  return tone;
}
