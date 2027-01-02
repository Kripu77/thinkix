import {
  RectangleClient,
  Transforms,
  duplicateElements,
  idCreator,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { BasicShapes, createGeometryElement } from '@plait/draw';
import { getBoardInkColors, getBoardThemeMode, DEFAULT_STICKY_COLOR } from '@thinkix/shared';
import { MAX_LINES } from 'thinkix-dsl';
import { withBoundArrows } from '../elements/bound-arrows';
import { addTopics, isTopic, removeElement } from '../elements/topics';
import { createStickyNoteElement, estimateStickySize, isStickyColorName } from '../elements/sticky-note';
import { describeBoard, describeElements } from '../describe';
import { findElement, walkElements, type ElementMatch } from '../element-tree';
import { findFreePosition } from '../placement';
import {
  getElementText,
  getImageUrl,
  serializeElement,
  serializeOutline,
  serializeWithPlace,
} from '../serializer';
import { listBoards } from './boards';
import {
  fail,
  NOT_IN_BOARD,
  pluralize,
  succeed,
  type CommandContext,
  type CommandResult,
  type CommandSpec,
} from './command';

const MAX_MATCHES = 100;

export function findElements(
  commandName: string,
  references: string[],
  elements: PlaitElement[],
): { matches: ElementMatch[]; errors: string[] } {
  const matchById = new Map<string, ElementMatch>();
  const errors: string[] = [];

  for (const reference of references) {
    const match = findElement(elements, reference);
    if (match) matchById.set(match.element.id, match);
    else errors.push(`${commandName}: ${reference}: No such element`);
  }
  return { matches: [...matchById.values()], errors };
}

export function reportWithErrors(lines: string[], errors: string[], extra: Partial<CommandResult> = {}): CommandResult {
  const output = [...lines, ...errors.map((error) => `[error] ${error}`)].join('\n');
  return errors.length > 0 ? { ...extra, output, exitCode: 1, summary: undefined } : succeed(output, extra);
}

export const ls: CommandSpec = {
  help: `ls — list board contents
Usage: ls [options]
  ls          list elements in current board
  ls --page <n>    the next 100 elements
  ls /        list all boards`,
  run(args, ctx) {
    if (args.includes('/') || args.includes('-a')) return listBoards(ctx);
    if (!ctx.currentBoardId) return NOT_IN_BOARD;

    const elements = ctx.board.children;
    const asked = /--page(?:[= ](\S+))?/.exec(args.join(' '));
    const page = asked ? Number(asked[1]) : 1;
    if (!Number.isInteger(page) || page < 1) return fail('ls: say which page: ls --page 2');
    const outline = serializeOutline(elements, page);
    if (!outline && elements.length > 0) return fail(`ls: there is no page ${page}`);
    return succeed(outline || 'Board is empty.', {
      summary: elements.length > 0 ? `Found ${describeBoard(elements)}` : 'The board is empty',
    });
  },
};

export const cat: CommandSpec = {
  help: `cat — read element details
Usage: cat <element-id> [element-id ...]`,
  minArgs: 1,
  needsBoard: true,
  async run(args, { board, readImage }) {
    const references = args.filter((arg) => arg !== '--image');
    if (references.length === 0) return fail('cat: say which image to open: cat --image <element-id>');
    const { matches, errors } = findElements('cat', references, board.children);
    const elements = matches.map(({ element }) => element);
    const images: string[] = [];
    const opened = args.includes('--image') ? elements : [];
    for (const element of opened) {
      try {
        if (!readImage) throw new Error('Pictures are not available here');
        images.push(await readImage(board, getImageUrl(element) ?? ''));
      } catch {
        errors.push(`cat: ${element.id}: The picture could not be opened`);
      }
    }
    return reportWithErrors(serializeWithPlace(elements, board.children, 'full'), errors, {
      summary: `Read ${describeElements(elements)}`,
      images,
    });
  },
};

function createPrimitive(
  type: string,
  args: string[],
  { board }: CommandContext,
): PlaitElement | null {
  const placeAt = (width: number, height: number): [Point, Point] => {
    const [x, y] = findFreePosition(board, width, height);
    return [[x, y], [x + width, y + height]];
  };

  if (type === 'sticky') {
    const isColor = (arg: string) =>
      arg.startsWith('color:') && isStickyColorName(arg.slice('color:'.length).toLowerCase());
    const text = args.filter((arg) => !isColor(arg)).join(' ');
    const color = args.findLast(isColor)?.slice('color:'.length).toLowerCase() ?? '';
    const { width, height } = estimateStickySize(text);
    return createStickyNoteElement({
      points: placeAt(width, height),
      text,
      color: isStickyColorName(color) ? color : DEFAULT_STICKY_COLOR,
    });
  }

  if (type !== 'shape' && type !== 'text') return null;

  const isShape = type === 'shape';
  const ink = getBoardInkColors(getBoardThemeMode(board.theme));
  const text = { children: [{ text: args.join(' '), color: ink.text }], autoSize: true };
  const element = createGeometryElement(
    isShape ? BasicShapes.rectangle : BasicShapes.text,
    isShape ? placeAt(100, 100) : placeAt(200, 50),
    text,
    isShape ? { strokeColor: ink.stroke } : undefined,
  ) as unknown as PlaitElement;
  element.id = idCreator();
  return element;
}

function touchTopic([reference, ...words]: string[], { board, view }: CommandContext): CommandResult {
  if (!reference) return fail('touch topic: say which topic it goes under: touch topic <parent-id> "Text"');
  const parent = findElement(board.children, reference);
  if (!parent) return fail(`touch topic: ${reference}: No such element`);
  if (!isTopic(board, parent.element)) return fail(`touch topic: ${reference} is not a topic of a mind map`);

  const outline = words.join(' ');
  if (outline.split('\n').length > MAX_LINES) return fail(`touch topic: add at most ${MAX_LINES} topics at a time`);
  const added = addTopics(board, outline, parent);
  if (added.length === 0) return fail('touch topic: the topic needs some text');
  view?.reveal(board, added);
  const details = added.map((topic) => serializeElement(topic, 'full', board.children));
  return succeed([`Added under ${JSON.stringify(getElementText(parent.element))}:`, ...details].join('\n'), {
    summary: `Added ${describeElements(added)}`,
    persistBoard: true,
  });
}

export const touch: CommandSpec = {
  help: `touch — create an element
Usage: touch <type> [text]
  touch topic <parent-id> <text>    add a topic to a mind map, under the topic with that id
Types: shape, sticky, text, topic
Examples:
  touch shape "My Box"
  touch sticky "Reminder"
  touch sticky "Reminder" color:blue
  touch text "Label"
  touch topic abc123 "Party"
  touch topic abc123 "Party\\n  Music\\n  Food"    one topic per line, two spaces deeper for each level`,
  minArgs: 1,
  needsBoard: true,
  run([type, ...args], ctx) {
    if (type === 'topic') return touchTopic(args, ctx);
    const element = createPrimitive(type, args, ctx);
    if (!element) return fail(`touch: unknown type '${type}'. Use: shape, sticky, text, topic`);

    Transforms.insertNode(ctx.board, element, [ctx.board.children.length]);
    ctx.view?.focus(ctx.board, RectangleClient.getRectangleByPoints(element.points ?? []));
    const [detail] = serializeWithPlace([element], ctx.board.children);
    return succeed(`Created ${detail}`, { summary: `Added ${describeElements([element])}`, persistBoard: true });
  },
};

export const rm: CommandSpec = {
  help: `rm — delete elements
Usage: rm <element-id> [element-id ...]
Examples:
  rm abc123
  rm abc123 def456`,
  minArgs: 1,
  needsBoard: true,
  run(args, { board }) {
    const { matches, errors } = findElements('rm', args, board.children);
    const removed = matches.map(({ element }) => element);
    const details = removed
      .slice(0, 5)
      .map((element) => serializeElement(element, 'summary', board.children));

    const targetIds = new Set(withBoundArrows(board, removed).map(({ id }) => id));
    const targets = [...walkElements(board.children)].filter(({ element }) => targetIds.has(element.id));
    for (const { path } of targets.reverse()) removeElement(board, path);

    return reportWithErrors(
      [`Removed ${pluralize(targetIds.size, 'element')}`, ...details],
      errors,
      { summary: `Deleted ${describeElements(removed)}`, persistBoard: matches.length > 0 },
    );
  },
};

export const cp: CommandSpec = {
  help: `cp — duplicate an element
Usage: cp <element-id>`,
  minArgs: 1,
  needsBoard: true,
  run([reference, ...rest], ctx) {
    if (rest.length > 0) return fail('cp: takes one thing and puts it on the same board');
    const match = findElement(ctx.board.children, reference);
    if (!match) return fail(`cp: ${reference}: No such element`);

    const existingIds = new Set([...walkElements(ctx.board.children)].map(({ element }) => element.id));
    duplicateElements(ctx.board, [match.element]);
    const copy = [...walkElements(ctx.board.children)].find(
      ({ element }) => !existingIds.has(element.id),
    );
    if (!copy) return fail(`cp: ${reference}: this element cannot be duplicated`);

    const [detail] = serializeWithPlace([copy.element], ctx.board.children);
    return succeed(`Duplicated ${reference} as ${detail}`, {
      summary: `Duplicated ${describeElements([copy.element])}`,
      persistBoard: true,
    });
  },
};

export const grep: CommandSpec = {
  help: `grep — search elements by text
Usage: grep <pattern>
Examples:
  grep "meeting"
  grep "TODO"`,
  minArgs: 1,
  needsBoard: true,
  run(args, { board }) {
    const pattern = args.join(' ');
    const matches = [...walkElements(board.children)]
      .map(({ element }) => element)
      .filter((element) => getElementText(element).toLowerCase().includes(pattern.toLowerCase()));
    if (matches.length === 0) {
      return succeed(`No elements matching "${pattern}"`, { summary: `Found nothing for “${pattern}”` });
    }

    const details = serializeWithPlace(matches.slice(0, MAX_MATCHES), board.children);
    if (matches.length > MAX_MATCHES) {
      details.push(`... (${matches.length - MAX_MATCHES} more matches)`);
    }
    const found = `Found ${pluralize(matches.length, 'match', 'matches')}`;
    return succeed([found, ...details].join('\n'), { summary: `${found} for “${pattern}”` });
  },
};
