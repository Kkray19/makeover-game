/**
 * Placeholder: the scenery that scrolls past on the drive. Every strip repeats sideways without a seam.
 *
 * @author Krish Kowli
 */
import { slab } from '../layers/common';
import type { ArtContext } from '../types';

export interface Strip {
  id: string;
  /** Width of one repeat, and height, in stage px. */
  w: number;
  h: number;
  /** Top edge on the 900 x 1200 stage. */
  y: number;
  /** Scroll speed as a fraction of the road's speed: far things move slowly. */
  speed: number;
  /** Markup in the strip's own box, 0..w by 0..h. The left and right edges must match. */
  build: (ctx: ArtContext) => string;
}

export const DRIVE_STRIPS: readonly Strip[] = [
  { id: 'sky', w: 1200, h: 800, y: 0, speed: 0.02, build: () => slab({ x: 0, y: 0, w: 1200, h: 800 }, '#FFD9C2') },
  { id: 'hills', w: 1200, h: 300, y: 480, speed: 0.2, build: () => slab({ x: 100, y: 60, w: 700, h: 240 }, '#C6B0DE') },
  { id: 'town', w: 1500, h: 420, y: 430, speed: 0.5, build: () => [0, 1, 2, 3, 4].map((i) => slab({ x: 60 + i * 290, y: 80 + (i % 3) * 60, w: 200, h: 340 }, ['#F2A9B7', '#9FD8CF', '#FFD58F', '#C3B2EA', '#F6B99B'][i] ?? '#fff')).join('') },
  { id: 'road', w: 1200, h: 420, y: 780, speed: 1, build: () => slab({ x: 0, y: 40, w: 1200, h: 380 }, '#7C6F8E') + slab({ x: 100, y: 200, w: 200, h: 14 }, '#fff') + slab({ x: 700, y: 200, w: 200, h: 14 }, '#fff') },
];

/** Where the car's box bottom edge (the wheels) sits on the stage while driving. */
export const ROAD_Y = 960;
