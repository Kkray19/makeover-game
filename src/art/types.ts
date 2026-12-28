/**
 * Shared types for the character rig: geometry primitives, palettes and the layer contract.
 * Skin tone, features and hair type are data (see `src/data`), never separate code paths.
 *
 * @author Krish Kowli
 */

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An SVG path (`d`) plus the same outline flattened to a polygon, all in stage coordinates. */
export interface Shape {
  d: string;
  poly: Point[];
}

export type HairType = 'straight' | 'curly' | 'coily';
export type HairState = 'wild' | 'styled';
export type RigPreset = 'messy' | 'finished';

/** Every drawable layer, back to front by `z` (see `rig.ts`). */
export type LayerId =
  | 'bg'
  | 'hairBackWild'
  | 'hairBackStyled'
  | 'skin'
  | 'nose'
  | 'body'
  | 'contour'
  | 'blush'
  | 'highlight'
  | 'eyebags'
  | 'pimples'
  | 'mustache'
  | 'eyes'
  | 'eyesHappy'
  | 'eyeliner'
  | 'lashes'
  | 'browsMessy'
  | 'browsClean'
  | 'lipsBare'
  | 'lipsSoft'
  | 'lipsColor'
  | 'lipsShine'
  | 'lipsSmile'
  | 'hairFrontWild'
  | 'hairFrontStyled'
  // Spa, on the face
  | 'smudges'
  | 'unevenSkin'
  | 'foamFace'
  | 'patches'
  | 'browsBare'
  | 'hairBackWet'
  | 'hairFrontWet'
  | 'hairFoam'
  | 'hairCream'
  // Makeup, one layer per step
  | 'primerSheen'
  | 'corrector'
  | 'foundation'
  | 'concealer'
  | 'bronzer'
  | 'powder'
  | 'dew'
  | 'shadowPrimer'
  | 'shadowBase'
  | 'shadowCrease'
  | 'shadowLid'
  | 'shadowShimmer'
  | 'lashesCurled'
  | 'lashesMascara'
  | 'lipsLiner'
  // Arms and legs
  | 'armsBg'
  | 'armsSkin'
  | 'armsHair'
  | 'armsFoam'
  | 'legsBg'
  | 'legsSkin'
  | 'legsHair'
  | 'legsFoam'
  // Fingernails and toenails
  | 'handsBg'
  | 'handsSkin'
  | 'nailsBare'
  | 'nailsShaped'
  | 'nailsOld'
  | 'nailsCuticles'
  | 'nailsBase'
  | 'nailsColor'
  | 'nailsArt'
  | 'nailsTop'
  | 'feetBg'
  | 'feetSkin'
  | 'toesBare'
  | 'toesShaped'
  | 'toesOld'
  | 'toesCuticles'
  | 'toesBase'
  | 'toesColor'
  | 'toesArt'
  | 'toesTop'
  // Dressing room: the whole figure
  | 'roomBg'
  | 'figHairBack'
  | 'figBody'
  | 'figSlippers'
  | 'figShoes'
  | 'figRobe'
  | 'figOutfit'
  | 'figHead'
  | 'figJewelry'
  | 'figBag'
  | 'figFront'
  | 'jewelryCard'
  // Garage
  | 'garageBg'
  | 'carBack'
  | 'carFront'
  | 'garageDoor'
  | 'garageFront'
  // The meeting
  | 'meetBg'
  | 'loveWaiting'
  | 'loveSmitten'
  | 'meetFront';

/** A place the camera can be. Each has its own stack of layers on the same 900 x 1200 stage. */
export type SceneId = 'face' | 'arms' | 'legs' | 'hands' | 'feet' | 'figure' | 'garage' | 'meet';

/** Face proportions. All are gentle multipliers so every girl reads as a cute adult, no caricature. */
export interface Features {
  /** Multiplier on cheek width, 0.92 to 1.10. */
  faceWidth: number;
  /** 0 = angular jaw, 1 = soft round jaw. */
  jawSoftness: number;
  /** Multiplier on jaw width, 0.85 (narrow, heart-shaped) to 1.15 (full, round). */
  jawWidth: number;
  /** Chin height in stage px: negative = shorter face, positive = longer. -16 to 14. */
  chinDrop: number;
  /** 0 = small pointed chin, 1 = broad rounded chin. */
  chinWidth: number;
  /** Multiplier on eye size, 0.94 to 1.08. */
  eyeSize: number;
  /** Degrees the outer eye corner sits above the inner corner (0 to 8). Keep it under 4 for a level, almond-free eye. */
  eyeTilt: number;
  /** 0 = smooth lid with a faint crease, 1 = clearly defined crease. */
  lidFold: number;
  /** Multiplier on nose width, 0.85 to 1.2. */
  noseWidth: number;
  /** Nose tip height in stage px: negative = shorter and upturned, positive = longer. -8 to 8. */
  noseLength: number;
  /** Multiplier on lip height, 0.88 to 1.25. */
  lipFullness: number;
  /** Multiplier on brow thickness, 0.85 to 1.2. */
  browThickness: number;
  /** Multiplier on the gap between the eyes (and brows), 0.94 to 1.08. */
  eyeSpacing: number;
  /** How high the brow peaks: 0.6 = flat and bold, 1 = default, 1.4 = high and surprised. */
  browArch: number;
}

/** How she smiles once the makeover is done. The bad-day mouth never uses this. */
export interface Smile {
  /** 0 = closed, 1 = a big open smile with teeth. */
  open: number;
  /** Multiplier on the resting mouth width, 1.1 to 1.4. */
  width: number;
  /** How far the corners rise above the centre of the smile, in stage px. */
  lift: number;
  /** 0 = even, 1 = a lopsided smirk (the viewer's right corner rises more). */
  tilt: number;
}

/** Her finished hairstyle, as data. Every hair type must honour all of it. */
export interface HairStyle {
  /** Which side the part sits on, from the viewer's side. */
  part: 'left' | 'right';
  /** Multiplier on length: 0.8 = chin to shoulder, 1 = default, 1.15 = long. */
  length: number;
  /** Curtain fringe or shorter face-framing pieces in front. */
  fringe: boolean;
}

/** Hand-tuned skin ramp for one tone. Shadows run warm and saturated, not just darker. */
export interface SkinPalette {
  /** Main skin colour. */
  base: string;
  /** Lit side / forehead / cheekbone tone. */
  light: string;
  /** Soft specular highlight tone. */
  highlight: string;
  /** Core shadow (under chin, side of nose). */
  shade: string;
  /** Deepest shadow (nostrils, ear canal, mouth corners). */
  deep: string;
  /** Natural cheek flush. */
  blush: string;
  /** Natural lip colour with no lipstick. */
  lip: string;
  /** Lip shadow / corner colour. */
  lipDeep: string;
  /** Inflamed pimple bump colour: reads clearly on this tone. */
  pimple: string;
  /** Pimple head / sheen colour. */
  pimpleHead: string;
  /** Tired under-eye shadow colour: reads clearly on this tone. */
  eyebag: string;
}

export interface HairPalette {
  /** Main hair colour. */
  base: string;
  /** Shadow between strands / underside. */
  shade: string;
  /** Lit strands. */
  light: string;
  /** Glossy sheen. */
  shine: string;
  /** Thin line colour for strand details. */
  line: string;
}

export interface EyePalette {
  iris: string;
  irisDeep: string;
  irisLight: string;
}

export interface RobePalette {
  base: string;
  shade: string;
  trim: string;
}

/** One girl's complete look, as data. */
export interface Girl {
  id: string;
  name: string;
  blurb: string;
  toneId: string;
  features: Features;
  hairType: HairType;
  hairStyle: HairStyle;
  hairColorId: string;
  smile: Smile;
  eye: EyePalette;
}

export interface Eye {
  side: 'left' | 'right';
  cx: number;
  cy: number;
  /** Width of the eye opening. */
  w: number;
  /** Height of the eye opening at its tallest. */
  h: number;
  /** Degrees; positive lifts the outer corner. */
  tilt: number;
  /** 0 to 1, how defined the lid crease is. */
  lid: number;
  /** Almond-shaped eye opening (clip sclera and iris with this). */
  opening: Shape;
  /** Upper lash line, an open path from inner corner to outer corner. */
  lashLine: Shape;
  /** Lid crease, an open path above the opening. */
  crease: Shape;
  /** Suggested iris centre and radius. */
  iris: { cx: number; cy: number; r: number };
  inner: Point;
  outer: Point;
}

export interface Brow {
  side: 'left' | 'right';
  inner: Point;
  peak: Point;
  tail: Point;
  /** Centre line, an open path from inner end to tail. */
  line: Shape;
  /** Natural thickness in px. */
  thickness: number;
}

export interface Pimple {
  x: number;
  y: number;
  r: number;
}

/** All the anchors a layer needs. Every artist draws from these, so every layer fits every face. */
export interface Geometry {
  stage: { w: number; h: number };
  cx: number;
  face: Shape;
  neck: Shape;
  ears: { left: Shape; right: Shape };
  /** Half the face width at stage-y `y`. */
  faceHalfWidthAt: (y: number) => number;
  eyes: { left: Eye; right: Eye };
  brows: { left: Brow; right: Brow };
  /** Area between the inner brow ends where the comic unibrow grows. */
  unibrow: Rect;
  nose: {
    cx: number;
    bridgeTop: number;
    bridgeBottom: number;
    tipY: number;
    /** Half the distance between the nose wings. */
    wingHalf: number;
    nostrilY: number;
    nostrilGap: number;
  };
  mouth: {
    cx: number;
    cy: number;
    w: number;
    upperH: number;
    lowerH: number;
    /** Full lip area (this is the lipstick target). */
    whole: Shape;
    upper: Shape;
    lower: Shape;
    /** Open path along the parting line between the lips. */
    line: Shape;
  };
  /** The finished look's smile, drawn around `cx`, `cy` (the middle of the parting line). `top` is the highest the upper lip may reach. */
  smile: Smile & { cx: number; cy: number; w: number; upperH: number; lowerH: number; top: number };
  /** Fuzzy mustache area above the upper lip. */
  mustache: Rect;
  /** Under-eye bag areas (centre and half-size). */
  eyebags: { left: Rect; right: Rect };
  /** Where the comic pimples sit. Wild hair must leave these clear. */
  pimples: Pimple[];
  /** Cheek centres for blush, contour and highlighter. */
  cheeks: { left: Point; right: Point; rx: number; ry: number };
  /** Y of the top of the forehead skin where the hairline sits. */
  hairlineY: number;
}

export type Pose = 'stand' | 'drive' | 'meet';

/** Everything a layer's `build` needs. */
export interface ArtContext {
  /** Prefix for every SVG id, so layers composed into one document never collide. */
  uid: string;
  geo: Geometry;
  skin: SkinPalette;
  hair: HairPalette & { type: HairType; style: HairStyle };
  eye: EyePalette;
  robe: RobePalette;
  /** Lipstick for the finished look, or her own lip colour when she goes without. */
  lipstick: string;
  /** The lipstick shade she picked, worn or not: her lip liner matches it. */
  lipLiner: string;
  /** Her smile has a pencil line, and a shine, only when those steps were really done. */
  lined: boolean;
  glossy: boolean;
  makeup: MakeupPalette;
  nails: NailLook;
  outfit: Outfit;
  shoes: Accessory;
  bag: Accessory;
  jewelry: Accessory;
  car: CarLook;
  /** `stand` in the dressing room, `drive` at the wheel and `meet` when she sees him: he and the road are to our right, so she looks that way. */
  pose: Pose;
  /** The face layers showing right now, so the full figure and the driver wear exactly the face the player made. */
  headLayers: readonly LayerId[];
}

/** Every makeup colour, already matched to her skin tone. */
export interface MakeupPalette {
  /** Even, matching base: the skin tone itself with the chosen undertone. */
  foundation: string;
  /** One step lighter than the foundation, for under the eyes. */
  concealer: string;
  bronzer: string;
  blush: string;
  /** Main eyeshadow colour (base shade). */
  shadow: string;
  /** Deeper shade for the crease. */
  shadowCrease: string;
  /** Colour pressed onto the lid. */
  shadowLid: string;
  /** Sparkle on the middle of the lid. */
  shimmer: string;
  liner: string;
}

export interface NailLook {
  color: string;
  /** Second colour for the nail art. */
  accent: string;
  art: 'hearts' | 'daisies';
}

/** Clothes as data: the cut picks the drawing, the colours tint it. */
export interface Outfit {
  id: string;
  name: string;
  /** A one-piece dress, or a top with a skirt. */
  cut: 'dress' | 'set';
  /** Main fabric. */
  main: string;
  /** Second fabric: the skirt of a set, the sash of a dress. */
  second: string;
  /** Trim, buttons and pattern. */
  accent: string;
}

/** Shoes, a bag or jewelry. `style` picks the drawing. */
export interface Accessory {
  id: string;
  name: string;
  style: string;
  color: string;
  accent: string;
}

/** Her car. Its style and colours come from the outfit, so they always match. */
export interface CarLook {
  style: 'convertible' | 'bubble';
  body: string;
  /** Roof, stripes, seats. */
  second: string;
  accent: string;
}

export interface LayerDef {
  id: LayerId;
  /** Draw order, low = far back. */
  z: number;
  /** Region of the stage this layer draws in (tight, with padding). */
  bounds: (ctx: ArtContext) => Rect;
  /** Inner SVG markup in stage coordinates (no `<svg>` wrapper). */
  build: (ctx: ArtContext) => string;
  /**
   * Everything the player can change that alters this drawing (a shade, a haircut). The game redraws
   * a layer only when this changes, so leaving something out shows a stale picture. The art gate checks it.
   */
  uses?: (ctx: ArtContext) => unknown;
  /** Texture sharpness multiplier for layers seen zoomed in. Default 1. */
  detail?: number;
}

/** A hair type's art, for both the messy ("wild") and the finished ("styled") looks. */
export interface HairModule {
  backBounds: (ctx: ArtContext) => Rect;
  frontBounds: (ctx: ArtContext) => Rect;
  back: (ctx: ArtContext, state: HairState) => string;
  front: (ctx: ArtContext, state: HairState) => string;
}

/** A finger tool's art. Drawn in its own local space; `tip` is the working point. */
export interface ToolArt {
  id: string;
  bounds: Rect;
  /** Where the working tip sits in local coordinates. The tool is positioned so this lands on the finger. */
  tip: Point;
  /** Inner SVG markup in local coordinates. `tint` is the lipstick colour where relevant. */
  build: (uid: string, tint?: string) => string;
}
