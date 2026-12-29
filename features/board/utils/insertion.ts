import {
  type PlaitBoard,
  type PlaitElement,
  type Point,
  type Viewport,
  Transforms,
  PlaitBoard as PlaitBoardStatic,
  PlaitElement as PlaitElementStatic,
  getBoundingRectangleByElements,
  getRectangleByElements,
  WritableClipboardOperationType,
} from '@plait/core';
import type { Camera } from '@thinkix/frames';
import { createLogger } from '@thinkix/shared';
import { getHeldCamera, glideTo, prefersStill } from './camera';

const logger = createLogger('utils:insertion');

const INSERTION_PADDING = 100;
const FOCUS_PADDING = 96;
const MIN_FOCUS_ZOOM = 0.18;
const SCREEN_EDGE = 16;
const TOOLBAR_HEIGHT = 72;

const revealScheduleFrames = new WeakMap<PlaitBoard, number>();

interface RectLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

function getElementsRectangle(
  board: PlaitBoard,
  elements: PlaitElement[]
): RectLike | null {
  if (!elements.length) return null;

  try {
    return getRectangleByElements(board, elements, true);
  } catch (err) {
    logger.error(
      'Failed to calculate mounted element bounds',
      err instanceof Error ? err : undefined
    );
  }

  try {
    return getBoundingRectangleByElements(board, elements, true);
  } catch (err) {
    logger.error(
      'Failed to calculate fallback element bounds',
      err instanceof Error ? err : undefined
    );
    return null;
  }
}

export function calculateFocusedViewport(
  bounds: RectLike,
  container: Pick<DOMRect, 'width' | 'height'>,
  currentZoom: number,
  padding: number = FOCUS_PADDING
): Camera | null {
  if (
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    bounds.width <= 0 ||
    bounds.height <= 0 ||
    !Number.isFinite(container.width) ||
    !Number.isFinite(container.height) ||
    container.width <= 0 ||
    container.height <= 0
  ) {
    return null;
  }

  const paddedWidth = bounds.width + padding * 2;
  const paddedHeight = bounds.height + padding * 2;
  const fitZoom = Math.min(
    container.width / paddedWidth,
    container.height / paddedHeight,
    1
  );
  const zoom = Math.max(
    MIN_FOCUS_ZOOM,
    Math.min(currentZoom, fitZoom)
  );
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;

  return {
    origination: [
      centerX - container.width / (2 * zoom),
      centerY - container.height / (2 * zoom),
    ],
    zoom,
  };
}

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const REVEAL_MS = 520;
const STROKE_MS = 600;
const GLIDE_MS = 520;

/** Draws each line of an arrow from its start to its end. */
function drawStrokes(group: SVGGElement, delay: number): void {
  for (const path of group.querySelectorAll('path')) {
    if (path.hasAttribute('stroke-dasharray')) continue;
    const length = path.getTotalLength();
    path.animate(
      [
        { strokeDasharray: `${length}`, strokeDashoffset: length },
        { strokeDasharray: `${length}`, strokeDashoffset: 0 },
      ],
      { duration: STROKE_MS, delay, easing: 'ease-in-out', fill: 'backwards' },
    );
  }
}

function revealElements(elements: PlaitElement[]): void {
  const isStill = prefersStill();
  elements.forEach((element, index) => {
    const group = PlaitElementStatic.getContainerG(element, { suppressThrow: true });
    if (!group?.animate) return;

    const isLine = element.type?.includes('line') ?? false;
    const delay = Math.min(index * 28, 220);
    const start = isStill || isLine ? {} : { transform: 'scale(0.9)', transformOrigin: 'center', transformBox: 'fill-box' };
    const end = isStill || isLine ? {} : { transform: 'none', transformOrigin: 'center', transformBox: 'fill-box' };
    group.animate([{ opacity: 0, ...start }, { opacity: 1, ...end }], {
      duration: isLine ? REVEAL_MS / 2 : REVEAL_MS,
      delay,
      easing: EASE_OUT,
      fill: 'backwards',
    });
    if (isLine && !isStill) drawStrokes(group, delay);
  });
}

export function animateElements(
  added: PlaitElement[],
  moved: { element: PlaitElement; from?: Point[] }[],
): void {
  revealElements(added);
  if (prefersStill()) return;
  for (const { element, from } of moved) {
    const group = PlaitElementStatic.getContainerG(element, { suppressThrow: true });
    const to = element.points;
    if (!group?.animate || !from || !to) continue;

    if (element.type === 'arrow-line') {
      group.animate([{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }], { duration: GLIDE_MS * 1.4 });
      continue;
    }
    const origin = { transformOrigin: '0 0', transformBox: 'fill-box' };
    const start = `translate(${from[0][0] - to[0][0]}px, ${from[0][1] - to[0][1]}px) scale(${getScale(from, to)})`;
    group.animate([{ transform: start, ...origin }, { transform: 'none', ...origin }], {
      duration: GLIDE_MS,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
    });
  }
}

function getScale(from: Point[], to: Point[]): string {
  if (from.length !== 2 || to.length !== 2) return '1';
  const [x, y] = [0, 1].map((axis) => (from[1][axis] - from[0][axis]) / (to[1][axis] - to[0][axis]));
  return `${x}, ${y}`;
}

export function getFittedViewport(drawn: PlaitBoard, container: Pick<DOMRect, 'width' | 'height'>): Viewport {
  const clear = { width: container.width - SCREEN_EDGE * 2, height: container.height - TOOLBAR_HEIGHT * 2 };
  const bounds = getElementsRectangle(drawn, drawn.children);
  const fitted = bounds && calculateFocusedViewport(bounds, clear, 1, 0);
  return (fitted && calculateFocusedViewport(bounds, container, fitted.zoom, 0)) ?? { zoom: 1 };
}

/** Glides to `bounds` and returns the part of the board that will be in view. A talk keeps its own view. */
export function focusBounds(
  board: PlaitBoard,
  bounds: RectLike,
  duration?: number,
  maxZoom = board.viewport.zoom,
): RectLike | undefined {
  if (getHeldCamera(board)) return undefined;
  const container = PlaitBoardStatic.getBoardContainer(board).getBoundingClientRect();
  const target = calculateFocusedViewport(bounds, container, maxZoom);
  if (!target) return undefined;
  glideTo(board, target, duration);
  const { origination: [x, y], zoom } = target;
  return { x, y, width: container.width / zoom, height: container.height / zoom };
}

function flashBounds(board: PlaitBoard, bounds: RectLike): void {
  if (typeof document === 'undefined') return;

  const host = PlaitBoardStatic.getElementHost(board);
  if (!host) return;

  const inset = 28;
  const frame = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  frame.setAttribute('x', String(bounds.x - inset));
  frame.setAttribute('y', String(bounds.y - inset));
  frame.setAttribute('width', String(bounds.width + inset * 2));
  frame.setAttribute('height', String(bounds.height + inset * 2));
  frame.setAttribute('rx', '24');
  frame.setAttribute('ry', '24');
  frame.setAttribute('fill', 'none');
  frame.setAttribute('stroke', 'currentColor');
  frame.setAttribute('stroke-opacity', '0.4');
  frame.setAttribute('stroke-width', '2');
  frame.setAttribute('stroke-dasharray', '14 12');
  frame.setAttribute('pointer-events', 'none');
  frame.style.opacity = '0';

  host.appendChild(frame);

  if (typeof frame.animate === 'function') {
    const animation = frame.animate(
      [
        { opacity: 0, strokeDashoffset: 24 },
        { opacity: 1, strokeDashoffset: 12, offset: 0.35 },
        { opacity: 0, strokeDashoffset: 0 },
      ],
      {
        duration: 760,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'forwards',
      }
    );

    animation.onfinish = () => {
      frame.remove();
    };
    return;
  }

  frame.style.opacity = '1';
  window.setTimeout(() => frame.remove(), 760);
}

export function focusAndRevealElements(
  board: PlaitBoard,
  elements: PlaitElement[]
): void {
  const boardRecord = board as unknown as { isRecursion?: unknown };

  if (
    !elements.length ||
    typeof requestAnimationFrame !== 'function' ||
    typeof boardRecord.isRecursion !== 'function'
  ) {
    return;
  }

  cancelAnimationFrame(revealScheduleFrames.get(board) ?? 0);

  const schedule = () => {
    const targetElements = elements.filter((element) =>
      PlaitElementStatic.hasMounted(element)
    );
    const visibleElements = targetElements.length > 0 ? targetElements : elements;
    const bounds = getElementsRectangle(board, visibleElements);

    if (!bounds) {
      return;
    }

    focusBounds(board, bounds);
    revealElements(visibleElements);
    flashBounds(board, bounds);
  };

  revealScheduleFrames.set(
    board,
    requestAnimationFrame(() => {
      revealScheduleFrames.set(board, requestAnimationFrame(schedule));
    })
  );
}

export function getSafeInsertPosition(board: PlaitBoard): [number, number] {
  if (board.children.length === 0) return [0, 0];

  try {
    const { x, y, width } = getBoundingRectangleByElements(board, board.children, true);
    return [x + width + INSERTION_PADDING, y];
  } catch (err) {
    logger.error(
      'Failed to find free space for new elements',
      err instanceof Error ? err : undefined
    );
    return [0, 0];
  }
}

export function insertElementsSafely(board: PlaitBoard, elements: PlaitElement[]): void {
  if (!elements.length) return;

  const previousCount = board.children.length;
  board.insertFragment(
    { elements: structuredClone(elements) },
    getSafeInsertPosition(board),
    WritableClipboardOperationType.paste
  );
  focusAndRevealElements(board, board.children.slice(previousCount));
}

export function insertElementDirect(board: PlaitBoard, element: PlaitElement): void {
  Transforms.insertNode(board, { ...element, points: [getSafeInsertPosition(board)] }, [
    board.children.length,
  ]);
}
