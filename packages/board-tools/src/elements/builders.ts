import { createGroup, idCreator, RectangleClient, type PlaitElement, type PlaitGroup, type Point } from '@plait/core';
import { Alignment, StrokeStyle, type CustomText } from '@plait/common';
import {
  ArrowLineMarkerType,
  ArrowLineShape,
  BasicShapes,
  createArrowLineElement,
  createGeometryElement,
  getNearestPoint,
  type ArrowLineHandle,
  type ArrowLineText,
  type GeometryShapes,
  type GeometryStyleOptions,
  type PlaitGeometry,
} from '@plait/draw';
import { LIGHT_BOARD_FILLS, LIGHT_BOARD_INK } from '@thinkix/shared';

const TEXT_LINE_HEIGHT = 20;
const TEXT_INSET = 4;

export interface Label {
  rect: RectangleClient;
  leaves: CustomText[];
}

export const INK = LIGHT_BOARD_INK.stroke;
export const FILLS = LIGHT_BOARD_FILLS;
export const HAIRLINE = 1;
export const OUTLINE = 1.5;

export function richText(leaves: CustomText[], align = Alignment.center) {
  return { align, children: leaves };
}

export function shape(
  kind: GeometryShapes,
  rect: RectangleClient,
  options: GeometryStyleOptions = {},
  label?: Label | null,
): PlaitGeometry {
  return createGeometryElement(kind, RectangleClient.getPoints(rect), label ? richText(label.leaves) : '', {
    fill: FILLS.surface,
    strokeColor: INK,
    strokeWidth: OUTLINE,
    ...options,
  });
}

export function textBlock({ rect, leaves }: Label): PlaitGeometry {
  const lineCount = leaves.reduce((count, leaf) => count + leaf.text.split('\n').length - 1, 1);
  const height = lineCount * TEXT_LINE_HEIGHT;
  return createGeometryElement(
    BasicShapes.text,
    RectangleClient.getPoints({
      x: rect.x - TEXT_INSET,
      y: rect.y + (rect.height - height) / 2,
      width: rect.width + TEXT_INSET * 2,
      height,
    }),
    richText(leaves, Alignment.left),
  );
}

export interface LineOptions {
  curved?: boolean;
  source?: ArrowLineHandle;
  target?: ArrowLineHandle;
  texts?: ArrowLineText[];
  strokeColor?: string;
  strokeWidth?: number;
  strokeStyle?: StrokeStyle;
}

const NO_MARKER: ArrowLineHandle = { marker: ArrowLineMarkerType.none };

export function line(points: Point[], options: LineOptions = {}): PlaitElement {
  const { curved, source = NO_MARKER, target = NO_MARKER, texts = [], ...style } = options;
  return createArrowLineElement(
    curved ? ArrowLineShape.curve : ArrowLineShape.straight,
    points as [Point, Point],
    { ...source },
    { ...target },
    texts,
    { strokeColor: INK, strokeWidth: OUTLINE, ...style },
  );
}

export function attach(element: PlaitGeometry | undefined, end: Point, marker: ArrowLineMarkerType): ArrowLineHandle {
  if (!element) return { marker };
  const { x, y, width, height } = RectangleClient.getRectangleByPoints(element.points);
  const nearest = getNearestPoint(element, end);
  const isOnEdge = Math.hypot(nearest[0] - end[0], nearest[1] - end[1]) < 1;
  const [edgeX, edgeY] = isOnEdge ? end : nearest;
  return { marker, boundId: element.id, connection: [(edgeX - x) / width, (edgeY - y) / height] };
}

export function group(members: PlaitElement[], parent?: PlaitGroup): PlaitGroup {
  const created = createGroup(parent?.id);
  for (const member of members) member.groupId = created.id;
  return created;
}

export function image(url: string, width: number, height: number): PlaitElement {
  return { id: idCreator(), type: 'image', angle: 0, url, points: [[0, 0], [width, height]] };
}

export function positionOnLine(points: Point[], [x, y]: Point): number {
  let travelled = 0;
  let best = { distance: Infinity, at: 0 };
  for (let index = 1; index < points.length; index++) {
    const [x1, y1] = points[index - 1];
    const [x2, y2] = points[index];
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length === 0) continue;
    const ratio = Math.min(1, Math.max(0, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / length ** 2));
    const distance = Math.hypot(x1 + (x2 - x1) * ratio - x, y1 + (y2 - y1) * ratio - y);
    if (distance < best.distance) best = { distance, at: travelled + length * ratio };
    travelled += length;
  }
  return travelled > 0 ? best.at / travelled : 0.5;
}
