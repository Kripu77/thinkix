import { Transforms, type PlaitBoard, type PlaitElement, type Point } from '@plait/core';
import { BasicShapes } from '@plait/draw';
import { ICONS } from 'thinkix-dsl';
import { readAddress } from '@thinkix/plait-utils';
import { isStickyColorName } from '../elements/sticky-note';
import { findNewParent, moveTopic } from '../elements/topics';
import { isPlainColor, STICKY_COLORS } from '@thinkix/shared';
import { getShapeKind, SHAPE_NAMES, TINTS } from '../drawing/shapes';
import { describeElements } from '../describe';
import { findElement, walkElements } from '../element-tree';
import { attachEnd, moveTo, resize } from '../placement';
import {
  getElementCategory,
  getElementText,
  serializeWithPlace,
} from '../serializer';
import { relink, rewrite, setIcon, styleText, type Properties } from '../text-edit';
import { fail, succeed, type CommandSpec } from './command';

const COLOR_PROPERTIES = ['fill', 'stroke', 'textColor'];
const POSITION = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/;
const SIZE = /^([1-9]\d*)x([1-9]\d*)$/;

const PROPERTIES = `Properties:
  text=<string>         — update text content
  link=<address>|none   — web or email address behind an icon in front of the words
  at=<x>,<y>            — move the top left corner here, as cat shows it
  size=<width>x<height> — resize, keeping the top left corner
  shape=<name>          — ${SHAPE_NAMES.join(', ')}
  icon=<name>           — add or swap the icon, with a name from the drawing guide, or none to remove it
  from=<id>, to=<id>    — join an arrow to another box
  parent=<id>           — move a mind map topic, with all below it, under another topic
  fill=<hex>            — update fill color (hex)
  stroke=<hex>          — update stroke/border color (hex)
  color=<name>          — colour of a note or shape (yellow, blue, green, pink, purple, orange)
  textColor=<hex>       — update text color (hex)
  fontSize=<value>      — update font size (e.g. 16, 24, 32)
  bold, italic, underline, strike=true|false`;

const TEXT_MARKS: Record<string, string> = {
  bold: 'bold',
  italic: 'italic',
  underline: 'underlined',
  strike: 'strike',
};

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
    case 'text':
      return orWarn(rewrite(board, element, value));
    case 'link': {
      const url = value === 'none' ? null : readAddress(value, true);
      if (url === null && value !== 'none') return { warning: `link: ${value} is not a web or email address` };
      return orWarn(relink(board, element, url));
    }
    case 'fill':
      return isStickyColorName(value) && getElementCategory(element) !== 'sticky' ? TINTS[value] : { fill: value };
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
      if (getElementCategory(element) !== 'sticky') return TINTS[name];
      const { fill, stroke } = STICKY_COLORS[name];
      return { fill, strokeColor: stroke };
    }
    case 'size': {
      const [, width, height] = SIZE.exec(value) ?? [];
      if (!width) return { warning: `size: ${value} is not <width>x<height>` };
      return orWarn(resize(element, Number(width), Number(height)));
    }
    case 'shape': {
      const kind = getShapeKind(value);
      if (!kind) return { warning: `unknown shape: ${value}. Available: ${SHAPE_NAMES.join(', ')}` };
      return orWarn(getElementCategory(element) === 'shape' || getElementCategory(element) === 'sticky' ? { shape: kind } : null);
    }
    case 'icon': {
      const icon = ICONS.find((name) => name === value);
      if (!icon && value !== 'none') return { warning: `unknown icon: ${value}. Available: ${ICONS.join(', ')}, none` };
      return orWarn(setIcon(board, element, icon));
    }
    case 'from':
    case 'to': {
      const box = findElement(board.children, value)?.element;
      if (!box) return { warning: `${key}: ${value}: No such element` };
      return orWarn(attachEnd(board, element, key === 'from' ? 'source' : 'target', box));
    }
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
  run([reference, ...assignments], { board, view }) {
    const match = findElement(board.children, reference);
    if (!match) return fail(`patch: ${reference}: No such element`);

    const classId = findMermaidClassId(match.element, board.children);
    const classStyles: Record<string, string> = {};
    const changes: string[] = [];
    const warnings: string[] = [];
    let updates: Properties = {};
    const move: { position?: Point; parentId?: string } = {};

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
        move.position = [Number(x), Number(y)];
      } else if (key === 'parent') {
        const parent = findNewParent(board, match, value);
        if ('warning' in parent) {
          warnings.push(`[warning] ${parent.warning}`);
          continue;
        }
        move.parentId = parent.element.id;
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
      changes.push(key === 'text' ? `text=${JSON.stringify(value)}` : `${key}=${value}`);
    }

    if (changes.length === 0) {
      return fail(`patch: ${reference}: nothing changed\n${warnings.join('\n')}`);
    }

    const before = board.children;
    if (Object.keys(updates).length > 0) Transforms.setNode(board, updates, match.path);
    if (move.position) moveTo(board, { ...match.element, ...updates }, move.position);
    if (move.parentId) moveTopic(board, match.element.id, move.parentId);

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
    view?.animate(board, before, patched.element);
    const [detail] = serializeWithPlace([patched.element], board.children);
    const target = linkedCount > 0 ? `class:${classId} via ${detail}` : detail;
    const linked = linkedCount > 0 ? `\n  linked elements: ${linkedCount}` : '';
    return succeed(
      `Updated ${target}${linked}\n  changes: ${[...changes, ...warnings].join(', ')}`,
      { summary: `Edited ${describeElements([patched.element])}`, persistBoard: true },
    );
  },
};
