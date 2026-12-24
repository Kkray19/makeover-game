/**
 * The character rig: builds an `ArtContext` from a girl's data, owns the layer registry and
 * draw order, and composes layers into one SVG for previews. The game rasterizes each layer on its
 * own (see `game/rasterize.ts`); this file never touches Pixi or the DOM.
 *
 * @author Krish Kowli
 */
import { makeGeometry, STAGE } from './geometry';
import { backgroundLayers } from './layers/background';
import { bodyLayers } from './layers/body';
import { browLayers } from './layers/brows';
import { eyebagLayers } from './layers/eyebags';
import { eyeMakeupLayers } from './layers/eyeMakeup';
import { eyeLayers } from './layers/eyes';
import { faceMakeupLayers } from './layers/faceMakeup';
import { hairLayers } from './layers/hair';
import { lipLayers } from './layers/lips';
import { mustacheLayers } from './layers/mustache';
import { noseLayers } from './layers/nose';
import { pimpleLayers } from './layers/pimples';
import { skinLayers } from './layers/skin';
import { svgDocument } from './svg';
import type { ArtContext, Girl, HairType, LayerDef, LayerId, Rect, RigPreset } from './types';
import { getHairColor } from '../data/hairColors';
import { getLipstick } from '../data/lipsticks';
import { getTone } from '../data/skinTones';

export interface RigOptions {
  /** Override the girl's skin tone (art-test demo). */
  toneId?: string;
  /** Override the girl's hair type (art-test demo). */
  hairType?: HairType;
  hairColorId?: string;
  lipstickId?: string;
  /** SVG id prefix; give each rig in one document its own. */
  uid?: string;
}

export const ROBE = { base: '#F6F0E8', shade: '#DCD0C2', trim: '#8FD3C8' } as const;

export function makeContext(girl: Girl, opts: RigOptions = {}): ArtContext {
  const tone = getTone(opts.toneId ?? girl.toneId);
  const hairColor = getHairColor(opts.hairColorId ?? girl.hairColorId);
  const lipstick = getLipstick(opts.lipstickId ?? tone.makeup.lipstickId);
  return {
    uid: opts.uid ?? 'g',
    geo: makeGeometry(girl.features, girl.smile),
    skin: tone.palette,
    hair: { ...hairColor.palette, type: opts.hairType ?? girl.hairType, style: girl.hairStyle },
    eye: girl.eye,
    robe: { ...ROBE },
    lipstick: lipstick.color,
    makeup: { blush: tone.makeup.blush, shadow: tone.makeup.shadow, liner: tone.makeup.liner },
  };
}

/** Every layer, sorted back to front. */
export const LAYER_DEFS: readonly LayerDef[] = [
  ...backgroundLayers,
  ...hairLayers,
  ...skinLayers,
  ...noseLayers,
  ...bodyLayers,
  ...faceMakeupLayers,
  ...eyebagLayers,
  ...pimpleLayers,
  ...mustacheLayers,
  ...eyeMakeupLayers,
  ...eyeLayers,
  ...browLayers,
  ...lipLayers,
].sort((a, b) => a.z - b.z);

export function getLayerDef(id: LayerId): LayerDef {
  const def = LAYER_DEFS.find((l) => l.id === id);
  if (!def) throw new Error(`Unknown layer: ${id}`);
  return def;
}

/** Which layers are visible in each look. The tools reveal "after" layers over "before" layers. */
export const PRESET_LAYERS: Record<RigPreset, readonly LayerId[]> = {
  messy: [
    'bg',
    'hairBackWild',
    'skin',
    'nose',
    'body',
    'eyebags',
    'pimples',
    'mustache',
    'eyes',
    'browsMessy',
    'lipsBare',
    'hairFrontWild',
  ],
  finished: [
    'bg',
    'hairBackStyled',
    'skin',
    'nose',
    'body',
    'contour',
    'blush',
    'highlight',
    'eyeshadow',
    'eyesHappy',
    'eyeliner',
    'lashes',
    'browsClean',
    'lipsSmile',
    'hairFrontStyled',
  ],
};

export interface ComposeOptions {
  /** Output width in px (height follows the view). Default 900. */
  width?: number;
  /** Region of the stage to show. Default the whole stage. */
  view?: Rect;
  /** Optional flat background colour behind everything. */
  background?: string;
}

/** The given layers stacked in z order as inner SVG markup (no `<svg>` root). */
export function composeInner(ctx: ArtContext, ids: readonly LayerId[]): string {
  const wanted = new Set<LayerId>(ids);
  return LAYER_DEFS.filter((l) => wanted.has(l.id))
    .map((l) => `<g id="${ctx.uid}-layer-${l.id}">${l.build(ctx)}</g>`)
    .join('');
}

/** One SVG with the given layers stacked in z order. */
export function composeSvg(ctx: ArtContext, ids: readonly LayerId[], opts: ComposeOptions = {}): string {
  const view = opts.view ?? { x: 0, y: 0, w: STAGE.w, h: STAGE.h };
  const bg = opts.background ? `<rect x="${view.x}" y="${view.y}" width="${view.w}" height="${view.h}" fill="${opts.background}"/>` : '';
  return svgDocument(bg + composeInner(ctx, ids), view, opts.width ?? STAGE.w);
}

/** One layer as its own SVG sized to its bounds at `scale` px per stage px. */
export function layerSvg(ctx: ArtContext, def: LayerDef, scale: number): { svg: string; bounds: Rect } {
  const bounds = def.bounds(ctx);
  return { svg: svgDocument(def.build(ctx), bounds, bounds.w * scale), bounds };
}
