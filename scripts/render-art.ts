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
 * Flags: --girl id, --tone id, --hair straight|curly|coily, --lipstick id, --preset messy|finished,
 * --layers a,b (explicit layer ids), --crop x,y,w,h (stage px), --width px, --bg #hex, --out path.
 *
 * @author Krish Kowli
 */
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { composeInner, composeSvg, LAYER_DEFS, makeContext, PRESET_LAYERS } from '../src/art/rig';
import { STAGE } from '../src/art/geometry';
import { svgDocument } from '../src/art/svg';
import type { HairType, LayerId, Rect, RigPreset } from '../src/art/types';
import { GIRLS, getGirl } from '../src/data/girls';
import { SKIN_TONES } from '../src/data/skinTones';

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

function render(svg: string, fitWidth: number): void {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: fitWidth }, font: { loadSystemFonts: false } }).render().asPng();
  writeFileSync(out, png);
  console.log(`wrote ${out} (${png.length} bytes)`);
}

const full: Rect = { x: 0, y: 0, w: STAGE.w, h: STAGE.h };
const view = crop ?? full;
const sheetName = args.sheet;
const ids = (p: RigPreset): readonly LayerId[] => (args.layers ? (args.layers.split(',') as LayerId[]) : PRESET_LAYERS[p]);

if (sheetName === 'tones') {
  const presets: RigPreset[] = preset ? [preset] : ['messy', 'finished'];
  const cells = presets.flatMap((p) =>
    GIRLS.map((g, i) => ({ inner: composeInner(makeContext(g, { uid: `${p}${i}`, hairType }), ids(p)) })),
  );
  render(sheet(cells, GIRLS.length, 360, view), width || 360 * GIRLS.length);
} else if (sheetName === 'hair') {
  const presets: RigPreset[] = preset ? [preset] : ['messy', 'finished'];
  const types: HairType[] = ['straight', 'curly', 'coily'];
  const cells = presets.flatMap((p) =>
    types.map((t) => ({ inner: composeInner(makeContext(girl, { uid: `${p}${t}`, hairType: t, toneId: args.tone }), ids(p)) })),
  );
  render(sheet(cells, types.length, 480, view), width || 480 * 3);
} else if (sheetName === 'skin-tones') {
  const p = preset ?? 'finished';
  const cells = SKIN_TONES.map((t, i) => ({ inner: composeInner(makeContext(girl, { uid: `t${i}`, toneId: t.id, hairType }), ids(p)) }));
  render(sheet(cells, SKIN_TONES.length, 360, view), width || 360 * SKIN_TONES.length);
} else if (sheetName === 'layers') {
  const p = preset ?? 'messy';
  const ctx = makeContext(girl, { uid: 'L', hairType, toneId: args.tone });
  const cells = PRESET_LAYERS[p]
    .map((id) => LAYER_DEFS.find((l) => l.id === id))
    .filter((l): l is NonNullable<typeof l> => l !== undefined)
    .map((l) => ({ inner: `<g id="L-only-${l.id}">${l.build(ctx)}</g>` }));
  render(sheet(cells, 4, 300, view), width || 1200);
} else {
  // Single image: one preset, or both looks side by side when no preset is given.
  const presets: RigPreset[] = preset ? [preset] : ['messy', 'finished'];
  const cells = presets.map((p, i) => ({
    inner: composeInner(makeContext(girl, { uid: `s${i}`, hairType, toneId: args.tone, lipstickId: args.lipstick }), ids(p)),
  }));
  if (cells.length === 1) {
    const ctx = makeContext(girl, { uid: 's0', hairType, toneId: args.tone, lipstickId: args.lipstick });
    render(composeSvg(ctx, ids(presets[0] ?? 'messy'), { view, width: width || view.w, background: bg }), width || view.w);
  } else {
    render(sheet(cells, 2, 600, view), width || 1200);
  }
}
void svgDocument;
