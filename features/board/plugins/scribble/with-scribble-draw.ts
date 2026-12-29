import {
  PlaitBoard,
  Transforms,
  distanceBetweenPointAndPoint,
  toHostPoint,
  toViewBoxPoint,
  type Point,
} from '@plait/core';
import { isDrawingMode } from '@plait/common';
import { createScribbleElement } from './helpers';
import { INK_POINTER } from './types';
import { ScribbleRenderer } from './scribble-renderer';
import { StrokeProcessor } from './stroke-processor';

const CLOSE_LOOP_DISTANCE = 8;

export const withScribbleDraw = (board: PlaitBoard) => {
  const { pointerDown, pointerMove, pointerUp, globalPointerUp, touchStart } = board;

  let startScreenPoint: Point | null = null;
  let shouldCloseLoop = false;
  let currentPath: Point[] = [];

  const pathRenderer = new ScribbleRenderer(board);
  const processor = new StrokeProcessor();
  const isInkActive = () => PlaitBoard.isInPointer(board, [INK_POINTER]) && isDrawingMode(board);

  const addPoint = ({ x, y, pressure, tiltX, tiltY }: PointerEvent): boolean => {
    const point = processor.addPoint([x, y], { pressure, tiltX, tiltY });
    if (!point) return false;
    currentPath.push(toViewBoxPoint(board, toHostPoint(board, point[0], point[1])));
    return true;
  };

  const finishDrawing = () => {
    if (currentPath.length > 1) {
      const points = shouldCloseLoop ? [...currentPath, currentPath[0]] : currentPath;
      Transforms.insertNode(board, createScribbleElement(points), [board.children.length]);
    }
    pathRenderer.destroy();
    processor.reset();
    startScreenPoint = null;
    shouldCloseLoop = false;
    currentPath = [];
  };

  board.touchStart = (event: TouchEvent) => {
    if (isInkActive()) {
      return event.preventDefault();
    }
    touchStart(event);
  };

  board.pointerDown = (event: PointerEvent) => {
    if (isInkActive()) {
      finishDrawing();
      startScreenPoint = [event.x, event.y];
      addPoint(event);
    }
    pointerDown(event);
  };

  board.pointerMove = (event: PointerEvent) => {
    if (!startScreenPoint) {
      pointerMove(event);
      return;
    }

    const [startX, startY] = startScreenPoint;
    shouldCloseLoop = distanceBetweenPointAndPoint(startX, startY, event.x, event.y) < CLOSE_LOOP_DISTANCE;
    if (addPoint(event)) {
      pathRenderer.destroy();
      pathRenderer.processDrawing(createScribbleElement(currentPath), PlaitBoard.getElementTopHost(board));
    }
  };

  board.pointerUp = (event: PointerEvent) => {
    finishDrawing();
    pointerUp(event);
  };

  // Fires alone when the pointer is released over a toolbar, where the stroke must still be kept.
  board.globalPointerUp = (event: PointerEvent) => {
    finishDrawing();
    globalPointerUp(event);
  };

  return board;
};
