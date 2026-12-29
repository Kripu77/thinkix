import { withBoundArrows } from '@/features/board/utils/bound-arrows';
import {
  Transforms,
  WritableClipboardOperationType,
  duplicateElements,
  idCreator,
  setSelectedElementsWithGroup,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { BasicShapes, createGeometryElement } from '@plait/draw';
import { getBoardInkColors, getBoardThemeMode } from '@thinkix/shared';
import {
  createStickyNoteElement,
  estimateStickySize,
  focusAndRevealElements,
  insertElementDirect,
  isStickyColorName,
  syncElementsForBoardTheme,
} from '@/features/board/utils';
import { DEFAULT_STICKY_COLOR } from '@/shared/constants';
import { findElement, walkElements, type ElementMatch } from '../element-tree';
import { findFreePosition, moveToFreeSpace, panToElement } from '../placement';
import type { ElementEntryData, ElementListData } from '../result-types';
import {
  describeDiagram,
  getElementCategory,
  getElementText,
  groupElementsByDiagram,
  serializeElement,
  serializeElementsGrouped,
  serializeWithDiagram,
} from '../serializer';
import { listBoards } from './boards';
import {
  fail,
  pluralize,
  succeed,
  type CommandContext,
  type CommandResult,
  type CommandSpec,
} from './command';

const MAX_MATCHES = 100;

const CATEGORY_LABELS: Record<string, string> = {
  mind: 'Mind',
  sticky: 'Sticky',
  text: 'Text',
  shape: 'Shape',
  line: 'Line',
  image: 'Image',
};

function toListData(elements: PlaitElement[]): ElementListData {
  const { diagrams, standalone, minds } = groupElementsByDiagram(elements);

  const toEntry = (element: PlaitElement): ElementEntryData => {
    const category = getElementCategory(element);
    return {
      id: element.id,
      type: category,
      category,
      label:
        getElementText(element).trim() ||
        `${CATEGORY_LABELS[category] ?? category} ${element.id.slice(0, 8)}`,
      raw: serializeElement(element, 'summary', elements),
    };
  };

  return {
    diagrams: diagrams.map(({ id, shapes, lines, other }) => ({
      id,
      label: describeDiagram(shapes.length, lines.length),
      shapeCount: shapes.length,
      lineCount: lines.length,
      shapes: shapes.map(toEntry),
      lines: lines.map(toEntry),
      other: other.map(toEntry),
    })),
    standalone: [...standalone, ...minds].map(toEntry),
  };
}

function findElements(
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

function reportWithErrors(
  lines: string[],
  errors: string[],
  extra: Partial<CommandResult> = {},
): CommandResult {
  if (errors.length === 0) return succeed(lines.join('\n'), extra);
  return {
    ...extra,
    output: [...lines, ...errors.map((error) => `[error] ${error}`)].join('\n'),
    exitCode: 1,
    kind: 'error',
    summary: lines[0] ?? errors[0],
  };
}

function reportCreated({ board }: CommandContext, elements: PlaitElement[], source = ''): CommandResult {
  const details = serializeWithDiagram(elements.slice(0, 10), board.children);
  const output = source
    ? [`Created ${pluralize(elements.length, 'element')} from ${source}`, ...details].join('\n')
    : `Created ${details[0]}`;
  return succeed(output, { persistBoard: true });
}

export const ls: CommandSpec = {
  help: `ls — list board contents
Usage: ls [options]
  ls          list elements in current board
  ls /        list all boards
  ls -a       list all boards`,
  run(args, ctx) {
    if (args.includes('/') || args.includes('-a')) return listBoards(ctx);
    if (!ctx.currentBoardId) return fail('ls: not in a board', '. Use cd <board> first.');

    const elements = ctx.board.children;
    return succeed(serializeElementsGrouped(elements) || 'Board is empty.', {
      kind: 'element-list',
      summary: elements.length ? `Found ${pluralize(elements.length, 'element')}` : 'Board is empty',
      data: toListData(elements),
    });
  },
};

export const cat: CommandSpec = {
  help: `cat — read element details
Usage: cat <element-id> [element-id ...]`,
  minArgs: 1,
  needsBoard: true,
  run(args, { board }) {
    const { matches, errors } = findElements('cat', args, board.children);
    const elements = matches.map(({ element }) => element);
    return reportWithErrors(serializeWithDiagram(elements, board.children, 'full'), errors, {
      kind: 'element-read',
      summary: `Read ${args.join(' ')}`,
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
    panToElement(ctx.board, element);
    return reportCreated(ctx, [element]);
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
    const details = matches
      .slice(0, 5)
      .map(({ element }) => serializeElement(element, 'summary', board.children));

    // Later siblings and descendants go first so the remaining paths stay valid.
    const targetIds = new Set(withBoundArrows(board, matches.map(({ element }) => element)).map(({ id }) => id));
    const targets = [...walkElements(board.children)].filter(({ element }) => targetIds.has(element.id));
    for (const { path } of targets.reverse()) Transforms.removeNode(board, path);

    return reportWithErrors(
      [`Removed ${pluralize(targetIds.size, 'element')}`, ...details],
      errors,
      { persistBoard: matches.length > 0 },
    );
  },
};

export const cp: CommandSpec = {
  help: `cp — duplicate an element
Usage: cp <element-id>`,
  minArgs: 1,
  needsBoard: true,
  run([reference], ctx) {
    const match = findElement(ctx.board.children, reference);
    if (!match) return fail(`cp: ${reference}: No such element`);

    const existingIds = new Set([...walkElements(ctx.board.children)].map(({ element }) => element.id));
    duplicateElements(ctx.board, [match.element]);
    const copy = [...walkElements(ctx.board.children)].find(
      ({ element }) => !existingIds.has(element.id),
    );
    if (!copy) return fail(`cp: ${reference}: this element cannot be duplicated`);

    const [detail] = serializeWithDiagram([copy.element], ctx.board.children);
    return succeed(`Duplicated ${reference} as ${detail}`, { persistBoard: true });
  },
};

async function writeMermaid(content: string, ctx: CommandContext): Promise<CommandResult> {
  const { parseMermaidToBoard } = await import('@thinkix/mermaid-to-thinkix');
  const { elements, warnings } = await parseMermaidToBoard(content);
  if (!elements.length) {
    return fail(
      'write mermaid: no elements generated',
      warnings.length ? `\nWarnings: ${warnings.join('; ')}` : '',
    );
  }

  const { board } = ctx;
  const themed = syncElementsForBoardTheme(
    elements as PlaitElement[],
    getBoardThemeMode(board.theme),
  );
  const previousCount = board.children.length;
  board.insertFragment(
    { elements: moveToFreeSpace(board, themed) },
    [0, 0],
    WritableClipboardOperationType.paste,
  );

  // Pasting assigns new ids, so report the inserted elements rather than the parsed ones.
  const inserted = board.children.slice(previousCount);
  focusAndRevealElements(board, inserted);
  return reportCreated(ctx, inserted, 'mermaid diagram');
}

async function writeMindmap(content: string, ctx: CommandContext): Promise<CommandResult> {
  const { parseMarkdownToMindElement } = await import('@thinkix/plait-utils');
  const mind = parseMarkdownToMindElement(content);
  if (!mind) return fail('write mindmap: failed to parse markdown');

  insertElementDirect(ctx.board, mind as unknown as PlaitElement);
  const inserted = ctx.board.children.slice(-1);
  focusAndRevealElements(ctx.board, inserted);
  return reportCreated(ctx, inserted);
}

export const write: CommandSpec = {
  help: `write — create diagrams and mind maps
Usage: write <type> "content"
Types:
  mermaid "flowchart TD\\n  A --> B"   — create flowchart/diagram
  mindmap "# Topic\\n- Branch"          — create mind map`,
  minArgs: 1,
  needsBoard: true,
  async run([type, ...args], ctx) {
    const content = args.join(' ');
    if (!content) return fail('write: no content provided');

    try {
      if (type === 'mermaid') return await writeMermaid(content, ctx);
      if (type === 'mindmap') return await writeMindmap(content, ctx);
    } catch (err) {
      return fail(`write: ${err instanceof Error ? err.message : String(err)}`);
    }
    return fail(`write: unknown type '${type}'. Use: mermaid, mindmap`);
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
      return succeed('Selection cleared');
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
    if (matches.length === 0) return succeed(`No elements matching "${pattern}"`);

    const details = serializeWithDiagram(matches.slice(0, MAX_MATCHES), board.children);
    if (matches.length > MAX_MATCHES) {
      details.push(`... (${matches.length - MAX_MATCHES} more matches)`);
    }
    return succeed(
      [`Found ${pluralize(matches.length, 'match', 'matches')}`, ...details].join('\n'),
    );
  },
};
