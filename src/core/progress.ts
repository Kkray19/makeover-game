/**
 * The rules of the makeover, with no pictures and no React: which step comes next, what finishing or
 * skipping one means, which layers are on screen, and the shuffled pick screen. Unit tested.
 *
 * @author Krish Kowli
 */

/** The parts of a step the rules care about. `data/steps.ts` has the full thing. */
export interface StepRule<Layer extends string = string> {
  id: string;
  scene: string;
  adds: readonly Layer[];
  removes: readonly Layer[];
  skip: 'leave' | 'auto';
  skipRemoves?: readonly Layer[];
}

export interface Progress {
  /** Steps finished, in play order. A skipped step is in here too. */
  done: readonly string[];
  /** Steps she went without. Always a subset of `done`. */
  skipped: readonly string[];
}

export const nextStep = <S extends { id: string }>(steps: readonly S[], p: Pick<Progress, 'done'>): S | null => steps.find((s) => !p.done.includes(s.id)) ?? null;

export function finishStep<P extends Progress>(p: P, id: string): P {
  return p.done.includes(id) ? p : { ...p, done: [...p.done, id] };
}

/** Skip a step. Optional ones are left off; the ones the story needs just happen. */
export function skipStep<P extends Progress>(p: P, step: Pick<StepRule, 'id' | 'skip'>): P {
  if (p.done.includes(step.id)) return p;
  return { ...finishStep(p, step.id), skipped: step.skip === 'leave' ? [...p.skipped, step.id] : p.skipped };
}

/** Take back the last step. */
export function undoStep<P extends Progress>(p: P): P {
  const last = p.done[p.done.length - 1];
  return last === undefined ? p : { ...p, done: p.done.slice(0, -1), skipped: p.skipped.filter((id) => id !== last) };
}

/** True when the step was really done, not skipped. */
export const applied = (p: Progress, id: string): boolean => p.done.includes(id) && !p.skipped.includes(id);

/** The layers showing in a scene: start with its base, then play back every finished step in order. */
export function visibleLayers<Layer extends string>(steps: readonly StepRule<Layer>[], base: readonly Layer[], scene: string, p: Progress): Layer[] {
  const on = new Set<Layer>(base);
  for (const s of steps) {
    if (s.scene !== scene || !p.done.includes(s.id)) continue;
    const skipped = p.skipped.includes(s.id);
    (skipped ? (s.skipRemoves ?? []) : s.removes).forEach((l) => on.delete(l));
    if (!skipped) s.adds.forEach((l) => on.add(l));
  }
  return [...on];
}

/** Keep only a clean run of finished steps: drop unknown ids, and anything after the first gap. */
export function repairProgress(steps: readonly { id: string }[], p: Progress): Progress {
  const done: string[] = [];
  for (const s of steps) {
    if (!p.done.includes(s.id)) break;
    done.push(s.id);
  }
  return { done, skipped: p.skipped.filter((id) => done.includes(id)) };
}

/** A fair shuffle (Fisher-Yates), so nobody is always last on the pick screen. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}
