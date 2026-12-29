import type { PlaitBoard } from '@plait/core';
import type { CommandResultData, CommandResultKind } from '../result-types';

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
  onBoardSwitch?: (boardId: string) => Promise<BoardHandle | null> | BoardHandle | null;
  onBoardCreate?: (name: string) => Promise<BoardHandle> | BoardHandle;
  onBoardDelete?: (boardId: string) => Promise<BoardDeleteResult | null> | BoardDeleteResult | null;
}

export interface CommandResult {
  output: string;
  exitCode: number;
  kind?: CommandResultKind;
  summary?: string;
  data?: CommandResultData;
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
  run: Command;
}

export function succeed(output: string, extra: Partial<CommandResult> = {}): CommandResult {
  return { output, exitCode: 0, ...extra };
}

export function fail(summary: string, details = ''): CommandResult {
  return { output: `[error] ${summary}${details}`, exitCode: 1, kind: 'error', summary };
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
