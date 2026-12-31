import { RectangleClient, rotatePoints, type PlaitElement, type Point } from '@plait/core';
import {
  ArrowLineMarkerType,
  ArrowLineShape,
  VectorLineShape,
  createVectorLineElement,
  type ArrowLineHandle,
  type PlaitGeometry,
} from '@plait/draw';
import { attach, line } from '@thinkix/board-tools/elements/builders';
import { ScribbleElement, createScribbleElement } from '@thinkix/board-tools/elements/scribble';
import type { Changes } from './changes';
import type { InkItem, LineItem, TextItem } from './schema';
import { getFill, getStroke, hasFill } from './style';
import { createText, getTextColor } from './text';

type Drawn = LineItem | InkItem;

const CLOSE_LOOP_DISTANCE = 8;
const PEN_WIDTH = 3;

const MARKERS = new Map([
  ['arrow', ArrowLineMarkerType.openTriangle],
  ['triangle', ArrowLineMarkerType.solidTriangle],
  ['triangle_outline', ArrowLineMarkerType.hollowTriangle],
]);

function getPoints({ x, y, angle, points }: Drawn): Point[] {
  const placed = points.map(([pointX, pointY]): Point => [x + pointX, y + pointY]);
  const center = RectangleClient.getCenterPoint(RectangleClient.getRectangleByPoints(placed));
  return rotatePoints(placed, center, angle);
}

function isLoop(points: Point[]): boolean {
  const [[startX, startY], [endX, endY]] = [points[0], points[points.length - 1]];
  return points.length > 3 && Math.hypot(startX - endX, startY - endY) <= CLOSE_LOOP_DISTANCE;
}

export function createInk(item: InkItem, changes: Changes): PlaitElement {
  const points = getPoints(item);
  const isFilled = hasFill(item) && isLoop(points);
  if (isFilled && item.fillStyle !== 'solid') changes.add('fill');
  if (item.strokeOptions?.variability !== 'constant') changes.add('pen');
  const { strokeColor, strokeWidth } = getStroke(item);
  return {
    ...createScribbleElement(points),
    strokeColor,
    strokeWidth: strokeWidth * PEN_WIDTH,
    ...(isFilled && { fill: getFill(item) }),
  };
}

function getMarker(head: string | null | undefined, changes: Changes): ArrowLineMarkerType {
  if (!head) return ArrowLineMarkerType.none;
  const marker = MARKERS.get(head);
  if (!marker) changes.add('arrowhead');
  return marker ?? ArrowLineMarkerType.solidTriangle;
}

function connect(
  binding: LineItem['startBinding'],
  end: Point,
  marker: ArrowLineMarkerType,
  shapes: Map<string, PlaitElement>,
): ArrowLineHandle {
  const shape = binding && (shapes.get(binding.elementId) as PlaitGeometry | undefined);
  if (!shape || ScribbleElement.isScribble(shape)) return { marker };
  const { x, y, width, height } = RectangleClient.getRectangleByPoints(shape.points);
  const upright = rotatePoints(end, RectangleClient.getCenterPoint({ x, y, width, height }), -(shape.angle ?? 0));
  if (binding.mode !== 'inside') return attach(shape, upright, marker);
  return { marker, boundId: shape.id, connection: [(upright[0] - x) / width, (upright[1] - y) / height] };
}

function getShape({ elbowed, roundness, points }: LineItem): ArrowLineShape {
  if (elbowed) return ArrowLineShape.elbow;
  // Plait bends a curve of two points, and Excalidraw does not.
  return roundness && points.length > 2 ? ArrowLineShape.curve : ArrowLineShape.straight;
}

export function createLine(
  item: LineItem,
  label: TextItem | undefined,
  shapes: Map<string, PlaitElement>,
  changes: Changes,
): PlaitElement {
  const points = getPoints(item);
  const stroke = getStroke(item);
  if (item.type === 'line' && isLoop(points)) {
    if (hasFill(item) && item.fillStyle !== 'solid') changes.add('fill');
    const shape = item.roundness ? VectorLineShape.curve : VectorLineShape.straight;
    return createVectorLineElement(shape, [...points.slice(0, -1), points[0]], { ...stroke, fill: getFill(item) });
  }

  const element = line(points, {
    ...stroke,
    source: connect(item.startBinding, points[0], getMarker(item.startArrowhead, changes), shapes),
    target: connect(item.endBinding, points[points.length - 1], getMarker(item.endArrowhead, changes), shapes),
    texts: label && [{ text: createText(label, label.text, undefined, getTextColor(label)), position: label.labelPosition }],
  });
  return { ...element, shape: getShape(item) };
}
