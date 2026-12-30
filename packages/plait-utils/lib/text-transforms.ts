import { Transforms, PlaitBoard, getSelectedElements } from '@plait/core';
import type { PlaitElement } from '@plait/core';
import { MindElement } from '@plait/mind';
import type { Element as SlateElement, BaseText } from 'slate';
import { ICON_FONT, type TextMarks } from '@thinkix/shared';

interface RichText extends BaseText {
  bold?: boolean;
  italic?: boolean;
  underlined?: boolean;
  strike?: boolean;
  color?: string;
  'font-family'?: string;
  'font-size'?: string | number;
}

export type TextMark = 'bold' | 'italic' | 'underlined' | 'strike';

function isRichText(node: unknown): node is RichText {
  return (
    typeof node === 'object' &&
    node !== null &&
    'text' in node &&
    typeof (node as RichText).text === 'string'
  );
}

export const isIconLeaf = (node: unknown): node is RichText => isRichText(node) && node['font-family'] === ICON_FONT;

function withLeafProperty(
  text: SlateElement,
  key: TextMark | 'color' | 'font-family' | 'font-size',
  value: string | true | null,
): SlateElement {
  const fitsIcons = key === 'color' || key === 'font-size';
  return {
    ...text,
    children: text.children.map((child) => {
      if (!isRichText(child) || (isIconLeaf(child) && !fitsIcons)) return child;
      const leaf = { ...child, [key]: value };
      if (value === null) delete leaf[key];
      return leaf;
    }),
  };
}

function getMarkValue(text: SlateElement, mark: TextMark): boolean | undefined {
  for (const child of text.children) {
    if (isRichText(child) && child[mark] === true) return true;
    if (isRichText(child) && child[mark] === false) return false;
  }
  return undefined;
}

export function getText(element: PlaitElement, board?: PlaitBoard): SlateElement | undefined {
  return board && MindElement.isMindElement(board, element) ? element.data?.topic : element.text;
}

export function applyTextChange(
  board: PlaitBoard,
  elements: PlaitElement[],
  transform: (text: SlateElement) => SlateElement
): void {
  for (const element of elements) {
    const text = getText(element, board);
    const path = text && PlaitBoard.findPath(board, element);
    if (!path) continue;

    const newText = transform(text);
    const isMind = MindElement.isMindElement(board, element);
    Transforms.setNode(
      board,
      isMind ? { data: { ...element.data, topic: newText } } : { text: newText },
      path
    );
  }
}

export function applyTextMark(
  board: PlaitBoard,
  mark: TextMark,
  elements: PlaitElement[] = getSelectedElements(board)
): void {
  applyTextChange(board, elements, (text) =>
    withLeafProperty(text, mark, getMarkValue(text, mark) ? null : true)
  );
}

export function applyTextColor(
  board: PlaitBoard,
  color: string | null,
  elements: PlaitElement[] = getSelectedElements(board)
): void {
  applyTextChange(board, elements, (text) => withLeafProperty(text, 'color', color));
}

export function applyFontFamily(
  board: PlaitBoard,
  fontFamily: string,
  elements: PlaitElement[] = getSelectedElements(board)
): void {
  applyTextChange(board, elements, (text) => withLeafProperty(text, 'font-family', fontFamily));
}

export function applyFontSize(
  board: PlaitBoard,
  fontSize: string,
  elements: PlaitElement[] = getSelectedElements(board)
): void {
  applyTextChange(board, elements, (text) => withLeafProperty(text, 'font-size', fontSize));
}

export function getTextMarks(element: PlaitElement, board?: PlaitBoard): TextMarks {
  const text = getText(element, board);
  const leaves = Array.isArray(text?.children) ? text.children.filter((leaf) => isRichText(leaf) && !isIconLeaf(leaf)) as RichText[] : [];
  const lastValue = (key: 'color' | 'font-family' | 'font-size') => leaves.findLast((leaf) => leaf[key])?.[key];
  const markValue = (mark: TextMark) => (text ? getMarkValue(text, mark) : undefined);

  return {
    bold: markValue('bold'),
    italic: markValue('italic'),
    underlined: markValue('underlined'),
    strike: markValue('strike'),
    color: lastValue('color') as string | undefined,
    fontFamily: lastValue('font-family') as string | undefined,
    fontSize: lastValue('font-size'),
  };
}
