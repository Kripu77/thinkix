import { arrange } from './arrange';
import { cd, mkdir, pwd, rmdir } from '@/features/agent/tools/commands/boards';
import { fail, succeed, type Command, type CommandSpec } from './command';
import { cat, cp, grep, ls, rm, select, touch } from './elements';
import { frame } from './frame';
import { echo, mv, withFolders } from './folders';
import { patch } from './patch';

export type {
  BoardDirectory,
  BoardHandle,
  CommandContext,
  CommandResult,
} from './command';

const specs: Record<string, CommandSpec> = {
  ls: withFolders(ls, 'list'),
  cd,
  pwd,
  cat: withFolders(cat, 'read'),
  touch,
  mkdir,
  rm,
  rmdir,
  cp: withFolders(cp, 'copy'),
  mv,
  echo,
  patch,
  arrange,
  select,
  frame,
  grep: withFolders(grep, 'search'),
};

function toCommand(name: string, { help, minArgs = 0, needsBoard, reachesOtherBoards, run }: CommandSpec): Command {
  return (args, ctx) => {
    if (args.length < minArgs || args.includes('--help') || args.includes('-h')) {
      return succeed(help, { summary: 'Checked how to do that' });
    }
    if (needsBoard && !ctx.currentBoardId) {
      return fail(`${name}: not in a board. Use cd <board> first.`);
    }
    if (reachesOtherBoards && ctx.isShared) {
      return fail(
        `${name}: This board is shared, so only this board can be reached until the person leaves the room.`,
        'Other boards are out of reach while this one is shared',
      );
    }
    return run(args, ctx);
  };
}

export const commands: Record<string, Command> = Object.fromEntries(
  Object.entries(specs).map(([name, spec]) => [name, toCommand(name, spec)]),
);

export const COMMAND_LIST = `Available commands: ${Object.keys(specs).join(', ')}
Use <command> --help for usage.`;
