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

export class LaserPointer {
  private track: IOriginalPointData[] = [];
  private canvas: HTMLCanvasElement | null = null;
  private frameId: number | null = null;
  private listeners = new AbortController();

  public init(board: PlaitBoard): void {
    this.destroy();

    const boardContainer = PlaitBoard.getBoardContainer(board);
    const container = boardContainer.closest<HTMLElement>('.board-wrapper') ?? boardContainer;
    const canvas = document.createElement('canvas');
    canvas.className = 'laser-pointer';
    canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
    container.appendChild(canvas);

    this.canvas = canvas;
    this.listeners = new AbortController();
    container.addEventListener('pointermove', this.handlePointerMove, {
      signal: this.listeners.signal,
    });
  }

  public destroy(): void {
    this.listeners.abort();
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.canvas?.remove();
    this.canvas = null;
    this.frameId = null;
    this.track = [];
  }

  private handlePointerMove = (event: PointerEvent): void => {
    if (!this.canvas) return;
    const { x, y } = this.canvas.getBoundingClientRect();
    this.track.push({ x: event.clientX - x, y: event.clientY - y, time: Date.now() });
    this.frameId ??= requestAnimationFrame(this.draw);
  };

  private draw = (): void => {
    this.frameId = null;
    const context = this.canvas?.getContext('2d');
    if (!this.canvas || !context) return;

    const ratio = window.devicePixelRatio || 1;
    // Assigning the size also clears the canvas and follows panel resizes.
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
