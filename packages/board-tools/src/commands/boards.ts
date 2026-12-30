import { fail, pluralize, succeed, type BoardDirectory, type CommandContext, type CommandResult } from './command';

export function formatBoardPath(name: string): string {
  return `/${name}/`;
}

export function listBoards({ boards, currentBoardId }: CommandContext): CommandResult {
  const lines = boards.map(
    ({ id, name, elementCount, kind = `${elementCount} elements` }) =>
      `${formatBoardPath(name)} (${kind}, id: ${id})${id === currentBoardId ? ' [current]' : ''}`,
  );

  return succeed(lines.join('\n') || '/ (no boards)', {
    summary: boards.length > 0 ? `Found ${pluralize(boards.length, 'board')}` : 'No boards yet',
  });
}

export const trimSlashes = (path: string) => path.replace(/^\/+|\/+$/g, '').trim();

export function resolveBoard<Board extends BoardDirectory>(
  commandName: string,
  args: string[],
  boards: Board[],
): { board: Board } | { error: CommandResult } {
  const reference = trimSlashes(args.join(' '));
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
