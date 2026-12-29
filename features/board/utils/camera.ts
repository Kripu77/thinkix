import { BoardTransforms, getViewportOrigination, type PlaitBoard } from '@plait/core';
import type { Camera } from '@thinkix/frames';

const DEFAULT_GLIDE_MS = 360;

const cancelers = new WeakMap<PlaitBoard, () => void>();

export const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Moves the view and returns a function that stops it there. A newer glide replaces an older one. */
export function glideTo(board: PlaitBoard, { origination, zoom }: Camera, duration = DEFAULT_GLIDE_MS): () => void {
  cancelers.get(board)?.();

  const [startX, startY] = getViewportOrigination(board) ?? [0, 0];
  const startZoom = board.viewport.zoom;
  const deltaX = origination[0] - startX;
  const deltaY = origination[1] - startY;
  const deltaZoom = zoom - startZoom;
  const isThere = Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1 && Math.abs(deltaZoom) < 0.01;

  if (isThere || prefersStill()) {
    BoardTransforms.updateViewport(board, origination, zoom);
    return () => {};
  }

  const startTime = performance.now();
  const tick = (now: number) => {
    const progress = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    if (progress < 1) frame = requestAnimationFrame(tick);
    BoardTransforms.updateViewport(
      board,
      [startX + deltaX * eased, startY + deltaY * eased],
      startZoom + deltaZoom * eased,
    );
  };
  let frame = requestAnimationFrame(tick);

  const cancel = () => cancelAnimationFrame(frame);
  cancelers.set(board, cancel);
  return cancel;
}
