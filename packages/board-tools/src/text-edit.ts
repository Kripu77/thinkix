import { DEFAULT_FONT_FAMILY, measureElement } from '@plait/common';
import type { PlaitBoard, PlaitElement } from '@plait/core';
import { BasicShapes } from '@plait/draw';
import { canHoldLink, isFrame, withLink } from '@thinkix/plait-utils';
import { getElementCategory, getTextBody, type TextBody, type TextLeaf } from './serializer';

export type Properties = Record<string, unknown>;

const LABEL_FONT_SIZE = 14;
const LABEL_INSET = 8;
const MAX_LABEL_WIDTH = 720;

function withTextBody(element: PlaitElement, body: TextBody): Properties {
  switch (getElementCategory(element)) {
    case 'mind':
      return { data: { ...element.data, topic: body } };
    case 'line': {
      const [label, ...others] = element.texts ?? [];
      return { texts: body.children.some(({ text }) => text) ? [{ position: 0.5, ...label, text: body }, ...others] : others };
    }
    default:
      return { text: body };
  }
}

const ONLY_ICONS = /^[\ue000-\uf8ff\u2002]+$/;

function replaceWords(leaves: TextLeaf[], text: string): TextLeaf[] {
  const iconCount = leaves.findIndex((leaf) => !ONLY_ICONS.test(leaf.text));
  const icons = iconCount < 0 ? leaves : leaves.slice(0, iconCount);
  const [title, details] = leaves.slice(icons.length);
  const [lineStart] = /^\n\u2002*/.exec(details?.text ?? '') ?? [];
  const titleEnd = lineStart ? text.indexOf('\n') : -1;
  if (titleEnd < 0) return [...icons, { ...title, text }];
  return [
    ...icons,
    { ...title, text: text.slice(0, titleEnd) },
    { ...details, text: text.slice(titleEnd).replace(/\n\u2002*/g, lineStart!) },
  ];
}

function editText(element: PlaitElement, edit: (leaves: TextLeaf[]) => TextLeaf[]): Properties | null {
  const isTextElement = ['geometry', 'mindmap', 'mind_child', 'arrow-line'].includes(element.type ?? '');
  if (!isTextElement) return null;

  const body = getTextBody(element);
  const children = body?.children.length ? body.children : [{ text: '' }];
  return withTextBody(element, {
    ...(body ?? { autoSize: true }),
    children: edit(children),
  });
}

export const styleText = (element: PlaitElement, style: Properties) =>
  editText(element, (leaves) => leaves.map((leaf) => ({ ...leaf, ...style })));

export const relink = (board: PlaitBoard, element: PlaitElement, url: string | null) =>
  canHoldLink(board, element) ? editText(element, (children) => withLink({ children }, url ? { url } : null).children as TextLeaf[]) : null;

function widenLabel({ shape, autoSize, points, text }: PlaitElement, board: PlaitBoard): Properties {
  if (shape !== BasicShapes.text || autoSize || !points) return {};
  const { width } = measureElement(board, text, { fontSize: LABEL_FONT_SIZE, fontFamily: DEFAULT_FONT_FAMILY }, MAX_LABEL_WIDTH);
  const [start, [endX, endY]] = points;
  return { points: [start, [Math.max(endX, start[0] + Math.ceil(width) + LABEL_INSET), endY]] };
}

export function rewrite(board: PlaitBoard, element: PlaitElement, words: string): Properties | null {
  if (isFrame(element)) return words.trim() ? { name: words.trim() } : null;
  const update = editText(element, (leaves) => replaceWords(leaves, words));
  return update && { ...update, ...widenLabel({ ...element, ...update }, board) };
}
