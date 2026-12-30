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
import { fail, pluralize } from './commands/command';
import type { RunToolOutput } from './result-types';

export interface RunOptions {
  board: PlaitBoard;
  currentBoardId: string | null;
  currentBoardName: string;
  currentBoardCreatedAt?: number;
  currentBoardUpdatedAt?: number;
  boards?: BoardDirectory[];
  isShared?: boolean;
  onBoardSwitch?: CommandContext['onBoardSwitch'];
  onBoardCreate?: CommandContext['onBoardCreate'];
  confirmBoardDelete?: CommandContext['confirmBoardDelete'];
  onBoardDelete?: CommandContext['onBoardDelete'];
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

async function runCommand(
  name: string,
  args: string[],
  context: CommandContext,
): Promise<CommandResult> {
  if (!Object.hasOwn(commands, name)) {
    return { output: `[error] ${name}: command not found\n${COMMAND_LIST}`, exitCode: 127 };
  }

  try {
    return await commands[name](args, context);
  } catch (err) {
    return fail(`execution failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function persist(
  board: BoardHandle,
  result: CommandResult,
  onBoardPersist: NonNullable<RunOptions['onBoardPersist']>,
): Promise<CommandResult> {
  try {
    if ((await onBoardPersist(board)) !== false) return result;
  } catch (err) {
    console.error('Failed to persist board after command:', err);
  }
  return {
    output: `${result.output}\n[error] the change is on the canvas but could not be saved`,
    exitCode: 1,
    summary: 'The change is on the board but couldn’t be saved',
  };
}

export async function executeRun(
  command: string,
  options: RunOptions,
): Promise<RunToolOutput> {
  const chain = parseChain(command);
  if (chain.length > 1 && chain.some((step) => parseCommand(step.command).name === 'rmdir')) {
    const { output, ...refusal } = fail(
      'rmdir: run it on its own, one board at a time. Nothing in this command was run.',
      'A board can only be deleted on its own',
    );
    return { type: 'run-result', text: output, ...refusal };
  }

  const outputs: string[] = [];
  const images: string[] = [];

  let board = options.board;
  let boardId = options.currentBoardId;
  let boardName = options.currentBoardName;
  let createdAt = options.currentBoardCreatedAt ?? Date.now();
  let updatedAt = options.currentBoardUpdatedAt ?? Date.now();
  let boards = (!options.isShared && options.boards) || [];
  let result = fail('no command provided');
  let changeCount = 0;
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
      isShared: options.isShared,
      onBoardSwitch: options.onBoardSwitch,
      onBoardCreate: options.onBoardCreate,
      confirmBoardDelete: options.confirmBoardDelete,
      onBoardDelete: options.onBoardDelete,
    });

    images.push(...(result.images ?? []));
    if (result.nextBoard) {
      ({ board, id: boardId, name: boardName, createdAt, updatedAt } = result.nextBoard);
    }
    if (result.deletedBoardId) {
      const { deletedBoardId } = result;
      boards = boards.filter(({ id }) => id !== deletedBoardId);
    }
    syncCurrentBoard();

    if (result.persistBoard) changeCount++;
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

  const { exitCode, persistBoard } = result;
  const summary = persistBoard && changeCount > 1
    ? `${result.summary}, plus ${pluralize(changeCount - 1, 'more change')}`
    : result.summary;
  return {
    type: 'run-result',
    text: outputs.join('\n') || result.output,
    exitCode,
    summary,
    images: images.length > 0 ? images : undefined,
  };
}
