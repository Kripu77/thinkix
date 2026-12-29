import type {
  BoardLocationData,
  BoardReferenceData,
} from '../result-types';
import {
  fail,
  succeed,
  type BoardDirectory,
  type CommandContext,
  type CommandResult,
  type CommandSpec,
} from './command';

function formatBoardPath(name: string): string {
  return `/${name}/`;
}

function toBoardReference({ id, name }: Pick<BoardDirectory, 'id' | 'name'>): BoardReferenceData {
  return { id, name, path: formatBoardPath(name) };
}

function getCurrentBoard(ctx: CommandContext): BoardReferenceData | null {
  return ctx.currentBoardId
    ? toBoardReference({ id: ctx.currentBoardId, name: ctx.currentBoardName })
    : null;
}

function resolveBoard(
  commandName: string,
  args: string[],
  boards: BoardDirectory[],
): { board: BoardDirectory } | { error: CommandResult } {
  const reference = args.join(' ').trim().replace(/^\/+|\/+$/g, '');
  if (!reference) return { error: fail(`${commandName}: board name is required`) };

  const idMatch = boards.find(({ id }) => id === reference);
  const matches = idMatch ? [idMatch] : boards.filter(({ name }) => name === reference);

  if (matches.length === 0) {
    return { error: fail(`${commandName}: ${reference}: No such board`) };
  }
  if (matches.length > 1) {
    const candidates = matches.map(({ id, name }) => `  ${id} -> ${formatBoardPath(name)}`);
    return {
      error: fail(
        `${commandName}: ${reference}: multiple boards match this name`,
        `\nUse a board ID instead:\n${candidates.join('\n')}`,
      ),
    };
  }
  return { board: matches[0] };
}

export function listBoards({ boards, currentBoardId }: CommandContext): CommandResult {
  const lines = boards.map(
    ({ id, name, elementCount }) =>
      `${formatBoardPath(name)} (${elementCount} elements, id: ${id})${id === currentBoardId ? ' [current]' : ''}`,
  );

  return succeed(lines.join('\n') || '/ (no boards)', {
    kind: 'board-list',
    summary: boards.length
      ? `Found ${boards.length} board${boards.length === 1 ? '' : 's'}`
      : 'No boards',
    data: {
      boards: boards.map((board) => ({
        ...toBoardReference(board),
        elementCount: board.elementCount,
        isCurrent: board.id === currentBoardId,
      })),
      currentBoardId,
    },
  });
}

function describeLocation(ctx: CommandContext, prefix = ''): CommandResult {
  const board = getCurrentBoard(ctx);
  const data: BoardLocationData = { path: board?.path ?? '/', board };
  const output = board ? `${prefix}${board.path}` : '/ (no active board)';
  return succeed(output, { kind: 'board-location', summary: output, data });
}

export const cd: CommandSpec = {
  help: `cd — switch to a board
Usage: cd <board-name-or-id>`,
  minArgs: 1,
  async run(args, ctx) {
    if (args[0] === '/' || args[0] === '~') return describeLocation(ctx, 'Switched to ');

    const resolution = resolveBoard('cd', args, ctx.boards);
    if ('error' in resolution) return resolution.error;
    if (!ctx.onBoardSwitch) return fail('cd: board switching not available');

    const nextBoard = await ctx.onBoardSwitch(resolution.board.id);
    if (!nextBoard) return fail(`cd: ${resolution.board.name}: No such board`);

    const output = `Switched to ${formatBoardPath(nextBoard.name)}`;
    return succeed(output, {
      kind: 'board-switch',
      summary: output,
      data: { board: toBoardReference(nextBoard) },
      nextBoard,
    });
  },
};

export const pwd: CommandSpec = {
  help: `pwd — show the current board path
Usage: pwd`,
  run: (_args, ctx) => describeLocation(ctx),
};

export const mkdir: CommandSpec = {
  help: `mkdir — create a new board
Usage: mkdir <name>`,
  minArgs: 1,
  async run(args, ctx) {
    const name = args.join(' ').trim();
    if (!name) return fail('mkdir: board name is required');
    if (!ctx.onBoardCreate) return fail('mkdir: board creation not available');

    const nextBoard = await ctx.onBoardCreate(name);
    const path = formatBoardPath(nextBoard.name);
    return succeed(`Created board ${path}\nSwitched to ${path}\nBoard ID: ${nextBoard.id}`, {
      kind: 'board-create',
      summary: `Created ${path}`,
      data: { board: toBoardReference(nextBoard) },
      nextBoard,
    });
  },
};

export const rmdir: CommandSpec = {
  help: `rmdir — delete a board
Usage: rmdir <board-name>`,
  minArgs: 1,
  async run(args, ctx) {
    const resolution = resolveBoard('rmdir', args, ctx.boards);
    if ('error' in resolution) return resolution.error;
    if (ctx.boards.length <= 1) return fail('rmdir: cannot delete the last board');
    if (!ctx.onBoardDelete) return fail('rmdir: board deletion not available');

    const deletion = await ctx.onBoardDelete(resolution.board.id);
    if (!deletion) return fail(`rmdir: ${resolution.board.name}: No such board`);

    const { deletedBoardId, deletedBoardName, nextBoard } = deletion;
    const summary = `Removed ${formatBoardPath(deletedBoardName)}`;
    const remainingBoard = ctx.currentBoardId === deletedBoardId ? null : getCurrentBoard(ctx);

    return succeed(
      nextBoard ? `${summary} and switched to ${formatBoardPath(nextBoard.name)}` : summary,
      {
        kind: 'board-delete',
        summary,
        data: {
          deletedBoard: toBoardReference({ id: deletedBoardId, name: deletedBoardName }),
          activeBoard: nextBoard ? toBoardReference(nextBoard) : remainingBoard,
        },
        nextBoard,
        deletedBoardId,
      },
    );
  },
};
