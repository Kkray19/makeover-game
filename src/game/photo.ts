/**
 * The picture to keep and send: a snapshot of her bad day, the two of them on the terrace, and her
 * finished nails, stuck on one page. Drawn on a plain canvas, so it saves as a normal picture. It is
 * composed to be read at 320 px wide, which is how a friend sees it.
 *
 * @author Krish Kowli
 */
import { composeInner } from '../art/rig';
import { HER_SPOT } from '../art/scenes/meet';
import { svgDocument } from '../art/svg';
import type { Girl, Rect } from '../art/types';
import { contextFor, layersIn, type Makeover } from './look';
import { badDaySvg, figureArt, layerArt, type Art } from './portraits';
import { rasterizeSvg } from './rasterize';

export const PHOTO = { w: 1080, h: 1350 } as const;
const FONT = "ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, sans-serif";
const INK = '#3d2550';

/** The part of the terrace that goes in the big picture: both of them, hair to shoes. */
const TERRACE: Rect = { x: 86, y: 54, w: 728, h: 1100 };
/** Her head and shoulders on the bad day, and three finished fingertips. */
const BAD_DAY: Rect = { x: 60, y: 30, w: 780, h: 1040 };
const FINGERTIPS: Rect = { x: 214, y: 170, w: 480, h: 480 };

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('No 2D canvas');
  return [canvas, g];
}

/** The two of them, the way the meeting ends. */
async function terrace(girl: Girl, m: Makeover): Promise<HTMLCanvasElement> {
  const [canvas, g] = canvasOf(TERRACE.w, TERRACE.h);
  const { x, y, scale } = HER_SPOT;
  const draw = ({ svg, box }: Art, k = 1): Promise<HTMLCanvasElement> => rasterizeSvg(svg(box.w * k), box.w * k, box.h * k);
  const [back, him, front] = [layerArt(girl, m, 'meetBg'), layerArt(girl, m, 'loveSmitten'), layerArt(girl, m, 'meetFront')];
  const [backPic, himPic, herPic, frontPic] = await Promise.all([draw(back), draw(him), draw(figureArt(girl, m, 'meet'), scale), draw(front)]);
  g.translate(-TERRACE.x, -TERRACE.y);
  g.drawImage(backPic, back.box.x, back.box.y);
  // Her shadow, which the terrace leaves to whoever places her.
  g.save();
  g.translate(x + 450 * scale, y + 1136 * scale);
  g.scale(1, 0.16);
  const shade = g.createRadialGradient(0, 0, 0, 0, 0, 135);
  shade.addColorStop(0, 'rgba(62, 34, 84, 0.5)');
  shade.addColorStop(1, 'rgba(62, 34, 84, 0)');
  g.fillStyle = shade;
  g.fillRect(-135, -135, 270, 270);
  g.restore();
  g.drawImage(himPic, him.box.x, him.box.y);
  g.drawImage(herPic, x, y);
  g.drawImage(frontPic, front.box.x, front.box.y);
  return canvas;
}

/** A print with a white edge, stuck to the page. `foot` is the strip its caption sits on. */
function print(g: CanvasRenderingContext2D, pic: HTMLCanvasElement, at: { x: number; y: number }, turn: number, edge: number, foot = { h: 0, text: '' }): void {
  const { width: w, height: h } = pic;
  g.save();
  g.translate(at.x, at.y);
  g.rotate((turn * Math.PI) / 180);
  g.shadowColor = 'rgba(70, 35, 90, 0.38)';
  g.shadowBlur = 30;
  g.shadowOffsetY = 12;
  g.fillStyle = '#fffdf8';
  g.beginPath();
  // Phones from before iOS 16 cannot draw rounded corners this way.
  const card = [-w / 2 - edge, -h / 2 - edge, w + edge * 2, h + edge * 2 + foot.h] as const;
  if ('roundRect' in g) g.roundRect(...card, 8);
  else (g as CanvasRenderingContext2D).rect(...card);
  g.fill();
  g.shadowColor = 'transparent';
  g.drawImage(pic, -w / 2, -h / 2);
  g.fillStyle = INK;
  g.font = `800 ${Math.round(foot.h * 0.86)}px ${FONT}`;
  g.fillText(foot.text, 0, h / 2 + edge * 0.6 + foot.h / 2);
  g.restore();
}

/** A strip of tape, with a word on it if there is one. */
function tape(g: CanvasRenderingContext2D, x: number, y: number, turn: number, color: string, text = ''): void {
  const w = text ? 156 : 124;
  g.save();
  g.translate(x, y);
  g.rotate((turn * Math.PI) / 180);
  g.fillStyle = color;
  g.fillRect(-w / 2, -24, w, 48);
  g.fillStyle = INK;
  g.font = `800 40px ${FONT}`;
  g.fillText(text, 0, 1);
  g.restore();
}

/** One line of the title, as big as it goes without leaving the page. */
function titleLine(g: CanvasRenderingContext2D, text: string, y: number, size: number): void {
  g.font = `800 ${size}px ${FONT}`;
  const fit = Math.min(1, (PHOTO.w - 90) / g.measureText(text).width);
  g.font = `800 ${Math.floor(size * fit)}px ${FONT}`;
  g.fillText(text, PHOTO.w / 2, y);
}

/** The before-and-after photo to keep. */
export async function takePhoto(girl: Girl, m: Makeover): Promise<HTMLCanvasElement> {
  const bad = { w: 288, h: 384 };
  const tips = { w: 250, h: 250 };
  const nails = svgDocument(composeInner(contextFor(girl, m, 'n'), layersIn('hands', m)), FINGERTIPS, tips.w);
  const [before, after, fingers] = await Promise.all([rasterizeSvg(badDaySvg(girl, bad.w, BAD_DAY), bad.w, bad.h), terrace(girl, m), rasterizeSvg(nails, tips.w, tips.h)]);
  const [canvas, g] = canvasOf(PHOTO.w, PHOTO.h);
  const page = g.createLinearGradient(0, 0, 0, PHOTO.h);
  page.addColorStop(0, '#ffe3ea');
  page.addColorStop(1, '#d3c1f2');
  g.fillStyle = page;
  g.fillRect(0, 0, PHOTO.w, PHOTO.h);
  g.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 46; i++) {
    g.beginPath();
    g.arc((i * 263) % PHOTO.w, (i * 419) % PHOTO.h, 5 + (i % 4) * 4, 0, Math.PI * 2);
    g.fill();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = INK;
  titleLine(g, `${girl.name} had a very bad day`, 66, 68);
  titleLine(g, 'and a very good ending', 142, 68);
  print(g, after, { x: 684, y: 768 }, 0, 16);
  print(g, before, { x: 192, y: 496 }, -5, 16, { h: 52, text: 'Before' });
  print(g, fingers, { x: 170, y: 1062 }, 5, 14, { h: 46, text: '10/10' });
  tape(g, 172, 286, -9, 'rgba(143, 211, 200, 0.9)');
  tape(g, 980, 214, 4, 'rgba(255, 186, 128, 0.96)', 'After');
  return canvas;
}
