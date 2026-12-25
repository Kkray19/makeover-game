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
import { complexionLayers } from './layers/complexion';
import { eyebagLayers } from './layers/eyebags';
import { eyeMakeupLayers } from './layers/eyeMakeup';
import { eyeLayers } from './layers/eyes';
import { faceMakeupLayers } from './layers/faceMakeup';
import { hairLayers } from './layers/hair';
import { lipLinerLayers } from './layers/lipLiner';
import { lipLayers } from './layers/lips';
import { mustacheLayers } from './layers/mustache';
import { noseLayers } from './layers/nose';
import { pimpleLayers } from './layers/pimples';
import { skinLayers } from './layers/skin';
import { spaFaceLayers } from './layers/spaFace';
import { armsLayers } from './scenes/arms';
import { feetLayers } from './scenes/feet';
import { figureLayers, headLayers } from './scenes/figure';
import { garageLayers } from './scenes/garage';
import { garmentLayers } from './scenes/garments';
import { handsLayers } from './scenes/hands';
import { legsLayers } from './scenes/legs';
import { meetLayers } from './scenes/meet';
import { svgDocument } from './svg';
import type { Accessory, ArtContext, CarLook, Girl, HairPalette, HairStyle, HairType, LayerDef, LayerId, NailLook, Outfit, Pose, Rect, RigPreset, SceneId } from './types';
import { getHairColor } from '../data/hairColors';
import { getLipstick } from '../data/lipsticks';
import { getBlush, getConcealer, getFoundation, getShadowPalette } from '../data/makeup';
import { getPolish, NAIL_ARTS } from '../data/nails';
import { getBag, getJewelry, getOutfit, getShoes } from '../data/outfits';
import { getTone } from '../data/skinTones';
import { mix } from './color';

export interface RigOptions {
  /** Override the girl's skin tone (art-test demo). */
  toneId?: string;
  /** Override the girl's hair type (art-test demo). */
  hairType?: HairType;
  hairColorId?: string;
  /** Dyed hair: wins over `hairColorId`. */
  hairPalette?: HairPalette;
  /** A haircut other than her own finished one. */
  hairStyle?: HairStyle;
  lipstickId?: string;
  /** No lipstick yet: her smile keeps its natural colour. */
  bareLips?: boolean;
  /** Lip liner and gloss: on by default, off when the player skipped them. */
  lined?: boolean;
  glossy?: boolean;
  foundationId?: string;
  concealerId?: string;
  blushId?: string;
  shadowId?: string;
  polishId?: string;
  nailArt?: NailLook['art'];
  outfit?: Outfit & { car: CarLook };
  shoes?: Accessory;
  bag?: Accessory;
  jewelry?: Accessory;
  headLayers?: readonly LayerId[];
  pose?: Pose;
  /** SVG id prefix; give each rig in one document its own. */
  uid?: string;
}

export const ROBE = { base: '#F6F0E8', shade: '#DCD0C2', trim: '#8FD3C8' } as const;

export function makeContext(girl: Girl, opts: RigOptions = {}): ArtContext {
  const tone = getTone(opts.toneId ?? girl.toneId);
  const palette = opts.hairPalette ?? getHairColor(opts.hairColorId ?? girl.hairColorId).palette;
  const lipstick = getLipstick(opts.lipstickId ?? tone.makeup.lipstickId);
  const shadow = getShadowPalette(opts.shadowId);
  const polish = getPolish(opts.polishId);
  const { car, ...outfit } = opts.outfit ?? getOutfit();
  return {
    uid: opts.uid ?? 'g',
    geo: makeGeometry(girl.features, girl.smile),
    skin: tone.palette,
    hair: { ...palette, type: opts.hairType ?? girl.hairType, style: opts.hairStyle ?? girl.hairStyle },
    eye: girl.eye,
    robe: { ...ROBE },
    lipstick: opts.bareLips ? tone.palette.lip : lipstick.color,
    lipLiner: lipstick.color,
    lined: opts.lined ?? true,
    glossy: opts.glossy ?? true,
    makeup: {
      foundation: getFoundation(opts.foundationId).color(tone),
      concealer: getConcealer(opts.concealerId).color(tone),
      bronzer: mix(tone.palette.shade, '#C2703A', 0.35),
      blush: getBlush(opts.blushId).color(tone),
      shadow: shadow.base(tone),
      shadowCrease: shadow.crease(tone),
      shadowLid: shadow.lid(tone),
      shimmer: shadow.shimmer(tone),
      liner: tone.makeup.liner,
    },
    nails: { color: polish.color, accent: polish.accent, art: opts.nailArt ?? NAIL_ARTS[0]?.id ?? 'hearts' },
    outfit,
    shoes: opts.shoes ?? getShoes(),
    bag: opts.bag ?? getBag(),
    jewelry: opts.jewelry ?? getJewelry(),
    car,
    pose: opts.pose ?? 'stand',
    headLayers: opts.headLayers ?? PRESET_LAYERS.finished.filter((l) => l !== 'bg' && l !== 'body'),
  };
}

const byDepth = (defs: readonly LayerDef[]): readonly LayerDef[] => [...defs].sort((a, b) => a.z - b.z);

/** Every layer of the face scene, sorted back to front. */
export const LAYER_DEFS: readonly LayerDef[] = byDepth([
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
  ...lipLinerLayers,
  ...spaFaceLayers,
  ...complexionLayers,
]);

/** Every scene's layers, back to front. All scenes share the 900 x 1200 stage. */
export const SCENE_LAYERS: Record<SceneId, readonly LayerDef[]> = {
  face: LAYER_DEFS,
  arms: byDepth(armsLayers),
  legs: byDepth(legsLayers),
  hands: byDepth(handsLayers),
  feet: byDepth(feetLayers),
  figure: byDepth([...figureLayers, ...garmentLayers, ...headLayers((ctx, ids) => composeInner(ctx, ids))]),
  garage: byDepth(garageLayers),
  meet: byDepth(meetLayers),
};

const ALL_LAYERS = new Map<LayerId, LayerDef>(Object.values(SCENE_LAYERS).flatMap((defs) => defs.map((d) => [d.id, d] as const)));

export function getLayerDef(id: LayerId): LayerDef {
  const def = ALL_LAYERS.get(id);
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
    'shadowBase',
    'shadowCrease',
    'shadowLid',
    'shadowShimmer',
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
  return [...ALL_LAYERS.values()]
    .filter((l) => wanted.has(l.id))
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
