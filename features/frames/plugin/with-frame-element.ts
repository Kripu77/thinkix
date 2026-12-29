import {
  PlaitBoard,
  RectangleClient,
  cacheSelectedElements,
  getHitElementByPoint,
  getSelectedElements,
  isHitSelectedRectangle,
  toHostPoint,
  toViewBoxPoint,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { FRAME_TYPE, getFrameRect, isFrame, type Frame } from '@thinkix/frames';
import { ERASER_POINTER } from '@/shared/constants';
import { FrameComponent, editFrameName, isOnFrameName } from './frame-component';

const EDGE_REACH = 6;

const isFrameType = (element: PlaitElement) => element.type === FRAME_TYPE;

function isOnEdge(board: PlaitBoard, frame: Frame, point: Point): boolean {
  const reach = EDGE_REACH / board.viewport.zoom;
  const rect = getFrameRect(frame);
  const isNear = RectangleClient.isPointInRectangle(RectangleClient.inflate(rect, reach * 2), point);
  return isNear && !RectangleClient.isPointInRectangle(RectangleClient.inflate(rect, -reach * 2), point);
}

/** Draws frames, and lets people hold them by the name or the edge only. */
export function withFrameElement(board: PlaitBoard): PlaitBoard {
  const {
    drawElement, getRectangle, isHit, isRectangleHit, getOneHitElement, isMovable, isAlign, canAddToGroup, pointerDown, dblClick,
  } = board;
  const toPoint = ({ x, y }: MouseEvent) => toViewBoxPoint(board, toHostPoint(board, x, y));

  board.drawElement = (context) => (isFrameType(context.element) ? FrameComponent : drawElement(context));

  board.getRectangle = (element) =>
    isFrameType(element) ? RectangleClient.getRectangleByPoints(element.points ?? []) : getRectangle(element);

  board.isHit = (element, point, isStrict) => {
    if (!isFrame(element)) return isHit(element, point, isStrict);
    // Rubbing something out near the edge must not take the frame with it.
    if (PlaitBoard.isPointer(board, ERASER_POINTER)) return false;
    return isOnEdge(board, element, point) || isOnFrameName(element, point);
  };

  board.isRectangleHit = (element, selection) => {
    if (!isFrame(element)) return isRectangleHit(element, selection);
    const area = RectangleClient.getRectangleByPoints([selection.anchor, selection.focus]);
    return element.points.every((corner) => RectangleClient.isPointInRectangle(area, corner));
  };

  board.getOneHitElement = (elements) => {
    const contents = elements.filter((element) => !isFrame(element));
    return contents.length > 0 || elements.length === 0 ? getOneHitElement(contents) : elements[0];
  };

  board.isMovable = (element) => isFrame(element) || isMovable(element);
  board.isAlign = (element) => isFrame(element) || isAlign(element);
  board.canAddToGroup = (element) => !isFrame(element) && canAddToGroup(element);

  // Plait drags a selection by any empty place in it, which would take over the inside of a selected frame.
  board.pointerDown = (event) => {
    const point = toPoint(event);
    const hasFrame = getSelectedElements(board).some(isFrame);
    if (hasFrame && isHitSelectedRectangle(board, point) && !getHitElementByPoint(board, point)) {
      cacheSelectedElements(board, []);
    }
    pointerDown(event);
  };

  board.dblClick = (event) => {
    const point = toPoint(event);
    const hit = getHitElementByPoint(board, point, undefined, false);
    if (hit && isFrame(hit) && isOnFrameName(hit, point)) editFrameName(hit);
    else dblClick(event);
  };

  return board;
}
