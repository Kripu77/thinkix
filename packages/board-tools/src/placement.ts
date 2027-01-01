import {
  getBoundingRectangleByElements,
  getElementsInGroupByElement,
  RectangleClient,
  Transforms,
  WritableClipboardOperationType,
  type PlaitBoard,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { PlaitDrawElement } from '@plait/draw';
import { attach } from './elements/builders';
import { getMembers } from '@thinkix/plait-utils';
import { settleMoved } from './elements/frame-members';
import { createLogger } from '@thinkix/shared';
import { findElement } from './element-tree';

const logger = createLogger('board-tools:placement');

export const STANDARD_IMAGE_WIDTH = 400;
const GAP = 30;
const INSERTION_PADDING = 100;
const GRID_SIZE = 20;
const MIND_RADIUS = 150;
const ANCHOR_RADIUS = 50;

function getOccupiedAreas({ type, points }: PlaitElement): RectangleClient[] {
  if (!points?.length) return [];
  const area = RectangleClient.getRectangleByPoints(points);
  if (points.length > 1) return [area];
  return [RectangleClient.expand(area, type === 'mindmap' ? MIND_RADIUS : ANCHOR_RADIUS)];
}

export function findFreePosition(board: PlaitBoard, width: number, height: number): Point {
  const occupied = board.children.flatMap(getOccupiedAreas);
  const isFree = (x: number, y: number) =>
    occupied.every(
      (area) =>
        x >= area.x + area.width + GAP ||
        x + width + GAP <= area.x ||
        y >= area.y + area.height + GAP ||
        y + height + GAP <= area.y,
    );

  for (let row = 0; row < GRID_SIZE; row++) {
    for (let column = 0; column < GRID_SIZE; column++) {
      const x = column * (width + GAP);
      const y = row * (height + GAP);
      if (isFree(x, y)) return [x, y];
    }
  }
  return [Math.max(...occupied.map((area) => area.x + area.width)) + GAP, 0];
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

export function insertCopies(
  board: PlaitBoard,
  elements: PlaitElement[],
  position = getSafeInsertPosition(board),
): PlaitElement[] {
  if (elements.length === 0) return [];
  const previousIds = new Set(board.children.map(({ id }) => id));
  board.insertFragment(
    { elements: structuredClone(elements) },
    position,
    // A paste would put a mind map inside whatever is selected.
    WritableClipboardOperationType.duplicate,
  );
  return board.children.filter(({ id }) => !previousIds.has(id));
}

export function moveTo(board: PlaitBoard, element: PlaitElement, [x, y]: Point) {
  const from = RectangleClient.getRectangleByPoints(element.points!);
  const moved = [...getElementsInGroupByElement(board, element), ...getMembers(board.children, [element])];
  for (const { id, points } of moved) {
    const match = points && findElement(board.children, id);
    if (!match) continue;
    Transforms.setNode(board, { points: points.map(([px, py]) => [px + x - from.x, py + y - from.y]) }, match.path);
  }
  settleMoved(board, moved);
}

export function resize(element: PlaitElement, width: number, height: number): Partial<PlaitElement> | null {
  if (!PlaitDrawElement.isGeometry(element) && !PlaitDrawElement.isImage(element)) return null;
  const { x, y } = RectangleClient.getRectangleByPoints(element.points);
  return { points: [[x, y], [x + width, y + height]], ...('autoSize' in element && { autoSize: false }) };
}

const distance = ([x, y]: Point, [toX, toY]: Point) => Math.hypot(x - toX, y - toY);

function getFreeSides(board: PlaitBoard, arrow: PlaitElement, end: 'source' | 'target', box: PlaitElement): Point[] {
  const rect = RectangleClient.getRectangleByPoints(box.points!);
  const taken = board.children
    .filter((element) => PlaitDrawElement.isArrowLine(element) && element.id !== arrow.id)
    .map((line) => line[end === 'source' ? 'target' : 'source'])
    .filter(({ boundId, connection }) => boundId === box.id && connection)
    .map(({ connection }) => RectangleClient.getConnectionPoint(rect, connection));
  const sides: Point[] = RectangleClient.getEdgeCenterPoints(rect);
  const free = sides.filter((side) => !taken.some((point) => distance(point, side) < 1));
  return free.length > 0 ? free : sides;
}

export function attachEnd(
  board: PlaitBoard,
  arrow: PlaitElement,
  end: 'source' | 'target',
  box: PlaitElement,
): Partial<PlaitElement> | null {
  if (!PlaitDrawElement.isArrowLine(arrow) || !PlaitDrawElement.isGeometry(box)) return null;
  const otherEnd = end === 'source' ? 'target' : 'source';
  const otherId = arrow[otherEnd].boundId;
  const joined = otherId ? findElement(board.children, otherId)?.element : undefined;
  const otherBox = joined && PlaitDrawElement.isGeometry(joined) ? joined : undefined;
  const otherPoint = otherEnd === 'source' ? arrow.points[0] : arrow.points[arrow.points.length - 1];
  const otherSides = otherBox ? getFreeSides(board, arrow, otherEnd, otherBox) : [otherPoint];
  const [[side, otherSide]] = getFreeSides(board, arrow, end, box)
    .flatMap((from) => otherSides.map((to) => [from, to]))
    .toSorted((a, b) => distance(a[0], a[1]) - distance(b[0], b[1]));
  return {
    points: end === 'source' ? [side, otherSide] : [otherSide, side],
    [end]: attach(box, side, arrow[end].marker),
    ...(otherBox && { [otherEnd]: attach(otherBox, otherSide, arrow[otherEnd].marker) }),
  };
}
