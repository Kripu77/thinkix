import type { PlaitBoard, PlaitElement } from '@plait/core';
import { StrokeStyle } from '@plait/common';
import {
  PlaitDrawElement,
  isClosedDrawElement,
  isDrawElementsIncludeText,
  isClosedCustomGeometry,
  getStrokeColorByElement,
  getStrokeStyleByElement,
} from '@plait/draw';
import {
  MindElement,
  getStrokeColorByElement as getStrokeColorByMindElement,
  getFillByElement as getFillByMindElement,
  getDefaultFontSizeForMindElement,
} from '@plait/mind';
import { getTextMarks } from '@thinkix/plait-utils';
import type { ElementColors, StrokeFillProperties } from '@thinkix/shared';
import { ScribbleElement } from '@thinkix/board-tools/elements/scribble';

const DEFAULT_FONT_SIZE = 14;

function getColors(board: PlaitBoard, element: PlaitElement): ElementColors {
  const { fill, strokeColor, strokeWidth, fillStyle } = element as StrokeFillProperties;
  const isMind = MindElement.isMindElement(board, element);
  const hasDefaultStroke =
    PlaitDrawElement.isDrawElement(element) || ScribbleElement.isScribble(element);
  const arrowLine = PlaitDrawElement.isArrowLine(element) ? element : undefined;
  const { color, fontFamily, fontSize, bold, italic, underlined, strike } = getTextMarks(element, board);

  return {
    fill: fill || (isMind && getFillByMindElement(board, element)) || '',
    stroke:
      strokeColor ||
      (isMind && getStrokeColorByMindElement(board, element)) ||
      (hasDefaultStroke && getStrokeColorByElement(board, element)) ||
      '',
    strokeWidth: strokeWidth || 2,
    strokeStyle: getStrokeStyleByElement(board, element) || StrokeStyle.solid,
    fillStyle: fillStyle || 'solid',
    sourceMarker: arrowLine?.source?.marker,
    targetMarker: arrowLine?.target?.marker,
    arrowLineShape: arrowLine?.shape,
    text: color || '',
    textMarks: {
      bold,
      italic,
      underlined,
      strike,
      fontFamily,
      fontSize: String(fontSize || (isMind ? getDefaultFontSizeForMindElement(element) : DEFAULT_FONT_SIZE)),
    },
  };
}

export function getElementColors(
  board: PlaitBoard,
  elements: PlaitElement[],
): ElementColors | null {
  if (elements.length === 0) return null;

  const [first, ...rest] = elements.map((element) => getColors(board, element));
  const shared = <T, M>(pick: (colors: ElementColors) => T, mixed: M): T | M =>
    rest.every((colors) => pick(colors) === pick(first)) ? pick(first) : mixed;

  return {
    fill: shared((colors) => colors.fill, ''),
    stroke: shared((colors) => colors.stroke, ''),
    strokeWidth: shared((colors) => colors.strokeWidth, 0),
    strokeStyle: shared((colors) => colors.strokeStyle, ''),
    fillStyle: shared((colors) => colors.fillStyle, ''),
    sourceMarker: shared((colors) => colors.sourceMarker, undefined),
    targetMarker: shared((colors) => colors.targetMarker, undefined),
    arrowLineShape: shared((colors) => colors.arrowLineShape, undefined),
    text: shared((colors) => colors.text, ''),
    textMarks: {
      bold: shared((colors) => colors.textMarks.bold, undefined),
      italic: shared((colors) => colors.textMarks.italic, undefined),
      underlined: shared((colors) => colors.textMarks.underlined, undefined),
      strike: shared((colors) => colors.textMarks.strike, undefined),
      fontFamily: shared((colors) => colors.textMarks.fontFamily, undefined),
      fontSize: shared((colors) => colors.textMarks.fontSize, undefined),
    },
  };
}

export function hasClosedShape(board: PlaitBoard, elements: PlaitElement[]): boolean {
  return elements.some((el) => {
    if (MindElement.isMindElement(board, el)) return true;
    if (ScribbleElement.isScribble(el)) {
      return isClosedCustomGeometry(board, el);
    }
    if (PlaitDrawElement.isDrawElement(el)) {
      return isClosedDrawElement(el);
    }
    return false;
  });
}

export function hasStrokeProperty(board: PlaitBoard, elements: PlaitElement[]): boolean {
  return elements.some((el) => {
    if (MindElement.isMindElement(board, el)) return true;
    if (ScribbleElement.isScribble(el)) return true;
    if (PlaitDrawElement.isDrawElement(el)) {
      return !PlaitDrawElement.isImage(el) && !PlaitDrawElement.isText(el);
    }
    return false;
  });
}

export function isArrowLineOnly(elements: PlaitElement[]): boolean {
  return elements.length > 0 && elements.every((el) => PlaitDrawElement.isArrowLine(el));
}

export function hasTextProperty(board: PlaitBoard, elements: PlaitElement[]): boolean {
  return elements.some((el) => {
    if (MindElement.isMindElement(board, el)) return true;

    if (PlaitDrawElement.isDrawElement(el)) {
      if (PlaitDrawElement.isText(el)) return true;
      if (PlaitDrawElement.isShapeElement(el) && !PlaitDrawElement.isImage(el)) {
        return true;
      }
      return isDrawElementsIncludeText([el]);
    }

    return false;
  });
}
