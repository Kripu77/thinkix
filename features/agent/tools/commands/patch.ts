import { Transforms, type PlaitElement } from '@plait/core';
import { BasicShapes } from '@plait/draw';
import { estimateStickySize, isStickyColorName } from '@/features/board/utils';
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
} from '../serializer';
import { fail, succeed, type CommandSpec } from './command';

type Properties = Record<string, unknown>;

const COLOR_PROPERTIES = ['fill', 'stroke', 'textColor'];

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

function styleText(element: PlaitElement, style: Properties): Properties | null {
  const isTextElement = ['geometry', 'mindmap', 'mind_child'].includes(element.type ?? '');
  if (!isTextElement) return null;

  const body = getTextBody(element);
  const children = body?.children.length ? body.children : [{ text: '' }];
  // Plain text replaces every formatted run, otherwise the tail of the old text survives.
  const runs = 'text' in style ? children.slice(0, 1) : children;
  return withTextBody(element, {
    ...(body ?? { autoSize: true }),
    children: runs.map((leaf) => ({ ...leaf, ...style })),
  });
}

function getPropertyUpdate(
  element: PlaitElement,
  key: string,
  value: string,
): Properties | { warning: string } {
  const styled = (style: Properties) =>
    styleText(element, style) ?? { warning: `${key} does not apply to this element` };

  if (Object.hasOwn(TEXT_MARKS, key)) return styled({ [TEXT_MARKS[key]]: value === 'true' });

  switch (key) {
    case 'text': {
      const update = styled({ text: value });
      if (getElementCategory(element) !== 'sticky' || !element.points) return update;
      const [[x, y]] = element.points;
      const { width, height } = estimateStickySize(value);
      return { ...update, points: [[x, y], [x + width, y + height]] };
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
    default:
      return { warning: `unknown property: ${key}` };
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
Properties:
  text=<string>         — update text content
  fill=<hex>            — update fill color (hex)
  stroke=<hex>          — update stroke/border color (hex)
  color=<name>          — set sticky note color (yellow, blue, green, pink, purple, orange)
  textColor=<hex>       — update text color (hex)
  fontSize=<value>      — update font size (e.g. 16, 24, 32)
  bold=true|false       — toggle bold text
  italic=true|false     — toggle italic text
  underline=true|false  — toggle underline text
  strike=true|false     — toggle strikethrough text
Examples:
  patch abc123 text="New Label"
  patch abc123 fill=#ff0000
  patch abc123 color=yellow
  patch abc123 textColor=#333333 bold=true fontSize=24
  patch abc123 stroke=blue text="Updated" italic=true`,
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
      if (classId && COLOR_PROPERTIES.includes(key)) {
        classStyles[key] = value;
      } else {
        const update = getPropertyUpdate({ ...match.element, ...updates }, key, value);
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
