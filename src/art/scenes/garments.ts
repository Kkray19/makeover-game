/**
 * Placeholder: clothes, shoes, bags and jewelry on the full figure.
 *
 * @author Krish Kowli
 */
import { FIGURE } from '../figure';
import { slab } from '../layers/common';
import type { LayerDef } from '../types';

export const garmentLayers: LayerDef[] = [
  { id: 'figShoes', z: 32, bounds: () => ({ x: 390, y: 1060, w: 120, h: 95 }), build: (c) => slab(FIGURE.left.foot, c.shoes.color) + slab(FIGURE.right.foot, c.shoes.color), uses: (c) => c.shoes },
  { id: 'figOutfit', z: 45, bounds: () => ({ x: 300, y: 320, w: 300, h: 600 }), build: (c) => `<path d="${FIGURE.torso.d}" fill="${c.outfit.main}"/>` + slab({ x: 340, y: 610, w: 220, h: 260 }, c.outfit.second), uses: (c) => c.outfit },
  { id: 'figJewelry', z: 65, bounds: () => ({ x: 360, y: 220, w: 180, h: 160 }), build: (c) => slab({ x: 420, y: 330, w: 60, h: 14 }, c.jewelry.color), uses: (c) => c.jewelry },
  { id: 'figBag', z: 80, bounds: () => ({ x: 540, y: 640, w: 140, h: 200 }), build: (c) => slab({ x: 552, y: 700, w: 90, h: 80 }, c.bag.color), uses: (c) => c.bag },
];
