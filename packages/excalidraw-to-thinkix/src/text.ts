import { Alignment, type CustomText, type ParagraphElement } from '@plait/common';
import { RectangleClient, rotatePoints, type PlaitElement } from '@plait/core';
import { BasicShapes, createGeometryElement } from '@plait/draw';
import { INK, richText } from '@thinkix/board-tools/elements/builders';
import { CODE_FONT, HANDDRAWN_FONT, PLAIN_FONT } from '@thinkix/shared';
import type { Changes } from './changes';
import { DEFAULT_INK, fade, hasFill } from './style';
import type { BoxItem, Item, TextItem } from './schema';

export type Measure = (text: ParagraphElement, width?: number) => { width: number; height: number };

const FONTS: Record<number, string> = {
  1: HANDDRAWN_FONT,
  2: PLAIN_FONT,
  3: CODE_FONT,
  5: HANDDRAWN_FONT,
  6: PLAIN_FONT,
  8: CODE_FONT,
  9: PLAIN_FONT,
  10: PLAIN_FONT,
};
const INSET = 4;
const SMALLEST_FONT = 6;
// Our lines are taller than theirs by this share of the font size.
const LINE_SLACK = 0.25;

const BOXES = {
  rectangle: { widthShare: 1, holds: (_: number, height: number) => height <= 1 },
  ellipse: { widthShare: 3 / 4, holds: (width: number, height: number) => width ** 2 + height ** 2 <= 1 },
  diamond: { widthShare: 1 / 2, holds: (width: number, height: number) => width + height <= 1 },
};

export function losesFont(item: Item): boolean {
  return item.type === 'text' && !!item.fontFamily && !FONTS[item.fontFamily];
}

export function getOriginalWords({ text, originalText }: TextItem): string {
  return originalText ?? text;
}

export const getAlignment = ({ textAlign }: TextItem) => Object.values(Alignment).find((side) => side === textAlign);

export function createText(item: TextItem, words: string, size = Math.round(item.fontSize), color?: string): ParagraphElement {
  const family = item.fontFamily && (FONTS[item.fontFamily] ?? PLAIN_FONT);
  const leaf = {
    text: words,
    'font-size': String(size),
    ...(family && { 'font-family': family }),
    ...(color && { color }),
  };
  return richText([leaf as CustomText], getAlignment(item)) as ParagraphElement;
}

export function getTextColor(item: TextItem, container?: Item): string | undefined {
  const isOnPaint = container && hasFill(container) && container.fillStyle === 'solid' && container.backgroundColor !== '#ffffff';
  if (item.strokeColor !== DEFAULT_INK || isOnPaint) return fade(item.strokeColor, item.opacity);
  return item.opacity === 100 ? undefined : fade(INK, item.opacity);
}

function getFittingSize(item: TextItem, box: BoxItem, measure: Measure): number {
  const { widthShare, holds } = BOXES[box.type as keyof typeof BOXES];
  const room = box.width * widthShare - (INSET + box.strokeWidth) * 2;
  const longestWords = item.text.split(/\s+/).join('\n');

  const fits = (size: number) => {
    if (measure(createText(item, longestWords, size)).width > room) return false;
    const { width, height } = measure(createText(item, getOriginalWords(item), size), room);
    return holds(width / box.width, (height - size * LINE_SLACK) / box.height);
  };
  const shrink = (size: number): number => (size <= SMALLEST_FONT || fits(size) ? size : shrink(Math.floor(size * 0.95)));
  return shrink(Math.round(item.fontSize));
}

export function createShapeText(item: TextItem, box: BoxItem, measure: Measure, changes: Changes): ParagraphElement {
  const size = getFittingSize(item, box, measure);
  if (size < Math.round(item.fontSize)) changes.add('smaller');
  if (item.verticalAlign !== 'middle') changes.add('centred');
  return createText(item, getOriginalWords(item), size, getTextColor(item, box));
}

export function createFreeText(item: TextItem, measure: Measure): PlaitElement {
  const isAutoSized = item.autoResize;
  const text = createText(item, isAutoSized ? item.text : getOriginalWords(item), undefined, getTextColor(item));
  const measured = measure(text, isAutoSized ? undefined : item.width);
  const width = isAutoSized ? measured.width : item.width;
  const spare = item.width - width;
  const left = { left: 0, center: spare / 2, right: spare }[text.align ?? Alignment.left];

  const rect = { x: item.x + left, y: item.y + (item.height - measured.height) / 2, width, height: measured.height };
  const center = rotatePoints(RectangleClient.getCenterPoint(rect), RectangleClient.getCenterPoint(item), item.angle);
  const placed = RectangleClient.getRectangleByCenterPoint(center, width + INSET * 2, rect.height);
  const element = createGeometryElement(BasicShapes.text, RectangleClient.getPoints(placed), text);
  return { ...element, angle: item.angle, autoSize: isAutoSized };
}
