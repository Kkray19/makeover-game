/**
 * The camera: which 3:4 part of the stage fills the canvas, easing from one framing to the next.
 * Pure maths, so it is unit tested without a canvas.
 *
 * @author Krish Kowli
 */
import type { Point, Rect } from '../art/types';

export class Camera {
  private now: Rect;
  private goal: Rect;

  constructor(view: Rect) {
    this.now = { ...view };
    this.goal = { ...view };
  }

  get view(): Rect {
    return this.now;
  }

  /** Where it is heading. */
  get target(): Rect {
    return this.goal;
  }

  /** Move to a framing, or cut straight to it. */
  look(view: Rect, cut = false): void {
    this.goal = { ...view };
    if (cut) this.now = { ...view };
  }

  /** Ease towards the goal. Returns true while still moving. */
  tick(dtMs: number): boolean {
    const k = 1 - Math.exp(-dtMs / 130);
    let moving = false;
    for (const key of ['x', 'y', 'w', 'h'] as const) {
      const d = this.goal[key] - this.now[key];
      if (Math.abs(d) < 0.25) this.now[key] = this.goal[key];
      else {
        this.now[key] += d * k;
        moving = true;
      }
    }
    return moving;
  }

  /** A point on the canvas (0..1 across and down) in stage pixels. */
  toStage(u: number, v: number): Point {
    return { x: this.now.x + u * this.now.w, y: this.now.y + v * this.now.h };
  }

  /** A stage point as a fraction of the canvas. */
  toCanvas(p: Point): Point {
    return { x: (p.x - this.now.x) / this.now.w, y: (p.y - this.now.y) / this.now.h };
  }
}
