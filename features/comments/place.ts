import {
  PlaitBoard,
  calcNewViewBox,
  getElementById,
  getHitElementByPoint,
  getRectangleByElements,
  rotateAntiPointsByElement,
  rotatePointsByElement,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { toBoardCursor } from '@thinkix/collaboration';
import type { CommentPlace } from '@thinkix/collaboration/comments';

export interface View {
  /** The point of the board at the top left of the screen. */
  origination: Point;
  zoom: number;
}

function attach(board: PlaitBoard, point: Point, element?: PlaitElement): CommentPlace {
  const [x, y] = point;
  const box = element && board.getRectangle(element);
  if (!box) return { x, y };

  const [[left, top]] = rotateAntiPointsByElement(board, [point], element) ?? [point];
  return { x, y, elementId: element.id, offsetX: left - box.x, offsetY: top - box.y };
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

export function toPoint(board: PlaitBoard, { x, y, elementId, offsetX = 0, offsetY = 0 }: CommentPlace): Point {
  const element = elementId ? getElementById(board, elementId) : undefined;
  const box = element && board.getRectangle(element);
  if (!box) return [x, y];

  const point: Point = [box.x + offsetX, box.y + offsetY];
  return rotatePointsByElement([point], element)?.[0] ?? point;
}

/** The board scrolls only one screen past its elements, which is less of it the closer you zoom. */
export function canScrollTo(board: PlaitBoard, { origination: [x, y], zoom }: View): boolean {
  const [left, top, width, height] = calcNewViewBox(board, zoom);
  const screen = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
  const isInWidth = x >= left && x + screen.width / zoom <= left + width;
  return isInWidth && y >= top && y + screen.height / zoom <= top + height;
}

/** Puts items that are nearer than `reach` to the first of a group into that group. */
export function groupByDistance<Item extends { point: Point }>(items: Item[], reach: number): Item[][] {
  const groups: Item[][] = [];
  for (const item of items) {
    const [x, y] = item.point;
    const near = groups.find(([{ point }]) => Math.hypot(point[0] - x, point[1] - y) < reach);
    if (near) near.push(item);
    else groups.push([item]);
  }
  return groups;
}
