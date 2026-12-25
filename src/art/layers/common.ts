/**
 * Layer-building helpers shared by the layer modules.
 *
 * @author Krish Kowli
 */
import { STAGE } from '../geometry';
import type { Rect } from '../types';

/** The whole stage. */
export const FULL_STAGE: Rect = { x: 0, y: 0, w: STAGE.w, h: STAGE.h };

/** Head, ears and neck. */
export const HEAD_AREA: Rect = { x: 150, y: 170, w: 600, h: 830 };

/** The face only (no neck): forehead to chin, ear to ear, with margin. */
export const FACE_AREA: Rect = { x: 170, y: 190, w: 560, h: 640 };

/** Placeholder art: flat translucent shapes that keep the game playable until a layer is drawn. */
export const blob = (r: Rect, fill: string, opacity = 0.6): string =>
  `<ellipse cx="${r.x + r.w / 2}" cy="${r.y + r.h / 2}" rx="${r.w / 2 - 2}" ry="${r.h / 2 - 2}" fill="${fill}" fill-opacity="${opacity}"/>`;
export const slab = (r: Rect, fill: string, opacity = 1): string =>
  `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="20" fill="${fill}" fill-opacity="${opacity}"/>`;
