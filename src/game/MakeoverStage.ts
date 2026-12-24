/**
 * The makeover canvas. Rasterizes the rig's layers to textures, stacks them in z order, and runs
 * the finger tools: the brush paints a mask that reveals the "after" layers over the "before"
 * layers, coverage is tracked on the CPU (see `core/coverage.ts`), and at 85% the step finishes
 * itself. Pointer events work for touch, pen and mouse.
 *
 * @author Krish Kowli
 */
import { Application, Container, Graphics, RenderTexture, Sprite, Texture, type Ticker } from 'pixi.js';
import { STAGE } from '../art/geometry';
import { getLayerDef, LAYER_DEFS, layerSvg, PRESET_LAYERS } from '../art/rig';
import { padRect } from '../art/shapes';
import { svgDocument } from '../art/svg';
import { lipstickTool, pimpleTool } from '../art/tools';
import type { ArtContext, LayerId, Point, Rect, ToolArt } from '../art/types';
import { CoverageGrid, targetBounds, type TargetShape } from '../core/coverage';
import { StepRunner } from '../core/stepRunner';
import { getStep, type StepDef, type StepId } from '../data/steps';
import { makeBrushCanvas, rasterizeSvg } from './rasterize';

/** Cap the renderer resolution: beyond 2x a phone gains nothing but heat. */
const MAX_RESOLUTION = 2;
const FINISH_MS = 450;
/** How long a finished step takes to melt into its reward (the painted lips breaking into a smile). */
const REWARD_MS = 420;
/** Lift the brush above a fingertip so the player can see what they're painting (stage px). */
const TOUCH_LIFT: Point = { x: -8, y: -62 };
const TOOLS: Record<StepDef['tool'], ToolArt> = { 'pimple-remover': pimpleTool, lipstick: lipstickTool };

export interface StagePlan {
  look: 'play' | 'finished';
  completed: readonly StepId[];
  active: StepId | null;
}

export interface StageCallbacks {
  onCoverage?: (id: StepId, ratio: number) => void;
  onStepDone?: (id: StepId) => void;
  onPop?: (id: StepId, index: number) => void;
}

interface ActiveStep {
  def: StepDef;
  shapes: TargetShape[];
  grid: CoverageGrid;
  runner: StepRunner;
  region: Rect;
  mask: RenderTexture;
  maskSprites: Sprite[];
  popped: Set<number>;
}

/** A finished step's painted layers giving way to its reward layers. */
interface Reward {
  step: StepId;
  show: readonly LayerId[];
  hide: readonly LayerId[];
  age: number;
}

interface Burst {
  node: Graphics;
  age: number;
  life: number;
}

export class MakeoverStage {
  private readonly app = new Application();
  private readonly world = new Container();
  private readonly layerRoot = new Container();
  private readonly fxRoot = new Container();
  private readonly toolRoot = new Container();
  private readonly brushRoot = new Container();
  private readonly layers = new Map<LayerId, Sprite>();
  private readonly bursts: Burst[] = [];
  private brushTexture: Texture | null = null;
  private toolSprite: Sprite | null = null;
  private toolKey = '';
  private ctx: ArtContext | null = null;
  /** Newest character asked for; a rig build that finishes late catches up to it. */
  private latest: ArtContext | null = null;
  private plan: StagePlan = { look: 'play', completed: [], active: null };
  private step: ActiveStep | null = null;
  private reward: Reward | null = null;
  private pressing = false;
  private last: Point | null = null;
  private tip: Point = { x: 700, y: 1030 };
  private clock = 0;
  private texScale = 1;
  private viewScale = 1;
  private rigToken = 0;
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
    this.world.addChild(this.layerRoot, this.fxRoot, this.toolRoot);
    this.app.stage.addChild(this.world);
    this.applyFit();
    const canvas = this.app.canvas;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    this.host.appendChild(canvas);
    this.app.ticker.add(this.onTick);
    this.observer = new ResizeObserver(() => this.onResize());
    this.observer.observe(this.host);
  }

  /** Largest 3:4 size that fits the host. */
  private fit(): { w: number; h: number; scale: number } {
    const hw = Math.max(1, this.host.clientWidth);
    const hh = Math.max(1, this.host.clientHeight);
    const scale = Math.min(hw / STAGE.w, hh / STAGE.h);
    return { w: Math.max(1, STAGE.w * scale), h: Math.max(1, STAGE.h * scale), scale };
  }

  private applyFit(): void {
    const { w, h, scale } = this.fit();
    this.viewScale = scale;
    this.app.renderer.resize(w, h);
    this.world.scale.set(scale);
  }

  private onResize(): void {
    if (this.destroyed || !this.app.renderer) return;
    this.applyFit();
    // Sharper textures only when the canvas grew noticeably (rotation, desktop resize).
    if (this.ctx && this.neededTexScale() > this.texScale * 1.25) void this.setRig(this.ctx);
  }

  private neededTexScale(): number {
    const res = this.app.renderer.resolution;
    return Math.min(2, Math.max(0.5, this.viewScale * res));
  }

  /** Build (or rebuild) every layer texture for this character. Keeps the current plan. */
  async setRig(ctx: ArtContext): Promise<void> {
    const token = ++this.rigToken;
    this.latest = ctx;
    const scale = this.neededTexScale();
    const built = await Promise.all(
      LAYER_DEFS.map(async (def) => {
        const { svg, bounds } = layerSvg(ctx, def, scale);
        return { def, bounds, canvas: await rasterizeSvg(svg, bounds.w * scale, bounds.h * scale) };
      }),
    );
    if (this.destroyed || token !== this.rigToken) return;
    this.ctx = ctx;
    this.texScale = scale;
    this.endStep();
    for (const s of this.layers.values()) s.destroy({ texture: true, textureSource: true });
    this.layers.clear();
    this.layerRoot.removeChildren();
    for (const { def, bounds, canvas } of built) {
      const sprite = new Sprite(Texture.from(canvas, true));
      sprite.position.set(bounds.x, bounds.y);
      sprite.setSize(bounds.w, bounds.h);
      sprite.visible = false;
      this.layers.set(def.id, sprite);
      this.layerRoot.addChild(sprite);
    }
    this.applyPlan();
    await this.refreshTool();
    if (this.latest !== ctx && this.latest) await this.setLipstick(this.latest);
  }

  /** Swap the lipstick shade without disturbing anything already painted. */
  async setLipstick(ctx: ArtContext): Promise<void> {
    this.latest = ctx;
    if (!this.ctx) return;
    this.ctx = ctx;
    const token = this.rigToken;
    for (const id of ['lipsColor', 'lipsShine', 'lipsSmile'] as const) {
      const def = getLayerDef(id);
      const { svg, bounds } = layerSvg(ctx, def, this.texScale);
      const canvas = await rasterizeSvg(svg, bounds.w * this.texScale, bounds.h * this.texScale);
      if (this.destroyed || token !== this.rigToken || this.ctx !== ctx) return;
      const sprite = this.layers.get(id);
      if (!sprite) continue;
      const old = sprite.texture;
      sprite.texture = Texture.from(canvas, true);
      sprite.setSize(bounds.w, bounds.h);
      old.destroy(true);
    }
    await this.refreshTool();
  }

  /** What should be on screen: which look, which steps are done, which one is active. */
  setPlan(plan: StagePlan): void {
    this.plan = plan;
    if (this.ctx) this.applyPlan();
  }

  private applyPlan(): void {
    const { look, completed, active } = this.plan;
    const visible = new Set<LayerId>(look === 'finished' ? PRESET_LAYERS.finished : PRESET_LAYERS.messy);
    if (look === 'play') {
      for (const id of completed) {
        const def = getStep(id);
        def.before.forEach((l) => visible.delete(l));
        def.done.forEach((l) => visible.add(l));
      }
    }
    for (const [id, sprite] of this.layers) {
      sprite.mask = null;
      sprite.visible = visible.has(id);
      sprite.alpha = 1;
    }
    if (this.reward && (look !== 'play' || !completed.includes(this.reward.step))) this.reward = null;
    this.drawReward();
    const wanted = look === 'play' && active && !completed.includes(active) ? active : null;
    if (wanted && this.step?.def.id === wanted) this.bindMasks();
    else {
      this.endStep();
      if (wanted) this.beginStep(getStep(wanted));
    }
    void this.refreshTool();
  }

  private beginStep(def: StepDef): void {
    if (!this.ctx) return;
    const shapes = def.targets(this.ctx.geo);
    const pad = def.brushRadius * 1.5;
    const b = padRect(targetBounds(shapes), pad);
    const x = Math.max(0, Math.floor(b.x));
    const y = Math.max(0, Math.floor(b.y));
    const region: Rect = { x, y, w: Math.min(STAGE.w, Math.ceil(b.x + b.w)) - x, h: Math.min(STAGE.h, Math.ceil(b.y + b.h)) - y };
    const mask = RenderTexture.create({ width: region.w, height: region.h, resolution: this.texScale });
    this.app.renderer.render({ container: new Container(), target: mask, clear: true, clearColor: [0, 0, 0, 0] });
    this.step = {
      def,
      shapes,
      region,
      mask,
      maskSprites: [],
      grid: new CoverageGrid(shapes, 4),
      runner: new StepRunner({ threshold: def.threshold, finishMs: FINISH_MS }),
      popped: new Set(),
    };
    this.bindMasks();
  }

  /** Show the step's before layers where unpainted and its after layers where painted. */
  private bindMasks(): void {
    const step = this.step;
    if (!step) return;
    step.maskSprites.forEach((s) => s.destroy());
    step.maskSprites = [];
    const attach = (id: LayerId, inverse: boolean): void => {
      const sprite = this.layers.get(id);
      if (!sprite) return;
      const m = new Sprite(step.mask);
      m.position.set(step.region.x, step.region.y);
      this.layerRoot.addChild(m);
      step.maskSprites.push(m);
      sprite.visible = true;
      sprite.setMask({ mask: m, inverse });
    };
    step.def.before.forEach((id) => attach(id, true));
    step.def.after.forEach((id) => attach(id, false));
  }

  private endStep(): void {
    const step = this.step;
    if (!step) return;
    [...step.def.before, ...step.def.after].forEach((id) => {
      const s = this.layers.get(id);
      if (s) s.mask = null;
    });
    step.maskSprites.forEach((s) => s.destroy());
    step.mask.destroy(true);
    this.step = null;
  }

  // Painting -------------------------------------------------------------------------------------

  private toStage(e: PointerEvent): Point {
    const rect = this.app.canvas.getBoundingClientRect();
    const p = { x: ((e.clientX - rect.left) / rect.width) * STAGE.w, y: ((e.clientY - rect.top) / rect.height) * STAGE.h };
    return e.pointerType === 'touch' ? { x: p.x + TOUCH_LIFT.x, y: p.y + TOUCH_LIFT.y } : p;
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (!this.step || this.step.runner.phase === 'finishing') return;
    e.preventDefault();
    try {
      this.app.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* some browsers refuse capture; strokes inside the canvas still work */
    }
    this.pressing = true;
    this.last = null;
    this.strokeTo(this.toStage(e));
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (!this.pressing) {
      if (e.pointerType === 'mouse' && this.step) this.tip = this.toStage(e);
      return;
    }
    e.preventDefault();
    const events = e.getCoalescedEvents?.() ?? [];
    for (const c of events.length ? events : [e]) this.strokeTo(this.toStage(c));
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (!this.pressing) return;
    this.pressing = false;
    this.last = null;
    try {
      this.app.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  };

  private strokeTo(p: Point): void {
    const step = this.step;
    if (!step || step.runner.phase === 'finishing' || step.runner.phase === 'done') return;
    const r = step.def.brushRadius;
    const from = this.last ?? p;
    const dist = Math.hypot(p.x - from.x, p.y - from.y);
    const count = Math.max(1, Math.ceil(dist / (r * 0.35)));
    const stamps: Point[] = [];
    for (let i = this.last ? 1 : 0; i <= count; i++) {
      const t = count === 0 ? 1 : i / count;
      stamps.push({ x: from.x + (p.x - from.x) * t, y: from.y + (p.y - from.y) * t });
    }
    this.last = p;
    this.tip = p;
    this.stampMask(stamps, r);
    let fresh = 0;
    for (const s of stamps) fresh += step.grid.stamp(s.x, s.y, r);
    if (fresh > 0 && step.def.popRegions) this.popCovered();
    if (fresh > 0) this.report();
  }

  private stampMask(points: readonly Point[], r: number): void {
    const step = this.step;
    const tex = this.brushTexture;
    if (!step || !tex || points.length === 0) return;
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

  /** Paint whole target shapes (popping a pimple, or the self-finish) at the given opacity. */
  private paintShapes(shapes: readonly TargetShape[], alpha: number): void {
    const step = this.step;
    if (!step) return;
    const g = new Graphics();
    for (const s of shapes) {
      if (s.type === 'circle') g.circle(s.x - step.region.x, s.y - step.region.y, s.r * 1.9);
      else g.poly(s.poly.flatMap((p) => [p.x - step.region.x, p.y - step.region.y]));
      g.fill({ color: 0xffffff, alpha });
      if (s.type === 'poly') g.stroke({ color: 0xffffff, alpha, width: 8, join: 'round' });
    }
    this.app.renderer.render({ container: g, target: step.mask, clear: false });
    g.destroy();
  }

  private popCovered(): void {
    const step = this.step;
    if (!step) return;
    for (let i = 0; i < step.grid.regionCount; i++) {
      if (step.popped.has(i) || step.grid.regionRatio(i) < 0.5) continue;
      step.popped.add(i);
      const c = step.grid.regionCenter(i);
      const shape = step.grid.shape(i);
      step.grid.stamp(c.x, c.y, shape.type === 'circle' ? shape.r * 1.5 : 0);
      this.paintShapes([shape], 1);
      this.burst(c);
      this.cb.onPop?.(step.def.id, i);
    }
  }

  private report(): void {
    const step = this.step;
    if (!step) return;
    const ratio = step.grid.ratio();
    step.runner.update(ratio);
    this.cb.onCoverage?.(step.def.id, ratio);
  }

  // Effects --------------------------------------------------------------------------------------

  private burst(at: Point): void {
    const colors = [0xffffff, 0xffc4d6, 0xffe3a6, 0xc9f3ee];
    const node = new Graphics();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      node.circle(Math.cos(a) * 12, Math.sin(a) * 12, 4 - (i % 3)).fill({ color: colors[i % colors.length] ?? 0xffffff });
    }
    node.circle(0, 0, 15).stroke({ color: 0xffffff, width: 3, alpha: 0.9 });
    node.position.set(at.x, at.y);
    this.fxRoot.addChild(node);
    this.bursts.push({ node, age: 0, life: 420 });
  }

  /** Draw the active tool (lipstick tinted with the shade) once per tool + shade. */
  private async refreshTool(): Promise<void> {
    const step = this.step;
    const ctx = this.ctx;
    if (!step || !ctx) {
      if (this.toolSprite) this.toolSprite.visible = false;
      return;
    }
    const art = TOOLS[step.def.tool];
    const tint = step.def.tool === 'lipstick' ? ctx.lipstick : '';
    const key = `${art.id}:${tint}:${this.texScale}`;
    if (key === this.toolKey && this.toolSprite) {
      this.toolSprite.visible = true;
      return;
    }
    this.toolKey = key;
    const s = Math.max(1, this.texScale * 1.2);
    const svg = svgDocument(art.build('tool', tint || undefined), art.bounds, art.bounds.w * s);
    const canvas = await rasterizeSvg(svg, art.bounds.w * s, art.bounds.h * s);
    if (this.destroyed || this.toolKey !== key) return;
    this.toolSprite?.destroy({ texture: true, textureSource: true });
    const sprite = new Sprite(Texture.from(canvas, true));
    sprite.anchor.set((art.tip.x - art.bounds.x) / art.bounds.w, (art.tip.y - art.bounds.y) / art.bounds.h);
    sprite.setSize(art.bounds.w * 1.15, art.bounds.h * 1.15);
    this.toolRoot.addChild(sprite);
    this.toolSprite = sprite;
  }

  // Frame ----------------------------------------------------------------------------------------

  private readonly onTick = (ticker: Ticker): void => {
    const dt = ticker.deltaMS;
    this.clock += dt;
    const step = this.step;

    if (step?.runner.phase === 'finishing') {
      this.paintShapes(step.shapes, Math.min(1, dt / 90));
      if (step.runner.tick(dt) === 'done') this.finishStep(step);
    }

    if (this.reward) {
      this.reward.age += dt;
      this.drawReward();
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      if (!b) continue;
      b.age += dt;
      const t = Math.min(1, b.age / b.life);
      b.node.scale.set(1 + t * 2.4);
      b.node.alpha = 1 - t;
      if (t >= 1) {
        b.node.destroy();
        this.bursts.splice(i, 1);
      }
    }

    if (this.toolSprite) {
      const idle = !this.pressing;
      const bob = idle ? Math.sin(this.clock / 420) * 7 : 0;
      this.toolSprite.position.set(this.tip.x, this.tip.y + bob);
      this.toolSprite.visible = step !== null && step.runner.phase !== 'done';
    }
  };

  private finishStep(step: ActiveStep): void {
    const { def } = step;
    step.grid.fillAll();
    this.endStep();
    [...def.before, ...def.after].forEach((id) => {
      const s = this.layers.get(id);
      if (s) s.visible = false;
    });
    def.done.forEach((id) => {
      const s = this.layers.get(id);
      if (s) s.visible = true;
    });
    this.reward = { step: def.id, show: def.done, hide: def.after, age: 0 };
    this.drawReward();
    this.pressing = false;
    this.last = null;
    this.tip = { x: 700, y: 1030 };
    this.cb.onCoverage?.(def.id, 1);
    this.cb.onStepDone?.(def.id);
  }

  /** The reward fades in over the painted layers, then those fade out beneath it. Lip gloss goes first, so its glints never sit on top of the smile. */
  private drawReward(): void {
    const reward = this.reward;
    if (!reward) return;
    const t = Math.min(1, reward.age / REWARD_MS);
    const set = (id: LayerId, alpha: number): void => {
      const s = this.layers.get(id);
      if (!s) return;
      s.alpha = alpha;
      s.visible = alpha > 0;
    };
    reward.show.forEach((id) => set(id, Math.min(1, t * 2)));
    reward.hide.forEach((id) => set(id, Math.max(0, Math.min(1, (id === 'lipsShine' ? 1 : 2) - t * 2))));
    if (t < 1) return;
    reward.hide.forEach((id) => {
      const s = this.layers.get(id);
      if (s) s.alpha = 1;
    });
    this.reward = null;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.rigToken++;
    this.observer?.disconnect();
    if (!this.app.renderer) return;
    const canvas = this.app.canvas;
    canvas.removeEventListener('pointerdown', this.onDown);
    canvas.removeEventListener('pointermove', this.onMove);
    canvas.removeEventListener('pointerup', this.onUp);
    canvas.removeEventListener('pointercancel', this.onUp);
    this.app.ticker.remove(this.onTick);
    this.endStep();
    this.app.destroy(true, { children: true, texture: true, textureSource: true });
  }
}
