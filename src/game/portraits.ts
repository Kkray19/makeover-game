/**
 * Whole pictures made from the same layers the game uses: her at the wheel, her full figure, the
 * scenery. No Pixi: these are used by the screens around the makeover. The photo is in `photo.ts`.
 *
 * @author Krish Kowli
 */
import { composeInner, getLayerDef } from '../art/rig';
import type { Strip } from '../art/scenes/drive';
import { driver } from '../art/scenes/driver';
import { CAR_BOX, spinningHub } from '../art/scenes/garage';
import { svgDocument } from '../art/svg';
import type { ArtContext, Girl, LayerId, Point, Pose, Rect } from '../art/types';
import { SCENE_BASE } from '../data/steps';
import { contextFor, layersIn, type Makeover } from './look';

/** A picture and where it sits on the 900 x 1200 stage. */
export interface Art {
  box: Rect;
  svg: (widthPx: number) => string;
}

const FRESH: Makeover = { done: [], skipped: [], choices: {} };
const STAGE_BOX: Rect = { x: 0, y: 0, w: 900, h: 1200 };

export const badDaySvg = (girl: Girl, widthPx: number, view: Rect = STAGE_BOX): string => svgDocument(composeInner(contextFor(girl, FRESH, `b${girl.id}`), SCENE_BASE.face), view, widthPx);

/** Her car with her in it. */
export function drivingArt(girl: Girl, m: Makeover): Art {
  const ctx: ArtContext = { ...contextFor(girl, m, 'd'), pose: 'drive' };
  const { inside, outside, top } = driver(ctx);
  const y = Math.min(CAR_BOX.y, top);
  const box = { x: CAR_BOX.x, y, w: CAR_BOX.w, h: CAR_BOX.y + CAR_BOX.h - y };
  const inner = getLayerDef('carBack').build(ctx) + inside + getLayerDef('carFront').build(ctx) + outside;
  return { box, svg: (w) => svgDocument(inner, box, w) };
}

/** The turning middle of a wheel, where the two wheels are, and their radius. */
export function wheelArt(girl: Girl, m: Makeover): { art: Art; at: readonly Point[]; r: number } {
  const { box, markup, at, r } = spinningHub(contextFor(girl, m, 'w'));
  return { art: { box, svg: (w) => svgDocument(markup, box, w) }, at, r };
}

/** Her, dressed, on nothing. */
export function figureArt(girl: Girl, m: Makeover, pose: Pose = 'stand'): Art {
  const inner = composeInner({ ...contextFor(girl, m, `f${pose}`), pose }, layersIn('figure', m).filter((l) => l !== 'roomBg'));
  return { box: STAGE_BOX, svg: (w) => svgDocument(inner, STAGE_BOX, w) };
}

/** One layer on its own, cut to its bounds. */
export function layerArt(girl: Girl, m: Makeover, id: LayerId): Art {
  const ctx = contextFor(girl, m, 'l');
  const def = getLayerDef(id);
  const box = def.bounds(ctx);
  return { box, svg: (w) => svgDocument(def.build(ctx), box, w) };
}

/** One repeat of a scenery strip. */
export function stripArt(girl: Girl, m: Makeover, strip: Strip): Art {
  const ctx = contextFor(girl, m, `s${strip.id}`);
  return { box: { x: 0, y: strip.y, w: strip.w, h: strip.h }, svg: (w) => svgDocument(strip.build(ctx), { x: 0, y: 0, w: strip.w, h: strip.h }, w) };
}
