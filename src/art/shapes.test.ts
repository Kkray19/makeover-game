/**
 * Tests for the path builder and polygon helpers.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { PathBuilder, mirrorPoint, padRect, pointInPoly, polyBounds, rotateAbout, xRangeAt } from './shapes';

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

describe('PathBuilder', () => {
  it('records an SVG path and a flattened polygon together', () => {
    const s = new PathBuilder().moveTo(0, 0).lineTo(10, 0).quadTo(10, 10, 0, 10).close().build();
    expect(s.d).toBe('M0 0 L10 0 Q10 10 0 10 Z');
    expect(s.poly[0]).toEqual({ x: 0, y: 0 });
    expect(s.poly.at(-1)?.x).toBeCloseTo(0);
    expect(s.poly.at(-1)?.y).toBeCloseTo(10);
    expect(s.poly.length).toBeGreaterThan(10);
  });

  it('flattens cubics to points on the curve', () => {
    const s = new PathBuilder().moveTo(0, 0).cubicTo(0, 10, 10, 10, 10, 0).build();
    const mid = s.poly[Math.floor(s.poly.length / 2)];
    expect(mid?.y).toBeGreaterThan(5);
  });

  it('applies a transform to every point', () => {
    const s = new PathBuilder(mirrorPoint(50)).moveTo(60, 5).lineTo(70, 5).build();
    expect(s.d).toBe('M40 5 L30 5');
  });

  it('rotates about a centre', () => {
    const p = rotateAbout({ x: 0, y: 0 }, 90)({ x: 10, y: 0 });
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(10);
  });
});

describe('polygon queries', () => {
  it('tests point containment', () => {
    expect(pointInPoly(square, 5, 5)).toBe(true);
    expect(pointInPoly(square, 15, 5)).toBe(false);
  });

  it('finds the horizontal extent at a height', () => {
    expect(xRangeAt(square, 5)).toEqual([0, 10]);
    expect(xRangeAt(square, 20)).toBeNull();
  });

  it('computes bounds and padding', () => {
    expect(polyBounds(square)).toEqual({ x: 0, y: 0, w: 10, h: 10 });
    expect(padRect({ x: 0, y: 0, w: 10, h: 10 }, 2)).toEqual({ x: -2, y: -2, w: 14, h: 14 });
  });
});
