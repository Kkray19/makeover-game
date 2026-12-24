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
