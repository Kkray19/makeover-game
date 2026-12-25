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
    features: { faceWidth: 0.95, jawSoftness: 0.8, jawWidth: 0.86, chinDrop: 2, chinWidth: 0.05, eyeSize: 1.08, eyeTilt: 1, lidFold: 1, noseWidth: 0.91, noseLength: -5, lipFullness: 0.9, browThickness: 0.82, eyeSpacing: 1.0, browArch: 1.15 },
    hairType: 'straight',
    hairStyle: { part: 'right', length: 0.86, fringe: true },
    smile: { open: 0.75, width: 1.18, lift: 20, tilt: 0 },
    hairColorId: 'strawberry',
    eye: { iris: '#5E8B6A', irisDeep: '#355E49', irisLight: '#A8D1A0' },
  },
  {
    id: 'tessa',
    name: 'Tessa',
    blurb: 'Chaotic good. Phone at 2%, hair at "electric".',
    toneId: 'tan-white',
    features: { faceWidth: 0.99, jawSoftness: 0.15, jawWidth: 1.04, chinDrop: 0, chinWidth: 0.45, eyeSize: 0.96, eyeTilt: 3, lidFold: 0.9, noseWidth: 0.96, noseLength: 3, lipFullness: 1.02, browThickness: 1.25, eyeSpacing: 0.96, browArch: 0.65 },
    hairType: 'curly',
    hairStyle: { part: 'right', length: 0.84, fringe: true },
    smile: { open: 0.4, width: 1.27, lift: 20, tilt: 0.45 },
    hairColorId: 'chestnut',
    eye: { iris: '#8B5A33', irisDeep: '#5B3419', irisLight: '#D09A5E' },
  },
  {
    id: 'hana',
    name: 'Hana',
    blurb: 'Plans everything, except this exact Tuesday.',
    toneId: 'asian',
    features: { faceWidth: 1.07, jawSoftness: 1, jawWidth: 1.08, chinDrop: -14, chinWidth: 0.55, eyeSize: 1.03, eyeTilt: 1, lidFold: 0.35, noseWidth: 0.9, noseLength: -3, lipFullness: 0.96, browThickness: 0.98, eyeSpacing: 1.0, browArch: 0.72 },
    hairType: 'straight',
    hairStyle: { part: 'left', length: 1.12, fringe: false },
    smile: { open: 0.55, width: 1.3, lift: 22, tilt: 0 },
    hairColorId: 'black-silk',
    eye: { iris: '#5A3A28', irisDeep: '#2D1A10', irisLight: '#9A6A48' },
  },
  {
    id: 'anika',
    name: 'Anika',
    blurb: 'Dances through every disaster, loudly.',
    toneId: 'brown',
    features: { faceWidth: 0.97, jawSoftness: 0.6, jawWidth: 0.96, chinDrop: 12, chinWidth: 0.3, eyeSize: 1.06, eyeTilt: 5, lidFold: 1, noseWidth: 1.05, noseLength: 7, lipFullness: 1.12, browThickness: 1.14, eyeSpacing: 1.0, browArch: 1.1 },
    hairType: 'curly',
    hairStyle: { part: 'left', length: 1.12, fringe: false },
    smile: { open: 0.6, width: 1.3, lift: 21, tilt: 0.25 },
    hairColorId: 'espresso',
    eye: { iris: '#7A4624', irisDeep: '#43230F', irisLight: '#C0803F' },
  },
  {
    id: 'imani',
    name: 'Imani',
    blurb: 'Says what everyone is thinking, then fixes it with flair.',
    toneId: 'black',
    features: { faceWidth: 1.07, jawSoftness: 0.75, jawWidth: 0.98, chinDrop: -2, chinWidth: 0.8, eyeSize: 1.08, eyeTilt: 3, lidFold: 0.75, noseWidth: 1.22, noseLength: 0, lipFullness: 1.24, browThickness: 1.02, eyeSpacing: 1.03, browArch: 1.45 },
    hairType: 'coily',
    hairStyle: { part: 'right', length: 1, fringe: false },
    smile: { open: 1, width: 1.32, lift: 21, tilt: 0 },
    hairColorId: 'ink',
    eye: { iris: '#4A2C1E', irisDeep: '#24120B', irisLight: '#8A5A3C' },
  },
];

export function getGirl(id: string): Girl {
  const girl = GIRLS.find((g) => g.id === id);
  if (!girl) throw new Error(`Unknown girl: ${id}`);
  return girl;
}

/**
 * Who can be picked today. Milestone 2 is one girl from start to finish; the art and the steps are
 * data, so opening up the others is a matter of testing them and adding their ids here.
 */
export const PLAYABLE: readonly string[] = ['anika'];
export const isPlayable = (id: string): boolean => PLAYABLE.includes(id);

/** The girl the gallery uses to show one face in many looks. */
export const GALLERY_GIRL = 'anika';
