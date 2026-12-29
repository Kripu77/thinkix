import {
  getSelectedElements,
  idCreator,
  isPointInPolygon,
  RectangleClient,
  rotateAntiPointsByElement,
  type PlaitBoard,
  type Point,
  type Selection,
} from '@plait/core';
import { isClosedPoints, isHitPolyLine, isRectangleHitRotatedPoints } from '@plait/draw';
import { INK_POINTER, SCRIBBLE_ELEMENT_TYPE, ScribbleElement } from './types';

const NEIGHBOUR_WEIGHT = Math.exp(-0.5);

export const createScribbleElement = (points: Point[]): ScribbleElement => ({
  id: idCreator(),
  type: SCRIBBLE_ELEMENT_TYPE,
  shape: INK_POINTER,
  points,
});

export const checkHitScribble = (
  board: PlaitBoard,
  element: ScribbleElement,
  testPoint: Point
): boolean => {
  const antiPoint =
    rotateAntiPointsByElement(board, testPoint, element) || testPoint;
  const pathPoints = element.points;

  if (isClosedPoints(pathPoints)) {
    return (
      isPointInPolygon(antiPoint, pathPoints) ||
      isHitPolyLine(pathPoints, antiPoint)
    );
  }
  return isHitPolyLine(pathPoints, antiPoint);
};

export const checkRectangleHitScribble = (
  board: PlaitBoard,
  element: ScribbleElement,
  selection: Selection
): boolean => {
  const selectionRect = RectangleClient.getRectangleByPoints([
    selection.anchor,
    selection.focus,
  ]);
  return isRectangleHitRotatedPoints(
    selectionRect,
    element.points,
    element.angle
  );
};

export const getSelectedScribbles = (board: PlaitBoard) => {
  return getSelectedElements(board).filter(ScribbleElement.isScribble);
};

export function applyGaussianSmoothing(points: Point[]): Point[] {
  return points.map((point, i) => {
    if (i === 0 || i === points.length - 1) return point;
    const smooth = (axis: 0 | 1) =>
      (point[axis] + NEIGHBOUR_WEIGHT * (points[i - 1][axis] + points[i + 1][axis])) / (1 + 2 * NEIGHBOUR_WEIGHT);
    return [smooth(0), smooth(1)];
  });
}
