import type { ParagraphElement } from '@plait/common';
import type { PlaitElement } from '@plait/core';
import { idCreator } from '@plait/core';
import { createGeometryElement, BasicShapes, type PlaitGeometry } from '@plait/draw';
import {
  DEFAULT_STICKY_COLOR,
  STICKY_COLORS,
  STICKY_SUBTYPE,
  type StickyColorName,
} from '@/shared/constants';

export const STICKY_SIZE = 200;
export const STICKY_PADDING = 20;
const STICKY_SIZES = [STICKY_SIZE, 240, 280, 320];
const STICKY_FONT_SIZE = 16;
const STICKY_LINE_HEIGHT = 24;
const STICKY_CHAR_WIDTH = 9;

export type StickyNote = PlaitGeometry & { text: ParagraphElement };

export function isStickyNote(element: PlaitElement): element is StickyNote {
  return element.subtype === STICKY_SUBTYPE && element.shape === BasicShapes.rectangle && Boolean(element.text);
}

export function isStickyColorName(value: string): value is StickyColorName {
  return Object.hasOwn(STICKY_COLORS, value);
}

function estimateTextHeight(text: string, width: number): number {
  const charsPerLine = Math.floor((width - STICKY_PADDING * 2) / STICKY_CHAR_WIDTH);
  const lineCounts = text.split(/\r?\n/).map((line) => Math.max(1, Math.ceil(line.length / charsPerLine)));
  const lineCount = lineCounts.reduce((total, count) => total + count, 0);
  return lineCount * STICKY_LINE_HEIGHT + STICKY_PADDING * 2;
}

/** The smallest square note that holds the text, or a taller one when none does. */
export function estimateStickySize(text: string): { width: number; height: number } {
  const square = STICKY_SIZES.find((size) => estimateTextHeight(text, size) <= size);
  if (square) return { width: square, height: square };
  const width = STICKY_SIZES[STICKY_SIZES.length - 1];
  return { width, height: estimateTextHeight(text, width) };
}

export function createStickyNoteElement({
  points,
  text = '',
  color = DEFAULT_STICKY_COLOR,
  id = idCreator(),
}: {
  points: [[number, number], [number, number]];
  text?: string;
  color?: StickyColorName;
  id?: string;
}): PlaitElement {
  const palette = STICKY_COLORS[color];
  const textValue = {
    children: [{ text, 'font-size': String(STICKY_FONT_SIZE) }],
    autoSize: true,
  };
  const element = createGeometryElement(
    BasicShapes.rectangle,
    points,
    textValue,
    {
      fill: palette.fill,
      strokeColor: palette.stroke,
      strokeWidth: 1,
    },
  );

  element.id = id;
  element.fillStyle = 'solid';
  element.subtype = STICKY_SUBTYPE;

  return element as unknown as PlaitElement;
}
