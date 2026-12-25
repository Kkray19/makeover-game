/**
 * Coverage math for the finger tools. A tool paints a mask over a "before" layer; this grid tracks
 * how much of the *target* (the pimples, the lips) the brush has touched, entirely on the CPU, so
 * the 85% rule is exact, fast on a phone and unit-testable without any rendering.
 *
 * @author Krish Kowli
 */
import { pointInPoly, polyBounds } from '../art/shapes';
import type { Point, Rect } from '../art/types';

export type TargetShape =
  | { type: 'circle'; x: number; y: number; r: number }
  | { type: 'poly'; poly: readonly Point[] };

function shapeBounds(s: TargetShape): Rect {
  return s.type === 'circle' ? { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 } : polyBounds(s.poly);
}

function shapeContains(s: TargetShape, x: number, y: number): boolean {
  return s.type === 'circle' ? (x - s.x) ** 2 + (y - s.y) ** 2 <= s.r * s.r : pointInPoly(s.poly, x, y);
}

/** Union of shape bounds. */
export function targetBounds(shapes: readonly TargetShape[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of shapes) {
    const b = shapeBounds(s);
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export class CoverageGrid {
  readonly bounds: Rect;
  readonly cols: number;
  readonly rows: number;
  /** Region index per cell, -1 when the cell is not part of any target. */
  private readonly regionOf: Int16Array;
  private readonly painted: Uint8Array;
  private readonly regionTotals: number[];
  private readonly regionPainted: number[];
  private readonly centers: Point[];
  private total = 0;
  private paintedTotal = 0;

  /** `shapes` are the targets (each is one region, e.g. one pimple). `cell` is the grid size in stage px. */
  constructor(
    private readonly shapes: readonly TargetShape[],
    readonly cell = 4,
  ) {
    if (shapes.length === 0) throw new Error('CoverageGrid needs at least one target shape');
    this.bounds = targetBounds(shapes);
    this.cols = Math.max(1, Math.ceil(this.bounds.w / cell));
    this.rows = Math.max(1, Math.ceil(this.bounds.h / cell));
    this.regionOf = new Int16Array(this.cols * this.rows).fill(-1);
    this.painted = new Uint8Array(this.cols * this.rows);
    this.regionTotals = shapes.map(() => 0);
    this.regionPainted = shapes.map(() => 0);
    this.centers = shapes.map((s) => {
      const b = shapeBounds(s);
      return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    });
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const x = this.bounds.x + (col + 0.5) * cell;
        const y = this.bounds.y + (row + 0.5) * cell;
        const idx = shapes.findIndex((s) => shapeContains(s, x, y));
        if (idx >= 0) {
          this.regionOf[row * this.cols + col] = idx;
          this.regionTotals[idx] = (this.regionTotals[idx] ?? 0) + 1;
          this.total++;
        }
      }
    }
    // A shape too small to catch any cell centre still counts: give it its nearest cell.
    shapes.forEach((_s, i) => {
      if ((this.regionTotals[i] ?? 0) > 0) return;
      const c = this.centers[i];
      if (!c) return;
      const col = Math.min(this.cols - 1, Math.max(0, Math.floor((c.x - this.bounds.x) / cell)));
      const row = Math.min(this.rows - 1, Math.max(0, Math.floor((c.y - this.bounds.y) / cell)));
      const k = row * this.cols + col;
      if (this.regionOf[k] === -1) {
        this.regionOf[k] = i;
        this.regionTotals[i] = 1;
        this.total++;
      }
    });
  }

  get regionCount(): number {
    return this.shapes.length;
  }

  get targetCells(): number {
    return this.total;
  }

  /** Paint a round brush stamp. Returns how many target cells were newly covered. */
  stamp(x: number, y: number, r: number): number {
    const c0 = Math.max(0, Math.floor((x - r - this.bounds.x) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.floor((x + r - this.bounds.x) / this.cell));
    const r0 = Math.max(0, Math.floor((y - r - this.bounds.y) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((y + r - this.bounds.y) / this.cell));
    let fresh = 0;
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const k = row * this.cols + col;
        const region = this.regionOf[k] ?? -1;
        if (region < 0 || this.painted[k]) continue;
        const cx = this.bounds.x + (col + 0.5) * this.cell;
        const cy = this.bounds.y + (row + 0.5) * this.cell;
        if ((cx - x) ** 2 + (cy - y) ** 2 > r * r) continue;
        this.painted[k] = 1;
        this.regionPainted[region] = (this.regionPainted[region] ?? 0) + 1;
        this.paintedTotal++;
        fresh++;
      }
    }
    return fresh;
  }

  /** Fraction of all target cells painted, 0 to 1. */
  ratio(): number {
    return this.total === 0 ? 1 : this.paintedTotal / this.total;
  }

  /** Fraction of one region (one pimple) painted, 0 to 1. */
  regionRatio(i: number): number {
    const total = this.regionTotals[i] ?? 0;
    return total === 0 ? 1 : (this.regionPainted[i] ?? 0) / total;
  }

  regionCenter(i: number): Point {
    return this.centers[i] ?? { x: 0, y: 0 };
  }

  shape(i: number): TargetShape {
    const s = this.shapes[i];
    if (!s) throw new Error(`No region ${i}`);
    return s;
  }

  /** Mark one whole region painted: a popped pimple is gone, however little of it was touched. */
  fillRegion(i: number): void {
    for (let k = 0; k < this.regionOf.length; k++) {
      if (this.regionOf[k] !== i || this.painted[k]) continue;
      this.painted[k] = 1;
      this.regionPainted[i] = (this.regionPainted[i] ?? 0) + 1;
      this.paintedTotal++;
    }
  }

  /** Mark every target cell painted: the "rest finishes itself" step. */
  fillAll(): void {
    for (let k = 0; k < this.regionOf.length; k++) {
      const region = this.regionOf[k] ?? -1;
      if (region >= 0 && !this.painted[k]) {
        this.painted[k] = 1;
        this.regionPainted[region] = (this.regionPainted[region] ?? 0) + 1;
        this.paintedTotal++;
      }
    }
  }

  reset(): void {
    this.painted.fill(0);
    this.regionPainted.fill(0);
    this.paintedTotal = 0;
  }
}
