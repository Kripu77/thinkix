import {
  PlaitBoard,
  PlaitElement,
  throttleRAF,
  toHostPoint,
  toViewBoxPoint,
  distanceBetweenPointAndPoint,
  CoreTransforms,
  HIT_DISTANCE_BUFFER,
  type Point,
} from '@plait/core';
import { isDrawingMode } from '@plait/common';
import { LaserPointer } from '../utils';
import { withBoundArrows } from '../utils/bound-arrows';
import { ERASER_POINTER } from '@/shared/constants';
import posthog from 'posthog-js';

export const withEraser = (board: PlaitBoard) => {
  const { pointerDown, pointerMove, pointerUp, globalPointerUp, touchStart } = board;

  const laserPointer = new LaserPointer();

  let isErasing = false;
  const isEraserActive = () => PlaitBoard.isInPointer(board, [ERASER_POINTER]) && isDrawingMode(board);
  const elementsToDelete = new Set<string>();

  let lastPoint: Point | null = null;

  const markElementsAt = (point: Point) => {
    board.children.forEach((element) => {
      if (elementsToDelete.has(element.id) || !board.isHit(element, point, false)) return;
      const elementG = PlaitElement.getElementG(element);
      if (elementG) elementG.style.opacity = '0.2';
      elementsToDelete.add(element.id);
    });
  };

  // Pointer events arrive far apart on a fast swipe, so check the whole path between them.
  const markElementsUpTo = ({ x, y }: PointerEvent) => {
    const point = toViewBoxPoint(board, toHostPoint(board, x, y));
    const from = lastPoint ?? point;
    const steps = Math.max(1, Math.ceil(distanceBetweenPointAndPoint(...from, ...point) / HIT_DISTANCE_BUFFER));
    for (let step = 1; step <= steps; step++) {
      const progress = step / steps;
      markElementsAt([
        from[0] + (point[0] - from[0]) * progress,
        from[1] + (point[1] - from[1]) * progress,
      ]);
    }
    lastPoint = point;
  };

  const complete = (event: PointerEvent) => {
    markElementsUpTo(event);
    lastPoint = null;
    isErasing = false;
    laserPointer.destroy();

    const elementsToRemove = board.children.filter(({ id }) => elementsToDelete.has(id));
    elementsToDelete.clear();
    if (elementsToRemove.length === 0) return;

    CoreTransforms.removeElements(board, withBoundArrows(board, elementsToRemove));
    posthog.capture('elements_deleted', {
      count: elementsToRemove.length,
      element_types: elementsToRemove.map(({ type }) => type),
      source: 'eraser_tool',
    });
  };

  board.touchStart = (event: TouchEvent) => {
    if (isEraserActive()) {
      return event.preventDefault();
    }
    touchStart(event);
  };

  board.pointerDown = (event: PointerEvent) => {
    if (isEraserActive()) {
      isErasing = true;
      elementsToDelete.clear();
      markElementsUpTo(event);
      laserPointer.init(board);
      return;
    }

    pointerDown(event);
  };

  board.pointerMove = (event: PointerEvent) => {
    if (isErasing) {
      throttleRAF(board, 'with-eraser', () => {
        if (isErasing) markElementsUpTo(event);
      });
      return;
    }
    pointerMove(event);
  };

  board.pointerUp = (event: PointerEvent) => {
    if (isErasing) {
      complete(event);
      return;
    }

    pointerUp(event);
  };

  board.globalPointerUp = (event: PointerEvent) => {
    if (isErasing) {
      complete(event);
      return;
    }

    globalPointerUp(event);
  };

  return board;
};
