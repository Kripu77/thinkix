import type { PlaitBoard } from '@plait/core';
import type { LaserPoint } from '@thinkix/collaboration';
import { toClientPoint } from '@thinkix/plait-utils';
import { LaserTrail } from '@/features/board/utils';

const BUFFER_MS = 100;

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
