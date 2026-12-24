/**
 * Tests for the step state machine: the 85% rule and the self-finish.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { StepRunner } from './stepRunner';

describe('StepRunner', () => {
  it('starts ready and moves to painting on the first touch of the target', () => {
    const s = new StepRunner();
    expect(s.phase).toBe('ready');
    expect(s.update(0)).toBe('ready');
    expect(s.update(0.1)).toBe('painting');
  });

  it('finishes itself at 85%, not before', () => {
    const s = new StepRunner();
    expect(s.update(0.84)).toBe('painting');
    expect(s.update(0.85)).toBe('finishing');
  });

  it('honours a custom threshold', () => {
    const s = new StepRunner({ threshold: 0.5 });
    expect(s.update(0.49)).toBe('painting');
    expect(s.update(0.5)).toBe('finishing');
  });

  it('finishes over time and then stays done', () => {
    const s = new StepRunner({ finishMs: 400 });
    s.update(0.9);
    expect(s.tick(100)).toBe('finishing');
    expect(s.finishProgress).toBeCloseTo(0.25);
    expect(s.tick(300)).toBe('done');
    expect(s.finishProgress).toBe(1);
    expect(s.tick(50)).toBe('done');
    expect(s.update(0)).toBe('done');
  });

  it('never loses coverage', () => {
    const s = new StepRunner();
    s.update(0.6);
    s.update(0.2);
    expect(s.coverage).toBe(0.6);
  });

  it('ignores time before finishing starts', () => {
    const s = new StepRunner();
    s.update(0.3);
    expect(s.tick(10000)).toBe('painting');
  });

  it('can be completed directly (restoring a save) and reset', () => {
    const s = new StepRunner();
    s.complete();
    expect(s.phase).toBe('done');
    expect(s.coverage).toBe(1);
    s.reset();
    expect(s.phase).toBe('ready');
    expect(s.coverage).toBe(0);
  });
});
