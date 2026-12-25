/**
 * Makeup shades. Foundation and concealer are worked out from her own skin tone, so both options
 * always match her; blushes and eyeshadow palettes are tuned per tone so they show on every skin.
 *
 * @author Krish Kowli
 */
import { lighten, mix } from '../art/color';
import type { SkinTone } from './skinTones';

export interface Shade {
  id: string;
  name: string;
  /** What the option button shows. */
  color: (tone: SkinTone) => string;
}

export interface ShadowPalette extends Shade {
  base: (tone: SkinTone) => string;
  crease: (tone: SkinTone) => string;
  lid: (tone: SkinTone) => string;
  shimmer: (tone: SkinTone) => string;
}

const deep = (tone: SkinTone): boolean => tone.id === 'black' || tone.id === 'brown';

export const FOUNDATIONS: readonly Shade[] = [
  { id: 'warm', name: 'Warm match', color: (t) => mix(t.palette.base, '#E8A050', 0.1) },
  { id: 'soft', name: 'Soft match', color: (t) => mix(t.palette.base, '#D98A9A', 0.08) },
];

export const CONCEALERS: readonly Shade[] = [
  { id: 'natural', name: 'Natural', color: (t) => mix(t.palette.light, t.palette.base, 0.35) },
  { id: 'bright', name: 'Bright', color: (t) => mix(t.palette.light, t.palette.highlight, 0.4) },
];

export const BLUSHES: readonly Shade[] = [
  { id: 'just-flirted', name: 'Just Flirted', color: (t) => t.makeup.blush },
  { id: 'apricot-hour', name: 'Apricot Hour', color: (t) => (deep(t) ? mix(t.makeup.blush, '#F0803C', 0.55) : mix(t.makeup.blush, '#FFA873', 0.55)) },
];

const roseLid = (t: SkinTone): string => mix(t.makeup.shadow, deep(t) ? '#E8A46C' : '#EFB08C', 0.6);
const plumLid = (t: SkinTone): string => (deep(t) ? '#A565C4' : '#B48ACB');

/** A palette's button shows the lid colour, which is the one she ends up wearing most of. */
export const SHADOW_PALETTES: readonly ShadowPalette[] = [
  {
    id: 'rose-gold',
    name: 'Rose Gold',
    color: (t) => roseLid(t),
    base: (t) => t.makeup.shadow,
    crease: (t) => mix(t.makeup.shadow, t.makeup.liner, 0.42),
    lid: roseLid,
    shimmer: (t) => (deep(t) ? '#FFD8A0' : lighten('#FFD9BE', 0.3)),
  },
  {
    id: 'midnight-plum',
    name: 'Midnight Plum',
    color: (t) => plumLid(t),
    base: (t) => mix(t.makeup.shadow, '#A06AA8', 0.5),
    crease: (t) => mix('#5A2F70', t.makeup.liner, deep(t) ? 0.1 : 0.25),
    lid: plumLid,
    shimmer: () => '#F1D6FF',
  },
];

function find<T extends Shade>(list: readonly T[], id: string | undefined): T {
  const hit = list.find((s) => s.id === id) ?? list[0];
  if (!hit) throw new Error('Empty shade list');
  return hit;
}

export const getFoundation = (id?: string): Shade => find(FOUNDATIONS, id);
export const getConcealer = (id?: string): Shade => find(CONCEALERS, id);
export const getBlush = (id?: string): Shade => find(BLUSHES, id);
export const getShadowPalette = (id?: string): ShadowPalette => find(SHADOW_PALETTES, id);
