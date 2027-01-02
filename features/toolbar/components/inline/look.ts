import { PlaitBoard, Transforms, type PlaitElement, type Point } from '@plait/core';
import {
  ArrowLineMarkerType,
  createArrowLineElement,
  createGeometryElement,
  getLineMemorizedLatest,
  PlaitDrawElement,
  type GeometryShapes,
  type PlaitArrowLine,
} from '@plait/draw';
import { getNextArrowShape, withLastLook, type Look } from '@thinkix/board-tools/elements/last-look';
import { createScribbleElement, ScribbleElement } from '@thinkix/board-tools/elements/scribble';
import { createStickyNoteElement, isStickyNote } from '@thinkix/board-tools/elements/sticky-note';
import { isDefaultFill, isDefaultInk } from '@thinkix/board-tools/elements/theme-elements';
import { TINTS } from '@thinkix/board-tools/drawing/shapes';
import { applyTextStyle, getTextMarks } from '@thinkix/plait-utils';
import { DEFAULT_STICKY_COLOR, STICKY_COLORS, type DrawingTool, type StickyColorName } from '@thinkix/shared';
import { SHAPE_TOOL_CONFIGS } from '@/shared/constants';
import { hasClosedShape, hasStrokeProperty, hasText } from './utils';

export type ColorName = 'plain' | StickyColorName;
const NOTE_COLOR_NAMES: ColorName[] = Object.keys(STICKY_COLORS) as StickyColorName[];
const COLOR_NAMES: ColorName[] = ['plain', ...NOTE_COLOR_NAMES];

export const getColorNames = (elements: PlaitElement[]) =>
  elements.every(isStickyNote) ? NOTE_COLOR_NAMES : COLOR_NAMES;

const NO_TINT = { fill: null, strokeColor: null };
const NOWHERE: [Point, Point] = [[0, 0], [0, 0]];
const OPEN_STROKE: [Point, Point] = [[0, 0], [100, 0]];

export function getNextElement(tool: DrawingTool): PlaitElement | undefined {
  if (tool === 'draw') return withLastLook(createScribbleElement(OPEN_STROKE));
  if (tool === 'stickyNote') return withLastLook(createStickyNoteElement({ points: NOWHERE }));
  if (tool === 'arrow') {
    const { source, target, ...look } = getLineMemorizedLatest() as Look;
    const start = { marker: source ?? ArrowLineMarkerType.none };
    const end = { marker: target ?? ArrowLineMarkerType.arrow };
    return createArrowLineElement(getNextArrowShape(), NOWHERE, start, end, [], look as Partial<PlaitArrowLine>);
  }
  if (tool === 'text' || SHAPE_TOOL_CONFIGS.some(({ id }) => id === tool)) {
    return withLastLook(createGeometryElement(tool as GeometryShapes, NOWHERE, ''));
  }
}

const isLine = (element: PlaitElement) => PlaitDrawElement.isLine(element) || ScribbleElement.isScribble(element);

export function getPaint(element: PlaitElement, name: ColorName): Look {
  if (isStickyNote(element)) {
    const { fill, stroke } = STICKY_COLORS[name === 'plain' ? DEFAULT_STICKY_COLOR : name];
    return { fill, strokeColor: stroke, fillStyle: null };
  }
  const { fill, strokeColor } = name === 'plain' ? NO_TINT : TINTS[name];
  if (PlaitDrawElement.isText(element)) return { text: { color: strokeColor } };
  if (isLine(element)) return { strokeColor };
  return { fill, strokeColor, fillStyle: null };
}

function isPlain(element: PlaitElement): boolean {
  const { fill, strokeColor, fillStyle = 'solid' } = element;
  const { color } = getTextMarks(element);
  if (PlaitDrawElement.isText(element)) return !color || isDefaultInk(color);
  const hasPlainLine = !strokeColor || isDefaultInk(strokeColor);
  return hasPlainLine && (isLine(element) || ((!fill || isDefaultFill(fill)) && fillStyle === 'solid'));
}

function getColorName(element: PlaitElement): ColorName | undefined {
  const textColor = getTextMarks(element).color;
  const name = NOTE_COLOR_NAMES.find((candidate) => {
    const { text, fill, strokeColor } = getPaint(element, candidate);
    if (text) return text.color === textColor;
    const hasFill = fill === undefined || (element.fill === fill && (element.fillStyle ?? 'solid') === 'solid');
    return hasFill && element.strokeColor === strokeColor;
  });
  return name ?? (!isStickyNote(element) && isPlain(element) ? 'plain' : undefined);
}

export function getSharedColorName(elements: PlaitElement[]): ColorName | undefined {
  const [first, ...others] = elements.map(getColorName);
  return others.every((name) => name === first) ? first : undefined;
}

export function fitLook(board: PlaitBoard, element: PlaitElement, look: Look): Look {
  const { fill, fillStyle, strokeColor, strokeStyle, strokeWidth, shape, source, target, text } = look;
  const fitting = {
    ...(hasClosedShape(board, [element]) && { fill, fillStyle }),
    ...(hasStrokeProperty(board, [element]) && { strokeColor, strokeStyle, strokeWidth }),
    ...(PlaitDrawElement.isArrowLine(element) && { shape, source, target }),
    ...(hasText(board, element) && { text }),
  };
  return Object.fromEntries(Object.entries(fitting).filter(([, value]) => value !== undefined));
}

export function applyLook(board: PlaitBoard, element: PlaitElement, { text, source, target, ...look }: Look): void {
  const ends = {
    ...(source && { source: { ...element.source, marker: source } }),
    ...(target && { target: { ...element.target, marker: target } }),
  };
  const path = PlaitBoard.findPath(board, element);
  if (Object.keys({ ...look, ...ends }).length > 0) Transforms.setNode(board, { ...look, ...ends }, path);
  if (text) applyTextStyle(board, text, [element]);
}
