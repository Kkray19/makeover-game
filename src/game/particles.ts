/**
 * Little things that fly off the tools: foam, water, plucked hairs, powder, sparkles, and whole locks
 * of hair. All of them are small and thin, so they show that something is happening without covering
 * it. Sizes are in CSS pixels, so they look the same however close the camera is.
 *
 * @author Krish Kowli
 */
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { HairPalette, Point } from '../art/types';
import type { FxId } from '../data/steps';

const MAX = 70;

interface Bit {
  node: Container;
  vx: number;
  vy: number;
  pull: number;
  spin: number;
  grow: number;
  size: number;
  age: number;
  life: number;
  /** A texture made just for this one, thrown away with it. */
  texture?: Texture;
}

const rand = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

const HOW_MANY: Partial<Record<FxId, number>> = { water: 3, dust: 5, mist: 6, hairs: 2, snips: 2 };

const star = (g: Graphics, r: number, color: number): Graphics => {
  const pts: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const q = i % 2 ? r * 0.26 : r;
    pts.push(Math.cos(a) * q, Math.sin(a) * q);
  }
  return g.poly(pts).fill({ color });
};

/** A strand that is thick in the middle and comes to a point at both ends. */
const strand = (g: Graphics, len: number, bend: number, thick: number, color: string, alpha = 1): Graphics =>
  g
    .moveTo(-len / 2, 0)
    .quadraticCurveTo(0, bend - thick, len / 2, 0)
    .quadraticCurveTo(0, bend + thick, -len / 2, 0)
    .fill({ color, alpha });

export class Particles {
  readonly root = new Container();
  private readonly bits: Bit[] = [];

  /** `css` is one CSS pixel in stage pixels. */
  emit(kind: FxId, at: Point, css: number, hair?: HairPalette): void {
    const n = HOW_MANY[kind] ?? 1;
    for (let i = 0; i < n; i++) this.add(kind, at, css, hair);
  }

  private add(kind: FxId, at: Point, css: number, hair?: HairPalette): void {
    if (this.bits.length >= MAX) return;
    const g = new Graphics();
    const bit: Bit = { node: g, vx: rand(-0.04, 0.04), vy: rand(-0.04, 0.04), pull: 0, spin: 0, grow: 0, size: css, age: 0, life: 600 };
    let near = 0;
    let far = 30;
    let turn = rand(0, 6.28);
    switch (kind) {
      case 'foam': {
        const r = rand(2.5, 6);
        g.circle(0, 0, r).fill({ color: 0xffffff, alpha: 0.92 }).stroke({ color: 0xc9b9e4, width: 0.8, alpha: 0.6 });
        g.circle(-r * 0.3, -r * 0.35, r * 0.2).fill({ color: 0xffffff });
        Object.assign(bit, { vy: rand(-0.09, -0.03), life: rand(450, 800) });
        [near, far] = [14, 40];
        break;
      }
      case 'water': {
        const r = rand(1, 1.9);
        g.moveTo(0, -r * 4.2).quadraticCurveTo(r * 1.3, -r * 0.6, r, r * 0.4).arc(0, r * 0.4, r, 0, Math.PI).quadraticCurveTo(-r * 1.3, -r * 0.6, 0, -r * 4.2).fill({ color: 0xc4ecfa, alpha: 0.95 });
        g.circle(-r * 0.3, r * 0.3, r * 0.35).fill({ color: 0xffffff });
        Object.assign(bit, { vx: rand(-0.05, 0.05), vy: rand(0.08, 0.2), pull: 0.0008, life: rand(320, 560) });
        far = 34;
        turn = 0;
        break;
      }
      case 'hairs':
        strand(g, rand(5, 9), rand(-3, 3), 0.55, hair?.shade ?? '#3a2219');
        Object.assign(bit, { vx: rand(-0.09, 0.09), vy: rand(-0.12, -0.02), pull: 0.0005, spin: rand(-0.008, 0.008), life: 700 });
        far = 14;
        break;
      case 'snips':
        strand(g, rand(8, 14), rand(3, 6), 1.5, hair?.base ?? '#5a3a28');
        strand(g, 7, 3, 0.4, hair?.light ?? '#8a5a3c', 0.9);
        Object.assign(bit, { vx: rand(-0.08, 0.08), vy: rand(-0.08, 0.02), pull: 0.0007, spin: rand(-0.007, 0.007), life: 850 });
        far = 18;
        break;
      case 'dust':
        g.circle(0, 0, rand(0.7, 1.7)).fill({ color: 0xfff1e6, alpha: 0.85 });
        Object.assign(bit, { vx: rand(-0.05, 0.05), vy: rand(-0.06, 0.01), life: rand(420, 760) });
        [near, far] = [8, 34];
        break;
      case 'mist':
        g.circle(0, 0, rand(0.6, 1.5)).fill({ color: 0xffffff, alpha: 0.9 });
        Object.assign(bit, { vx: rand(-0.12, 0.02), vy: rand(-0.02, 0.1), life: rand(280, 560) });
        far = 46;
        break;
      case 'air':
        strand(g, rand(22, 38), rand(-5, 5), 0.7, '#ffffff', 0.75);
        Object.assign(bit, { vx: rand(-0.24, -0.14), vy: rand(0.03, 0.1), life: 380 });
        [near, far] = [16, 36];
        turn = -0.25;
        break;
      case 'sparkle':
        star(g, rand(2.5, 5.5), Math.random() < 0.5 ? 0xffffff : 0xffe39a);
        Object.assign(bit, { vy: rand(-0.07, -0.02), spin: rand(-0.004, 0.004), life: rand(450, 800) });
        [near, far] = [22, 44];
        break;
    }
    const a = rand(0, 6.28);
    const d = rand(near, far) * css;
    g.position.set(at.x + Math.cos(a) * d, at.y + Math.sin(a) * d);
    g.scale.set(css);
    g.rotation = turn;
    this.push(bit);
  }

  private push(bit: Bit): void {
    this.root.addChild(bit.node);
    this.bits.push(bit);
  }

  /** A ring and a puff of confetti where something pops, `size` stage px wide at the end. */
  burst(at: Point, size: number): void {
    const colors = [0xffffff, 0xffc4d6, 0xffe3a6, 0xc9f3ee];
    const g = new Graphics();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      g.circle(Math.cos(a) * 50, Math.sin(a) * 50, 6 - (i % 3) * 1.5).fill({ color: colors[i % colors.length] ?? 0xffffff });
    }
    g.circle(0, 0, 36).stroke({ color: 0xffffff, width: 3, alpha: 0.7 });
    g.position.set(at.x, at.y);
    const start = size / 320;
    g.scale.set(start);
    this.push({ node: g, vx: 0, vy: 0, pull: 0, spin: 0, grow: 0.0058, size: start, age: 0, life: 380 });
  }

  /** Something cut off, dropping out of the picture. It owns its texture. */
  fall(texture: Texture, centre: Point): void {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.position.set(centre.x, centre.y);
    this.push({ node: s, vx: rand(-0.05, 0.05), vy: 0.02, pull: 0.0016, spin: rand(-0.0006, 0.0006), grow: 0, size: 1, age: 0, life: 900, texture });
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
      if (b.grow) b.node.scale.set(b.size * (1 + b.grow * b.age));
      b.node.alpha = 1 - t * t * t;
      if (t < 1) continue;
      b.node.destroy();
      b.texture?.destroy(true);
      this.bits.splice(i, 1);
    }
  }
}
