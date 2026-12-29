import {
  BoardTransforms,
  PlaitBoard,
  RectangleClient,
  type PlaitElement,
  type Point,
} from '@plait/core';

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

export function panToElement(board: PlaitBoard, element: PlaitElement): void {
  if (!element.points?.length) return;
  const [centerX, centerY] = RectangleClient.getCenterPointByPoints(element.points);

  try {
    const { width, height } = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
    const { zoom } = board.viewport;
    BoardTransforms.updateViewport(board, [
      centerX - width / zoom / 2,
      centerY - height / zoom / 2,
    ]);
  } catch {
  }
}
