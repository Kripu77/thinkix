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
export type TextStyle = Partial<Record<TextMark, true | null> & Record<'color' | 'font-family' | 'font-size', string | null>>;

function isRichText(node: unknown): node is RichText {
  return (
    typeof node === 'object' &&
    node !== null &&
    'text' in node &&
    typeof (node as RichText).text === 'string'
  );
}

export const isIconLeaf = (node: unknown): node is RichText => isRichText(node) && node['font-family'] === ICON_FONT;

function withLeafStyle(text: SlateElement, style: TextStyle): SlateElement {
  return {
    ...text,
    children: text.children.map((child) => {
      if (!isRichText(child)) return child;
      const leaf: Record<string, unknown> = { ...child };
      for (const [key, value] of Object.entries(style)) {
        const fits = !isIconLeaf(child) || key === 'color' || key === 'font-size';
        if (fits && value === null) delete leaf[key];
        else if (fits) leaf[key] = value;
      }
      return leaf as unknown as RichText;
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
    withLeafStyle(text, { [mark]: getMarkValue(text, mark) ? null : true })
  );
}

export function applyTextStyle(board: PlaitBoard, style: TextStyle, elements: PlaitElement[]): void {
  applyTextChange(board, elements, (text) => withLeafStyle(text, style));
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
