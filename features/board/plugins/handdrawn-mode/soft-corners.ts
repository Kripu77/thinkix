import { RectangleClient, type PlaitElement, type Point } from '@plait/core';
import { BasicShapes } from '@plait/draw';

const CORNER_SHARE = 0.25;
const MAX_CORNER = 32;

function approach(from: Point, to: Point, [x, y]: Point): string {
  const move = (distance: number, limit: number) => Math.max(-limit, Math.min(limit, distance));
  return `${from[0] + move(to[0] - from[0], x)} ${from[1] + move(to[1] - from[1], y)}`;
}

function getCorners({ shape, points }: PlaitElement, strokeWidth: number): { corners: Point[]; sides: Point } | null {
  if (!points) return null;
  const rectangle = RectangleClient.inflate(RectangleClient.getRectangleByPoints(points), -strokeWidth);
  const { width, height } = rectangle;
  if (shape === BasicShapes.diamond) {
    return { corners: RectangleClient.getEdgeCenterPoints(rectangle), sides: [width / 2, height / 2] };
  }
  if (shape !== BasicShapes.roundRectangle) return null;
  const side = Math.min(width, height);
  return { corners: RectangleClient.getCornerPoints(rectangle), sides: [side, side] };
}

export function getSoftPath(element: PlaitElement, strokeWidth: number): string | null {
  const shape = getCorners(element, strokeWidth);
  if (!shape) return null;
  const { corners, sides } = shape;
  const radius = sides.map((side) => Math.min(Math.abs(side) * CORNER_SHARE, MAX_CORNER)) as Point;
  const bends = corners.map((corner, index) => {
    const [before, after] = [corners.at(index - 1)!, corners[(index + 1) % corners.length]];
    return { start: approach(corner, before, radius), corner: corner.join(' '), end: approach(corner, after, radius) };
  });
  const isDiamond = element.shape === BasicShapes.diamond;
  const sidesAndBends = [...bends.slice(1), bends[0]].map(({ start, corner, end }) =>
    isDiamond ? `L ${start} C ${corner} ${corner} ${end}` : `L ${start} Q ${corner} ${end}`,
  );
  return `M ${bends[0].end} ${sidesAndBends.join(' ')}`;
}
