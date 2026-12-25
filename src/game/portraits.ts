/**
 * Whole pictures made from the same layers the game uses: her at the wheel, her full figure, the
 * scenery, the before-and-after photo. No Pixi: these are used by the screens around the makeover.
 *
 * @author Krish Kowli
 */
import { composeInner, getLayerDef } from '../art/rig';
import type { Strip } from '../art/scenes/drive';
import { CAR_BOX, DRIVER, spinningHub } from '../art/scenes/garage';
import { svgDocument } from '../art/svg';
import type { Girl, LayerId, Point, Rect } from '../art/types';
import { SCENE_BASE } from '../data/steps';
import { contextFor, layersIn, type Makeover } from './look';
import { rasterizeSvg } from './rasterize';

/** A picture and where it sits on the 900 x 1200 stage. */
export interface Art {
  box: Rect;
  svg: (widthPx: number) => string;
}

const FRESH: Makeover = { done: [], skipped: [], choices: {} };
const STAGE_BOX: Rect = { x: 0, y: 0, w: 900, h: 1200 };
/** Her chin on the face rig, where the head is pinned to a body or a car. */
const RIG_CHIN = { x: 450, y: 784 };

export const badDaySvg = (girl: Girl, widthPx: number, view: Rect = STAGE_BOX): string => svgDocument(composeInner(contextFor(girl, FRESH, `b${girl.id}`), SCENE_BASE.face), view, widthPx);

/** Her car with her in it. */
export function drivingArt(girl: Girl, m: Makeover): Art {
  const ctx = contextFor(girl, m, 'd');
  const { chin, scale } = DRIVER[ctx.car.style];
  const head = `<g transform="translate(${chin.x - RIG_CHIN.x * scale} ${chin.y - RIG_CHIN.y * scale}) scale(${scale})">${composeInner({ ...ctx, uid: 'dh' }, ctx.headLayers)}</g>`;
  const top = Math.min(CAR_BOX.y, Math.floor(chin.y - 800 * scale));
  const box = { x: CAR_BOX.x, y: top, w: CAR_BOX.w, h: CAR_BOX.y + CAR_BOX.h - top };
  const inner = getLayerDef('carBack').build(ctx) + head + getLayerDef('carFront').build(ctx);
  return { box, svg: (w) => svgDocument(inner, box, w) };
}

/** The turning middle of a wheel, where the two wheels are, and their radius. */
export function wheelArt(girl: Girl, m: Makeover): { art: Art; at: readonly Point[]; r: number } {
  const { box, markup, at, r } = spinningHub(contextFor(girl, m, 'w'));
  return { art: { box, svg: (w) => svgDocument(markup, box, w) }, at, r };
}

/** Her, dressed, on nothing. */
export function figureArt(girl: Girl, m: Makeover): Art {
  const inner = composeInner(contextFor(girl, m, 'f'), layersIn('figure', m).filter((l) => l !== 'roomBg'));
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

// The photo ---------------------------------------------------------------------------------------

export const PHOTO = { w: 1080, h: 1350 } as const;
const FONT = "ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, sans-serif";
const INK = '#4a3355';

function polaroid(g: CanvasRenderingContext2D, pic: HTMLCanvasElement, at: { x: number; y: number }, turn: number, caption: string, tape: string): void {
  const { width: w, height: h } = pic;
  const edge = 22;
  g.save();
  g.translate(at.x, at.y);
  g.rotate((turn * Math.PI) / 180);
  g.shadowColor = 'rgba(70, 35, 90, 0.35)';
  g.shadowBlur = 34;
  g.shadowOffsetY = 14;
  g.fillStyle = '#fffdf8';
  g.fillRect(-w / 2 - edge, -h / 2 - edge, w + edge * 2, h + edge * 2 + 86);
  g.shadowColor = 'transparent';
  g.drawImage(pic, -w / 2, -h / 2);
  g.fillStyle = INK;
  g.font = `700 44px ${FONT}`;
  g.fillText(caption, 0, h / 2 + edge + 34);
  g.translate(0, -h / 2 - edge);
  g.rotate(-0.05);
  g.fillStyle = tape;
  g.fillRect(-74, -22, 148, 44);
  g.restore();
}

/** The before-and-after photo to keep. */
export async function takePhoto(girl: Girl, m: Makeover): Promise<HTMLCanvasElement> {
  const w = 460;
  const h = 613;
  const after = svgDocument(composeInner(contextFor(girl, m, 'p'), layersIn('figure', m)), { x: 285, y: 40, w: 330, h: 440 }, w);
  const [bad, good] = await Promise.all([rasterizeSvg(badDaySvg(girl, w, { x: 60, y: 30, w: 780, h: 1040 }), w, h), rasterizeSvg(after, w, h)]);
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO.w;
  canvas.height = PHOTO.h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('No 2D canvas');
  const sky = g.createLinearGradient(0, 0, 0, PHOTO.h);
  sky.addColorStop(0, '#ffd9e4');
  sky.addColorStop(1, '#cdbcf0');
  g.fillStyle = sky;
  g.fillRect(0, 0, PHOTO.w, PHOTO.h);
  g.fillStyle = 'rgba(255, 255, 255, 0.4)';
  for (let i = 0; i < 46; i++) {
    g.beginPath();
    g.arc((i * 263) % PHOTO.w, (i * 419) % PHOTO.h, 5 + (i % 4) * 4, 0, Math.PI * 2);
    g.fill();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = INK;
  g.font = `800 76px ${FONT}`;
  g.fillText(`${girl.name}’s very bad day`, PHOTO.w / 2, 104);
  polaroid(g, bad, { x: 292, y: 540 }, -5, 'Before', 'rgba(143, 211, 200, 0.85)');
  polaroid(g, good, { x: 786, y: 720 }, 4, 'After', 'rgba(255, 178, 122, 0.85)');
  g.fillStyle = '#d8406c';
  g.font = `800 60px ${FONT}`;
  g.fillText('had a very good ending', PHOTO.w / 2, PHOTO.h - 88);
  return canvas;
}
