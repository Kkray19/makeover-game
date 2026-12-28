/**
 * Tests for the coverage grid: exactness of the 85% maths, regions, and the finish-itself fill.
 *
 * @author Krish Kowli
 */
import { describe, expect, it } from 'vitest';
import { CoverageGrid } from './coverage';

const circle = (x: number, y: number, r: number) => ({ type: 'circle' as const, x, y, r });

describe('CoverageGrid', () => {
  it('starts empty and reports no coverage', () => {
    const g = new CoverageGrid([circle(50, 50, 20)], 2);
    expect(g.ratio()).toBe(0);
    expect(g.targetCells).toBeGreaterThan(100);
  });

  it('is fully covered by a brush that contains the target', () => {
    const g = new CoverageGrid([circle(50, 50, 20)], 2);
    g.stamp(50, 50, 25);
    expect(g.ratio()).toBe(1);
  });

  it('ignores stamps that miss the target', () => {
    const g = new CoverageGrid([circle(50, 50, 10)], 2);
    expect(g.stamp(200, 200, 15)).toBe(0);
    expect(g.stamp(50, 80, 5)).toBe(0);
    expect(g.ratio()).toBe(0);
  });

  it('measures a partial stamp close to the true area fraction', () => {
    const g = new CoverageGrid([circle(100, 100, 40)], 2);
    // Brush radius 20 centred on the target covers (20/40)^2 = 25% of its area.
    g.stamp(100, 100, 20);
    expect(g.ratio()).toBeGreaterThan(0.22);
    expect(g.ratio()).toBeLessThan(0.28);
  });

  it('never double counts the same cells', () => {
    const g = new CoverageGrid([circle(60, 60, 20)], 2);
    const first = g.stamp(60, 60, 12);
    const second = g.stamp(60, 60, 12);
    expect(first).toBeGreaterThan(0);
    expect(second).toBe(0);
  });

  it('tracks each region separately', () => {
    const g = new CoverageGrid([circle(40, 40, 12), circle(200, 40, 12)], 2);
    g.stamp(40, 40, 20);
    expect(g.regionRatio(0)).toBe(1);
    expect(g.regionRatio(1)).toBe(0);
    expect(g.ratio()).toBeCloseTo(0.5, 1);
  });

  it('fillRegion finishes one region, counting each cell once', () => {
    const g = new CoverageGrid([circle(40, 40, 12), circle(200, 40, 12)], 2);
    g.stamp(36, 40, 8);
    g.fillRegion(0);
    g.fillRegion(0);
    expect(g.regionRatio(0)).toBe(1);
    expect(g.regionRatio(1)).toBe(0);
    expect(g.ratio()).toBeCloseTo(0.5, 1);
    g.fillRegion(1);
    expect(g.ratio()).toBe(1);
  });

  it('counts a target too small for any cell centre', () => {
    const g = new CoverageGrid([circle(40, 40, 0.5)], 8);
    expect(g.targetCells).toBe(1);
    g.stamp(40, 40, 6);
    expect(g.ratio()).toBe(1);
  });

  it('handles polygon targets', () => {
    const tri = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 50, y: 80 },
    ];
    const g = new CoverageGrid([{ type: 'poly', poly: tri }], 4);
    g.stamp(50, 25, 60);
    expect(g.ratio()).toBeGreaterThan(0.8);
  });

  it('fillAll finishes the rest, and reset clears it', () => {
    const g = new CoverageGrid([circle(50, 50, 20)], 2);
    g.stamp(50, 50, 8);
    expect(g.ratio()).toBeLessThan(0.5);
    g.fillAll();
    expect(g.ratio()).toBe(1);
    expect(g.regionRatio(0)).toBe(1);
    g.reset();
    expect(g.ratio()).toBe(0);
  });

  it('reaches 85% with a sweeping stroke of a finger-sized brush', () => {
    // A 130 x 60 lip-like target, painted with a 17px brush in horizontal passes.
    const g = new CoverageGrid([{ type: 'poly', poly: [{ x: 0, y: 0 }, { x: 130, y: 0 }, { x: 130, y: 60 }, { x: 0, y: 60 }] }], 4);
    for (let y = 8; y <= 52; y += 14) for (let x = 0; x <= 130; x += 5) g.stamp(x, y, 17);
    expect(g.ratio()).toBeGreaterThanOrEqual(0.85);
  });

  it('rejects an empty target list', () => {
    expect(() => new CoverageGrid([], 4)).toThrow();
  });
});
