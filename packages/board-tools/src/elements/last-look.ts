import { getMemorizedLatest, memorizeLatest, type StrokeStyle } from '@plait/common';
import type { PlaitElement } from '@plait/core';
import { ArrowLineShape, getMemorizeKey, MemorizeKey, PlaitDrawElement, type ArrowLineMarkerType } from '@plait/draw';
import type { TextStyle } from '@thinkix/plait-utils';
import { STICKY_SUBTYPE } from '@thinkix/shared';
import { INK_POINTER, ScribbleElement } from './scribble';
import { isStickyNote } from './sticky-note';

export interface Look {
  fill?: string | null;
  fillStyle?: string | null;
  strokeColor?: string | null;
  strokeStyle?: StrokeStyle;
  strokeWidth?: number;
  shape?: ArrowLineShape;
  source?: ArrowLineMarkerType;
  target?: ArrowLineMarkerType;
  text?: TextStyle;
}

const ARROW_TOOL = 'arrow-tool';

export const getNextArrowShape = (): ArrowLineShape => getMemorizedLatest(ARROW_TOOL)?.shape ?? ArrowLineShape.straight;

function getLookKey(element: PlaitElement): string {
  if (isStickyNote(element)) return STICKY_SUBTYPE;
  if (ScribbleElement.isScribble(element)) return INK_POINTER;
  const isShape = PlaitDrawElement.isGeometry(element) && !PlaitDrawElement.isText(element);
  return isShape ? MemorizeKey.basicShape : getMemorizeKey(element);
}

export function rememberLook(element: PlaitElement, { text, fill, fillStyle, shape, ...line }: Look): void {
  const key = getLookKey(element);
  if (!key) return;
  // Plait also uses the arrow memory for arrows pulled out of a shape.
  if (shape) memorizeLatest(ARROW_TOOL, 'shape', shape);
  const inside = ScribbleElement.isScribble(element) ? {} : { fill, fillStyle };
  for (const [property, value] of Object.entries({ ...inside, ...line })) {
    if (value === undefined) continue;
    if (value === null) delete getMemorizedLatest(key)?.[property];
    else memorizeLatest(key, property, value);
  }
  if (!text) return;
  const style = Object.entries({ ...getMemorizedLatest(key)?.text, ...text }).filter(([, value]) => value !== null);
  memorizeLatest(key, 'text', Object.fromEntries(style));
}

export function withLastLook<Element extends PlaitElement>(element: Element): Element {
  const { text: textStyle, ...look } = getMemorizedLatest(getLookKey(element)) ?? {};
  const { text } = element;
  if (!text) return { ...element, ...look };
  const children = text.children.map((leaf: object) => ({ ...leaf, ...textStyle }));
  return { ...element, ...look, text: { ...text, children } };
}
