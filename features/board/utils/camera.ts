import {
  BoardTransforms,
  MAX_ZOOM,
  MIN_ZOOM,
  PlaitBoard,
  RectangleClient,
  getViewportOrigination,
  type Point,
} from '@plait/core';

export interface Camera {
  origination: Point;
  zoom: number;
}

type Size = Pick<RectangleClient, 'width' | 'height'>;

export function centerCamera([x, y]: Point, { width, height }: Size, zoom: number): Camera {
  return { origination: [x - width / (2 * zoom), y - height / (2 * zoom)], zoom };
}

// Plait skips its own limits when it is given a camera.
export function fitCamera(
  rect: RectangleClient,
  container: Size,
  { padding = 0, minZoom = MIN_ZOOM, maxZoom = MAX_ZOOM } = {},
): Camera {
  const fitZoom = Math.min(
    (container.width - padding * 2) / Math.max(rect.width, 1),
    (container.height - padding * 2) / Math.max(rect.height, 1),
  );
  return centerCamera(RectangleClient.getCenterPoint(rect), container, Math.max(Math.min(fitZoom, maxZoom), minZoom));
}

const DEFAULT_GLIDE_MS = 360;

interface GlideOptions {
  pullBack?: number;
  onStep?: (progress: number) => void;
  onEnd?: () => void;
}

export interface Glide {
  controller: AbortController;
  zoom: number;
}

const glides = new WeakMap<PlaitBoard, Glide>();

export const getGlide = (board: PlaitBoard) => glides.get(board);

export const hasLeft = (board: PlaitBoard, glide: Glide) => getGlide(board) !== glide || board.viewport.zoom !== glide.zoom;

export const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function getCamera(board: PlaitBoard): Camera {
  return { origination: getViewportOrigination(board) ?? [0, 0], zoom: board.viewport.zoom };
}

const heldCameras = new WeakMap<PlaitBoard, Camera>();

export const getHeldCamera = (board: PlaitBoard) => heldCameras.get(board);

export function holdCamera(board: PlaitBoard): Camera {
  const held = { ...(getHeldCamera(board) ?? getCamera(board)) };
  heldCameras.set(board, held);
  return held;
}

export function releaseCamera(board: PlaitBoard, held: Camera): void {
  if (getHeldCamera(board) === held) heldCameras.delete(board);
}

const easeOut = (time: number) => 1 - (1 - time) ** 3;
const easeInOut = (time: number) => (time < 0.5 ? 4 * time ** 3 : 1 - (2 - 2 * time) ** 3 / 2);

export const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;

export function mixRects(from: RectangleClient, to: RectangleClient, progress: number): RectangleClient {
  return {
    x: mix(from.x, to.x, progress),
    y: mix(from.y, to.y, progress),
    width: mix(from.width, to.width, progress),
    height: mix(from.height, to.height, progress),
  };
}

function getCameraBetween(from: Camera, to: Camera, progress: number, { width, height }: DOMRect, dip: number): Camera {
  const zoom = from.zoom * (to.zoom / from.zoom) ** progress * (1 - dip);
  const getOrigin = (axis: 0 | 1, size: number) => {
    const start = from.origination[axis] + size / 2 / from.zoom;
    const end = to.origination[axis] + size / 2 / to.zoom;
    return mix(start, end, progress) - size / 2 / zoom;
  };
  return { origination: [getOrigin(0, width), getOrigin(1, height)], zoom };
}

export const stopGlide = (board: PlaitBoard) => getGlide(board)?.controller.abort();

export function moveTo(board: PlaitBoard, { origination, zoom }: Camera): void {
  stopGlide(board);
  BoardTransforms.updateViewport(board, origination, zoom);
}

export function glideTo(
  board: PlaitBoard,
  target: Camera,
  duration = DEFAULT_GLIDE_MS,
  { pullBack = 0, onStep, onEnd }: GlideOptions = {},
): void {
  stopGlide(board);
  const controller = new AbortController();
  const glide = { controller, zoom: board.viewport.zoom };
  glides.set(board, glide);

  const start = getCamera(board);
  const isThere =
    Math.abs(target.origination[0] - start.origination[0]) < 1 &&
    Math.abs(target.origination[1] - start.origination[1]) < 1 &&
    Math.abs(target.zoom - start.zoom) < 0.01;

  if (isThere || prefersStill()) {
    moveTo(board, target);
    glide.zoom = target.zoom;
    onStep?.(1);
    onEnd?.();
    return;
  }

  const { signal } = controller;
  const stop = () => controller.abort();

  const container = PlaitBoard.getBoardContainer(board);
  const size = container.getBoundingClientRect();
  container.addEventListener('wheel', stop, { passive: true, signal });
  container.addEventListener('pointerdown', stop, { signal });
  signal.addEventListener('abort', () => onEnd?.(), { once: true });

  const ease = pullBack ? easeInOut : easeOut;
  const startTime = performance.now();
  const tick = (now: number) => {
    if (hasLeft(board, glide)) stop();
    if (signal.aborted) return;
    const time = Math.min(1, Math.max(0, (now - startTime) / duration));
    if (time === 1) {
      glide.zoom = target.zoom;
      onStep?.(1);
      moveTo(board, target);
      return;
    }
    const progress = ease(time);
    const camera = getCameraBetween(start, target, progress, size, pullBack * Math.sin(Math.PI * time));
    BoardTransforms.updateViewport(board, camera.origination, camera.zoom);
    glide.zoom = camera.zoom;
    onStep?.(progress);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
