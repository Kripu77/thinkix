import {
  getElementById,
  getHitElementByPoint,
  getRectangleByElements,
  rotateAntiPointsByElement,
  rotatePointsByElement,
  type PlaitBoard,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { toBoardCursor } from '@thinkix/collaboration';
import type { CommentPlace } from '@thinkix/collaboration/comments';

function attach(board: PlaitBoard, [x, y]: Point, element?: PlaitElement): CommentPlace {
  const box = element && board.getRectangle(element);
  if (!box) return { x, y };

  const [[left, top]] = rotateAntiPointsByElement(board, [[x, y]], element) ?? [[x, y]];
  return {
    x,
    y,
    elementId: element.id,
    anchorX: box.width > 0 ? (left - box.x) / box.width : 0,
    anchorY: box.height > 0 ? (top - box.y) / box.height : 0,
  };
}

export function toPlace(board: PlaitBoard, clientX: number, clientY: number): CommentPlace {
  const { x, y } = toBoardCursor(board, clientX, clientY);
  return attach(board, [x, y], getHitElementByPoint(board, [x, y], undefined, false));
}

/** The top right corner of the elements, attached to the largest: any shape around the others is it. */
export function toSelectionPlace(board: PlaitBoard, elements: PlaitElement[]): CommentPlace {
  const { x, y, width } = getRectangleByElements(board, elements, false);
  const getArea = (element: PlaitElement) => {
    const box = board.getRectangle(element);
    return box ? box.width * box.height : 0;
  };
  const [largest] = [...elements].sort((a, b) => getArea(b) - getArea(a));
  return attach(board, [x + width, y], largest);
}

/** A place on a deleted element falls back to where the comment was first left. */
export function toPoint(board: PlaitBoard, { x, y, elementId, anchorX = 0, anchorY = 0 }: CommentPlace): Point {
  const element = elementId ? getElementById(board, elementId) : undefined;
  const box = element && board.getRectangle(element);
  if (!box) return [x, y];

  const point: Point = [box.x + anchorX * box.width, box.y + anchorY * box.height];
  return rotatePointsByElement([point], element)?.[0] ?? point;
}
