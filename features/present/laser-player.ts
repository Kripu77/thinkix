import type { PlaitBoard } from '@plait/core';
import { toClientPoint, type LaserPoint } from '@thinkix/collaboration';
import { LaserTrail } from '@/features/board/utils';

/** Longer than the gap between two messages, so the trail does not wait for the next one. */
const BUFFER_MS = 100;

/** Draws someone else's laser at the pace they moved it, a moment later. */
export class LaserPlayer {
  private readonly trail = new LaserTrail();
  private queue: LaserPoint[] = [];
  private lastTime = 0;
  private delay = 0;
  private frame = 0;

  constructor(private readonly board: PlaitBoard) {
    this.trail.init(board);
  }

  play(points: LaserPoint[] | null): void {
    if (!points) {
      this.queue = [];
      this.trail.clear();
      return;
    }
    // Messages overlap, so most points came before.
    const fresh = points.filter(([, , time]) => time > this.lastTime);
    if (fresh.length === 0) return;
    this.lastTime = fresh[fresh.length - 1][2];
    if (this.queue.length === 0) this.delay = Date.now() - this.lastTime + BUFFER_MS;
    this.queue.push(...fresh);
    this.frame ||= requestAnimationFrame(this.step);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.trail.destroy();
  }

  private step = (): void => {
    const now = Date.now();
    const due = this.queue.filter(([, , time]) => time + this.delay <= now);
    this.queue = this.queue.slice(due.length);
    for (const [x, y] of due) this.trail.add(...toClientPoint(this.board, x, y));
    this.frame = this.queue.length > 0 ? requestAnimationFrame(this.step) : 0;
  };
}
