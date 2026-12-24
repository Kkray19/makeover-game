/**
 * Small pure geometry toolkit: a path builder that records an SVG path and a flattened polygon at
 * the same time, plus polygon queries. The engine uses the polygons (no pixels needed) to build
 * coverage targets, so the maths stays unit-testable without a browser.
 *
 * @author Krish Kowli
 */
import type { Point, Rect, Shape } from './types';

/** Round to 2 decimals for compact SVG output. */
export const r2 = (n: number): number => Math.round(n * 100) / 100;

type Transform = (p: Point) => Point;

/** Builds an SVG path string and a flattened polygon together. Absolute commands only. */
export class PathBuilder {
  private readonly cmds: string[] = [];
  private readonly pts: Point[] = [];
  private cur: Point = { x: 0, y: 0 };

  /** `tf` maps every point as it is added (mirroring, rotating). `steps` is curve flattening detail. */
  constructor(
    private readonly tf: Transform = (p) => p,
    private readonly steps = 14,
  ) {}

  moveTo(x: number, y: number): this {
    const p = this.tf({ x, y });
    this.cmds.push(`M${r2(p.x)} ${r2(p.y)}`);
    this.pts.push(p);
    this.cur = p;
    return this;
  }

  lineTo(x: number, y: number): this {
    const p = this.tf({ x, y });
    this.cmds.push(`L${r2(p.x)} ${r2(p.y)}`);
    this.pts.push(p);
    this.cur = p;
    return this;
  }

  cubicTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): this {
    const c1 = this.tf({ x: x1, y: y1 });
    const c2 = this.tf({ x: x2, y: y2 });
    const p = this.tf({ x, y });
    const p0 = this.cur;
    this.cmds.push(`C${r2(c1.x)} ${r2(c1.y)} ${r2(c2.x)} ${r2(c2.y)} ${r2(p.x)} ${r2(p.y)}`);
    for (let i = 1; i <= this.steps; i++) {
      const t = i / this.steps;
      const u = 1 - t;
      this.pts.push({
        x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p.x,
        y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p.y,
      });
    }
    this.cur = p;
    return this;
  }

  quadTo(x1: number, y1: number, x: number, y: number): this {
    const c = this.tf({ x: x1, y: y1 });
    const p = this.tf({ x, y });
    const p0 = this.cur;
    this.cmds.push(`Q${r2(c.x)} ${r2(c.y)} ${r2(p.x)} ${r2(p.y)}`);
    for (let i = 1; i <= this.steps; i++) {
      const t = i / this.steps;
      const u = 1 - t;
      this.pts.push({
        x: u * u * p0.x + 2 * u * t * c.x + t * t * p.x,
        y: u * u * p0.y + 2 * u * t * c.y + t * t * p.y,
      });
    }
    this.cur = p;
    return this;
  }

  close(): this {
    this.cmds.push('Z');
    return this;
  }

  build(): Shape {
    return { d: this.cmds.join(' '), poly: this.pts.slice() };
  }
}

/** Mirror a point across the vertical line x = `cx`. */
export const mirrorPoint =
  (cx: number): Transform =>
  (p) => ({ x: 2 * cx - p.x, y: p.y });

/** Rotate by `deg` degrees (screen space, y down) around `c`, after applying `then`. */
export const rotateAbout =
  (c: Point, deg: number, then: Transform = (p) => p): Transform =>
  (p0) => {
    const p = then(p0);
    const a = (deg * Math.PI) / 180;
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    return { x: c.x + dx * Math.cos(a) - dy * Math.sin(a), y: c.y + dx * Math.sin(a) + dy * Math.cos(a) };
  };

/** Even-odd point-in-polygon test. */
export function pointInPoly(poly: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Horizontal extent of a polygon at height `y`, or null if the line misses it. */
export function xRangeAt(poly: readonly Point[], y: number): [number, number] | null {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
      const x = a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
      if (x < min) min = x;
      if (x > max) max = x;
    }
  }
  return min <= max ? [min, max] : null;
}

/** Axis-aligned bounds of a point set. */
export function polyBounds(poly: readonly Point[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of poly) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Grow a rect by `pad` on every side. */
export const padRect = (r: Rect, pad: number): Rect => ({
  x: r.x - pad,
  y: r.y - pad,
  w: r.w + pad * 2,
  h: r.h + pad * 2,
});
