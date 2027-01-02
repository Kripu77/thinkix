import {
  PlaitBoard,
  Transforms,
  distanceBetweenPointAndPoint,
  type Point,
} from '@plait/core';
import { isDrawingMode } from '@plait/common';
import { toBoardPoint } from '@thinkix/plait-utils';
import { withLastLook } from '@thinkix/board-tools/elements/last-look';
import { INK_POINTER, createScribbleElement } from '@thinkix/board-tools/elements/scribble';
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
    currentPath.push(toBoardPoint(board, ...point));
    return true;
  };

  const finishDrawing = () => {
    if (currentPath.length > 1) {
      const points = shouldCloseLoop ? [...currentPath, currentPath[0]] : currentPath;
      Transforms.insertNode(board, withLastLook(createScribbleElement(points)), [board.children.length]);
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
      pathRenderer.processDrawing(withLastLook(createScribbleElement(currentPath)), PlaitBoard.getElementTopHost(board));
    }
  };

  board.pointerUp = (event: PointerEvent) => {
    finishDrawing();
    pointerUp(event);
  };

  board.globalPointerUp = (event: PointerEvent) => {
    finishDrawing();
    globalPointerUp(event);
  };

  return board;
};
