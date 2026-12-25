/**
 * Little things that fly off the tools: foam, water, plucked hairs, powder, sparkles. Each is one
 * small vector drawing with a speed, a pull and a lifetime.
 *
 * @author Krish Kowli
 */
import { Container, Graphics } from 'pixi.js';
import type { Point } from '../art/types';
import type { FxId } from '../data/steps';

const MAX = 80;

interface Bit {
  node: Graphics;
  vx: number;
  vy: number;
  pull: number;
  spin: number;
  grow: number;
  size: number;
  age: number;
  life: number;
}

const rand = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

const star = (g: Graphics, r: number, color: number): Graphics => {
  const pts: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const q = i % 2 ? r * 0.28 : r;
    pts.push(Math.cos(a) * q, Math.sin(a) * q);
  }
  return g.poly(pts).fill({ color });
};

export class Particles {
  readonly root = new Container();
  private readonly bits: Bit[] = [];

  /** `scale` keeps particles the same size on screen when the camera is zoomed in. */
  emit(kind: FxId, at: Point, scale: number, hairColor: string): void {
    const n = kind === 'mist' ? 5 : kind === 'foam' || kind === 'water' || kind === 'dust' ? 2 : 1;
    for (let i = 0; i < n; i++) this.add(kind, at, scale, hairColor);
  }

  private add(kind: FxId, at: Point, scale: number, hairColor: string): void {
    if (this.bits.length >= MAX) return;
    const g = new Graphics();
    const bit: Bit = { node: g, vx: rand(-0.06, 0.06), vy: rand(-0.05, 0.05), pull: 0, spin: 0, grow: 0, size: scale, age: 0, life: 600 };
    let spread = 26;
    switch (kind) {
      case 'foam': {
        const r = rand(5, 15);
        g.circle(0, 0, r).fill({ color: 0xffffff, alpha: 0.95 }).stroke({ color: 0xc9b9e4, width: 1.5, alpha: 0.7 });
        g.circle(-r * 0.3, -r * 0.35, r * 0.22).fill({ color: 0xffffff });
        Object.assign(bit, { vy: rand(-0.12, -0.03), pull: -0.00006, life: rand(500, 900) });
        spread = 46;
        break;
      }
      case 'water':
        g.ellipse(0, 0, rand(2.5, 4.5), rand(6, 11)).fill({ color: 0xa8dcf2, alpha: 0.9 });
        Object.assign(bit, { vx: rand(-0.12, 0.08), vy: rand(0.05, 0.2), pull: 0.0011, life: rand(420, 650) });
        spread = 40;
        break;
      case 'hairs':
        g.moveTo(-9, 0).quadraticCurveTo(0, rand(-8, 8), 9, 0).stroke({ color: hairColor, width: 2.4, cap: 'round' });
        Object.assign(bit, { vx: rand(-0.14, 0.14), vy: rand(-0.18, -0.02), pull: 0.0008, spin: rand(-0.01, 0.01), life: 750 });
        break;
      case 'snips':
        g.moveTo(0, -12).bezierCurveTo(10, -6, -9, 4, 3, 13).stroke({ color: hairColor, width: 4.5, cap: 'round' });
        Object.assign(bit, { vx: rand(-0.12, 0.12), vy: rand(-0.12, 0.02), pull: 0.0009, spin: rand(-0.006, 0.006), life: 950 });
        spread = 40;
        break;
      case 'dust':
        g.circle(0, 0, rand(7, 16)).fill({ color: 0xfff3ea, alpha: 0.5 });
        Object.assign(bit, { vy: rand(-0.06, 0), grow: 0.0014, life: rand(420, 700) });
        spread = 40;
        break;
      case 'mist':
        g.circle(0, 0, rand(1.6, 3.4)).fill({ color: 0xffffff, alpha: 0.95 });
        Object.assign(bit, { vx: rand(-0.18, 0.02), vy: rand(-0.02, 0.16), life: rand(300, 620) });
        spread = 90;
        break;
      case 'air':
        g.moveTo(24, -10).bezierCurveTo(8, -16, -4, 4, -26, 0).stroke({ color: 0xffffff, width: 3.5, alpha: 0.75, cap: 'round' });
        Object.assign(bit, { vx: rand(-0.4, -0.22), vy: rand(0.06, 0.2), life: 420 });
        spread = 50;
        break;
      case 'sparkle':
        star(g, rand(7, 15), Math.random() < 0.5 ? 0xffffff : 0xffe39a);
        Object.assign(bit, { vy: rand(-0.09, -0.02), spin: rand(-0.004, 0.004), life: rand(450, 800) });
        spread = 40;
        break;
    }
    g.position.set(at.x + rand(-spread, spread) * scale, at.y + rand(-spread, spread) * scale);
    g.scale.set(scale);
    if (kind !== 'water' && kind !== 'air') g.rotation = rand(0, 6.28);
    this.root.addChild(g);
    this.bits.push(bit);
  }

  /** A ring and a puff of confetti where something pops, `size` stage px wide at the end. */
  burst(at: Point, size: number): void {
    const colors = [0xffffff, 0xffc4d6, 0xffe3a6, 0xc9f3ee];
    const g = new Graphics();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      g.circle(Math.cos(a) * 50, Math.sin(a) * 50, 8 - (i % 3) * 2).fill({ color: colors[i % colors.length] ?? 0xffffff });
    }
    g.circle(0, 0, 36).stroke({ color: 0xffffff, width: 5, alpha: 0.8 });
    g.position.set(at.x, at.y);
    const start = size / 320;
    g.scale.set(start);
    this.root.addChild(g);
    this.bits.push({ node: g, vx: 0, vy: 0, pull: 0, spin: 0, grow: 0.0058, size: start, age: 0, life: 380 });
  }

  tick(dt: number): void {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i];
      if (!b) continue;
      b.age += dt;
      b.vy += b.pull * dt;
      b.node.x += b.vx * dt * b.size;
      b.node.y += b.vy * dt * b.size;
      b.node.rotation += b.spin * dt;
      const t = Math.min(1, b.age / b.life);
      b.node.scale.set(b.size * (1 + b.grow * b.age));
      b.node.alpha = 1 - t * t;
      if (t >= 1) {
        b.node.destroy();
        this.bits.splice(i, 1);
      }
    }
  }
}
