import {
  getElementsInGroupByElement,
  RectangleClient,
  Transforms,
  type PlaitBoard,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { PlaitDrawElement } from '@plait/draw';
import { attach } from '@thinkix/mermaid-to-thinkix/elements';
import { getMembers } from '@thinkix/plait-utils';
import { settleMoved } from '@/features/frames/plugin/frame-members';
import { findElement } from './element-tree';

const GAP = 30;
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

export function attachEnd(
  board: PlaitBoard,
  arrow: PlaitElement,
  end: 'source' | 'target',
  box: PlaitElement,
): Partial<PlaitElement> | null {
  if (!PlaitDrawElement.isArrowLine(arrow) || !PlaitDrawElement.isGeometry(box)) return null;
  const isSource = end === 'source';
  const other = isSource ? arrow.points[arrow.points.length - 1] : arrow.points[0];
  const rect = RectangleClient.getRectangleByPoints(box.points);
  const opposite = board.children
    .filter((element) => PlaitDrawElement.isArrowLine(element) && element.id !== arrow.id)
    .map((line) => line[isSource ? 'target' : 'source'])
    .filter(({ boundId, connection }) => boundId === box.id && connection)
    .map(({ connection }) => RectangleClient.getConnectionPoint(rect, connection));
  const distance = ([x, y]: Point, [toX, toY]: Point) => Math.hypot(x - toX, y - toY);
  const isTaken = (side: Point) => opposite.some((point) => distance(point, side) < 1);
  const sides = RectangleClient.getEdgeCenterPoints(rect).toSorted((a, b) => distance(a, other) - distance(b, other));
  const side = sides.find((candidate) => !isTaken(candidate)) ?? sides[0];
  return { points: isSource ? [side, other] : [other, side], [end]: attach(box, side, arrow[end].marker) };
}
