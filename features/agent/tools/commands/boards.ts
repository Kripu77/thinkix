import { findFolder } from '@thinkix/board-tools/folders';
import {
  fail,
  pluralize,
  succeed,
  type BoardDirectory,
  type CommandContext,
  type CommandResult,
  type CommandSpec,
} from '@thinkix/board-tools/commands/command';

function formatBoardPath(name: string): string {
  return `/${name}/`;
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
        `${commandName}: ${reference}: multiple boards match this name\nUse a board ID instead:\n${candidates.join('\n')}`,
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
    summary: boards.length > 0 ? `Found ${pluralize(boards.length, 'board')}` : 'No boards yet',
  });
}

function describeLocation({ currentBoardId, currentBoardName }: CommandContext): CommandResult {
  if (!currentBoardId) return succeed('/ (no active board)', { summary: 'No board is open' });
  return succeed(formatBoardPath(currentBoardName), { summary: `On the board “${currentBoardName}”` });
}

export const cd: CommandSpec = {
  help: `cd — switch to a board
Usage: cd <board-name-or-id>`,
  minArgs: 1,
  reachesOtherBoards: true,
  async run(args, ctx) {
    if (args[0] === '/' || args[0] === '~') return describeLocation(ctx);

    const resolution = resolveBoard('cd', args, ctx.boards);
    if ('error' in resolution) return resolution.error;
    if (!ctx.onBoardSwitch) return fail('cd: board switching not available');

    const nextBoard = await ctx.onBoardSwitch(resolution.board.id);
    if (!nextBoard) return fail(`cd: ${resolution.board.name}: No such board`);

    return succeed(`Switched to ${formatBoardPath(nextBoard.name)}`, {
      summary: `Switched to “${nextBoard.name}”`,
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
  reachesOtherBoards: true,
  async run(args, ctx) {
    const name = args.join(' ').trim();
    if (!name) return fail('mkdir: board name is required');
    if (findFolder(name)?.path.length) return fail(`mkdir: ${name}: a board cannot be made in here`);
    if (!ctx.onBoardCreate) return fail('mkdir: board creation not available');

    const nextBoard = await ctx.onBoardCreate(name);
    const path = formatBoardPath(nextBoard.name);
    return succeed(`Created board ${path}\nSwitched to ${path}\nBoard ID: ${nextBoard.id}`, {
      summary: `Created the board “${nextBoard.name}”`,
      nextBoard,
    });
  },
};

export const rmdir: CommandSpec = {
  help: `rmdir — delete a board, once the person agrees
Usage: rmdir <board-name>`,
  minArgs: 1,
  reachesOtherBoards: true,
  async run(args, ctx) {
    const resolution = resolveBoard('rmdir', args, ctx.boards);
    if ('error' in resolution) return resolution.error;
    if (ctx.boards.length <= 1) {
      return fail('rmdir: cannot delete the last board', 'The only board can’t be deleted');
    }
    if (!ctx.onBoardDelete || !ctx.confirmBoardDelete) return fail('rmdir: board deletion not available');

    const { id, name } = resolution.board;
    if (!(await ctx.confirmBoardDelete(resolution.board))) {
      return succeed(`Not deleted. The person chose to keep ${formatBoardPath(name)}, so do not ask again.`, {
        summary: `Kept the board “${name}”`,
      });
    }

    const deletion = await ctx.onBoardDelete(id);
    if (!deletion) return fail(`rmdir: ${name}: No such board`);

    const { deletedBoardId, deletedBoardName, nextBoard } = deletion;
    const removed = `Removed ${formatBoardPath(deletedBoardName)}`;
    return succeed(nextBoard ? `${removed} and switched to ${formatBoardPath(nextBoard.name)}` : removed, {
      summary: `Deleted the board “${deletedBoardName}”`,
      nextBoard,
      deletedBoardId,
    });
  },
};
