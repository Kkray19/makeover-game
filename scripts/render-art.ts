/**
 * Headless art preview: renders the rig to PNG with resvg so artists (and CI-less me) can look at
 * the art without a browser. This is a preview only; the browser is the final judge.
 *
 *   npm run art:render -- --out /tmp/a.png                       one girl, both looks side by side
 *   npm run art:render -- --girl imani --preset finished --out /tmp/a.png
 *   npm run art:render -- --sheet tones --out /tmp/tones.png     all five girls, both looks
 *   npm run art:render -- --sheet hair --out /tmp/hair.png       three hair types on one head
 *   npm run art:render -- --sheet layers --preset messy --out /tmp/layers.png   each layer alone
 *   npm run art:render -- --layers eyes,eyeliner --crop 250,430,400,170 --width 1200 --out /tmp/eyes.png
 *
 *   npm run art:render -- --before arms-shave --out /tmp/x.png   the scene as that step starts (--after: once it is done)
 *   npm run art:render -- --after outfit --choice outfit=picnic-pop,dye=raspberry-fizz --out /tmp/x.png
 *   npm run art:render -- --sheet tools --out /tmp/tools.png     every finger tool (--layers razor,shower to pick)
 *   npm run art:render -- --sheet steps --scene face --out /tmp/s.png   a scene after each of its steps
 *
 * Flags: --girl id, --tone id, --hair straight|curly|coily, --lipstick id, --preset messy|finished,
 * --layers a,b (explicit layer ids), --crop x,y,w,h (stage px), --width px, --bg #hex, --out path.
 *
 * @author Krish Kowli
 */
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { Resvg } from '@resvg/resvg-js';
import { composeInner, LAYER_DEFS, makeContext, PRESET_LAYERS } from '../src/art/rig';
import { STAGE } from '../src/art/geometry';
import type { HairType, LayerId, Rect, RigPreset } from '../src/art/types';
import { GIRLS, getGirl } from '../src/data/girls';
import { SKIN_TONES } from '../src/data/skinTones';
import type { Choices } from '../src/data/choices';
import { getStep, STEPS } from '../src/data/steps';
import { contextFor, layersIn, playedUntil } from '../src/game/look';
import { TOOL_ARTS } from '../src/art/tools';

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a?.startsWith('--')) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[a.slice(2)] = 'true';
      else {
        out[a.slice(2)] = next;
        i++;
      }
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const out = args.out ?? '/tmp/art.png';
const width = Number(args.width ?? 0);
const girl = getGirl(args.girl ?? 'poppy');
const hairType = args.hair as HairType | undefined;
const preset = (args.preset as RigPreset | undefined) ?? undefined;
const bg = args.bg ?? '#ECE6F0';
const crop: Rect | undefined = args.crop
  ? (([x, y, w, h]) => ({ x: x ?? 0, y: y ?? 0, w: w ?? STAGE.w, h: h ?? STAGE.h }))(args.crop.split(',').map(Number))
  : undefined;

/** A grid of cells, each a nested <svg> showing `inner` (markup in stage coordinates). */
function sheet(cells: { inner: string; label?: string }[], cols: number, cellW: number, view: Rect): string {
  const cellH = (cellW * view.h) / view.w;
  const rows = Math.ceil(cells.length / cols);
  const parts = cells.map((c, i) => {
    const x = (i % cols) * cellW;
    const y = Math.floor(i / cols) * cellH;
    return `<svg x="${x}" y="${y}" width="${cellW}" height="${cellH}" viewBox="${view.x} ${view.y} ${view.w} ${view.h}"><rect x="${view.x}" y="${view.y}" width="${view.w}" height="${view.h}" fill="${bg}"/>${c.inner}</svg>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cellW * cols} ${cellH * rows}" width="${cellW * cols}" height="${cellH * rows}">${parts.join('')}</svg>`;
}

/** Encode an RGBA buffer as a PNG (no dependencies: resvg-js cannot crop, so we crop pixels ourselves). */
function encodePng(rgba: Uint8Array, w: number, h: number): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const MAX_PIXELS = 60_000_000;

/**
 * Render a grid of cells. A crop is applied to the pixels of a full-stage render rather than through
 * a tighter viewBox: resvg panics when a clipped or filtered group lies entirely outside the canvas.
 */
function renderSheet(cells: { inner: string }[], cols: number, cellW: number, fitWidth: number): void {
  if (!crop) {
    const svg = sheet(cells, cols, cellW, full);
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: fitWidth }, font: { loadSystemFonts: false } }).render().asPng();
    writeFileSync(out, png);
    console.log(`wrote ${out} (${png.length} bytes)`);
    return;
  }
  const rows = Math.ceil(cells.length / cols);
  const outCellW = Math.max(1, Math.round((fitWidth / cols)));
  let k = outCellW / crop.w;
  const fullW = STAGE.w * k * cols;
  const fullH = STAGE.h * k * rows;
  if (fullW * fullH > MAX_PIXELS) {
    k *= Math.sqrt(MAX_PIXELS / (fullW * fullH));
    console.log(`crop too large for the pixel budget, scaled down to ${(k * crop.w).toFixed(0)} px per cell`);
  }
  const cellFullW = STAGE.w * k;
  const img = new Resvg(sheet(cells, cols, cellFullW, full), {
    fitTo: { mode: 'width', value: Math.round(cellFullW * cols) },
    font: { loadSystemFonts: false },
  }).render();
  const cw = Math.max(1, Math.round(crop.w * k));
  const ch = Math.max(1, Math.round(crop.h * k));
  const cellFullH = STAGE.h * k;
  const outW = cw * cols;
  const outH = ch * rows;
  const buf = new Uint8Array(outW * outH * 4);
  // Read once: resvg's `pixels` getter copies the whole image on every access.
  const pixels = img.pixels;
  cells.forEach((_, i) => {
    const sx = Math.round((i % cols) * cellFullW + crop.x * k);
    const sy = Math.round(Math.floor(i / cols) * cellFullH + crop.y * k);
    for (let y = 0; y < ch; y++) {
      const srcRow = Math.min(img.height - 1, sy + y);
      const src = (srcRow * img.width + Math.min(img.width - cw, sx)) * 4;
      buf.set(pixels.subarray(src, src + cw * 4), (y + Math.floor(i / cols) * ch) * outW * 4 + (i % cols) * cw * 4);
    }
  });
  const png = encodePng(buf, outW, outH);
  writeFileSync(out, png);
  console.log(`wrote ${out} (${png.length} bytes, ${outW}x${outH})`);
}

const full: Rect = { x: 0, y: 0, w: STAGE.w, h: STAGE.h };
const sheetName = args.sheet;
const ids = (p: RigPreset): readonly LayerId[] => (args.layers ? (args.layers.split(',') as LayerId[]) : PRESET_LAYERS[p]);

const choices: Choices = Object.fromEntries((args.choice ?? '').split(',').filter(Boolean).map((c) => c.split('=')));
/** The scene of a step, before or after it, with every earlier step done. */
function moment(stepId: string, after: boolean, uid: string): { inner: string } {
  const m = playedUntil(stepId, after, choices);
  const scene = getStep(stepId).scene;
  return { inner: composeInner(contextFor(girl, m, uid), args.layers ? (args.layers.split(',') as LayerId[]) : layersIn(scene, m)) };
}

if (args.before || args.after) {
  const w = width || (crop ?? full).w;
  renderSheet([moment(args.before ?? args.after ?? '', !args.before, 'm')], 1, w, w);
} else if (sheetName === 'steps') {
  const scene = args.scene ?? 'face';
  const cells = STEPS.filter((s) => s.scene === scene).map((s, i) => moment(s.id, true, `k${i}`));
  renderSheet(cells, Math.min(8, cells.length), 260, width || 260 * Math.min(8, cells.length));
} else if (sheetName === 'tools') {
  const wanted = args.layers?.split(',');
  const list = TOOL_ARTS.filter((t) => !wanted || wanted.includes(t.id));
  const cols = Math.min(6, list.length);
  const cw = 300;
  const parts = list.map((t, i) => {
    const k = Math.min((cw - 20) / t.bounds.w, (cw - 20) / t.bounds.h);
    return `<g transform="translate(${(i % cols) * cw + 10} ${Math.floor(i / cols) * cw + 10}) scale(${k}) translate(${-t.bounds.x} ${-t.bounds.y})">${t.build(`t${i}`, args.tint)}</g>`;
  });
  const W = cols * cw;
  const H = Math.ceil(list.length / cols) * cw;
  const png = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${parts.join('')}</svg>`, { fitTo: { mode: 'width', value: width || W }, font: { loadSystemFonts: false } }).render().asPng();
  writeFileSync(out, png);
  console.log(`wrote ${out}: ${list.map((t) => t.id).join(', ')}`);
} else if (sheetName === 'tones') {
  const presets: RigPreset[] = preset ? [preset] : ['messy', 'finished'];
  const cells = presets.flatMap((p) =>
    GIRLS.map((g, i) => ({ inner: composeInner(makeContext(g, { uid: `${p}${i}`, hairType }), ids(p)) })),
  );
  renderSheet(cells, GIRLS.length, 360, width || 360 * GIRLS.length);
} else if (sheetName === 'hair') {
  const presets: RigPreset[] = preset ? [preset] : ['messy', 'finished'];
  const types: HairType[] = ['straight', 'curly', 'coily'];
  const cells = presets.flatMap((p) =>
    types.map((t) => ({ inner: composeInner(makeContext(girl, { uid: `${p}${t}`, hairType: t, toneId: args.tone }), ids(p)) })),
  );
  renderSheet(cells, types.length, 480, width || 480 * 3);
} else if (sheetName === 'skin-tones') {
  const p = preset ?? 'finished';
  const cells = SKIN_TONES.map((t, i) => ({ inner: composeInner(makeContext(girl, { uid: `t${i}`, toneId: t.id, hairType }), ids(p)) }));
  renderSheet(cells, SKIN_TONES.length, 360, width || 360 * SKIN_TONES.length);
} else if (sheetName === 'layers') {
  const p = preset ?? 'messy';
  const ctx = makeContext(girl, { uid: 'L', hairType, toneId: args.tone });
  const cells = PRESET_LAYERS[p]
    .map((id) => LAYER_DEFS.find((l) => l.id === id))
    .filter((l): l is NonNullable<typeof l> => l !== undefined)
    .map((l) => ({ inner: `<g id="L-only-${l.id}">${l.build(ctx)}</g>` }));
  renderSheet(cells, 4, 300, width || 1200);
} else {
  // Single image: one preset, or both looks side by side when no preset is given.
  const presets: RigPreset[] = preset ? [preset] : ['messy', 'finished'];
  const cells = presets.map((p, i) => ({
    inner: composeInner(makeContext(girl, { uid: `s${i}`, hairType, toneId: args.tone, lipstickId: args.lipstick }), ids(p)),
  }));
  if (cells.length === 1) renderSheet(cells, 1, width || (crop ?? full).w, width || (crop ?? full).w);
  else renderSheet(cells, 2, 600, width || 1200);
}
