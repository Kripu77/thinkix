import type { PlaitBoard } from '@plait/core';

export interface BoardDirectory {
  id: string;
  name: string;
  elementCount: number;
}

export interface BoardHandle {
  board: PlaitBoard;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface BoardDeleteResult {
  deletedBoardId: string;
  deletedBoardName: string;
  nextBoard?: BoardHandle;
}

export interface CommandContext {
  board: PlaitBoard;
  currentBoardId: string | null;
  currentBoardName: string;
  boards: BoardDirectory[];
  /** Others can read the open board, so the person's other boards stay out of reach. */
  isShared?: boolean;
  onBoardSwitch?: (boardId: string) => Promise<BoardHandle | null> | BoardHandle | null;
  onBoardCreate?: (name: string) => Promise<BoardHandle> | BoardHandle;
  /** Resolves to true only when the person agrees to delete this one board. */
  confirmBoardDelete?: (board: BoardDirectory) => Promise<boolean>;
  onBoardDelete?: (boardId: string) => Promise<BoardDeleteResult | null> | BoardDeleteResult | null;
}

export interface CommandResult {
  output: string;
  exitCode: number;
  summary?: string;
  nextBoard?: BoardHandle;
  deletedBoardId?: string;
  persistBoard?: boolean;
}

export type Command = (
  args: string[],
  ctx: CommandContext,
) => Promise<CommandResult> | CommandResult;

export interface CommandSpec {
  help: string;
  minArgs?: number;
  needsBoard?: boolean;
  reachesOtherBoards?: boolean;
  run: Command;
}

export function succeed(output: string, extra: Partial<CommandResult> = {}): CommandResult {
  return { output, exitCode: 0, ...extra };
}

export function fail(message: string, summary?: string): CommandResult {
  return { output: `[error] ${message}`, exitCode: 1, summary };
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
