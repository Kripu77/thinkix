import { pluralize, succeed, type CommandContext, type CommandResult } from './command';

export function formatBoardPath(name: string): string {
  return `/${name}/`;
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
