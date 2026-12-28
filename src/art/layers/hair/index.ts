/**
 * Hair layers. Each hair type (straight, curly, coily) is its own module drawing both the wild
 * (messy) and styled (finished) looks; this file registers the four layers and dispatches by
 * `ctx.hair.type`, so changing a girl's hair type is a data change.
 *
 * @author Krish Kowli
 */
import type { HairModule, HairType, LayerDef } from '../../types';
import { coilyHair } from './coily';
import { curlyHair } from './curly';
import { straightHair } from './straight';
import { hairWashLayers } from './wash';

export const HAIR_MODULES: Record<HairType, HairModule> = {
  straight: straightHair,
  curly: curlyHair,
  coily: coilyHair,
};

export const hairLayers: LayerDef[] = [
  ...hairWashLayers,
  { id: 'hairBackWild', z: 10, bounds: (c) => HAIR_MODULES[c.hair.type].backBounds(c), build: (c) => HAIR_MODULES[c.hair.type].back(c, 'wild'), uses: (c) => c.hair, detail: 1.3 },
  { id: 'hairBackStyled', z: 11, bounds: (c) => HAIR_MODULES[c.hair.type].backBounds(c), build: (c) => HAIR_MODULES[c.hair.type].back(c, 'styled'), uses: (c) => c.hair, detail: 1.3 },
  { id: 'hairFrontWild', z: 80, bounds: (c) => HAIR_MODULES[c.hair.type].frontBounds(c), build: (c) => HAIR_MODULES[c.hair.type].front(c, 'wild'), uses: (c) => c.hair, detail: 1.3 },
  { id: 'hairFrontStyled', z: 81, bounds: (c) => HAIR_MODULES[c.hair.type].frontBounds(c), build: (c) => HAIR_MODULES[c.hair.type].front(c, 'styled'), uses: (c) => c.hair, detail: 1.3 },
];
