/**
 * The makeover canvas. It is handed a `Frame` (the picture before a step, the picture after it, and
 * how the finger gets from one to the other) and knows nothing about faces or lipstick.
 *
 * Layers become textures the first time they are needed. Whatever differs between before and after
 * is drawn through one painted mask: old picture where the finger has not been, new picture where it
 * has. Coverage is counted on the CPU (`core/coverage.ts`) and at 85% the rest finishes itself.
 *
 * @author Krish Kowli
 */
import { Application, Container, Graphics, Rectangle, RenderTexture, Sprite, Texture, type Ticker } from 'pixi.js';
import { STAGE } from '../art/geometry';
import { layerSvg } from '../art/rig';
import { svgDocument } from '../art/svg';
import { getTool } from '../art/tools';
import type { Point, Rect } from '../art/types';
import { CoverageGrid, type TargetShape } from '../core/coverage';
import { StepRunner } from '../core/stepRunner';
import type { StepDef } from '../data/steps';
import { Camera } from './camera';
import { layersOf, type Draggable, type DrawnLayer, type Frame } from './look';
import { Particles } from './particles';
import { makeBrushCanvas, rasterizeSvg } from './rasterize';

/** Cap the renderer resolution: beyond 2x a phone gains nothing but heat. */
const MAX_RESOLUTION = 2;
/** No single texture bigger than this many pixels. */
const MAX_TEXTURE_AREA = 5_000_000;
const FINISH_MS = 480;
/** The brush sits this far above a fingertip (CSS px), so the player can see what they paint. */
const TOUCH_LIFT: Point = { x: -4, y: -30 };
/** Left alone this long, the tool shows where to go, then steps back so she can be seen. */
const HINT_AFTER_MS = 1800;
const HINT_SHOWS_MS = 2600;
const FADE_MS = 200;
/** Never more than one puff of particles in this time, however fast the finger moves. */
const FX_GAP_MS = 34;
/** Brushes up to this size have spots to aim for, so spots this big get a ring. Smaller ones make up a line. */
const RING_BRUSH = 50;
const RING_SPOT = 14;
const FULL: Rect = { x: 0, y: 0, w: STAGE.w, h: STAGE.h };

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export interface StageCallbacks {
  onCoverage?: (stepId: string, ratio: number) => void;
  /** `option` is the thing that was dragged onto her, when the step had a choice of things. */
  onStepDone?: (stepId: string, option?: string) => void;
}

interface Piece {
  texture: Texture;
  bounds: Rect;
}

/** Something she can wear, hanging in the scene or on its way. */
interface Item {
  data: Draggable;
  sprite: Sprite;
  /** What she wears, when that is not the thing being dragged (a jewelry card becomes the jewelry). */
  worn: Sprite | null;
  tray: Graphics | null;
  home: Point;
  goal: Point;
  /** Texture pixels to stage pixels at worn size. */
  unit: number;
  size: number;
  state: 'waiting' | 'held' | 'placed';
  grab: Point;
}

interface ActiveStep {
  def: StepDef;
  shapes: TargetShape[];
  runner: StepRunner;
  grid: CoverageGrid | null;
  region: Rect;
  mask: RenderTexture | null;
  maskSprites: Sprite[];
  popped: Set<number>;
  /** One ring per spot that still needs doing. */
  rings: Graphics[];
  items: Item[];
  /** How far a lifted door has moved, in stage px (negative is up). */
  lift: number;
  /** Where the self-finish ripple starts. */
  heart: Point;
  age: number;
  option?: string;
}

export class MakeoverStage {
  private readonly app = new Application();
  private readonly world = new Container();
  private readonly layerRoot = new Container({ sortableChildren: true });
  private readonly itemRoot = new Container();
  private readonly toolRoot = new Container();
  private readonly brushRoot = new Container();
  private readonly ringRoot = new Container();
  private readonly fx = new Particles();
  private readonly camera = new Camera(FULL);
  private readonly pieces = new Map<string, Piece>();
  private readonly loading = new Map<string, Promise<void>>();
  private readonly sprites = new Map<string, Sprite>();
  private brushTexture: Texture | null = null;
  private toolSprite: Sprite | null = null;
  private toolKey = '';
  private toolSize = 1;
  /** Tool texture pixels to stage pixels. */
  private toolUnit = 1;
  /** Goes up when every texture has to be drawn again. */
  private epoch = 0;
  private redraw = false;
  /** Old textures, thrown away once the new ones are up. */
  private retired: Texture[] = [];
  /** What was asked for last, on screen yet or not. */
  private wanted: { frame: Frame; upcoming: readonly DrawnLayer[] } | null = null;
  /** "Do it for me" pressed before that step was on screen. */
  private pending: { id: string; option?: string } | null = null;
  private frame: Frame | null = null;
  private step: ActiveStep | null = null;
  private held: Item | null = null;
  private pressing = false;
  /** The finger that is down. Other fingers are ignored. */
  private finger = -1;
  private last: Point | null = null;
  private tip: Point = { x: 700, y: 1030 };
  private idle = 0;
  private clock = 0;
  private lastFx = 0;
  private baseScale = 1;
  private token = 0;
  private fade: { from: number; to: number; age: number; done: () => void } | null = null;
  private destroyed = false;
  private observer: ResizeObserver | null = null;

  private constructor(
    private readonly host: HTMLElement,
    private readonly cb: StageCallbacks,
  ) {}

  static async create(host: HTMLElement, cb: StageCallbacks = {}): Promise<MakeoverStage> {
    const stage = new MakeoverStage(host, cb);
    await stage.init();
    return stage;
  }

  private async init(): Promise<void> {
    const { w, h } = this.fit();
    await this.app.init({
      width: w,
      height: h,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, MAX_RESOLUTION),
      preference: 'webgl',
    });
    if (this.destroyed) {
      this.app.destroy(true, { children: true, texture: true });
      return;
    }
    this.brushTexture = Texture.from(makeBrushCanvas(), true);
    this.world.addChild(this.layerRoot, this.ringRoot, this.itemRoot, this.fx.root, this.toolRoot);
    this.app.stage.addChild(this.world);
    this.world.alpha = 0;
    this.baseScale = this.neededScale();
    const canvas = this.app.canvas;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.host.appendChild(canvas);
    this.app.ticker.add(this.onTick);
    this.observer = new ResizeObserver(() => this.onResize());
    this.observer.observe(this.host);
  }

  // Size -----------------------------------------------------------------------------------------

  /** Largest 3:4 size that fits the host. */
  private fit(): { w: number; h: number } {
    const scale = Math.min(Math.max(1, this.host.clientWidth) / STAGE.w, Math.max(1, this.host.clientHeight) / STAGE.h);
    return { w: Math.max(1, STAGE.w * scale), h: Math.max(1, STAGE.h * scale) };
  }

  private neededScale(): number {
    return Math.min(2, Math.max(0.5, (this.fit().w / STAGE.w) * this.app.renderer.resolution));
  }

  private onResize(): void {
    if (this.destroyed || !this.app.renderer) return;
    const { w, h } = this.fit();
    this.app.renderer.resize(w, h);
    // Sharper textures only when the canvas grew noticeably (rotation, desktop resize).
    const needed = this.neededScale();
    if (needed > this.baseScale * 1.25) this.drawAgain(needed);
  }

  /** Throw every texture away and draw the current step from its start, at this many pixels per stage pixel. */
  private drawAgain(scale: number): void {
    this.baseScale = scale;
    this.epoch++;
    this.redraw = true;
    this.pieces.forEach((p) => this.retired.push(p.texture));
    this.pieces.clear();
    this.loading.clear();
    this.toolKey = '';
    if (this.wanted) this.show(this.wanted.frame, this.wanted.upcoming).catch(() => undefined);
  }

  /** The phone took the graphics memory away (a long time in the background) and gave it back empty. */
  private readonly onRestored = (): void => {
    window.setTimeout(() => {
      if (this.destroyed) return;
      this.brushTexture?.destroy(true);
      this.brushTexture = Texture.from(makeBrushCanvas(), true);
      this.drawAgain(this.baseScale);
    }, 0);
  };

  private get canvasWidth(): number {
    return this.app.screen.width;
  }

  /** Stage px per CSS px at the current zoom. */
  private get stagePerCss(): number {
    return this.camera.view.w / Math.max(1, this.canvasWidth);
  }

  // Textures -------------------------------------------------------------------------------------

  private load(layer: DrawnLayer): Promise<void> {
    if (this.pieces.has(layer.key)) return Promise.resolve();
    const busy = this.loading.get(layer.key);
    if (busy) return busy;
    const epoch = this.epoch;
    const draw = async (): Promise<void> => {
      const area = layer.def.bounds(layer.ctx);
      const scale = Math.min(this.baseScale * (layer.def.detail ?? 1), Math.sqrt(MAX_TEXTURE_AREA / (area.w * area.h)));
      const { svg, bounds } = layerSvg(layer.ctx, layer.def, scale);
      const canvas = await rasterizeSvg(svg, bounds.w * scale, bounds.h * scale);
      if (this.destroyed || epoch !== this.epoch) return;
      this.pieces.set(layer.key, { texture: Texture.from(canvas, true), bounds });
    };
    const job = draw();
    this.loading.set(layer.key, job);
    const settle = (): void => {
      if (this.loading.get(layer.key) === job) this.loading.delete(layer.key);
    };
    job.then(settle, settle);
    return job;
  }

  /** Drop textures that neither this step nor the next one needs. */
  private evict(keep: ReadonlySet<string>): void {
    for (const [key, piece] of this.pieces) {
      if (keep.has(key) || this.sprites.has(key)) continue;
      piece.texture.destroy(true);
      this.pieces.delete(key);
    }
  }

  // Showing a frame ------------------------------------------------------------------------------

  /** Put a step on screen. `upcoming` is loaded quietly afterwards, so the next step starts at once. */
  async show(frame: Frame, upcoming: readonly DrawnLayer[] = []): Promise<void> {
    this.wanted = { frame, upcoming };
    const token = ++this.token;
    const stale = (): boolean => this.destroyed || token !== this.token;
    const wanted = layersOf(frame);
    await Promise.all(wanted.map((l) => this.load(l)));
    if (stale()) return;
    const cut = this.frame?.scene !== frame.scene;
    if (cut && this.frame) {
      await this.fadeTo(0);
      if (stale()) return;
    }
    this.mount(frame, cut, this.redraw);
    this.redraw = false;
    this.retired.splice(0).forEach((t) => t.destroy(true));
    if (this.world.alpha < 1) void this.fadeTo(1);
    void this.refreshTool();
    const keep = new Set([...wanted, ...upcoming].map((l) => l.key));
    this.evict(keep);
    void this.preload(upcoming, stale);
  }

  private async preload(layers: readonly DrawnLayer[], stale: () => boolean): Promise<void> {
    for (const l of layers) {
      await this.load(l).catch(() => undefined);
      if (stale()) return;
    }
  }

  private mount(frame: Frame, cut: boolean, rebuild: boolean): void {
    const from = new Set(frame.from.map((l) => l.key));
    const to = new Set(frame.to.map((l) => l.key));
    const all = new Map([...frame.from, ...frame.to].map((l) => [l.key, l] as const));
    // Another option for the same step keeps what is painted, unless it has to be done somewhere else.
    const spots = JSON.stringify(frame.step?.targets(frame.ctx));
    const same = this.step !== null && this.step.def.id === frame.step?.id && this.step.runner.phase !== 'done' && !cut && spots === JSON.stringify(this.step.shapes);
    if (!same || rebuild) this.endStep();
    else this.unbind();

    for (const [key, sprite] of this.sprites) {
      if (all.has(key) && !rebuild) continue;
      sprite.destroy();
      this.sprites.delete(key);
    }
    for (const [key, layer] of all) {
      let sprite = this.sprites.get(key);
      const piece = this.pieces.get(key);
      if (!sprite && piece) {
        sprite = new Sprite(piece.texture);
        sprite.position.set(piece.bounds.x, piece.bounds.y);
        sprite.setSize(piece.bounds.w, piece.bounds.h);
        this.sprites.set(key, sprite);
        this.layerRoot.addChild(sprite);
      }
      if (!sprite) continue;
      sprite.zIndex = layer.def.z + (from.has(key) ? 0 : 0.5);
      sprite.visible = true;
      sprite.y = piece?.bounds.y ?? sprite.y;
    }
    this.frame = frame;
    this.camera.look(frame.step?.view ?? FULL, cut);
    if (!this.step && frame.step) this.beginStep(frame);
    this.bind(from, to);
    const ask = this.pending;
    if (!ask || !frame.step) return;
    this.pending = null;
    if (ask.id === frame.step.id) this.finishNow(ask.id, ask.option);
  }

  /** Masks: what goes away shows outside the paint, what arrives shows inside it. */
  private bind(from: ReadonlySet<string>, to: ReadonlySet<string>): void {
    const step = this.step;
    const masked = step?.mask;
    for (const [key, sprite] of this.sprites) {
      const leaving = from.has(key) && !to.has(key);
      const arriving = to.has(key) && !from.has(key);
      if (!leaving && !arriving) continue;
      if (!step || !masked) {
        sprite.visible = leaving;
        continue;
      }
      const m = new Sprite(masked);
      m.position.set(step.region.x, step.region.y);
      this.layerRoot.addChild(m);
      step.maskSprites.push(m);
      sprite.setMask({ mask: m, inverse: leaving });
    }
  }

  private unbind(): void {
    for (const sprite of this.sprites.values()) sprite.mask = null;
    this.step?.maskSprites.forEach((s) => s.destroy());
    if (this.step) this.step.maskSprites = [];
  }

  private beginStep(frame: Frame): void {
    const def = frame.step;
    if (!def) return;
    const shapes = def.targets(frame.ctx);
    const v = def.view;
    const usesMask = def.kind === 'paint' || def.kind === 'pop' || def.kind === 'look';
    const maskScale = Math.min(1.6, Math.max(0.4, this.baseScale * (STAGE.w / v.w) * 0.75));
    const mask = usesMask ? RenderTexture.create({ width: v.w, height: v.h, resolution: maskScale }) : null;
    if (mask) this.app.renderer.render({ container: new Container(), target: mask, clear: true, clearColor: [0, 0, 0, 0] });
    this.step = {
      def,
      shapes,
      runner: new StepRunner({ threshold: def.threshold, finishMs: FINISH_MS }),
      grid: shapes.length > 0 ? new CoverageGrid(shapes, def.brushRadius > 50 ? 8 : 4) : null,
      region: v,
      mask,
      maskSprites: [],
      popped: new Set(),
      rings: [],
      items: [],
      lift: 0,
      heart: { x: v.x + v.w / 2, y: v.y + v.h / 2 },
      age: 0,
    };
    this.step.items = frame.items.map((d) => this.makeItem(d)).filter((i): i is Item => i !== null);
    if (def.brushRadius <= RING_BRUSH) this.step.rings = shapes.map((s) => this.makeRing(s, v)).filter((r): r is Graphics => r !== null);
    this.cb.onCoverage?.(def.id, 0);
    this.pressing = false;
    this.held = null;
    this.last = null;
    this.idle = 0;
    this.tip = this.restSpot();
    this.toolSize = Math.pow(v.w / STAGE.w, 0.75);
  }

  private endStep(): void {
    const step = this.step;
    if (!step) return;
    this.unbind();
    step.items.forEach((i) => {
      i.sprite.destroy();
      i.worn?.destroy();
      i.tray?.destroy();
    });
    step.rings.forEach((r) => r.destroy());
    step.mask?.destroy(true);
    this.step = null;
    this.held = null;
    this.pressing = false;
  }

  /** Where the tool waits: lower right, clear of her face. */
  private restSpot(): Point {
    const v = this.step?.def.view ?? FULL;
    return { x: v.x + v.w * 0.74, y: v.y + v.h * 0.82 };
  }

  /** A white ring round a spot, so it is plain where to go. */
  private makeRing(shape: TargetShape, view: Rect): Graphics | null {
    if (shape.type !== 'circle' || shape.r < RING_SPOT) return null;
    const css = view.w / Math.max(1, this.canvasWidth);
    const r = Math.max(shape.r, 9 * css);
    const ring = new Graphics().circle(0, 0, r).stroke({ color: 0xb03a6a, width: 4 * css, alpha: 0.28 }).circle(0, 0, r).stroke({ color: 0xffffff, width: 2 * css });
    ring.position.set(shape.x, shape.y);
    ring.alpha = 0;
    this.ringRoot.addChild(ring);
    return ring;
  }

  private fadeTo(to: number): Promise<void> {
    this.fade?.done();
    return new Promise((resolve) => {
      this.fade = { from: this.world.alpha, to, age: 0, done: resolve };
    });
  }

  // Dragging things onto her ---------------------------------------------------------------------

  private makeItem(data: Draggable): Item | null {
    const wearing = this.pieces.get(data.layer.key);
    const piece = data.waits ? this.pieces.get(data.waits.key) : wearing;
    if (!piece || !wearing) return null;
    const { bounds, texture } = piece;
    let area = bounds;
    let tex = texture;
    if (data.half) {
      const mid = Math.min(bounds.w, Math.max(0, STAGE.w / 2 - bounds.x));
      const k = texture.width / bounds.w;
      const x = data.half === 'left' ? 0 : mid;
      const w = data.half === 'left' ? mid : bounds.w - mid;
      area = { x: bounds.x + x, y: bounds.y, w, h: bounds.h };
      tex = new Texture({ source: texture.source, frame: new Rectangle(x * k, 0, w * k, texture.height) });
    }
    const sprite = new Sprite(tex);
    sprite.anchor.set(0.5);
    sprite.position.set(data.home.x, data.home.y);
    let tray: Graphics | null = null;
    if (data.tray) {
      const [w, h] = [area.w * data.homeScale + 14, area.h * data.homeScale + 14];
      tray = new Graphics().roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.32).fill({ color: 0xfff8fb, alpha: 0.94 }).stroke({ color: 0xf3b9cf, width: 3 });
      tray.position.set(data.home.x, data.home.y);
      this.itemRoot.addChildAt(tray, 0);
    }
    let worn: Sprite | null = null;
    let goal = area;
    if (data.waits) {
      goal = wearing.bounds;
      worn = new Sprite(wearing.texture);
      worn.position.set(goal.x, goal.y);
      worn.setSize(goal.w, goal.h);
      worn.alpha = 0;
      this.itemRoot.addChild(worn);
    }
    this.itemRoot.addChild(sprite);
    return {
      data,
      sprite,
      worn,
      tray,
      home: data.home,
      goal: { x: goal.x + goal.w / 2, y: goal.y + goal.h / 2 },
      unit: area.w / tex.width,
      size: data.homeScale,
      state: 'waiting',
      grab: { x: 0, y: 0 },
    };
  }

  private itemAt(p: Point): Item | null {
    const pad = 24 * this.stagePerCss;
    let best: Item | null = null;
    let near = Infinity;
    for (const item of this.step?.items ?? []) {
      if (item.state !== 'waiting') continue;
      const dx = Math.abs(p.x - item.sprite.x);
      const dy = Math.abs(p.y - item.sprite.y);
      if (dx > item.sprite.width / 2 + pad || dy > item.sprite.height / 2 + pad) continue;
      const d = Math.hypot(dx, dy);
      if (d < near) {
        near = d;
        best = item;
      }
    }
    return best;
  }

  private drop(item: Item): void {
    const step = this.step;
    if (!step) return;
    const reach = Math.max(90 * this.stagePerCss, item.sprite.width * 0.45);
    if (Math.hypot(item.sprite.x - item.goal.x, item.sprite.y - item.goal.y) > reach) {
      item.state = 'waiting';
      return;
    }
    this.wear(item);
  }

  private wear(item: Item): void {
    const step = this.step;
    if (!step) return;
    item.state = 'placed';
    this.fx.burst(item.goal, Math.min(this.camera.view.w * 0.6, item.sprite.width * 1.2));
    for (let i = 0; i < 6; i++) this.fx.emit('sparkle', item.goal, this.stagePerCss * 1.5);
    step.option = item.data.option;
    const worn = step.items.filter((i) => i.state === 'placed').length;
    const needed = item.data.option === undefined ? step.items.length : 1;
    this.report(worn / needed);
  }

  // Touch ----------------------------------------------------------------------------------------

  private toStage(e: PointerEvent, lifted: boolean): Point {
    const rect = this.app.canvas.getBoundingClientRect();
    const lift = lifted && e.pointerType === 'touch' ? TOUCH_LIFT : { x: 0, y: 0 };
    return this.camera.toStage((e.clientX + lift.x - rect.left) / rect.width, (e.clientY + lift.y - rect.top) / rect.height);
  }

  private readonly onDown = (e: PointerEvent): void => {
    const step = this.step;
    if (!step || this.pressing || step.def.kind === 'look' || step.runner.phase === 'finishing' || step.runner.phase === 'done') return;
    e.preventDefault();
    try {
      this.app.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* some browsers refuse capture; strokes inside the canvas still work */
    }
    this.pressing = true;
    this.finger = e.pointerId;
    this.last = null;
    this.idle = 0;
    if (step.def.kind === 'place') {
      const p = this.toStage(e, false);
      this.held = this.itemAt(p);
      if (this.held) {
        this.held.state = 'held';
        this.held.grab = { x: this.held.sprite.x - p.x, y: this.held.sprite.y - p.y };
        this.itemRoot.addChild(this.held.sprite);
      }
    } else if (step.def.kind === 'lift') this.last = this.toStage(e, false);
    else this.strokeTo(this.toStage(e, true));
  };

  private readonly onMove = (e: PointerEvent): void => {
    const step = this.step;
    if (!step) return;
    if (!this.pressing) {
      if (e.pointerType === 'mouse' && step.def.tool) {
        this.tip = this.toStage(e, false);
        this.idle = 0;
      }
      return;
    }
    if (e.pointerId !== this.finger) return;
    e.preventDefault();
    this.idle = 0;
    if (step.def.kind === 'place') {
      if (!this.held) return;
      const p = this.toStage(e, false);
      this.held.sprite.position.set(p.x + this.held.grab.x, p.y + this.held.grab.y);
      return;
    }
    if (step.def.kind === 'lift') {
      const p = this.toStage(e, false);
      if (this.last && step.runner.phase !== 'finishing') {
        const height = this.lifted()?.bounds.h ?? STAGE.h;
        step.lift = Math.max(-height, Math.min(0, step.lift + p.y - this.last.y));
        this.report(-step.lift / (height * 0.8));
      }
      this.last = p;
      return;
    }
    const events = e.getCoalescedEvents?.() ?? [];
    for (const c of events.length ? events : [e]) this.strokeTo(this.toStage(c, true));
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (!this.pressing || e.pointerId !== this.finger) return;
    this.pressing = false;
    this.last = null;
    this.idle = 0;
    if (this.held) this.drop(this.held);
    this.held = null;
    try {
      this.app.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  };

  // Painting -------------------------------------------------------------------------------------

  private strokeTo(p: Point): void {
    const step = this.step;
    if (!step?.grid || step.runner.phase === 'finishing' || step.runner.phase === 'done') return;
    const r = step.def.brushRadius;
    const from = this.last ?? p;
    const dist = Math.hypot(p.x - from.x, p.y - from.y);
    const count = Math.max(1, Math.ceil(dist / (r * 0.35)));
    const stamps: Point[] = [];
    for (let i = this.last ? 1 : 0; i <= count; i++) stamps.push({ x: from.x + ((p.x - from.x) * i) / count, y: from.y + ((p.y - from.y) * i) / count });
    this.last = p;
    this.tip = p;
    let fresh = 0;
    for (const s of stamps) fresh += step.grid.stamp(s.x, s.y, r);
    if (step.def.kind === 'paint') this.stampMask(stamps, r);
    else this.popCovered(step, step.grid);
    if (step.def.fx && (dist > r * 0.25 || fresh > 0) && this.clock - this.lastFx > FX_GAP_MS) {
      this.lastFx = this.clock;
      this.fx.emit(step.def.fx, p, this.stagePerCss, this.frame?.ctx.hair);
    }
    if (fresh > 0) {
      step.heart = p;
      this.report(step.grid.ratio());
    }
  }

  private stampMask(points: readonly Point[], r: number): void {
    const step = this.step;
    const tex = this.brushTexture;
    if (!step?.mask || !tex || points.length === 0) return;
    this.brushRoot.removeChildren().forEach((c) => c.destroy());
    for (const p of points) {
      const s = new Sprite(tex);
      s.anchor.set(0.5);
      s.setSize(r * 2, r * 2);
      s.position.set(p.x - step.region.x, p.y - step.region.y);
      this.brushRoot.addChild(s);
    }
    this.app.renderer.render({ container: this.brushRoot, target: step.mask, clear: false });
  }

  private popCovered(step: ActiveStep, grid: CoverageGrid): void {
    const grow = step.def.popScale ?? 1.3;
    const areas = this.frame ? step.def.clears?.(this.frame.ctx) : undefined;
    for (let i = 0; i < grid.regionCount; i++) {
      if (step.popped.has(i) || grid.regionRatio(i) < 0.4) continue;
      step.popped.add(i);
      grid.fillRegion(i);
      const c = grid.regionCenter(i);
      const shape = grid.shape(i);
      const cleared = areas?.[i];
      if (cleared) {
        if (cleared.falls) this.dropPiece(cleared.area);
        this.fillPoly(step, cleared.area, 14);
      } else if (shape.type === 'circle') this.stampMask([c], shape.r * grow);
      else this.fillPoly(step, shape.poly, 26 * grow);
      const width = shape.type === 'circle' ? shape.r * 2 : 90;
      this.fx.burst(c, Math.min(this.camera.view.w * 0.3, Math.max(48 * this.stagePerCss, width * 1.7)));
    }
  }

  private fillPoly(step: ActiveStep, poly: readonly Point[], edge: number): void {
    if (!step.mask) return;
    const g = new Graphics();
    g.poly(poly.flatMap((p) => [p.x - step.region.x, p.y - step.region.y])).fill({ color: 0xffffff }).stroke({ color: 0xffffff, width: edge, join: 'round' });
    this.app.renderer.render({ container: g, target: step.mask, clear: false });
    g.destroy();
  }

  /** Whatever was cut off falls away, instead of just not being there any more. */
  private dropPiece(poly: readonly Point[]): void {
    const xs = poly.map((p) => clamp(p.x, 0, STAGE.w));
    const ys = poly.map((p) => clamp(p.y, 0, STAGE.h));
    const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    if (box.w < 1 || box.h < 1 || !this.frame) return;
    const to = new Set(this.frame.to.map((l) => l.key));
    const inside = new Container();
    const shape = new Graphics().poly(poly.flatMap((p) => [p.x, p.y])).fill({ color: 0xffffff });
    inside.addChild(shape);
    for (const l of [...this.frame.from].sort((a, b) => a.def.z - b.def.z)) {
      const piece = to.has(l.key) ? undefined : this.pieces.get(l.key);
      if (!piece) continue;
      const s = new Sprite(piece.texture);
      s.position.set(piece.bounds.x, piece.bounds.y);
      s.setSize(piece.bounds.w, piece.bounds.h);
      inside.addChild(s);
    }
    inside.mask = shape;
    inside.position.set(-box.x, -box.y);
    const holder = new Container();
    holder.addChild(inside);
    const texture = RenderTexture.create({ width: box.w, height: box.h, resolution: clamp(this.baseScale, 0.5, 1.5) });
    this.app.renderer.render({ container: holder, target: texture, clear: true, clearColor: [0, 0, 0, 0] });
    holder.destroy({ children: true });
    this.fx.fall(texture, { x: box.x + box.w / 2, y: box.y + box.h / 2 });
  }

  private report(ratio: number): void {
    const step = this.step;
    if (!step) return;
    step.runner.update(ratio);
    this.cb.onCoverage?.(step.def.id, Math.min(1, ratio));
  }

  /** Do the rest of a step for the player ("Do it for me"), wearing a given option if there is one. */
  finishNow(id: string, option?: string): void {
    const step = this.step;
    if (step?.def.id !== id) {
      this.pending = { id, option };
      return;
    }
    if ( step.runner.phase === 'finishing' || step.runner.phase === 'done') return;
    if (step.def.kind === 'place') {
      const waiting = step.items.filter((i) => i.state !== 'placed');
      const one = waiting.find((i) => i.data.option === option) ?? waiting[0];
      (one?.data.option === undefined ? waiting : [one]).forEach((i) => this.wear(i));
    } else this.report(1);
  }

  // Tool art -------------------------------------------------------------------------------------

  /** Draw the tool for this step once per tool and tint. */
  private async refreshTool(): Promise<void> {
    const frame = this.frame;
    const id = frame?.step?.tool;
    if (!frame || !id) {
      this.toolKey = '';
      if (this.toolSprite) this.toolSprite.visible = false;
      return;
    }
    const art = getTool(id);
    const tint = frame.step?.tint?.(frame.ctx);
    const key = `${id}:${tint ?? ''}:${this.baseScale}`;
    if (key === this.toolKey) return;
    this.toolKey = key;
    const s = Math.max(1, this.baseScale * 1.4);
    const canvas = await rasterizeSvg(svgDocument(art.build('tool', tint), art.bounds, art.bounds.w * s), art.bounds.w * s, art.bounds.h * s);
    if (this.destroyed || this.toolKey !== key) return;
    this.toolSprite?.destroy({ texture: true, textureSource: true });
    const sprite = new Sprite(Texture.from(canvas, true));
    sprite.anchor.set((art.tip.x - art.bounds.x) / art.bounds.w, (art.tip.y - art.bounds.y) / art.bounds.h);
    sprite.setSize(art.bounds.w * 1.25, art.bounds.h * 1.25);
    this.toolUnit = sprite.scale.x;
    this.toolRoot.addChild(sprite);
    this.toolSprite = sprite;
  }

  // Frame ----------------------------------------------------------------------------------------

  private readonly onTick = (ticker: Ticker): void => {
    const dt = Math.min(64, ticker.deltaMS);
    this.clock += dt;
    this.idle += dt;
    this.camera.tick(dt);
    const zoom = this.canvasWidth / this.camera.view.w;
    this.world.scale.set(zoom);
    this.world.position.set(-this.camera.view.x * zoom, -this.camera.view.y * zoom);
    this.tickFade(dt);
    this.tickStep(dt);
    this.tickTool(dt);
    this.fx.tick(dt);
  };

  private tickFade(dt: number): void {
    const f = this.fade;
    if (!f) return;
    f.age += dt;
    const t = Math.min(1, f.age / FADE_MS);
    this.world.alpha = f.from + (f.to - f.from) * t;
    if (t < 1) return;
    this.fade = null;
    f.done();
  }

  private tickStep(dt: number): void {
    const step = this.step;
    if (!step) return;
    step.age += dt;
    const { runner, def } = step;
    // A step with nothing to do plays its change by itself.
    if (def.kind === 'look' && step.age > 450 && runner.phase === 'ready' && def.id !== 'mess') {
      runner.update(1);
      for (let i = 0; i < 18; i++) this.fx.emit('sparkle', { x: def.view.x + Math.random() * def.view.w, y: def.view.y + def.view.h * (0.1 + Math.random() * 0.6) }, this.stagePerCss * 1.5);
    }
    this.tickItems(step, dt);
    this.tickRings(step, dt);
    if (runner.phase === 'finishing') {
      const before = runner.finishProgress;
      const phase = runner.tick(dt);
      const t = phase === 'done' ? 1 : runner.finishProgress;
      if (step.mask) this.stampMask([step.heart], Math.max(1, t * t * Math.hypot(step.region.w, step.region.h) * 1.45));
      if (def.kind === 'lift') {
        const height = (this.lifted()?.bounds.h ?? STAGE.h) * 1.02;
        step.lift += (-height - step.lift) * Math.min(1, (t - before) / Math.max(0.001, 1 - before));
      }
      if (phase === 'done') {
        step.grid?.fillAll();
        this.pressing = false;
        if (def.kind !== 'look') this.cb.onStepDone?.(def.id, step.option);
      }
    }
    const door = def.kind === 'lift' ? this.lifted() : null;
    if (door) {
      const nudge = this.idle > HINT_AFTER_MS && runner.phase === 'ready' ? Math.max(0, Math.sin(this.clock / 260)) * 22 : 0;
      door.sprite.y = door.bounds.y + step.lift - nudge;
    }
  }

  /** The layer a `lift` step pushes away. */
  private lifted(): { sprite: Sprite; bounds: Rect } | null {
    const id = this.step?.def.removes[0];
    const layer = this.frame?.from.find((l) => l.def.id === id);
    const sprite = layer && this.sprites.get(layer.key);
    const piece = layer && this.pieces.get(layer.key);
    return sprite && piece ? { sprite, bounds: piece.bounds } : null;
  }

  private tickItems(step: ActiveStep, dt: number): void {
    const k = 1 - Math.exp(-dt / 70);
    const hinting = this.idle > HINT_AFTER_MS * 1.6 && !this.held;
    const picked = step.items.some((i) => i.state === 'placed' && i.data.option !== undefined);
    step.items.forEach((item, i) => {
      const s = item.sprite;
      const waiting = item.state === 'waiting';
      item.size += ((waiting ? item.data.homeScale : 1) - item.size) * k;
      s.scale.set(item.size * item.unit);
      if (item.state === 'placed') {
        s.x += (item.goal.x - s.x) * k;
        s.y += (item.goal.y - s.y) * k;
      } else if (waiting) {
        // Sway a little; left alone, lean towards her to show the way.
        const lean = hinting ? 0.16 * Math.max(0, Math.sin(this.clock / 420 + i * Math.PI)) : 0;
        const x = item.home.x + (item.goal.x - item.home.x) * lean;
        const y = item.home.y + (item.goal.y - item.home.y) * lean + Math.sin(this.clock / 500 + i * 2) * 5;
        s.x += (x - s.x) * k;
        s.y += (y - s.y) * k;
      }
      s.rotation = waiting ? Math.sin(this.clock / 640 + i) * 0.03 : s.rotation * (1 - k);
      if (picked && waiting) s.alpha = Math.max(0, s.alpha - dt / 200);
      if (item.worn && item.state === 'placed') {
        item.worn.alpha = Math.min(1, item.worn.alpha + dt / 260);
        s.alpha = 1 - item.worn.alpha;
      }
      if (item.tray) {
        const here = waiting && !picked;
        item.tray.alpha += ((here ? 1 : item.state === 'held' ? 0.45 : 0) - item.tray.alpha) * k;
      }
    });
  }

  /** Rings breathe while the player looks for the next spot, and go once that spot is done. */
  private tickRings(step: ActiveStep, dt: number): void {
    const k = 1 - Math.exp(-dt / 90);
    const busy = step.runner.phase === 'finishing' || step.runner.phase === 'done';
    const glow = this.pressing ? 0.5 : 0.75 + 0.25 * Math.sin(this.clock / 260);
    step.rings.forEach((ring, i) => {
      const gone = busy || step.popped.has(i) || (step.grid?.regionRatio(i) ?? 0) >= step.def.threshold;
      ring.alpha += ((gone ? 0 : glow) - ring.alpha) * k;
      ring.scale.set(this.pressing || gone ? 1 : 1 + 0.05 * Math.sin(this.clock / 260));
    });
  }

  private tickTool(dt: number): void {
    const sprite = this.toolSprite;
    if (!sprite) return;
    const step = this.step;
    const phase = step?.runner.phase;
    const on = Boolean(step?.def.tool) && this.toolKey !== '' && phase !== 'done' && phase !== 'finishing';
    sprite.visible = on;
    if (!on || !step) return;
    if (!this.pressing && this.idle > HINT_AFTER_MS) {
      const showing = (this.idle - HINT_AFTER_MS) % (HINT_SHOWS_MS * 2) < HINT_SHOWS_MS;
      const goal = showing ? this.hintSpot(step) : this.restSpot();
      const k = 1 - Math.exp(-dt / 260);
      this.tip = { x: this.tip.x + (goal.x - this.tip.x) * k, y: this.tip.y + (goal.y - this.tip.y) * k };
    }
    const bob = this.pressing ? 0 : Math.sin(this.clock / 420) * 6 * this.toolSize;
    sprite.position.set(this.tip.x, this.tip.y + bob);
    sprite.scale.set(this.toolUnit * this.toolSize);
  }

  /** A slow rubbing motion over the next spot that still needs work. */
  private hintSpot(step: ActiveStep): Point {
    const grid = step.grid;
    if (!grid) return this.restSpot();
    let next = 0;
    while (next < grid.regionCount - 1 && grid.regionRatio(next) > 0.8) next++;
    const c = grid.regionCenter(next);
    const shape = grid.shape(next);
    const reach = shape.type === 'circle' ? shape.r * 0.7 : 0.22 * Math.min(step.region.w, Math.hypot(grid.bounds.w, grid.bounds.h) / Math.sqrt(grid.regionCount));
    return { x: c.x + Math.sin(this.clock / 300) * reach, y: c.y + Math.sin(this.clock / 470) * reach * 0.6 };
  }

  /** What a test needs to play the game with real touches: targets and where they are on screen. */
  probe(): { step: string | null; kind: string | null; phase: string | null; still: boolean; spots: { at: Point; r: number }[]; items: { at: Point; goal: Point; option?: string }[] } {
    const rect = this.app.canvas.getBoundingClientRect();
    const place = (p: Point): Point => {
      const c = this.camera.toCanvas(p);
      return { x: rect.left + c.x * rect.width, y: rect.top + c.y * rect.height };
    };
    const css = rect.width / this.camera.view.w;
    const step = this.step;
    // Every grid cell a brush could aim at, spaced closely enough that covering them covers the shape.
    const spots = (step?.shapes ?? []).flatMap((s) => {
      const brush = step?.def.brushRadius ?? 40;
      if (s.type === 'circle' && s.r < brush * 1.1) return [{ at: place(s), r: s.r * css }];
      const gap = brush * 0.8;
      const fine = new CoverageGrid([s], gap / 3);
      const out: { at: Point; r: number }[] = [];
      for (let y = fine.bounds.y + gap / 2; y < fine.bounds.y + fine.bounds.h + gap / 2; y += gap) for (let x = fine.bounds.x + gap / 2; x < fine.bounds.x + fine.bounds.w + gap / 2; x += gap) if (fine.stamp(x, y, gap * 0.75) > 0) out.push({ at: place({ x, y }), r: gap * css });
      return out;
    });
    return {
      step: step?.def.id ?? null,
      kind: step?.def.kind ?? null,
      phase: step?.runner.phase ?? null,
      still: !this.fade && Math.abs(this.camera.target.w - this.camera.view.w) < 1 && Math.abs(this.camera.target.y - this.camera.view.y) < 1,
      spots,
      items: (step?.items ?? []).map((i) => ({ at: place(i.home), goal: place(i.goal), option: i.data.option })),
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.token++;
    this.fade?.done();
    this.observer?.disconnect();
    if (!this.app.renderer) return;
    const canvas = this.app.canvas;
    canvas.removeEventListener('pointerdown', this.onDown);
    canvas.removeEventListener('pointermove', this.onMove);
    canvas.removeEventListener('pointerup', this.onUp);
    canvas.removeEventListener('pointercancel', this.onUp);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.app.ticker.remove(this.onTick);
    this.endStep();
    this.pieces.forEach((p) => p.texture.destroy(true));
    this.pieces.clear();
    this.retired.splice(0).forEach((t) => t.destroy(true));
    this.app.destroy(true, { children: true, texture: true, textureSource: true });
  }
}
