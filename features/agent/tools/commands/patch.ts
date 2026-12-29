import { DEFAULT_FONT_FAMILY, measureElement } from '@plait/common';
import {
  getElementsInGroupByElement,
  RectangleClient,
  Transforms,
  type PlaitBoard,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { BasicShapes, PlaitDrawElement } from '@plait/draw';
import { isStickyColorName } from '@/features/board/utils';
import { STICKY_COLORS } from '@/shared/constants';
import { isPlainColor } from '@thinkix/shared';
import { describeElements } from '../describe';
import { findElement, walkElements } from '../element-tree';
import {
  getElementCategory,
  getElementText,
  getTextBody,
  serializeWithDiagram,
  type TextBody,
  type TextLeaf,
} from '../serializer';
import { fail, succeed, type CommandSpec } from './command';

type Properties = Record<string, unknown>;

const LABEL_FONT_SIZE = 14;
const LABEL_INSET = 8;
const MAX_LABEL_WIDTH = 720;
const COLOR_PROPERTIES = ['fill', 'stroke', 'textColor'];
const POSITION = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/;
const SIZE = /^([1-9]\d*)x([1-9]\d*)$/;

const PROPERTIES = `Properties:
  text=<string>         — update text content
  at=<x>,<y>            — move the top left corner here, as cat shows it
  size=<width>x<height> — resize, keeping the top left corner
  fill=<hex>            — update fill color (hex)
  stroke=<hex>          — update stroke/border color (hex)
  color=<name>          — set sticky note color (yellow, blue, green, pink, purple, orange)
  textColor=<hex>       — update text color (hex)
  fontSize=<value>      — update font size (e.g. 16, 24, 32)
  bold, italic, underline, strike=true|false`;

const TEXT_MARKS: Record<string, string> = {
  bold: 'bold',
  italic: 'italic',
  underline: 'underlined',
  strike: 'strike',
};

function withTextBody(element: PlaitElement, body: TextBody): Properties {
  return getElementCategory(element) === 'mind'
    ? { data: { ...element.data, topic: body } }
    : { text: body };
}

const ONLY_ICONS = /^[\ue000-\uf8ff\u2002]+$/;

/** Keeps an icon in front, and the look of the first line and of the lines below it. */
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
  const isTextElement = ['geometry', 'mindmap', 'mind_child'].includes(element.type ?? '');
  if (!isTextElement) return null;

  const body = getTextBody(element);
  const children = body?.children.length ? body.children : [{ text: '' }];
  return withTextBody(element, {
    ...(body ?? { autoSize: true }),
    children: edit(children),
  });
}

const styleText = (element: PlaitElement, style: Properties) =>
  editText(element, (leaves) => leaves.map((leaf) => ({ ...leaf, ...style })));

/** A label on the bare board keeps its width, so longer words would wrap over what is below it. */
function widenLabel({ shape, autoSize, points, text }: PlaitElement, board: PlaitBoard): Properties {
  if (shape !== BasicShapes.text || autoSize || !points) return {};
  const { width } = measureElement(board, text, { fontSize: LABEL_FONT_SIZE, fontFamily: DEFAULT_FONT_FAMILY }, MAX_LABEL_WIDTH);
  const [start, [endX, endY]] = points;
  return { points: [start, [Math.max(endX, start[0] + Math.ceil(width) + LABEL_INSET), endY]] };
}

function resize(element: PlaitElement, size: string): Properties | { warning: string } {
  if (!PlaitDrawElement.isGeometry(element) && !PlaitDrawElement.isImage(element)) {
    return { warning: 'size does not apply to this element' };
  }
  const [, width, height] = SIZE.exec(size) ?? [];
  if (!width) return { warning: `size: ${size} is not <width>x<height>` };
  const { x, y } = RectangleClient.getRectangleByPoints(element.points);
  return { points: [[x, y], [x + Number(width), y + Number(height)]], ...('autoSize' in element && { autoSize: false }) };
}

/** Moves what a drag would: the whole group it is in, or only this element. */
function moveTo(board: PlaitBoard, element: PlaitElement, [x, y]: Point) {
  const from = RectangleClient.getRectangleByPoints(element.points!);
  for (const { id, points } of getElementsInGroupByElement(board, element)) {
    const match = points && findElement(board.children, id);
    if (!match) continue;
    Transforms.setNode(board, { points: points.map(([px, py]) => [px + x - from.x, py + y - from.y]) }, match.path);
  }
}

function getPropertyUpdate(
  board: PlaitBoard,
  element: PlaitElement,
  key: string,
  value: string,
): Properties | { warning: string } {
  const orWarn = (update: Properties | null) => update ?? { warning: `${key} does not apply to this element` };
  const styled = (style: Properties) => orWarn(styleText(element, style));

  if (Object.hasOwn(TEXT_MARKS, key)) return styled({ [TEXT_MARKS[key]]: value === 'true' });

  switch (key) {
    case 'text': {
      const update = editText(element, (leaves) => replaceWords(leaves, value));
      return orWarn(update && { ...update, ...widenLabel({ ...element, ...update }, board) });
    }
    case 'fill':
      return { fill: value };
    case 'stroke':
      return { strokeColor: value };
    case 'textColor':
      return styled({ color: value });
    case 'fontSize':
      return styled({ 'font-size': value });
    case 'color': {
      const name = value.toLowerCase();
      if (!isStickyColorName(name)) {
        const available = Object.keys(STICKY_COLORS).join(', ');
        return { warning: `unknown sticky color: ${value}. Available: ${available}` };
      }
      const { fill, stroke } = STICKY_COLORS[name];
      return { fill, strokeColor: stroke };
    }
    case 'size':
      return resize(element, value);
    default:
      return { warning: `unknown property: ${key}. ${PROPERTIES}` };
  }
}

function findMermaidClassId(element: PlaitElement, elements: PlaitElement[]): string | undefined {
  if (!element.groupId) return undefined;
  for (const { element: member } of walkElements(elements)) {
    if (member.groupId === element.groupId && member.metadata?.classId) return member.metadata.classId;
  }
  return undefined;
}

function getClassMemberUpdate(element: PlaitElement, styles: Record<string, string>): Properties {
  const isBox = element.type === 'geometry' && element.shape !== BasicShapes.text;
  const isLine = getElementCategory(element) === 'line';
  return {
    ...(styles.fill && isBox && { fill: styles.fill }),
    ...(styles.stroke && (isBox || isLine) && { strokeColor: styles.stroke }),
    ...(styles.textColor && getElementText(element) && styleText(element, { color: styles.textColor })),
  };
}

export const patch: CommandSpec = {
  help: `patch — update element properties
Usage: patch <element-id> key=value [key=value ...]
${PROPERTIES}
Examples:
  patch abc123 text="New Label"
  patch abc123 at=768,240
  patch abc123 textColor=#333333 bold=true fontSize=24`,
  minArgs: 2,
  needsBoard: true,
  run([reference, ...assignments], { board }) {
    const match = findElement(board.children, reference);
    if (!match) return fail(`patch: ${reference}: No such element`);

    const classId = findMermaidClassId(match.element, board.children);
    const classStyles: Record<string, string> = {};
    const changes: string[] = [];
    const warnings: string[] = [];
    let updates: Properties = {};
    let position: Point | undefined;

    for (const assignment of assignments) {
      const [key] = assignment.split('=', 1);
      if (key === assignment) {
        warnings.push(`[warning] invalid format: ${assignment} (expected key=value)`);
        continue;
      }

      const value = assignment.slice(key.length + 1);
      if (COLOR_PROPERTIES.includes(key) && !isPlainColor(value)) {
        warnings.push(`[warning] ${key}: ${value} is not a colour`);
        continue;
      }
      if (key === 'at') {
        const [, x, y] = POSITION.exec(value) ?? [];
        if (!x) {
          warnings.push(`[warning] at: ${value} is not <x>,<y>`);
          continue;
        }
        if (!board.isMovable(match.element)) {
          warnings.push('[warning] at does not apply: this moves with what it is attached to');
          continue;
        }
        position = [Number(x), Number(y)];
      } else if (classId && COLOR_PROPERTIES.includes(key)) {
        classStyles[key] = value;
      } else {
        const update = getPropertyUpdate(board, { ...match.element, ...updates }, key, value);
        if ('warning' in update) {
          warnings.push(`[warning] ${update.warning}`);
          continue;
        }
        updates = { ...updates, ...update };
      }
      changes.push(key === 'text' ? `text="${value}"` : `${key}=${value}`);
    }

    if (changes.length === 0) {
      return fail(`patch: ${reference}: nothing changed\n${warnings.join('\n')}`);
    }

    if (Object.keys(updates).length > 0) Transforms.setNode(board, updates, match.path);
    if (position) moveTo(board, { ...match.element, ...updates }, position);

    let linkedCount = 0;
    if (Object.keys(classStyles).length > 0) {
      for (const { path, element } of walkElements(board.children)) {
        if (element.groupId !== match.element.groupId) continue;
        const update = getClassMemberUpdate(element, classStyles);
        if (Object.keys(update).length === 0) continue;
        Transforms.setNode(board, update, path);
        linkedCount++;
      }
    }

    const patched = findElement(board.children, match.element.id) ?? match;
    const [detail] = serializeWithDiagram([patched.element], board.children);
    const target = linkedCount > 0 ? `class:${classId} via ${detail}` : detail;
    const linked = linkedCount > 0 ? `\n  linked elements: ${linkedCount}` : '';
    return succeed(
      `Updated ${target}${linked}\n  changes: ${[...changes, ...warnings].join(', ')}`,
      { summary: `Edited ${describeElements([patched.element])}`, persistBoard: true },
    );
  },
};
