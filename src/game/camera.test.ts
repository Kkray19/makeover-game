/**
 * Tests for the camera maths: easing, cuts, and screen to stage and back.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { Camera } from './camera';

const FULL = { x: 0, y: 0, w: 900, h: 1200 };
const LIPS = { x: 255, y: 440, w: 390, h: 520 };

describe('camera', () => {
  it('eases to a framing and settles exactly on it', () => {
    const c = new Camera(FULL);
    c.look(LIPS);
    expect(c.tick(16)).toBe(true);
    expect(c.view.w).toBeLessThan(900);
    expect(c.view.w).toBeGreaterThan(390);
    let ticks = 0;
    while (c.tick(16)) if (++ticks > 200) throw new Error('never settles');
    expect(c.view).toEqual(LIPS);
  });

  it('keeps 3:4 all the way, so nothing stretches', () => {
    const c = new Camera(FULL);
    c.look(LIPS);
    for (let i = 0; i < 20; i++) {
      c.tick(16);
      expect(c.view.h / c.view.w).toBeCloseTo(4 / 3, 2);
    }
  });

  it('cuts straight to a framing', () => {
    const c = new Camera(FULL);
    c.look(LIPS, true);
    expect(c.view).toEqual(LIPS);
    expect(c.tick(16)).toBe(false);
  });

  it('maps the canvas to the stage and back', () => {
    const c = new Camera(LIPS);
    expect(c.toStage(0.5, 0.5)).toEqual({ x: 450, y: 700 });
    const p = c.toCanvas(c.toStage(0.2, 0.9));
    expect(p.x).toBeCloseTo(0.2);
    expect(p.y).toBeCloseTo(0.9);
  });
});
