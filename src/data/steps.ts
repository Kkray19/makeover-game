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
import { targets } from './targets';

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
  /** Only this side of the layer (one eye patch of a pair). */
  half?: 'left' | 'right';
  /** Where it waits (its centre) and how big it is there, compared to its real size. */
  home: Point;
  homeScale: number;
  /** Small things wait on a little tray, so they show against anything: pale for dark ones, velvet for pearls. */
  tray?: 'pale' | 'velvet';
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
  /** Button text on a `look` step. */
  button?: string;
}

// Camera framings (3:4) ---------------------------------------------------------------------------

const FULL: Rect = { x: 0, y: 0, w: 900, h: 1200 };
const HAIR: Rect = { x: 45, y: 0, w: 810, h: 1080 };
const FACE: Rect = { x: 135, y: 140, w: 630, h: 840 };
const EYES: Rect = { x: 195, y: 165, w: 510, h: 680 };
const LIPS: Rect = { x: 255, y: 440, w: 390, h: 520 };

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
  const brushRadius = toes ? 34 : 40;
  const nail = (s: Omit<Parameters<typeof step>[0], 'id' | 'chapter' | 'scene' | 'kind'> & { id: string; kind?: StepKind }): StepDef =>
    step({ kind: 'paint', brushRadius, targets: at, ...s, id: `${p}-${s.id}`, chapter: 'nails', scene });
  const word = toes ? 'toe' : 'nail';
  return [
    nail({ id: 'remove', title: toes ? 'Now the toes' : 'Bye, old polish', hint: 'Wipe off the chipped polish', tool: 'cotton-pad', targets: bare, removes: [`${p}Old`] }),
    nail({ id: 'shape', kind: 'pop', title: 'File them down', hint: `Rub each ${word} into shape`, tool: 'nail-file', targets: bare, removes: [`${p}Bare`], adds: [`${p}Shaped`], fx: 'dust', popScale: 1.25 }),
    nail({ id: 'cuticles', kind: 'pop', title: 'Tidy the cuticles', hint: 'Push each one back', tool: 'cuticle-stick', removes: [`${p}Cuticles`], popScale: 1.25 }),
    nail({ id: 'base', title: 'Base coat', hint: 'A thin clear coat first', tool: 'polish-brush', tint: () => '#FFF1F4', adds: [`${p}Base`] }),
    nail({ id: 'color', title: 'Pick a polish', hint: `Paint every ${word}`, tool: 'polish-brush', tint: (c) => c.nails.color, adds: [`${p}Color`], choice: 'polish' }),
    nail({ id: 'art', kind: 'pop', title: 'Nail art and gems', hint: `Tap each ${word}`, tool: 'gem-pen', tint: (c) => c.nails.accent, adds: [`${p}Art`], fx: 'sparkle', choice: 'nailArt', popScale: 1.25 }),
    nail({ id: 'top', title: 'Top coat', hint: 'Seal it with shine', tool: 'polish-brush', tint: () => '#FFFFFF', adds: [`${p}Top`], fx: 'sparkle' }),
  ];
};

// The steps ---------------------------------------------------------------------------------------

export const STEPS: readonly StepDef[] = [
  look({ id: 'mess', chapter: 'mess', scene: 'face', title: 'What a day.', hint: 'No sleep, no comb, no mercy. And she has a date tonight.', button: 'Fix this' }),

  // Spa
  step({ id: 'face-foam', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Wash her face', hint: 'Rub the foam all over', tool: 'foam-brush', view: FACE, brushRadius: 66, targets: targets.face, adds: ['foamFace'], fx: 'foam' }),
  step({ id: 'face-rinse', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Rinse it off', hint: 'Wipe the foam away', tool: 'washcloth', view: FACE, brushRadius: 66, targets: targets.face, removes: ['foamFace', 'smudges'], fx: 'water' }),
  step({ id: 'pimples', chapter: 'spa', scene: 'face', kind: 'pop', title: 'Pop the pimples', hint: 'Swipe the wand over every pimple', tool: 'pimple-remover', view: FACE, brushRadius: 30, targets: targets.pimples, removes: ['pimples'], popScale: 1.9 }),
  step({ id: 'unibrow', chapter: 'spa', scene: 'face', kind: 'pop', title: 'Pluck the unibrow', hint: 'One brow is one too few', tool: 'tweezers', view: EYES, brushRadius: 18, targets: targets.unibrow, removes: ['browsMessy'], adds: ['browsBare'], fx: 'hairs', popScale: 1.3 }),
  step({ id: 'mustache', chapter: 'spa', scene: 'face', kind: 'pop', title: 'Pluck the mustache', hint: 'Goodbye, sir', tool: 'tweezers', view: LIPS, brushRadius: 15, targets: targets.mustache, removes: ['mustache'], fx: 'hairs', popScale: 1.4 }),
  step({
    id: 'patches-on', chapter: 'spa', scene: 'face', kind: 'place', title: 'Eye patches on', hint: 'Drag one under each eye', view: FACE, adds: ['patches'],
    items: [
      { layer: 'patches', half: 'left', home: { x: 250, y: 885 }, homeScale: 1.1, tray: 'pale' },
      { layer: 'patches', half: 'right', home: { x: 650, y: 885 }, homeScale: 1.1, tray: 'pale' },
    ],
  }),
  step({ id: 'patches-off', chapter: 'spa', scene: 'face', kind: 'pop', title: 'And peel', hint: 'Swipe each patch away', view: FACE, brushRadius: 34, targets: targets.underEyes, removes: ['patches', 'eyebags', 'eyes'], adds: ['eyesHappy'], fx: 'sparkle', popScale: 2.3 }),
  step({ id: 'arms-foam', chapter: 'spa', scene: 'arms', kind: 'paint', title: 'Lather her arms', hint: 'Cover the fuzz in foam', tool: 'shave-foam', brushRadius: 84, targets: armsTargets, adds: ['armsFoam'], fx: 'foam' }),
  step({ id: 'arms-shave', chapter: 'spa', scene: 'arms', kind: 'paint', title: 'Shave her arms', hint: 'Long, smooth strokes', tool: 'razor', brushRadius: 66, targets: armsTargets, removes: ['armsFoam', 'armsHair'], fx: 'hairs' }),
  step({ id: 'legs-foam', chapter: 'spa', scene: 'legs', kind: 'paint', title: 'Lather her legs', hint: 'More foam. More.', tool: 'shave-foam', brushRadius: 88, targets: legsTargets, adds: ['legsFoam'], fx: 'foam' }),
  step({ id: 'legs-shave', chapter: 'spa', scene: 'legs', kind: 'paint', title: 'Shave her legs', hint: 'Mind the ankles', tool: 'razor', brushRadius: 70, targets: legsTargets, removes: ['legsFoam', 'legsHair'], fx: 'hairs' }),
  step({ id: 'shampoo', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Shampoo', hint: 'Scrub up a cloud', tool: 'shampoo', view: HAIR, brushRadius: 84, targets: targets.hair, adds: ['hairFoam'], fx: 'foam' }),
  step({ id: 'rinse', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Rinse', hint: 'Wash the suds out', tool: 'shower', view: HAIR, brushRadius: 84, targets: targets.hair, removes: ['hairFoam', 'hairBackWild', 'hairFrontWild'], adds: ['hairBackWet', 'hairFrontWet'], fx: 'water' }),
  step({ id: 'conditioner', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Conditioner', hint: 'Smooth it through', tool: 'conditioner', view: HAIR, brushRadius: 84, targets: targets.hair, adds: ['hairCream'] }),
  step({ id: 'rinse-again', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Rinse again', hint: 'Until it squeaks', tool: 'shower', view: HAIR, brushRadius: 84, targets: targets.hair, removes: ['hairCream'], fx: 'water' }),
  step({ id: 'blow-dry', chapter: 'spa', scene: 'face', kind: 'paint', title: 'Blow-dry', hint: 'Chase the water out', tool: 'dryer', view: HAIR, brushRadius: 90, targets: targets.hair, removes: ['hairBackWet', 'hairFrontWet'], adds: ['hairBackStyled', 'hairFrontStyled'], fx: 'air' }),

  // Hair
  step({ id: 'hair-cut', chapter: 'hair', scene: 'face', kind: 'pop', title: 'The chop', hint: 'Pick a cut, then snip the ends', tool: 'scissors', brushRadius: 40, targets: targets.hairEnds, choice: 'cut', fx: 'snips', popScale: 1.2 }),
  step({ id: 'hair-color', chapter: 'hair', scene: 'face', kind: 'paint', title: 'New color', hint: 'Pick a shade and brush it on', tool: 'dye-brush', tint: (c) => c.hair.base, view: HAIR, brushRadius: 84, targets: targets.hair, choice: 'dye' }),

  // Makeup
  makeup({ id: 'primer', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Primer', hint: 'A smooth start', tool: 'primer', brushRadius: 74, targets: targets.face, adds: ['primerSheen'] }),
  makeup({ id: 'corrector', chapter: 'makeup', scene: 'face', kind: 'pop', title: 'Color corrector', hint: 'Dab green on the red spots', tool: 'corrector', brushRadius: 26, targets: targets.redSpots, adds: ['corrector'], popScale: 1.6 }),
  makeup({ id: 'foundation', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Foundation', hint: 'Both shades are her exact match', tool: 'sponge', tint: (c) => c.makeup.foundation, brushRadius: 70, targets: targets.face, adds: ['foundation'], removes: ['unevenSkin', 'corrector'], skipRemoves: ['corrector'], choice: 'foundation' }),
  makeup({ id: 'concealer', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Concealer', hint: 'Under the eyes', tool: 'concealer', tint: (c) => c.makeup.concealer, view: EYES, brushRadius: 32, targets: targets.underEyes, adds: ['concealer'], choice: 'concealer' }),
  makeup({ id: 'contour', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Contour', hint: 'Cheekbones, jaw, temples', tool: 'contour-brush', tint: (c) => c.skin.shade, brushRadius: 40, targets: targets.contour, adds: ['contour'] }),
  makeup({ id: 'bronzer', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Bronzer', hint: 'Where the sun would land', tool: 'bronzer-brush', tint: (c) => c.makeup.bronzer, brushRadius: 46, targets: targets.bronzer, adds: ['bronzer'] }),
  makeup({ id: 'blush', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Blush', hint: 'Apples of the cheeks', tool: 'blush-brush', tint: (c) => c.makeup.blush, brushRadius: 46, targets: targets.cheeks, adds: ['blush'], choice: 'blush' }),
  makeup({ id: 'highlighter', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Highlighter', hint: 'Catch the light', tool: 'highlighter-brush', brushRadius: 32, targets: targets.highlight, adds: ['highlight'], fx: 'sparkle' }),
  makeup({ id: 'powder', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Setting powder', hint: 'Pat pat pat', tool: 'powder-puff', brushRadius: 58, targets: targets.tZone, adds: ['powder'], removes: ['primerSheen'], skipRemoves: ['primerSheen'], fx: 'dust' }),
  makeup({ id: 'brows', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Brows', hint: 'Fill them in', tool: 'brow-pencil', view: EYES, brushRadius: 18, targets: targets.brows, removes: ['browsBare'], adds: ['browsClean'] }),
  makeup({ id: 'shadow-primer', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Eyeshadow primer', hint: 'So it stays put', tool: 'shadow-brush', tint: (c) => c.skin.light, view: EYES, brushRadius: 26, targets: targets.lids, adds: ['shadowPrimer'] }),
  makeup({ id: 'shadow-base', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Base shade', hint: 'Pick a palette, sweep it over the lids', tool: 'shadow-brush', tint: (c) => c.makeup.shadow, view: EYES, brushRadius: 26, targets: targets.lids, adds: ['shadowBase'], choice: 'shadow' }),
  makeup({ id: 'shadow-crease', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Crease', hint: 'Deeper, along the fold', tool: 'shadow-brush', tint: (c) => c.makeup.shadowCrease, view: EYES, brushRadius: 20, targets: targets.creases, adds: ['shadowCrease'] }),
  makeup({ id: 'shadow-lid', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Lid color', hint: 'Press it on', tool: 'shadow-brush', tint: (c) => c.makeup.shadowLid, view: EYES, brushRadius: 24, targets: targets.lidCentres, adds: ['shadowLid'] }),
  makeup({ id: 'shadow-shimmer', chapter: 'makeup', scene: 'face', kind: 'pop', title: 'Shimmer', hint: 'One tap per lid', tool: 'shadow-brush', tint: (c) => c.makeup.shimmer, view: EYES, brushRadius: 22, targets: targets.lidCentres, adds: ['shadowShimmer'], fx: 'sparkle', popScale: 2.4 }),
  makeup({ id: 'eyeliner', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Eyeliner', hint: 'Steady hand', tool: 'liner-pen', tint: (c) => c.makeup.liner, view: EYES, brushRadius: 15, targets: targets.lashLines, adds: ['eyeliner'] }),
  makeup({ id: 'curler', chapter: 'makeup', scene: 'face', kind: 'pop', title: 'Curl her lashes', hint: 'Squeeze each side', tool: 'lash-curler', view: EYES, brushRadius: 32, targets: targets.lashes, adds: ['lashesCurled'], popScale: 1.6 }),
  makeup({ id: 'mascara', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Mascara', hint: 'Wiggle it through', tool: 'mascara', view: EYES, brushRadius: 24, targets: targets.lashes, removes: ['lashesCurled'], adds: ['lashesMascara'] }),
  makeup({
    id: 'false-lashes', chapter: 'makeup', scene: 'face', kind: 'place', title: 'False lashes', hint: 'Drag one onto each eye', view: EYES, removes: ['lashesCurled', 'lashesMascara'], adds: ['lashes'],
    items: [
      { layer: 'lashes', half: 'left', home: { x: 285, y: 765 }, homeScale: 1, tray: 'pale' },
      { layer: 'lashes', half: 'right', home: { x: 615, y: 765 }, homeScale: 1, tray: 'pale' },
    ],
  }),
  makeup({ id: 'lip-liner', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Lip liner', hint: 'Trace the edge', tool: 'lip-pencil', tint: (c) => c.lipstick, view: LIPS, brushRadius: 13, threshold: 0.8, targets: targets.lipEdge, adds: ['lipsLiner'], choice: 'lipstick' }),
  makeup({ id: 'lipstick', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Lipstick', hint: 'Paint over her lips', tool: 'lipstick', tint: (c) => c.lipstick, view: LIPS, brushRadius: 17, targets: targets.lips, removes: ['lipsBare', 'lipsLiner'], adds: ['lipsColor'], choice: 'lipstick' }),
  makeup({ id: 'gloss', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Gloss', hint: 'Shine, shine, shine', tool: 'gloss', tint: (c) => c.lipstick, view: LIPS, brushRadius: 19, targets: targets.lips, adds: ['lipsShine'], fx: 'sparkle' }),
  makeup({ id: 'setting-spray', chapter: 'makeup', scene: 'face', kind: 'paint', title: 'Setting spray', hint: 'Close your eyes!', tool: 'setting-spray', brushRadius: 96, targets: targets.face, adds: ['dew'], fx: 'mist' }),
  look({ id: 'reveal', chapter: 'makeup', scene: 'face', title: 'Look at you!', hint: 'She just remembered she is gorgeous.', button: 'Now the nails', removes: ['lipsBare', 'lipsLiner', 'lipsColor', 'lipsShine'], adds: ['lipsSmile'] }),

  // Nails, toenails
  ...manicure('hands'),
  ...manicure('feet'),

  // Outfit
  step({
    id: 'outfit', chapter: 'outfit', scene: 'figure', kind: 'place', title: 'Get dressed', hint: 'Drag the one you love onto her', removes: ['figRobe'], adds: ['figOutfit'], choice: 'outfit',
    items: [{ layer: 'figOutfit', home: { x: 150, y: 470 }, homeScale: 0.62 }, { layer: 'figOutfit', home: { x: 750, y: 470 }, homeScale: 0.62 }],
  }),
  step({
    id: 'shoes', chapter: 'outfit', scene: 'figure', kind: 'place', title: 'Shoes', hint: 'Heels or bounce?', removes: ['figSlippers'], adds: ['figShoes'], choice: 'shoes', view: { x: 90, y: 240, w: 720, h: 960 },
    items: [{ layer: 'figShoes', home: { x: 200, y: 980 }, homeScale: 1.5 }, { layer: 'figShoes', home: { x: 700, y: 980 }, homeScale: 1.5 }],
  }),
  step({
    id: 'bag', chapter: 'outfit', scene: 'figure', kind: 'place', title: 'A bag', hint: 'Put it in her hand', adds: ['figBag'], choice: 'bag', view: { x: 90, y: 200, w: 720, h: 960 },
    items: [{ layer: 'figBag', home: { x: 200, y: 760 }, homeScale: 1.2 }, { layer: 'figBag', home: { x: 720, y: 420 }, homeScale: 1.2 }],
  }),
  step({
    id: 'jewelry', chapter: 'outfit', scene: 'figure', kind: 'place', title: 'Jewelry', hint: 'The finishing touch', adds: ['figJewelry'], choice: 'jewelry', view: { x: 180, y: 20, w: 540, h: 720 },
    items: [{ layer: 'figJewelry', home: { x: 272, y: 150 }, homeScale: 0.78, tray: 'velvet' }, { layer: 'figJewelry', home: { x: 628, y: 150 }, homeScale: 0.78, tray: 'velvet' }],
  }),
  look({ id: 'dressed', chapter: 'outfit', scene: 'figure', title: 'Oh, she is READY.', hint: 'One thing missing: a ride.', button: 'To the garage' }),

  // Car
  step({ id: 'garage', chapter: 'car', scene: 'garage', kind: 'lift', title: 'Open the garage', hint: 'Push the door up', removes: ['garageDoor'] }),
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
  figure: ['roomBg', 'figHairBack', 'figBody', 'figSlippers', 'figRobe', 'figHead'],
  garage: ['garageBg', 'carBack', 'carFront', 'garageDoor', 'garageFront'],
  meet: ['meetBg', 'loveWaiting', 'meetFront'],
};
