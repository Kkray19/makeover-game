/**
 * The finger-tool steps as data. Each step says which layer it removes or reveals, which shapes
 * are the target (for the 85% coverage rule) and how big the brush is. Adding a step means adding
 * an entry here and the art it reveals.
 *
 * @author Krish Kowli
 */
import type { TargetShape } from '../core/coverage';
import type { Geometry, LayerId } from '../art/types';

export type StepId = 'pimples' | 'lipstick';

export interface StepDef {
  id: StepId;
  title: string;
  hint: string;
  /** Tool art id (see `art/tools.ts`). */
  tool: 'pimple-remover' | 'lipstick';
  /** Brush radius in stage px. */
  brushRadius: number;
  /** Coverage that finishes the step. */
  threshold: number;
  /** Layers shown until painted over. */
  before: readonly LayerId[];
  /** Layers revealed where painted. */
  after: readonly LayerId[];
  /** Layers shown once the step is finished: the little reward. Usually the same as `after`. */
  done: readonly LayerId[];
  /** Target shapes for this face; each shape is one region (one pimple). */
  targets: (geo: Geometry) => TargetShape[];
  /** Pop each region (one pimple) with a burst once it is mostly covered. */
  popRegions: boolean;
}

export const STEPS: readonly StepDef[] = [
  {
    id: 'pimples',
    title: 'Pop the pimples',
    hint: 'Swipe the wand over every pimple',
    tool: 'pimple-remover',
    brushRadius: 30,
    threshold: 0.85,
    before: ['pimples'],
    after: [],
    done: [],
    targets: (geo) => geo.pimples.map((p) => ({ type: 'circle', x: p.x, y: p.y, r: p.r + 5 })),
    popRegions: true,
  },
  {
    id: 'lipstick',
    title: 'Lipstick time',
    hint: 'Paint over her lips',
    tool: 'lipstick',
    brushRadius: 17,
    threshold: 0.85,
    before: ['lipsBare'],
    after: ['lipsColor', 'lipsShine'],
    done: ['lipsSmile'],
    targets: (geo) => [{ type: 'poly', poly: geo.mouth.whole.poly }],
    popRegions: false,
  },
];

export function getStep(id: string): StepDef {
  const step = STEPS.find((s) => s.id === id);
  if (!step) throw new Error(`Unknown step: ${id}`);
  return step;
}
