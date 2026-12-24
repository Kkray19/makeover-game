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
  | 'eyeshadow'
  | 'eyes'
  | 'eyeliner'
  | 'lashes'
  | 'browsMessy'
  | 'browsClean'
  | 'lipsBare'
  | 'lipsColor'
  | 'lipsShine'
  | 'hairFrontWild'
  | 'hairFrontStyled';

/** Face proportions. All are gentle multipliers so every girl reads as a cute adult, no caricature. */
export interface Features {
  /** Multiplier on cheek width, 0.92 to 1.10. */
  faceWidth: number;
  /** 0 = angular jaw, 1 = soft round jaw. */
  jawSoftness: number;
  /** Multiplier on eye size, 0.94 to 1.08. */
  eyeSize: number;
  /** Degrees the outer eye corner sits above the inner corner (0 to 8). Keep it under 4 for a level, almond-free eye. */
  eyeTilt: number;
  /** 0 = smooth lid with a faint crease, 1 = clearly defined crease. */
  lidFold: number;
  /** Multiplier on nose width, 0.85 to 1.2. */
  noseWidth: number;
  /** Multiplier on lip height, 0.88 to 1.25. */
  lipFullness: number;
  /** Multiplier on brow thickness, 0.85 to 1.2. */
  browThickness: number;
  /** Multiplier on the gap between the eyes (and brows), 0.94 to 1.08. */
  eyeSpacing: number;
  /** How high the brow peaks: 0.6 = flat and bold, 1 = default, 1.4 = high and surprised. */
  browArch: number;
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
  hairColorId: string;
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

/** Everything a layer's `build` needs. */
export interface ArtContext {
  /** Prefix for every SVG id, so layers composed into one document never collide. */
  uid: string;
  geo: Geometry;
  skin: SkinPalette;
  hair: HairPalette & { type: HairType };
  eye: EyePalette;
  robe: RobePalette;
  /** Default lipstick colour for the finished look. */
  lipstick: string;
  /** Default blush / shadow / liner colours for the finished look. */
  makeup: { blush: string; shadow: string; liner: string };
}

export interface LayerDef {
  id: LayerId;
  /** Draw order, low = far back. */
  z: number;
  /** Region of the stage this layer draws in (tight, with padding). */
  bounds: (ctx: ArtContext) => Rect;
  /** Inner SVG markup in stage coordinates (no `<svg>` wrapper). */
  build: (ctx: ArtContext) => string;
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
