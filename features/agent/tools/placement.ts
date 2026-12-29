import {
  BoardTransforms,
  PlaitBoard,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { walkElements } from './element-tree';

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const GAP = 30;
const GRID_SIZE = 20;
const MIND_RADIUS = 150;
const ANCHOR_RADIUS = 50;

function getElementsBounds(elements: PlaitElement[]): Bounds | null {
  const points = [...walkElements(elements)].flatMap(({ element }) => element.points ?? []);
  if (points.length === 0) return null;

  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const [x, y] of points) {
    bounds.minX = Math.min(bounds.minX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.maxY = Math.max(bounds.maxY, y);
  }
  return bounds;
}

function getOccupiedBounds(element: PlaitElement): Bounds[] {
  const bounds = getElementsBounds([element]);
  if (!bounds) return [];
  if (element.points?.length !== 1) return [bounds];

  const radius = element.type === 'mindmap' ? MIND_RADIUS : ANCHOR_RADIUS;
  return [{
    minX: bounds.minX - radius,
    minY: bounds.minY - radius,
    maxX: bounds.maxX + radius,
    maxY: bounds.maxY + radius,
  }];
}

export function findFreePosition(board: PlaitBoard, width: number, height: number): Point {
  const occupied = board.children.flatMap(getOccupiedBounds);
  const isFree = (x: number, y: number) =>
    occupied.every(
      ({ minX, minY, maxX, maxY }) =>
        x >= maxX + GAP || x + width + GAP <= minX || y >= maxY + GAP || y + height + GAP <= minY,
    );

  for (let row = 0; row < GRID_SIZE; row++) {
    for (let column = 0; column < GRID_SIZE; column++) {
      const x = column * (width + GAP);
      const y = row * (height + GAP);
      if (isFree(x, y)) return [x, y];
    }
  }
  return [Math.max(...occupied.map(({ maxX }) => maxX)) + GAP, 0];
}

function offsetElement(element: PlaitElement, dx: number, dy: number): PlaitElement {
  return {
    ...element,
    ...(element.points && { points: element.points.map(([x, y]) => [x + dx, y + dy] as Point) }),
    ...(element.children && {
      children: element.children.map((child) => offsetElement(child, dx, dy)),
    }),
  };
}

export function moveToFreeSpace(board: PlaitBoard, elements: PlaitElement[]): PlaitElement[] {
  const bounds = getElementsBounds(elements);
  if (!bounds) return elements;

  const { minX, minY, maxX, maxY } = bounds;
  const [x, y] = findFreePosition(board, maxX - minX, maxY - minY);
  return elements.map((element) => offsetElement(element, x - minX, y - minY));
}

export function panToElement(board: PlaitBoard, element: PlaitElement): void {
  const bounds = getElementsBounds([element]);
  if (!bounds) return;

  try {
    const { width, height } = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
    const { zoom } = board.viewport;
    BoardTransforms.updateViewport(board, [
      (bounds.minX + bounds.maxX - width / zoom) / 2,
      (bounds.minY + bounds.maxY - height / zoom) / 2,
    ]);
  } catch {
    // The board is not mounted, so there is no viewport to move.
  }
}
