/**
 * From progress to picture. Works out her colours and hair from what the player has really done
 * (hair stays its own colour until it is dyed), which layers that shows, and what one step changes:
 * the engine paints from `from` to `to`. No Pixi in here, so the previews and tests share it.
 *
 * @author Krish Kowli
 */
import { getLayerDef, makeContext } from '../art/rig';
import type { ArtContext, Girl, LayerDef, LayerId, SceneId } from '../art/types';
import { applied, finishStep, visibleLayers, type Progress } from '../core/progress';
import { chosen, optionsFor, type ChoiceKey, type Choices } from '../data/choices';
import { getHairColor } from '../data/hairColors';
import { getCut, getDye, grownOut } from '../data/hairStyles';
import type { NailLook } from '../art/types';
import { getBag, getJewelry, getOutfit, getShoes } from '../data/outfits';
import { SCENE_BASE, STEPS, type StepDef } from '../data/steps';

export interface Makeover extends Progress {
  choices: Choices;
}

/** One layer, ready to draw. Two entries with the same key look exactly the same. */
export interface DrawnLayer {
  key: string;
  def: LayerDef;
  ctx: ArtContext;
}

export const layersIn = (scene: SceneId, m: Progress): LayerId[] => visibleLayers(STEPS, SCENE_BASE[scene], scene, m);

/** Her head without the room, the robe and the wet spray: what the full figure and the driver wear. */
const headOf = (m: Progress): LayerId[] => layersIn('face', m).filter((l) => l !== 'bg' && l !== 'body' && l !== 'dew');

/** Everything the art needs to know about her right now. */
export function contextFor(girl: Girl, m: Makeover, uid = 'g'): ArtContext {
  const pick = (key: ChoiceKey): string => chosen(key, m.choices, girl);
  return makeContext(girl, {
    uid,
    hairStyle: applied(m, 'hair-cut') ? { ...getCut(pick('cut')).style, part: girl.hairStyle.part } : grownOut(girl.hairStyle),
    hairPalette: applied(m, 'hair-color') ? getDye(pick('dye')).palette : getHairColor(girl.hairColorId).palette,
    lipstickId: pick('lipstick'),
    bareLips: m.done.includes('lipstick') && m.skipped.includes('lipstick'),
    lined: applied(m, 'lip-liner'),
    glossy: applied(m, 'gloss'),
    foundationId: pick('foundation'),
    concealerId: pick('concealer'),
    blushId: pick('blush'),
    shadowId: pick('shadow'),
    polishId: pick('polish'),
    nailArt: pick('nailArt') as NailLook['art'],
    outfit: getOutfit(pick('outfit')),
    shoes: getShoes(pick('shoes')),
    bag: getBag(pick('bag')),
    jewelry: getJewelry(pick('jewelry')),
    headLayers: headOf(m),
  });
}

export function drawn(id: LayerId, ctx: ArtContext, girl: Girl): DrawnLayer {
  const def = getLayerDef(id);
  return { key: `${girl.id}/${id}/${def.uses ? JSON.stringify(def.uses(ctx)) : ''}`, def, ctx };
}

export function sceneLayers(girl: Girl, m: Makeover, scene: SceneId): DrawnLayer[] {
  const ctx = contextFor(girl, m);
  return layersIn(scene, m).map((id) => drawn(id, ctx, girl));
}

/** Something waiting to be dragged onto her, drawn as it will look when worn unless `waits` says otherwise. */
export interface Draggable {
  option?: string;
  layer: DrawnLayer;
  waits?: DrawnLayer;
  half?: 'left' | 'right';
  home: { x: number; y: number };
  homeScale: number;
  tray?: boolean;
}

export interface Frame {
  scene: SceneId;
  step: StepDef | null;
  /** Her as she will be once the step is done: tools take their colour from this. */
  ctx: ArtContext;
  from: DrawnLayer[];
  to: DrawnLayer[];
  items: Draggable[];
}

/** Every layer a frame needs drawn before it can go on screen. */
export const layersOf = (f: Frame): DrawnLayer[] => [...f.from, ...f.to, ...f.items.flatMap((i) => (i.waits ? [i.layer, i.waits] : [i.layer]))];

/** The picture for a step: before, after, and anything to drag. */
export function frameFor(girl: Girl, m: Makeover, step: StepDef | null, idleScene: SceneId = 'face'): Frame {
  const scene = step?.scene ?? idleScene;
  const from = sceneLayers(girl, m, scene);
  if (!step) return { scene, step, ctx: contextFor(girl, m), from, to: from, items: [] };
  const after = { ...finishStep(m, step.id), choices: m.choices };
  const items = (step.items ?? []).map((item, i): Draggable => {
    const option = step.choice ? optionsFor(step.choice, girl)[i]?.id : undefined;
    const wearing = step.choice && option ? { ...after, choices: { ...after.choices, [step.choice]: option } } : after;
    const ctx = contextFor(girl, wearing);
    return { option, layer: drawn(item.layer, ctx, girl), waits: item.waits && drawn(item.waits, ctx, girl), half: item.half, home: item.home, homeScale: item.homeScale, tray: item.tray };
  });
  return { scene, step, ctx: contextFor(girl, after), from, to: sceneLayers(girl, after, scene), items };
}

/** A makeover played up to a step, for previews and tests. */
export function playedUntil(stepId: string, including: boolean, choices: Choices = {}): Makeover {
  const at = STEPS.findIndex((s) => s.id === stepId);
  if (at < 0) throw new Error(`Unknown step: ${stepId}`);
  return { done: STEPS.slice(0, at + (including ? 1 : 0)).map((s) => s.id), skipped: [], choices };
}
