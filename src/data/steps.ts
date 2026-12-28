/**
 * The whole makeover as data, in the order it is played. A step says where the camera looks, which
 * tool is in her hand, what has to be covered, and which picture layers it adds and removes. The
 * engine knows five kinds of touch (`StepKind`); a new step in an existing kind is a new entry here.
 *
 * @author Krish Kowli
 */
import { armsTargets } from '../art/scenes/arms';
import { bareToeTargets, toeTargets } from '../art/scenes/feet';
import { bareNailTargets, nailTargets } from '../art/scenes/hands';
import { legsTargets } from '../art/scenes/legs';
import type { ArtContext, LayerId, Point, Rect, SceneId } from '../art/types';
import type { TargetShape } from '../core/coverage';
import type { ChoiceKey } from './choices';
import { browClumps, hairLocks, targets, type Cleared } from './targets';

export type ChapterId = 'mess' | 'spa' | 'hair' | 'makeup' | 'nails' | 'outfit' | 'car' | 'ending';

export interface Chapter {
  id: ChapterId;
  title: string;
  icon: string;
}

export const CHAPTERS: readonly Chapter[] = [
  { id: 'mess', title: 'The bad day', icon: '⛈️' },
  { id: 'spa', title: 'Spa day', icon: '🛁' },
  { id: 'hair', title: 'Hair', icon: '✂️' },
  { id: 'makeup', title: 'Makeup', icon: '💄' },
  { id: 'nails', title: 'Nails', icon: '💅' },
  { id: 'outfit', title: 'Outfit', icon: '👗' },
  { id: 'car', title: 'The car', icon: '🚗' },
  { id: 'ending', title: 'The date', icon: '💕' },
];

/**
 * paint: rub it on or off, coverage counts. pop: many small spots, each goes with a burst.
 * place: drag things onto her. lift: push something up out of the way. look: nothing to do but enjoy it.
 */
export type StepKind = 'paint' | 'pop' | 'place' | 'lift' | 'look';
export type FxId = 'foam' | 'water' | 'hairs' | 'dust' | 'mist' | 'sparkle' | 'air' | 'snips';

/** Something to drag onto her. Its picture is the layer itself, so what you drag is what she wears. */
export interface PlaceItem {
  layer: LayerId;
  /** What it looks like until then, when the worn drawing makes no sense on its own (earrings need ears). */
  waits?: LayerId;
  /** Only this side of the layer (one eye patch of a pair). */
  half?: 'left' | 'right';
  /** Where it waits (its centre) and how big it is there, compared to its real size. */
  home: Point;
  homeScale: number;
  /** Small dark things wait on a little pale tray, so they show against anything. */
  tray?: boolean;
}

export interface StepDef {
  id: string;
  chapter: ChapterId;
  title: string;
  hint: string;
  scene: SceneId;
  kind: StepKind;
  tool?: string;
  /** Tool colour, for tools that carry a shade. */
  tint?: (ctx: ArtContext) => string;
  view: Rect;
  brushRadius: number;
  threshold: number;
  targets: (ctx: ArtContext) => TargetShape[];
  adds: readonly LayerId[];
  removes: readonly LayerId[];
  /** `leave` = she goes without it. `auto` = the story needs it, so it does itself. */
  skip: 'leave' | 'auto';
  /** Cleaned up even when the step is skipped. */
  skipRemoves?: readonly LayerId[];
  choice?: ChoiceKey;
  items?: readonly PlaceItem[];
  fx?: FxId;
  /** How much bigger than its target circle a popped spot clears. */
  popScale?: number;
  /** What each spot clears instead, in the same order: a snip takes off the whole lock below it. */
  clears?: (ctx: ArtContext) => Cleared[];
  /** What the game says when it is done. */
  cheer?: string;
  /** Button text on a `look` step. */
  button?: string;
}

// Camera framings (3:4) ---------------------------------------------------------------------------

const FULL: Rect = { x: 0, y: 0, w: 900, h: 1200 };
const HAIR: Rect = { x: 45, y: 0, w: 810, h: 1080 };
const FACE: Rect = { x: 135, y: 140, w: 630, h: 840 };
const EYES: Rect = { x: 234, y: 210, w: 432, h: 576 };
const LIPS: Rect = { x: 288, y: 532, w: 324, h: 432 };

type Rest = 'view' | 'brushRadius' | 'threshold' | 'targets' | 'adds' | 'removes' | 'skip';
const step = (s: Omit<StepDef, Rest> & Partial<Pick<StepDef, Rest>>): StepDef => ({
  view: FULL,
  brushRadius: 40,
  threshold: 0.85,
  targets: () => [],
  adds: [],
  removes: [],
  skip: 'auto',
  ...s,
});
/** Makeup is optional: skipping leaves it off. */
const makeup = (s: Parameters<typeof step>[0]): StepDef => step({ skip: 'leave', view: FACE, ...s });
const look = (s: Pick<StepDef, 'id' | 'chapter' | 'title' | 'hint' | 'scene' | 'button'> & Partial<StepDef>): StepDef => step({ kind: 'look', ...s });

// The same seven steps do fingers and toes ----------------------------------------------------------

const manicure = (scene: 'hands' | 'feet'): StepDef[] => {
  const toes = scene === 'feet';
  const p = toes ? 'toes' : 'nails';
  const at = toes ? toeTargets : nailTargets;
  /** Old nails are longer than filed ones, so the first two steps reach to the ragged tips. */
  const bare = toes ? bareToeTargets : bareNailTargets;
  const brushRadius = toes ? 42 : 44;
  const nail = (s: Omit<Parameters<typeof step>[0], 'id' | 'chapter' | 'scene' | 'kind'> & { id: string; kind?: StepKind }): StepDef =>
    step({ kind: 'paint', brushRadius, targets: at, ...s, id: `${p}-${s.id}`, chapter: 'nails', scene });
  const word = toes ? 'toe' : 'nail';
  return [
    nail({ id: 'remove', title: toes ? 'Now the toes' : 'Bye, old polish', hint: `Rub the old polish off every ${word}`, tool: 'cotton-pad', targets: bare, removes: [`${p}Old`] }),
    nail({ id: 'shape', kind: 'pop', title: 'File them down', hint: `Rub the ragged tip of each ${word}`, tool: 'nail-file', targets: bare, removes: [`${p}Bare`], adds: [`${p}Shaped`], fx: 'dust', popScale: 1.25 }),
    nail({ id: 'cuticles', kind: 'pop', title: 'Tidy the cuticles', hint: `Rub along the bottom of each ${word}`, tool: 'cuticle-stick', removes: [`${p}Cuticles`], popScale: 1.25 }),
    nail({ id: 'base', title: 'Base coat', hint: `Brush a clear coat on every ${word}`, tool: 'polish-brush', tint: () => '#F7FAFF', adds: [`${p}Base`] }),
    // Her toes match her fingers, so only the fingers get to choose.
    nail({ id: 'color', title: toes ? 'Matching polish' : 'Pick a polish', hint: `Paint every ${word}`, tool: 'polish-brush', tint: (c) => c.nails.color, adds: [`${p}Color`], choice: toes ? undefined : 'polish' }),
    nail({ id: 'art', kind: 'pop', title: toes ? 'Toe art' : 'Nail art and gems', hint: `Tap each ${word}`, tool: 'gem-pen', tint: (c) => c.nails.accent, adds: [`${p}Art`], fx: 'sparkle', choice: toes ? undefined : 'nailArt', popScale: 1.25, cheer: 'Tiny masterpieces' }),
    nail({ id: 'top', title: 'Top coat', hint: `Brush shine over every ${word}`, tool: 'polish-brush', tint: () => '#FFFFFF', adds: [`${p}Top`], fx: 'sparkle' }),
  ];
};

// The steps ---------------------------------------------------------------------------------------

export const STEPS: readonly StepDef[] = [
  look({ id: 'mess', chapter: 'mess', scene: 'face', title: 'What a day.', hint: 'No sleep, no comb, no mercy. And she has a date tonight.', button: 'Fix this' }),

  // Spa
  step({ id: 'face-foam', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Wash her face', hint: 'Rub foam all over her face', tool: 'foam-brush', view: FACE, brushRadius: 66, targets: targets.face, adds: ['foamFace'], fx: 'foam' }),
  step({ id: 'face-rinse', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Rinse it off', hint: 'Wipe off every bit of foam', tool: 'washcloth', view: FACE, brushRadius: 66, targets: targets.face, removes: ['foamFace', 'smudges', 'lipsBare'], adds: ['lipsSoft'], fx: 'water', cheer: 'There she is!' }),
  step({ id: 'pimples', chapter: 'spa', scene: 'face', kind: 'pop', title: 'Pop the pimples', hint: 'Swipe the wand over every pimple', tool: 'pimple-remover', view: FACE, brushRadius: 30, targets: targets.pimples, removes: ['pimples'], popScale: 1.9, cheer: 'Gone. All of them.' }),
  step({ id: 'unibrow', chapter: 'spa', scene: 'face', kind: 'pop', title: 'Pluck the unibrow', hint: 'Pluck the hair in every ring', tool: 'tweezers', view: EYES, brushRadius: 18, targets: targets.unibrow, clears: browClumps, removes: ['browsMessy'], adds: ['browsBare'], fx: 'hairs', cheer: 'There are two!' }),
  step({ id: 'mustache', chapter: 'spa', scene: 'face', kind: 'pop', title: 'Pluck the mustache', hint: 'Rub along her top lip', tool: 'tweezers', view: LIPS, brushRadius: 15, targets: targets.mustache, removes: ['mustache'], fx: 'hairs', popScale: 1.4, cheer: 'Goodbye, sir.' }),
  step({
    id: 'patches-on', chapter: 'spa', scene: 'face', kind: 'place', title: 'Eye patches on', hint: 'Drag one under each eye', view: FACE, adds: ['patches'],
    items: [
      { layer: 'patches', half: 'left', home: { x: 272, y: 850 }, homeScale: 1, tray: true },
      { layer: 'patches', half: 'right', home: { x: 628, y: 850 }, homeScale: 1, tray: true },
    ],
  }),
  step({ id: 'patches-off', chapter: 'spa', scene: 'face', kind: 'pop', title: 'And peel', hint: 'Rub each patch to peel it off', view: FACE, brushRadius: 34, targets: targets.underEyes, removes: ['patches', 'eyebags', 'eyes'], adds: ['eyesHappy'], fx: 'sparkle', popScale: 2.3, cheer: 'Wide awake!' }),
  step({ id: 'arms-foam', chapter: 'spa', scene: 'arms', kind: 'paint', title: 'Lather her arms', hint: 'Rub foam over both arms', tool: 'shave-foam', brushRadius: 84, targets: armsTargets, adds: ['armsFoam'], fx: 'foam' }),
  step({ id: 'arms-shave', chapter: 'spa', scene: 'arms', kind: 'paint', title: 'Shave her arms', hint: 'Slide the razor along each arm', tool: 'razor', brushRadius: 66, targets: armsTargets, removes: ['armsFoam', 'armsHair'], fx: 'hairs', cheer: 'So smooth' }),
  step({ id: 'legs-foam', chapter: 'spa', scene: 'legs', kind: 'paint', title: 'Lather her legs', hint: 'Rub foam down both legs', tool: 'shave-foam', brushRadius: 88, targets: legsTargets, adds: ['legsFoam'], fx: 'foam' }),
  step({ id: 'legs-shave', chapter: 'spa', scene: 'legs', kind: 'paint', title: 'Shave her legs', hint: 'Slide the razor down each leg', tool: 'razor', brushRadius: 70, targets: legsTargets, removes: ['legsFoam', 'legsHair'], fx: 'hairs', cheer: 'The duck approves' }),
  step({ id: 'shampoo', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Shampoo', hint: 'Rub suds all through her hair', tool: 'shampoo', view: HAIR, brushRadius: 84, targets: targets.hair, removes: ['hairBackWild', 'hairFrontWild'], adds: ['hairBackWet', 'hairFrontWet', 'hairFoam'], fx: 'foam' }),
  step({ id: 'rinse', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Rinse', hint: 'Shower all the suds away', tool: 'shower', view: HAIR, brushRadius: 84, targets: targets.hair, removes: ['hairFoam'], fx: 'water' }),
  step({ id: 'conditioner', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Conditioner', hint: 'Rub it all through her hair', tool: 'conditioner', view: HAIR, brushRadius: 84, targets: targets.hair, adds: ['hairCream'] }),
  step({ id: 'rinse-again', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Rinse again', hint: 'Shower the conditioner out', tool: 'shower', view: HAIR, brushRadius: 84, targets: targets.hair, removes: ['hairCream'], fx: 'water' }),
  step({ id: 'blow-dry', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Blow-dry', hint: 'Wave the dryer over her hair', tool: 'dryer', view: HAIR, brushRadius: 90, targets: targets.hair, removes: ['hairBackWet', 'hairFrontWet'], adds: ['hairBackStyled', 'hairFrontStyled'], fx: 'air' }),

  // Hair
  step({ id: 'hair-cut', chapter: 'hair', scene: 'face', kind: 'pop', title: 'The chop', hint: 'Pick a cut, then snip at each ring', tool: 'scissors', brushRadius: 40, targets: targets.hairEnds, clears: hairLocks, choice: 'cut', fx: 'snips', cheer: 'Oh, hello.' }),
  step({ id: 'hair-color', chapter: 'hair', scene: 'face', kind: 'paint', title: 'New color', hint: 'Pick a shade, then brush it on', tool: 'dye-brush', tint: (c) => c.hair.base, view: HAIR, brushRadius: 84, targets: targets.hair, choice: 'dye' }),

  // Makeup
  makeup({ id: 'primer', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Primer', hint: 'Rub it all over her face', tool: 'primer', brushRadius: 74, targets: targets.face, adds: ['primerSheen'] }),
  makeup({ id: 'corrector', chapter: 'makeup', scene: 'face', kind: 'pop', title: 'Color corrector', hint: 'Dab green on every red spot', tool: 'corrector', brushRadius: 26, targets: targets.redSpots, adds: ['corrector'], popScale: 1.6 }),
  makeup({ id: 'foundation', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Foundation', hint: 'Pick a finish, dab it all over', tool: 'sponge', tint: (c) => c.makeup.foundation, brushRadius: 70, targets: targets.face, adds: ['foundation'], removes: ['unevenSkin', 'corrector'], skipRemoves: ['corrector'], choice: 'foundation', cheer: 'Smooth as anything' }),
  makeup({ id: 'concealer', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Concealer', hint: 'Pick one, dab it under her eyes', tool: 'concealer', tint: (c) => c.makeup.concealer, view: EYES, brushRadius: 32, targets: targets.underEyes, adds: ['concealer'], choice: 'concealer' }),
  makeup({ id: 'contour', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Contour', hint: 'Brush each ring to add shape', tool: 'contour-brush', tint: (c) => c.skin.shade, brushRadius: 40, targets: targets.contour, adds: ['contour'], cheer: 'Cheekbones!' }),
  makeup({ id: 'bronzer', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Bronzer', hint: 'Warm up cheeks and forehead', tool: 'bronzer-brush', tint: (c) => c.makeup.bronzer, brushRadius: 46, targets: targets.bronzer, adds: ['bronzer'] }),
  makeup({ id: 'blush', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Blush', hint: 'Pick one, swirl it on her cheeks', tool: 'blush-brush', tint: (c) => c.makeup.blush, brushRadius: 46, targets: targets.cheeks, adds: ['blush'], choice: 'blush' }),
  makeup({ id: 'highlighter', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Highlighter', hint: 'Brush glow on each ring', tool: 'highlighter-brush', brushRadius: 32, targets: targets.highlight, adds: ['highlight'], fx: 'sparkle' }),
  makeup({ id: 'powder', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Setting powder', hint: 'Pat her forehead, nose and chin', tool: 'powder-puff', brushRadius: 58, targets: targets.tZone, adds: ['powder'], removes: ['primerSheen'], skipRemoves: ['primerSheen'], fx: 'dust' }),
  makeup({ id: 'brows', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Brows', hint: 'Draw along each brow', tool: 'brow-pencil', view: EYES, brushRadius: 18, targets: targets.brows, removes: ['browsBare'], adds: ['browsClean'] }),
  makeup({ id: 'shadow-primer', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Eyeshadow primer', hint: 'Smooth it over both lids', tool: 'shadow-brush', tint: (c) => c.skin.light, view: EYES, brushRadius: 26, targets: targets.lids, adds: ['shadowPrimer'] }),
  makeup({ id: 'shadow-base', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Base shade', hint: 'Pick a palette, brush both lids', tool: 'shadow-brush', tint: (c) => c.makeup.shadow, view: EYES, brushRadius: 26, targets: targets.lids, adds: ['shadowBase'], choice: 'shadow' }),
  makeup({ id: 'shadow-crease', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Crease', hint: 'Brush along the top of each lid', tool: 'shadow-brush', tint: (c) => c.makeup.shadowCrease, view: EYES, brushRadius: 20, targets: targets.creases, adds: ['shadowCrease'] }),
  makeup({ id: 'shadow-lid', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Lid color', hint: 'Dab the middle of each lid', tool: 'shadow-brush', tint: (c) => c.makeup.shadowLid, view: EYES, brushRadius: 24, targets: targets.lidCentres, adds: ['shadowLid'] }),
  makeup({ id: 'shadow-shimmer', chapter: 'makeup', scene: 'face', kind: 'pop', title: 'Shimmer', hint: 'One tap per lid', tool: 'shadow-brush', tint: (c) => c.makeup.shimmer, view: EYES, brushRadius: 22, targets: targets.lidCentres, adds: ['shadowShimmer'], fx: 'sparkle', popScale: 2.4, cheer: 'Twinkle, twinkle' }),
  makeup({ id: 'eyeliner', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Eyeliner', hint: 'Draw along her top lashes', tool: 'liner-pen', tint: (c) => c.makeup.liner, view: EYES, brushRadius: 15, targets: targets.lashLines, adds: ['eyeliner'] }),
  makeup({ id: 'curler', chapter: 'makeup', scene: 'face', kind: 'pop', title: 'Curl her lashes', hint: 'Rub each set of lashes', tool: 'lash-curler', view: EYES, brushRadius: 32, targets: targets.lashes, adds: ['lashesCurled'], popScale: 1.6 }),
  makeup({ id: 'mascara', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Mascara', hint: 'Wiggle it over her lashes', tool: 'mascara', view: EYES, brushRadius: 24, targets: targets.lashes, removes: ['lashesCurled'], adds: ['lashesMascara'] }),
  makeup({
    id: 'false-lashes', chapter: 'makeup', scene: 'face', kind: 'place', title: 'False lashes', hint: 'Drag one onto each eye', view: EYES, removes: ['lashesCurled', 'lashesMascara'], adds: ['lashes'],
    items: [
      { layer: 'lashes', half: 'left', home: { x: 335, y: 715 }, homeScale: 0.72, tray: true },
      { layer: 'lashes', half: 'right', home: { x: 565, y: 715 }, homeScale: 0.72, tray: true },
    ],
    cheer: 'Flutter, flutter',
  }),
  makeup({ id: 'lip-liner', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Lip liner', hint: 'Trace round the edge', tool: 'lip-pencil', tint: (c) => c.lipLiner, view: LIPS, brushRadius: 13, threshold: 0.8, targets: targets.lipEdge, adds: ['lipsLiner'], choice: 'lipstick' }),
  makeup({ id: 'lipstick', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Lipstick', hint: 'Paint over her lips', tool: 'lipstick', tint: (c) => c.lipstick, view: LIPS, brushRadius: 17, targets: targets.lips, removes: ['lipsSoft', 'lipsLiner'], adds: ['lipsColor'], choice: 'lipstick', cheer: 'That is the one' }),
  makeup({ id: 'gloss', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Gloss', hint: 'Slide it over her lips', tool: 'gloss', tint: (c) => c.lipstick, view: LIPS, brushRadius: 19, targets: targets.lips, adds: ['lipsShine'], fx: 'sparkle' }),
  makeup({ id: 'setting-spray', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Setting spray', hint: 'Mist her face. Nobody blink!', tool: 'setting-spray', brushRadius: 96, targets: targets.face, adds: ['dew'], fx: 'mist' }),
  look({ id: 'reveal', chapter: 'makeup', scene: 'face', title: 'Look at you!', hint: 'She just remembered she is gorgeous.', button: 'Now the nails', removes: ['lipsSoft', 'lipsLiner', 'lipsColor', 'lipsShine', 'dew'], adds: ['lipsSmile'] }),

  // Nails, toenails
  ...manicure('hands'),
  ...manicure('feet'),

  // Outfit
  step({
    id: 'outfit', chapter: 'outfit', scene: 'figure', kind: 'place', title: 'Get dressed', hint: 'Drag the one you love onto her', removes: ['figRobe'], adds: ['figOutfit'], choice: 'outfit',
    items: [{ layer: 'figOutfit', home: { x: 150, y: 470 }, homeScale: 0.62 }, { layer: 'figOutfit', home: { x: 750, y: 470 }, homeScale: 0.62 }],
    cheer: 'Obsessed',
  }),
  step({
    id: 'shoes', chapter: 'outfit', scene: 'figure', kind: 'place', title: 'Shoes', hint: 'Drag a pair onto her feet', removes: ['figSlippers'], adds: ['figShoes'], choice: 'shoes', view: { x: 150, y: 400, w: 600, h: 800 },
    items: [{ layer: 'figShoes', home: { x: 240, y: 974 }, homeScale: 0.94 }, { layer: 'figShoes', home: { x: 660, y: 974 }, homeScale: 0.94 }],
    cheer: 'Click, clack',
  }),
  step({
    id: 'bag', chapter: 'outfit', scene: 'figure', kind: 'place', title: 'A bag', hint: 'Drag one into her hand', adds: ['figBag'], choice: 'bag',
    items: [{ layer: 'figBag', home: { x: 132, y: 548 }, homeScale: 1.1 }, { layer: 'figBag', home: { x: 768, y: 548 }, homeScale: 1.1 }],
  }),
  step({
    id: 'jewelry', chapter: 'outfit', scene: 'figure', kind: 'place', title: 'Jewelry', hint: 'Drag a set up to her neck', adds: ['figJewelry'], choice: 'jewelry', view: { x: 165, y: 16, w: 570, h: 760 },
    items: [{ layer: 'figJewelry', waits: 'jewelryCard', home: { x: 235, y: 560 }, homeScale: 1 }, { layer: 'figJewelry', waits: 'jewelryCard', home: { x: 665, y: 560 }, homeScale: 1 }],
  }),
  look({ id: 'dressed', chapter: 'outfit', scene: 'figure', title: 'Oh, she is READY.', hint: 'One thing missing: a ride.', button: 'To the garage' }),

  // Car
  step({ id: 'garage', chapter: 'car', scene: 'garage', kind: 'lift', title: 'Open the garage', hint: 'Push the door all the way up', removes: ['garageDoor'] }),
  look({ id: 'car', chapter: 'car', scene: 'garage', title: 'It matches her outfit!', hint: 'Of course it does.', button: 'Drive to the date' }),
];

export type StepId = string;

export function getStep(id: string): StepDef {
  const hit = STEPS.find((s) => s.id === id);
  if (!hit) throw new Error(`Unknown step: ${id}`);
  return hit;
}

/** What is on screen in each scene before any step is done. */
export const SCENE_BASE: Record<SceneId, readonly LayerId[]> = {
  face: ['bg', 'hairBackWild', 'skin', 'nose', 'unevenSkin', 'body', 'eyebags', 'pimples', 'smudges', 'mustache', 'eyes', 'browsMessy', 'lipsBare', 'hairFrontWild'],
  arms: ['armsBg', 'armsSkin', 'armsHair'],
  legs: ['legsBg', 'legsSkin', 'legsHair'],
  hands: ['handsBg', 'handsSkin', 'nailsBare', 'nailsOld', 'nailsCuticles'],
  feet: ['feetBg', 'feetSkin', 'toesBare', 'toesOld', 'toesCuticles'],
  figure: ['roomBg', 'figHairBack', 'figBody', 'figSlippers', 'figRobe', 'figHead', 'figFront'],
  garage: ['garageBg', 'carBack', 'carFront', 'garageDoor', 'garageFront'],
  meet: ['meetBg', 'loveWaiting', 'meetFront'],
};
