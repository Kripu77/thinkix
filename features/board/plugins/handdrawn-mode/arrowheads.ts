import { distanceBetweenPointAndPoint, rotate, type Point } from '@plait/core';
import { ArrowLineMarkerType, ArrowLineShape, type PlaitArrowLine } from '@plait/draw';

const TRIANGLE = { length: 15, angle: 25, widening: 0 };
const HEADS: Partial<Record<ArrowLineMarkerType, { length: number; angle: number; widening: number }>> = {
  [ArrowLineMarkerType.openTriangle]: { length: 25, angle: 20, widening: 2 / 3 },
  [ArrowLineMarkerType.solidTriangle]: TRIANGLE,
  [ArrowLineMarkerType.hollowTriangle]: TRIANGLE,
};

const SHORTEST = 10;
const THICKEST = 4;

function getLength(points: Point[]): number {
  return points.slice(1).reduce((total, point, index) => total + distanceBetweenPointAndPoint(...points[index], ...point), 0);
}

function stretchHead(path: SVGPathElement, marker: ArrowLineMarkerType, shape: ArrowLineShape, points: Point[]): void {
  const head = HEADS[marker];
  const [tip, next] = points;
  const stretch = getLength([tip, next]);
  if (!head || !stretch || Number(path.getAttribute('stroke-width')) > THICKEST) return;

  const room = (shape === ArrowLineShape.curve ? getLength(points) : stretch) / 2;
  const length = Math.max(Math.min(head.length, room), SHORTEST);
  const angle = ((head.angle + (head.length - length) * head.widening) * Math.PI) / 180;
  const back = tip.map((value, axis) => value + ((next[axis] - value) / stretch) * length) as Point;
  const [left, right] = [-angle, angle].map((turn) => rotate(...back, ...tip, turn).join(' '));
  const end = marker === ArrowLineMarkerType.openTriangle ? '' : ' Z';
  path.setAttribute('d', `M ${left} L ${tip.join(' ')} L ${right}${end}`);
}

export function stretchArrowheads(g: SVGGElement, { source, target, shape }: PlaitArrowLine, points: Point[]): void {
  const paths = g.querySelectorAll<SVGPathElement>('mask + g path');
  if (!paths.length || points.length < 2) return;
  const ends = [
    { marker: source.marker, points },
    { marker: target.marker, points: points.toReversed() },
  ].filter(({ marker }) => marker !== ArrowLineMarkerType.none);
  ends.forEach((end, index) => stretchHead(paths[index], end.marker, shape, end.points));
}
