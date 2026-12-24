/**
 * The state machine for one finger-tool step: waiting, painting, finishing itself, done. The
 * brief says a step is done at about 85% coverage and the rest finishes itself, so nobody hunts
 * for the last pixel. Pure logic: the stage feeds it coverage and time, it says what phase we're in.
 *
 * @author Krish Kowli
 */

export type StepPhase = 'ready' | 'painting' | 'finishing' | 'done';

export interface StepRunnerOptions {
  /** Coverage (0 to 1) at which the step finishes itself. Default 0.85. */
  threshold?: number;
  /** How long the self-finish animation lasts, in ms. Default 450. */
  finishMs?: number;
}

export class StepRunner {
  private readonly threshold: number;
  private readonly finishMs: number;
  private current: StepPhase = 'ready';
  private elapsed = 0;
  private best = 0;

  constructor(opts: StepRunnerOptions = {}) {
    this.threshold = opts.threshold ?? 0.85;
    this.finishMs = opts.finishMs ?? 450;
  }

  get phase(): StepPhase {
    return this.current;
  }

  /** Highest coverage seen so far (coverage never goes backwards). */
  get coverage(): number {
    return this.best;
  }

  /** 0 to 1 while finishing; 1 once done; 0 before. */
  get finishProgress(): number {
    if (this.current === 'done') return 1;
    return this.current === 'finishing' ? Math.min(1, this.elapsed / this.finishMs) : 0;
  }

  /** Report the current coverage after a brush stroke. Returns the phase afterwards. */
  update(coverage: number): StepPhase {
    if (this.current === 'finishing' || this.current === 'done') return this.current;
    this.best = Math.max(this.best, Math.min(1, Math.max(0, coverage)));
    if (this.best >= this.threshold) {
      this.current = 'finishing';
      this.elapsed = 0;
    } else if (this.best > 0) {
      this.current = 'painting';
    }
    return this.current;
  }

  /** Advance time by `dtMs`. Returns the phase afterwards. */
  tick(dtMs: number): StepPhase {
    if (this.current !== 'finishing') return this.current;
    this.elapsed += Math.max(0, dtMs);
    if (this.elapsed >= this.finishMs) this.current = 'done';
    return this.current;
  }

  /** Skip straight to done (restoring a saved step). */
  complete(): void {
    this.best = 1;
    this.current = 'done';
  }

  reset(): void {
    this.current = 'ready';
    this.elapsed = 0;
    this.best = 0;
  }
}
