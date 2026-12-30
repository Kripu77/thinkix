import { parseChain, parseCommand } from './chain-parser';
import {
  fail,
  NOT_IN_BOARD,
  pluralize,
  succeed,
  type BoardDirectory,
  type BoardHandle,
  type CommandContext,
  type CommandResult,
  type CommandSpec,
} from './commands/command';
import type { RunToolOutput } from './result-types';

export interface RunOptions extends Omit<CommandContext, 'boards'> {
  commands: Record<string, CommandSpec>;
  boards?: BoardDirectory[];
  currentBoardCreatedAt?: number;
  currentBoardUpdatedAt?: number;
  maxDuration?: number;
  onBoardPersist?: (board: BoardHandle) => Promise<boolean | void> | boolean | void;
}

function upsertBoardDirectory(
  boards: BoardDirectory[],
  nextBoard: BoardDirectory,
): BoardDirectory[] {
  return boards.some((board) => board.id === nextBoard.id)
    ? boards.map((board) => (board.id === nextBoard.id ? { ...board, ...nextBoard } : board))
    : [...boards, nextBoard];
}

async function attempt(run: () => ReturnType<CommandSpec['run']>): Promise<CommandResult> {
  try {
    return await run();
  } catch (err) {
    return fail(`execution failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function refuseUnknown(names: string[], commands: RunOptions['commands']): RunToolOutput | undefined {
  const unknown = names.find((name) => !Object.hasOwn(commands, name));
  if (unknown === undefined) return undefined;
  const text = `[error] ${unknown}: command not found, so nothing was run
Available commands: ${Object.keys(commands).join(', ')}
Use <command> --help for usage.`;
  return { type: 'run-result', text, exitCode: 127 };
}

async function runCommand(
  name: string,
  args: string[],
  { commands, ...context }: CommandContext & Pick<RunOptions, 'commands'>,
): Promise<CommandResult> {
  const { help, minArgs = 0, needsBoard, reachesOtherBoards, run } = commands[name];
  if (args.length < minArgs || args.includes('--help') || args.includes('-h')) {
    return succeed(help, { summary: 'Checked how to do that' });
  }
  if (needsBoard && !context.currentBoardId) {
    return NOT_IN_BOARD;
  }
  if (reachesOtherBoards && context.isShared) {
    return fail(
      `${name}: This board is shared, so only this board can be reached until the person leaves the room.`,
      'Other boards are out of reach while this one is shared',
    );
  }

  const { children } = context.board;
  const result = await attempt(() => run(args, context));
  const isHalfDone = result.exitCode !== 0 && !result.persistBoard && context.board.children !== children;
  return isHalfDone ? { ...result, isHalfDone } : result;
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
  const names = chain.map(({ command: step }) => parseCommand(step).name);
  const refusal = refuseUnknown(names, options.commands);
  if (refusal) return refusal;
  const refusals = names.flatMap((name) => options.commands[name].refusalInChain ?? []);
  if (chain.length > 1 && refusals.length > 0) {
    const [{ output, exitCode, summary }] = refusals;
    return { type: 'run-result', text: output, exitCode, summary };
  }

  const startedAt = Date.now();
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
    if (options.maxDuration && Date.now() - startedAt > options.maxDuration) {
      const text = `${outputs.join('\n')}\n[error] stopped here, because this took too long. Run fewer commands in one call.`;
      return { type: 'run-result', text, exitCode: 1, isHalfDone: true };
    }

    const { name, args } = parseCommand(step.command);
    result = await runCommand(name, args, {
      ...options,
      board,
      currentBoardId: boardId,
      currentBoardName: boardName,
      boards,
    });

    images.push(...(result.images ?? []));
    if (result.nextBoard) {
      ({ board, id: boardId, name: boardName, createdAt, updatedAt } = result.nextBoard);
    }
    if (result.deletedBoardId) {
      const { deletedBoardId } = result;
      boards = boards.filter(({ id }) => id !== deletedBoardId);
    }
    if (result.renamedBoard) {
      const { renamedBoard } = result;
      boards = boards.map((entry) => (entry.id === renamedBoard.id ? { ...entry, ...renamedBoard } : entry));
      if (boardId === renamedBoard.id) boardName = renamedBoard.name;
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
    if (result.isHalfDone) break;
  }

  const { exitCode, persistBoard, isHalfDone } = result;
  const summary = persistBoard && changeCount > 1
    ? `${result.summary}, plus ${pluralize(changeCount - 1, 'more change')}`
    : result.summary;
  return {
    type: 'run-result',
    text: outputs.join('\n') || result.output,
    exitCode,
    summary,
    ...(isHalfDone && { isHalfDone }),
    images: images.length > 0 ? images : undefined,
  };
}
