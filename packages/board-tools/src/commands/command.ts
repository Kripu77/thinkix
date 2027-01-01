import type { PlaitBoard, PlaitElement, RectangleClient } from '@plait/core';
import type { AssistantComments } from '@thinkix/collaboration/comments';
import type { RunElk } from '../drawing/graph-layout';
import type { CollectionsSource } from '../folders/collections';
import type { ConnectorSource } from '../folders/connectors';
import type { TemplateSource } from '../folders/templates';

export interface BoardDirectory {
  id: string;
  name: string;
  kind?: string;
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

export interface BoardView {
  animate: (board: PlaitBoard, before: PlaitElement[], edited?: PlaitElement) => void;
  focus: (board: PlaitBoard, area: RectangleClient) => void;
  reveal: (board: PlaitBoard, added: PlaitElement[]) => void;
}

export interface CommandContext {
  board: PlaitBoard;
  currentBoardId: string | null;
  currentBoardName: string;
  boards: BoardDirectory[];
  isShared?: boolean;
  runElk: RunElk;
  view?: BoardView;
  templates?: TemplateSource;
  connectors?: ConnectorSource;
  collections?: CollectionsSource;
  getComments?: (boardId: string | null) => AssistantComments | null | undefined;
  readImage?: (board: PlaitBoard, url: string) => Promise<string>;
  onBoardSwitch?: (boardId: string) => Promise<BoardHandle | null> | BoardHandle | null;
  onBoardCreate?: (name: string) => Promise<BoardHandle> | BoardHandle;
  onBoardRename?: (boardId: string, name: string) => Promise<void>;
  confirmBoardDelete?: (board: BoardDirectory) => Promise<boolean>;
  onBoardDelete?: (boardId: string) => Promise<BoardDeleteResult | null> | BoardDeleteResult | null;
}

export interface CommandResult {
  output: string;
  exitCode: number;
  isHalfDone?: boolean;
  summary?: string;
  nextBoard?: BoardHandle;
  deletedBoardId?: string;
  renamedBoard?: { id: string; name: string };
  persistBoard?: boolean;
  images?: string[];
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
  refusalInChain?: CommandResult;
  run: Command;
}

export function succeed(output: string, extra: Partial<CommandResult> = {}): CommandResult {
  return { output, exitCode: 0, ...extra };
}

export function fail(message: string, summary?: string): CommandResult {
  return { output: `[error] ${message}`, exitCode: 1, summary };
}

export const NOT_IN_BOARD = fail('not in a board. Use cd <board> first.');

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
