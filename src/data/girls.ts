/**
 * The five girls as pure data: a name, a one-line personality, a skin tone, face proportions, hair
 * type and colour, and eye colour. The same rig draws all of them.
 *
 * @author Krish Kowli
 */
import type { Girl } from '../art/types';

export const GIRLS: readonly Girl[] = [
  {
    id: 'poppy',
    name: 'Poppy',
    blurb: 'Bookworm who just wore an entire latte.',
    toneId: 'very-fair',
    features: { faceWidth: 0.94, jawSoftness: 0.85, eyeSize: 1.06, eyeTilt: 1, lidFold: 1, noseWidth: 0.88, lipFullness: 0.9, browThickness: 0.85, eyeSpacing: 1.04, browArch: 1.2 },
    hairType: 'straight',
    hairColorId: 'strawberry',
    eye: { iris: '#5E8B6A', irisDeep: '#355E49', irisLight: '#A8D1A0' },
  },
  {
    id: 'tessa',
    name: 'Tessa',
    blurb: 'Chaotic good. Phone at 2%, hair at "electric".',
    toneId: 'tan-white',
    features: { faceWidth: 1.0, jawSoftness: 0.3, eyeSize: 0.97, eyeTilt: 3, lidFold: 0.9, noseWidth: 0.95, lipFullness: 1.1, browThickness: 1.15, eyeSpacing: 0.97, browArch: 0.8 },
    hairType: 'curly',
    hairColorId: 'chestnut',
    eye: { iris: '#8B5A33', irisDeep: '#5B3419', irisLight: '#D09A5E' },
  },
  {
    id: 'hana',
    name: 'Hana',
    blurb: 'Plans everything, except this exact Tuesday.',
    toneId: 'asian',
    features: { faceWidth: 1.08, jawSoftness: 0.9, eyeSize: 0.98, eyeTilt: 1, lidFold: 0.35, noseWidth: 0.86, lipFullness: 0.95, browThickness: 0.9, eyeSpacing: 1.06, browArch: 0.9 },
    hairType: 'straight',
    hairColorId: 'black-silk',
    eye: { iris: '#5A3A28', irisDeep: '#2D1A10', irisLight: '#9A6A48' },
  },
  {
    id: 'anika',
    name: 'Anika',
    blurb: 'Dances through every disaster, loudly.',
    toneId: 'brown',
    features: { faceWidth: 0.99, jawSoftness: 0.5, eyeSize: 1.05, eyeTilt: 4, lidFold: 1, noseWidth: 1.08, lipFullness: 1.1, browThickness: 1.12, eyeSpacing: 1.0, browArch: 1.0 },
    hairType: 'curly',
    hairColorId: 'espresso',
    eye: { iris: '#7A4624', irisDeep: '#43230F', irisLight: '#C0803F' },
  },
  {
    id: 'imani',
    name: 'Imani',
    blurb: 'Says what everyone is thinking, then fixes it with flair.',
    toneId: 'black',
    features: { faceWidth: 1.06, jawSoftness: 0.6, eyeSize: 1.06, eyeTilt: 3, lidFold: 0.75, noseWidth: 1.18, lipFullness: 1.22, browThickness: 1.05, eyeSpacing: 1.02, browArch: 1.1 },
    hairType: 'coily',
    hairColorId: 'ink',
    eye: { iris: '#4A2C1E', irisDeep: '#24120B', irisLight: '#8A5A3C' },
  },
];

export function getGirl(id: string): Girl {
  const girl = GIRLS.find((g) => g.id === id);
  if (!girl) throw new Error(`Unknown girl: ${id}`);
  return girl;
}

/** The girl the art test shows. The demo controls can swap her skin tone and hair type. */
export const ART_TEST_GIRL = 'anika';
