import type { PlaitBoard } from '@plait/core';
import { parseChain, parseCommand } from './chain-parser';
import {
  commands,
  COMMAND_LIST,
  type BoardDirectory,
  type BoardHandle,
  type CommandResult,
  type CommandContext,
} from './commands';
import type { RunToolOutput } from './result-types';

export interface RunOptions {
  board: PlaitBoard;
  currentBoardId: string | null;
  currentBoardName: string;
  currentBoardCreatedAt?: number;
  currentBoardUpdatedAt?: number;
  boards?: BoardDirectory[];
  onBoardSwitch?: CommandContext['onBoardSwitch'];
  onBoardCreate?: CommandContext['onBoardCreate'];
  onBoardDelete?: CommandContext['onBoardDelete'];
  /** Resolves to false when the board could not be saved. */
  onBoardPersist?: (board: BoardHandle) => Promise<boolean | void> | boolean | void;
}

function upsertBoardDirectory(
  boards: BoardDirectory[],
  nextBoard: BoardDirectory,
): BoardDirectory[] {
  return boards.some((board) => board.id === nextBoard.id)
    ? boards.map((board) => (board.id === nextBoard.id ? nextBoard : board))
    : [...boards, nextBoard];
}

function errorResult(message: string, exitCode = 1, details = ''): CommandResult {
  return {
    output: `[error] ${message}${details}`,
    exitCode,
    kind: 'error',
    summary: message,
  };
}

async function runCommand(
  name: string,
  args: string[],
  context: CommandContext,
): Promise<CommandResult> {
  if (!Object.hasOwn(commands, name)) {
    return errorResult(`${name}: command not found`, 127, `\n${COMMAND_LIST}`);
  }

  try {
    return await commands[name](args, context);
  } catch (err) {
    return errorResult(`execution failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function persist(
  board: BoardHandle,
  result: CommandResult,
  onBoardPersist: NonNullable<RunOptions['onBoardPersist']>,
): Promise<CommandResult> {
  const saveError = 'the change is on the canvas but could not be saved';
  try {
    if ((await onBoardPersist(board)) !== false) return result;
  } catch (err) {
    console.error('Failed to persist board after command:', err);
  }
  return {
    ...errorResult(saveError),
    output: `${result.output}\n[error] ${saveError}`,
  };
}

export async function executeRun(
  command: string,
  options: RunOptions,
): Promise<RunToolOutput> {
  const start = performance.now();
  const chain = parseChain(command);
  const outputs: string[] = [];

  let board = options.board;
  let boardId = options.currentBoardId;
  let boardName = options.currentBoardName;
  let createdAt = options.currentBoardCreatedAt ?? Date.now();
  let updatedAt = options.currentBoardUpdatedAt ?? Date.now();
  let boards = options.boards ?? [];
  let result = errorResult('no command provided');
  let previousOperator: (typeof chain)[number]['operator'] = null;

  const syncCurrentBoard = () => {
    if (!boardId) return;
    boards = upsertBoardDirectory(boards, {
      id: boardId,
      name: boardName,
      elementCount: board.children.length,
    });
  };
  syncCurrentBoard();

  for (const step of chain) {
    const isSkipped =
      (previousOperator === '&&' && result.exitCode !== 0) ||
      (previousOperator === '||' && result.exitCode === 0);
    previousOperator = step.operator;
    if (isSkipped) continue;

    const { name, args } = parseCommand(step.command);
    result = await runCommand(name, args, {
      board,
      currentBoardId: boardId,
      currentBoardName: boardName,
      boards,
      onBoardSwitch: options.onBoardSwitch,
      onBoardCreate: options.onBoardCreate,
      onBoardDelete: options.onBoardDelete,
    });

    if (result.nextBoard) {
      ({ board, id: boardId, name: boardName, createdAt, updatedAt } = result.nextBoard);
    }
    if (result.deletedBoardId) {
      const { deletedBoardId } = result;
      boards = boards.filter(({ id }) => id !== deletedBoardId);
    }
    syncCurrentBoard();

    if (result.persistBoard && boardId && options.onBoardPersist) {
      result = await persist(
        { board, id: boardId, name: boardName, createdAt, updatedAt },
        result,
        options.onBoardPersist,
      );
      updatedAt = Date.now();
    }

    if (step.operator !== '|') outputs.push(result.output);
  }

  const { exitCode, data } = result;
  return {
    type: 'run-result',
    text: outputs.join('\n') || result.output,
    exitCode,
    durationMs: performance.now() - start,
    kind: result.kind ?? (exitCode === 0 ? 'info' : 'error'),
    summary: result.summary ?? (result.output.split('\n')[0].trim() || 'Command complete'),
    data,
  };
}
