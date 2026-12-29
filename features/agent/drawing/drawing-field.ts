import { PlaitBoard, getViewportOrigination, type Point, type RectangleClient } from '@plait/core';

const RIDGE_SPACING = 22;
const RIDGE_HEIGHT = 16;
const STEP = 18;
const MIN_SCREEN_SPACING = 14;
const REACH = 200;
const RIPPLE_SPEED = 0.45;
const RIPPLE_WIDTH = 50;
const RIPPLE_LIFE = 1100;
const FADE_MS = 700;
const SHEEN_WIDTH = 360;
const SHEEN_SPEED = 0.55;
const FOLLOW = 0.16;
const PLACEHOLDER_RADIUS = 10;
const CLEARANCE = 8;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Two warped waves crossing each other, which reads as slow, drifting light. */
function getGlow(x: number, y: number, seconds: number): number {
  const across = Math.sin(x * 0.011 + seconds * 1.3 + 2 * Math.sin(y * 0.008 + seconds * 0.6));
  const down = Math.sin(y * 0.013 - seconds * 1.1 + 1.7 * Math.sin(x * 0.007 - seconds * 0.5));
  return clamp(across * down) ** 1.5;
}

/** How far a ridge of sand bends away from a straight line. */
function getDrift(x: number, y: number, seconds: number): number {
  const swell = Math.sin(x * 0.006 + y * 0.004 + seconds * 0.35);
  const crest = Math.sin(x * 0.013 - y * 0.009 - seconds * 0.5 + swell);
  return RIDGE_HEIGHT * (swell + 0.45 * crest);
}

function getDistance([x, y]: Point, rect: RectangleClient): number {
  const dx = Math.max(rect.x - x, 0, x - rect.x - rect.width);
  const dy = Math.max(rect.y - y, 0, y - rect.y - rect.height);
  return Math.hypot(dx, dy);
}

function ease(from: RectangleClient, to: RectangleClient, amount: number): RectangleClient {
  const mix = (a: number, b: number) => a + (b - a) * amount;
  return {
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    width: mix(from.width, to.width),
    height: mix(from.height, to.height),
  };
}

/** Lights up the board around a drawing in progress, and shimmers where the next shapes will land. */
export class DrawingField {
  private canvas = document.createElement('canvas');
  private isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private targets = new Map<string, RectangleClient>();
  private shapes = new Map<string, RectangleClient>();
  private landed = new Set<string>();
  private labels: RectangleClient[] = [];
  private ripple: { at: Point; startedAt: number } | null = null;
  private frame = 0;
  private colors: { ochre: string; gold: string; gum: string };

  constructor(
    private board: PlaitBoard,
    private area: RectangleClient,
  ) {
    this.canvas.dataset.testid = 'drawing-field';
    this.canvas.ariaHidden = 'true';
    this.canvas.className = 'drawing-field';
    PlaitBoard.getBoardContainer(board).append(this.canvas);
    const style = getComputedStyle(this.canvas);
    this.colors = {
      ochre: style.getPropertyValue('--spark'),
      gold: style.getPropertyValue('--spark-glow'),
      gum: style.getPropertyValue('--spark-alt'),
    };
    this.frame = requestAnimationFrame(this.draw);
  }

  follow(area: RectangleClient, targets: Map<string, RectangleClient>, landed: Set<string>, labels: RectangleClient[]) {
    this.area = area;
    this.labels = labels;
    this.targets = targets;
    this.landed = landed;
    this.shapes = new Map([...targets].map(([key, rect]) => [key, this.shapes.get(key) ?? rect]));
  }

  land(key: string, labels: RectangleClient[]) {
    this.landed.add(key);
    this.labels = labels;
    const rect = this.targets.get(key);
    if (!rect || this.isStill) return;
    this.ripple = { at: [rect.x + rect.width / 2, rect.y + rect.height / 2], startedAt: performance.now() };
  }

  stop() {
    this.canvas.style.opacity = '0';
    setTimeout(() => {
      cancelAnimationFrame(this.frame);
      this.canvas.remove();
    }, FADE_MS);
  }

  private draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw);
    const context = this.canvas.getContext('2d');
    if (!context) return;

    const { clientWidth, clientHeight } = this.canvas;
    const ratio = window.devicePixelRatio;
    if (this.canvas.width !== Math.round(clientWidth * ratio) || this.canvas.height !== Math.round(clientHeight * ratio)) {
      this.canvas.width = Math.round(clientWidth * ratio);
      this.canvas.height = Math.round(clientHeight * ratio);
    }

    const { zoom } = this.board.viewport;
    const [originX, originY] = getViewportOrigination(this.board) ?? [0, 0];
    const scale = zoom * ratio;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.setTransform(scale, 0, 0, scale, -originX * scale, -originY * scale);

    for (const [key, rect] of this.shapes) {
      this.shapes.set(key, ease(rect, this.targets.get(key)!, this.isStill ? 1 : FOLLOW));
    }
    const view = { x: originX, y: originY, width: clientWidth / zoom, height: clientHeight / zoom };
    this.drawRidges(context, view, zoom, now);
    this.drawPlaceholders(context, zoom, now);
  };

  private drawRidges(context: CanvasRenderingContext2D, view: RectangleClient, zoom: number, now: number) {
    let scale = 1;
    while (RIDGE_SPACING * scale * zoom < MIN_SCREEN_SPACING) scale *= 2;
    const spacing = RIDGE_SPACING * scale;
    const step = STEP * scale;
    const { x, y, width, height } = this.area;
    const startX = Math.floor(Math.max(x - REACH, view.x) / step) * step;
    const startY = Math.floor(Math.max(y - REACH, view.y) / spacing) * spacing;
    const endX = Math.min(x + width + REACH, view.x + view.width);
    const endY = Math.min(y + height + REACH, view.y + view.height) + spacing;
    const seconds = this.isStill ? 0 : now / 1000;
    const boxes = [...this.shapes].filter(([key]) => !key.endsWith('/frame')).map(([, rect]) => rect);
    const shapes = [...boxes, ...this.labels];

    for (let ridgeY = startY; ridgeY <= endY; ridgeY += spacing) {
      let from: Point = [startX, ridgeY + getDrift(startX, ridgeY, seconds)];
      for (let ridgeX = startX + step; ridgeX <= endX; ridgeX += step) {
        const to: Point = [ridgeX, ridgeY + getDrift(ridgeX, ridgeY, seconds)];
        this.drawRidge(context, from, to, shapes, zoom, now);
        from = to;
      }
    }
  }

  private drawRidge(
    context: CanvasRenderingContext2D,
    from: Point,
    to: Point,
    shapes: RectangleClient[],
    zoom: number,
    now: number,
  ) {
    const reach = clamp(1 - getDistance(to, this.area) / REACH);
    if (reach === 0 || shapes.some((rect) => getDistance(to, rect) < CLEARANCE || getDistance(from, rect) < CLEARANCE)) return;

    const glow = getGlow(to[0], to[1], this.isStill ? 0 : now / 1000);
    const ripple = this.getRipple(to, now);
    const light = clamp(glow + ripple);
    context.strokeStyle = this.colors.ochre;
    if (light > 0.45) context.strokeStyle = this.colors.gold;
    if (ripple > 0.2) context.strokeStyle = this.colors.gum;
    context.globalAlpha = reach * (0.36 + 0.64 * light);
    context.lineWidth = (1.2 + 2.2 * light) / Math.sqrt(zoom);
    context.beginPath();
    context.moveTo(...from);
    context.lineTo(...to);
    context.stroke();
  }

  private drawPlaceholders(context: CanvasRenderingContext2D, zoom: number, now: number) {
    const span = this.area.width + this.area.height * 0.4 + SHEEN_WIDTH * 2;
    const travelled = this.isStill ? span / 2 : (now * SHEEN_SPEED) % span;
    const at = this.area.x - SHEEN_WIDTH + travelled;
    const sheen = context.createLinearGradient(at - SHEEN_WIDTH / 2, this.area.y, at + SHEEN_WIDTH / 2, this.area.y + SHEEN_WIDTH * 0.4);
    // Plain transparent is see-through black, which leaves grey edges.
    sheen.addColorStop(0, `rgb(from ${this.colors.ochre} r g b / 0)`);
    sheen.addColorStop(0.3, this.colors.ochre);
    sheen.addColorStop(0.55, this.colors.gold);
    sheen.addColorStop(0.75, this.colors.gum);
    sheen.addColorStop(1, `rgb(from ${this.colors.gum} r g b / 0)`);

    context.lineWidth = 1 / zoom;
    for (const [key, { x, y, width, height }] of this.shapes) {
      if (this.landed.has(key)) continue;
      context.beginPath();
      context.roundRect(x, y, width, height, PLACEHOLDER_RADIUS);
      const isFrame = key.endsWith('/frame');
      context.fillStyle = context.strokeStyle = this.colors.ochre;
      context.globalAlpha = isFrame ? 0.04 : 0.14;
      context.fill();
      context.globalAlpha = 0.45;
      context.stroke();
      context.fillStyle = context.strokeStyle = sheen;
      context.globalAlpha = isFrame ? 0.1 : 0.55;
      context.fill();
      context.globalAlpha = 0.9;
      context.stroke();
    }
  }

  private getRipple([x, y]: Point, now: number): number {
    if (!this.ripple) return 0;
    const age = now - this.ripple.startedAt;
    if (age > RIPPLE_LIFE) return 0;
    const distance = Math.hypot(x - this.ripple.at[0], y - this.ripple.at[1]);
    const crest = Math.exp(-(((distance - age * RIPPLE_SPEED) / RIPPLE_WIDTH) ** 2));
    return crest * (1 - age / RIPPLE_LIFE) ** 1.5;
  }
}
