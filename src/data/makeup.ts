/**
 * Makeup shades. Foundation and concealer are worked out from her own skin tone, so both options
 * always match her; blushes and eyeshadow palettes are tuned per tone so they show on every skin.
 *
 * @author Krish Kowli
 */
import { hexToRgb, mix, rgbToHex } from '../art/color';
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

/** The same depth as her skin with a nudge towards gold or rose, so no shade can be too light or too dark. */
function undertone(base: string, r: number, g: number, b: number): string {
  const [r0, g0, b0] = hexToRgb(base);
  return rgbToHex([r0 + r, g0 + g, b0 + b]);
}

export const FOUNDATIONS: readonly Shade[] = [
  { id: 'warm', name: 'Dewy match', color: (t) => undertone(t.palette.base, 2, 1, -8) },
  { id: 'soft', name: 'Velvet match', color: (t) => undertone(t.palette.base, 2, -2, 3) },
];

export const CONCEALERS: readonly Shade[] = [
  { id: 'natural', name: 'Natural', color: (t) => mix(t.palette.light, t.palette.base, 0.35) },
  { id: 'bright', name: 'Bright', color: (t) => mix(t.palette.light, t.palette.highlight, 0.4) },
];

export const BLUSHES: readonly Shade[] = [
  { id: 'just-flirted', name: 'Just Flirted', color: (t) => t.makeup.blush },
  { id: 'apricot-hour', name: 'Apricot Hour', color: (t) => (deep(t) ? mix(t.makeup.blush, '#F0803C', 0.55) : mix(t.makeup.blush, '#FFA873', 0.55)) },
];

const roseLid = (t: SkinTone): string => (deep(t) ? '#F09A8C' : mix(t.makeup.shadow, '#EE8F86', 0.7));
const plumLid = (t: SkinTone): string => (deep(t) ? '#B072DA' : '#AE82D0');

/** A palette's button shows the lid colour, which is the one she ends up wearing most of. */
export const SHADOW_PALETTES: readonly ShadowPalette[] = [
  {
    id: 'rose-gold',
    name: 'Rose Gold',
    color: (t) => roseLid(t),
    base: (t) => (t.id === 'black' ? '#CC7A80' : mix(t.makeup.shadow, '#B4586C', deep(t) ? 0.45 : 0.2)),
    crease: (t) => mix(mix(t.makeup.shadow, '#8A2F4C', 0.5), t.makeup.liner, 0.36),
    lid: roseLid,
    shimmer: () => '#FFDDA6',
  },
  {
    id: 'midnight-plum',
    name: 'Midnight Plum',
    color: (t) => plumLid(t),
    base: (t) => mix(t.makeup.shadow, '#9560AC', 0.62),
    crease: (t) => mix('#5A2F70', t.makeup.liner, deep(t) ? 0.1 : 0.25),
    lid: plumLid,
    shimmer: () => '#F3DCFF',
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
