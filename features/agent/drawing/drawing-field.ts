import { PlaitBoard, getViewportOrigination, type Point, type RectangleClient } from '@plait/core';

const DOT_SPACING = 20;
const MIN_SCREEN_SPACING = 12;
const REACH = 160;
const RIPPLE_SPEED = 0.55;
const RIPPLE_WIDTH = 46;
const RIPPLE_LIFE = 900;
const FADE_MS = 450;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Two warped waves crossing each other, which reads as slow, drifting light. */
function getGlow(x: number, y: number, seconds: number): number {
  const across = Math.sin(x * 0.011 + seconds * 1.3 + 2 * Math.sin(y * 0.008 + seconds * 0.6));
  const down = Math.sin(y * 0.013 - seconds * 1.1 + 1.7 * Math.sin(x * 0.007 - seconds * 0.5));
  return clamp(across * down) ** 1.5;
}

function getDistance([x, y]: Point, rect: RectangleClient): number {
  const dx = Math.max(rect.x - x, 0, x - rect.x - rect.width);
  const dy = Math.max(rect.y - y, 0, y - rect.y - rect.height);
  return Math.hypot(dx, dy);
}

/** Lights up the board's dots around a drawing in progress, with a ripple from each new shape. */
export class DrawingField {
  private canvas = document.createElement('canvas');
  private isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private shapes: RectangleClient[] = [];
  private ripple: { at: Point; startedAt: number } | null = null;
  private frame = 0;

  constructor(
    private board: PlaitBoard,
    private area: RectangleClient,
  ) {
    this.canvas.dataset.testid = 'drawing-field';
    this.canvas.ariaHidden = 'true';
    this.canvas.className = 'drawing-field';
    PlaitBoard.getBoardContainer(board).append(this.canvas);
    this.frame = requestAnimationFrame(this.draw);
  }

  follow(area: RectangleClient, shapes: RectangleClient[], newest?: RectangleClient) {
    this.area = area;
    this.shapes = shapes;
    if (!newest || this.isStill) return;
    const at: Point = [newest.x + newest.width / 2, newest.y + newest.height / 2];
    this.ripple = { at, startedAt: performance.now() };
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
    context.fillStyle = getComputedStyle(this.canvas).color;

    let spacing = DOT_SPACING;
    while (spacing * zoom < MIN_SCREEN_SPACING) spacing *= 2;
    const { x, y, width, height } = this.area;
    const startX = Math.ceil(Math.max(x - REACH, originX) / spacing) * spacing;
    const startY = Math.ceil(Math.max(y - REACH, originY) / spacing) * spacing;
    const endX = Math.min(x + width + REACH, originX + clientWidth / zoom);
    const endY = Math.min(y + height + REACH, originY + clientHeight / zoom);
    const seconds = this.isStill ? 0 : now / 1000;

    for (let dotX = startX; dotX <= endX; dotX += spacing) {
      for (let dotY = startY; dotY <= endY; dotY += spacing) {
        const dot: Point = [dotX, dotY];
        const reach = clamp(1 - getDistance(dot, this.area) / REACH);
        if (reach === 0 || this.shapes.some((rect) => getDistance(dot, rect) < 4)) continue;

        const light = clamp(reach * (0.16 + 0.84 * getGlow(dotX, dotY, seconds)) + this.getRipple(dot, now));
        context.globalAlpha = 0.6 * light;
        context.beginPath();
        context.arc(dotX, dotY, (0.7 + 1.7 * light) / Math.sqrt(zoom), 0, Math.PI * 2);
        context.fill();
      }
    }
  };

  private getRipple([x, y]: Point, now: number): number {
    if (!this.ripple) return 0;
    const age = now - this.ripple.startedAt;
    if (age > RIPPLE_LIFE) return 0;
    const distance = Math.hypot(x - this.ripple.at[0], y - this.ripple.at[1]);
    const crest = Math.exp(-(((distance - age * RIPPLE_SPEED) / RIPPLE_WIDTH) ** 2));
    return crest * (1 - age / RIPPLE_LIFE) ** 1.5;
  }
}
