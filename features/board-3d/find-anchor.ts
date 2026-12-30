import type { Point } from '@plait/core';
import type { Size } from './views';

export interface OnScreen {
  x: number;
  y: number;
  depth: number;
}

export interface Anchor extends OnScreen {
  id: string;
  point: Point;
}

export function findAnchor(items: Anchor[], selectedIds: readonly string[], { width, height }: Size): Anchor | undefined {
  const inView = items.filter(({ x, y, depth }) => depth > 0 && x >= 0 && x <= width && y >= 0 && y <= height);
  const getReach = ({ x, y }: Anchor) => Math.hypot(x - width / 2, y - height / 2);
  const selected = inView.filter(({ id }) => selectedIds.includes(id));
  const nearestFirst = (selected.length > 0 ? selected : inView).sort((a, b) => getReach(a) - getReach(b));
  return nearestFirst[0];
}
