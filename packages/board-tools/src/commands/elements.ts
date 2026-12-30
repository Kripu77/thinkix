import { withBoundArrows } from '../elements/bound-arrows';
import {
  PlaitBoard,
  RectangleClient,
  Transforms,
  duplicateElements,
  idCreator,
  setSelectedElementsWithGroup,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { BasicShapes, createGeometryElement } from '@plait/draw';
import { getBoardInkColors, getBoardThemeMode, DEFAULT_STICKY_COLOR } from '@thinkix/shared';
import {
  createStickyNoteElement,
  estimateStickySize,
  focusBounds,
  isStickyColorName,
} from '@/features/board/utils';
import { describeBoard, describeElements } from '../describe';
import { findElement, walkElements, type ElementMatch } from '../element-tree';
import { findFreePosition } from '../placement';
import { readImage } from '@/features/agent/tools/read-image';
import {
  getElementText,
  getImageUrl,
  serializeElement,
  serializeOutline,
  serializeWithPlace,
} from '../serializer';
import { listBoards } from '@/features/agent/tools/commands/boards';
import {
  fail,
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

function reportWithErrors(lines: string[], errors: string[], extra: Partial<CommandResult> = {}): CommandResult {
  const output = [...lines, ...errors.map((error) => `[error] ${error}`)].join('\n');
  return errors.length > 0 ? { ...extra, output, exitCode: 1, summary: undefined } : succeed(output, extra);
}

export const ls: CommandSpec = {
  help: `ls — list board contents
Usage: ls [options]
  ls          list elements in current board
  ls /        list all boards
  ls /templates    list the templates
  ls -a       list all boards`,
  run(args, ctx) {
    if (args.includes('/') || args.includes('-a')) return listBoards(ctx);
    if (!ctx.currentBoardId) return fail('ls: not in a board. Use cd <board> first.');

    const elements = ctx.board.children;
    return succeed(serializeOutline(elements) || 'Board is empty.', {
      summary: elements.length > 0 ? `Found ${describeBoard(elements)}` : 'The board is empty',
    });
  },
};

export const cat: CommandSpec = {
  help: `cat — read element details
Usage: cat <element-id> [element-id ...]
  cat --image <element-id> [element-id ...]    see the pictures too`,
  minArgs: 1,
  needsBoard: true,
  async run(args, { board }) {
    const references = args.filter((arg) => arg !== '--image');
    if (references.length === 0) return fail('cat: say which image to open: cat --image <element-id>');
    const { matches, errors } = findElements('cat', references, board.children);
    const elements = matches.map(({ element }) => element);
    const images: string[] = [];
    const opened = args.includes('--image') ? elements : [];
    for (const element of opened) {
      try {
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

export const touch: CommandSpec = {
  help: `touch — create an element
Usage: touch <type> [text]
Types: shape, sticky, text
Examples:
  touch shape "My Box"
  touch sticky "Reminder"
  touch sticky "Reminder" color:blue
  touch text "Label"`,
  minArgs: 1,
  needsBoard: true,
  run([type, ...args], ctx) {
    const element = createPrimitive(type, args, ctx);
    if (!element) return fail(`touch: unknown type '${type}'. Use: shape, sticky, text`);

    Transforms.insertNode(ctx.board, element, [ctx.board.children.length]);
    if (PlaitBoard.getHost(ctx.board)) focusBounds(ctx.board, RectangleClient.getRectangleByPoints(element.points ?? []));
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
    for (const { path } of targets.reverse()) Transforms.removeNode(board, path);

    return reportWithErrors(
      [`Removed ${pluralize(targetIds.size, 'element')}`, ...details],
      errors,
      { summary: `Deleted ${describeElements(removed)}`, persistBoard: matches.length > 0 },
    );
  },
};

export const cp: CommandSpec = {
  help: `cp — duplicate an element, or put a template on the open board
Usage: cp <element-id>
  cp /templates/<group>/<name> <id>="new words" ...`,
  minArgs: 1,
  needsBoard: true,
  run([reference, ...rest], ctx) {
    if (rest.length > 0) return fail('cp: takes one thing and puts it on the open board. For another board, use cd or mkdir first');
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

export const select: CommandSpec = {
  help: `select — highlight elements on the canvas
Usage: select <element-id> [element-id ...]
  select --clear    clear selection`,
  minArgs: 1,
  needsBoard: true,
  run(args, { board }) {
    if (args[0] === '--clear') {
      setSelectedElementsWithGroup(board, [], false);
      return succeed('Selection cleared', { summary: 'Cleared the selection' });
    }

    const { matches, errors } = findElements('select', args, board.children);
    const elements = matches.map(({ element }) => element);
    if (elements.length > 0) setSelectedElementsWithGroup(board, elements, false);

    const details = elements
      .slice(0, 10)
      .map((element) => serializeElement(element, 'summary', board.children));
    return reportWithErrors(
      [`Selected ${pluralize(elements.length, 'element')}`, ...details],
      errors,
      { summary: `Selected ${describeElements(elements)}` },
    );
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
