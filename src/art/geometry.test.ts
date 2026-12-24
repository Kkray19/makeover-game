/**
 * Tests that the face geometry puts every feature where it belongs, for all five girls.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { GIRLS } from '../data/girls';
import { CX, makeGeometry, STAGE } from './geometry';
import { pointInPoly } from './shapes';

describe.each(GIRLS)('geometry for $name', (girl) => {
  const geo = makeGeometry(girl.features, girl.smile);

  it('keeps every feature inside the face', () => {
    const inside = (x: number, y: number): boolean => pointInPoly(geo.face.poly, x, y);
    for (const e of [geo.eyes.left, geo.eyes.right]) {
      expect(inside(e.cx, e.cy)).toBe(true);
      expect(inside(e.outer.x, e.outer.y)).toBe(true);
    }
    expect(inside(geo.nose.cx, geo.nose.tipY)).toBe(true);
    expect(inside(geo.mouth.cx, geo.mouth.cy)).toBe(true);
    for (const p of geo.mouth.whole.poly) expect(inside(p.x, p.y)).toBe(true);
    for (const p of geo.pimples) expect(inside(p.x, p.y)).toBe(true);
  });

  it('is left-right symmetric', () => {
    expect(geo.eyes.left.cx + geo.eyes.right.cx).toBeCloseTo(STAGE.w);
    expect(geo.eyes.left.outer.x + geo.eyes.right.outer.x).toBeCloseTo(STAGE.w);
    expect(geo.eyes.left.outer.y).toBeCloseTo(geo.eyes.right.outer.y);
    expect(geo.brows.left.tail.x + geo.brows.right.tail.x).toBeCloseTo(STAGE.w);
  });

  it('lifts the outer eye corner by the tilt', () => {
    const e = geo.eyes.right;
    expect(e.outer.y).toBeLessThan(e.inner.y);
  });

  it('places pimples clear of eyes, brows and lips', () => {
    for (const p of geo.pimples) {
      for (const e of [geo.eyes.left, geo.eyes.right]) {
        expect(Math.hypot(p.x - e.cx, p.y - e.cy)).toBeGreaterThan(e.w * 0.5 + p.r + 8);
      }
      expect(pointInPoly(geo.mouth.whole.poly, p.x, p.y)).toBe(false);
      expect(p.y).toBeGreaterThan(geo.hairlineY + 20);
    }
  });

  it('puts the mouth below the nose and above the chin', () => {
    expect(geo.mouth.cy).toBeGreaterThan(geo.nose.tipY);
    expect(geo.mustache.y + geo.mustache.h).toBeLessThan(geo.mouth.cy - geo.mouth.upperH);
    expect(geo.mustache.h).toBeGreaterThan(10);
  });

  it('reports a face width that narrows toward the chin', () => {
    expect(geo.faceHalfWidthAt(500)).toBeGreaterThan(geo.faceHalfWidthAt(700));
    expect(geo.faceHalfWidthAt(700)).toBeGreaterThan(geo.faceHalfWidthAt(770));
    expect(geo.cx).toBe(CX);
  });
});
