import { PlaitBoard } from '@plait/core';
import {
  drainPoints,
  drawLaserPen,
  IOriginalPointData,
  setColor,
  setDelay,
  setMaxWidth,
  setMinWidth,
  setOpacity,
  setRoundCap,
} from 'laser-pen';

const MIN_TRAIL_POINTS = 3;

/** A red trail over the board that fades behind the last point and leaves a dot there. */
export class LaserTrail {
  private track: IOriginalPointData[] = [];
  private canvas: HTMLCanvasElement | null = null;
  private frameId: number | null = null;

  public init(board: PlaitBoard): HTMLElement {
    this.destroy();

    const boardContainer = PlaitBoard.getBoardContainer(board);
    const container = boardContainer.closest<HTMLElement>('.board-wrapper') ?? boardContainer;
    const canvas = document.createElement('canvas');
    canvas.className = 'laser-pointer';
    canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
    container.appendChild(canvas);

    this.canvas = canvas;
    return container;
  }

  public destroy(): void {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.canvas?.remove();
    this.canvas = null;
    this.frameId = null;
    this.track = [];
  }

  public add(clientX: number, clientY: number): void {
    if (!this.canvas) return;
    const { x, y } = this.canvas.getBoundingClientRect();
    this.track.push({ x: clientX - x, y: clientY - y, time: Date.now() });
    this.frameId ??= requestAnimationFrame(this.draw);
  }

  public clear(): void {
    this.track = [];
    this.frameId ??= requestAnimationFrame(this.draw);
  }

  private draw = (): void => {
    this.frameId = null;
    const context = this.canvas?.getContext('2d');
    if (!this.canvas || !context) return;

    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = this.canvas.clientWidth * ratio;
    this.canvas.height = this.canvas.clientHeight * ratio;
    context.scale(ratio, ratio);

    this.track = drainPoints(this.track);
    if (this.track.length >= MIN_TRAIL_POINTS) {
      setColor(255, 80, 80);
      setDelay(180);
      setRoundCap(true);
      setMaxWidth(4);
      setMinWidth(0);
      setOpacity(0.65);
      drawLaserPen(context, this.track);
      this.frameId = requestAnimationFrame(this.draw);
      return;
    }

    const point = this.track.at(-1);
    if (!point) return;
    context.fillStyle = 'rgba(255, 80, 80, 0.65)';
    context.beginPath();
    context.arc(point.x, point.y, 5, 0, Math.PI * 2);
    context.fill();
  };
}

/** The trail behind this tab's own pointer. */
export class LaserPointer extends LaserTrail {
  private listeners = new AbortController();

  public override init(board: PlaitBoard): HTMLElement {
    const container = super.init(board);
    this.listeners = new AbortController();
    container.addEventListener('pointermove', ({ clientX, clientY }) => this.add(clientX, clientY), {
      signal: this.listeners.signal,
    });
    return container;
  }

  public override destroy(): void {
    this.listeners.abort();
    super.destroy();
  }
}
