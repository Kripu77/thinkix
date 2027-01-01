import { idCreator, type Point } from '@plait/core';
import type { PlaitCustomGeometry } from '@plait/draw';

export const INK_POINTER = 'ink';
export const SCRIBBLE_ELEMENT_TYPE = 'scribble';
const PEN_WIDTH = 3;

export type ScribbleElement = PlaitCustomGeometry<typeof SCRIBBLE_ELEMENT_TYPE, Point[], typeof INK_POINTER>;

export const ScribbleElement = {
  isScribble: (value: unknown): value is ScribbleElement =>
    (value as ScribbleElement)?.type === SCRIBBLE_ELEMENT_TYPE,
};

export const createScribbleElement = (points: Point[]): ScribbleElement => ({
  id: idCreator(),
  type: SCRIBBLE_ELEMENT_TYPE,
  shape: INK_POINTER,
  strokeWidth: PEN_WIDTH,
  points,
});
