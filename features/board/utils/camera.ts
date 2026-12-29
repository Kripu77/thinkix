import { BoardTransforms, getViewportOrigination, PlaitBoard } from '@plait/core';
import type { Camera } from '@thinkix/frames';

const DEFAULT_GLIDE_MS = 360;

interface GlideOptions {
  /** How far to zoom out halfway, as a part of the zoom. Also starts the glide gently instead of at full speed. */
  pullBack?: number;
  /** Gets the way covered, from 0 to 1, each time the view moves. */
  onStep?: (progress: number) => void;
  /** Runs once, when the view has arrived or was stopped. */
  onEnd?: () => void;
}

const glides = new WeakMap<PlaitBoard, AbortController>();

export const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function getCamera(board: PlaitBoard): Camera {
  return { origination: getViewportOrigination(board) ?? [0, 0], zoom: board.viewport.zoom };
}

const heldCameras = new WeakMap<PlaitBoard, Camera>();

export const getHeldCamera = (board: PlaitBoard) => heldCameras.get(board);

/** While a camera is held it is the one that gets saved, and focusBounds leaves the view alone. */
export function holdCamera(board: PlaitBoard): Camera {
  // A copy, so that releasing an earlier hold does not end this one.
  const held = { ...(getHeldCamera(board) ?? getCamera(board)) };
  heldCameras.set(board, held);
  return held;
}

export function releaseCamera(board: PlaitBoard, held: Camera): void {
  if (getHeldCamera(board) === held) heldCameras.delete(board);
}

const easeOut = (time: number) => 1 - (1 - time) ** 3;
const easeInOut = (time: number) => (time < 0.5 ? 4 * time ** 3 : 1 - (2 - 2 * time) ** 3 / 2);

/** Moves in straight lines through the middle of the view, so nothing swings sideways while the zoom changes. */
function getCameraBetween(from: Camera, to: Camera, progress: number, { width, height }: DOMRect, dip: number): Camera {
  const zoom = from.zoom * (to.zoom / from.zoom) ** progress * (1 - dip);
  const getOrigin = (axis: 0 | 1, size: number) => {
    const start = from.origination[axis] + size / 2 / from.zoom;
    const end = to.origination[axis] + size / 2 / to.zoom;
    return start + (end - start) * progress - size / 2 / zoom;
  };
  return { origination: [getOrigin(0, width), getOrigin(1, height)], zoom };
}

/** Stops the view where it is. */
export const stopGlide = (board: PlaitBoard) => glides.get(board)?.abort();

/** Jumps to a camera. Any glide stops. */
export function moveTo(board: PlaitBoard, { origination, zoom }: Camera): void {
  stopGlide(board);
  BoardTransforms.updateViewport(board, origination, zoom);
}

/**
 * Moves the view until it arrives, the person moves the board themselves, or the returned function is called.
 * A newer glide replaces an older one and starts where that one was.
 */
export function glideTo(
  board: PlaitBoard,
  target: Camera,
  duration = DEFAULT_GLIDE_MS,
  { pullBack = 0, onStep, onEnd }: GlideOptions = {},
): () => void {
  stopGlide(board);

  const start = getCamera(board);
  const isThere =
    Math.abs(target.origination[0] - start.origination[0]) < 1 &&
    Math.abs(target.origination[1] - start.origination[1]) < 1 &&
    Math.abs(target.zoom - start.zoom) < 0.01;

  if (isThere || prefersStill()) {
    moveTo(board, target);
    onStep?.(1);
    onEnd?.();
    return () => {};
  }

  const glide = new AbortController();
  const { signal } = glide;
  const stop = () => glide.abort();
  glides.set(board, glide);

  const container = PlaitBoard.getBoardContainer(board);
  const size = container.getBoundingClientRect();
  container.addEventListener('wheel', stop, { passive: true, signal });
  container.addEventListener('pointerdown', stop, { signal });
  signal.addEventListener('abort', () => onEnd?.(), { once: true });

  const ease = pullBack ? easeInOut : easeOut;
  const startTime = performance.now();
  const tick = (now: number) => {
    if (signal.aborted) return;
    const time = Math.min(1, Math.max(0, (now - startTime) / duration));
    if (time === 1) {
      onStep?.(1);
      moveTo(board, target);
      return;
    }
    const progress = ease(time);
    const camera = getCameraBetween(start, target, progress, size, pullBack * Math.sin(Math.PI * time));
    BoardTransforms.updateViewport(board, camera.origination, camera.zoom);
    onStep?.(progress);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return stop;
}
