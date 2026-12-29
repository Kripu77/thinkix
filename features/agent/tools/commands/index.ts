import { cd, mkdir, pwd, rmdir } from './boards';
import { fail, succeed, type Command, type CommandSpec } from './command';
import { cat, cp, grep, ls, rm, select, touch, write } from './elements';
import { patch } from './patch';

export type {
  BoardDirectory,
  BoardHandle,
  CommandContext,
  CommandResult,
} from './command';

const specs: Record<string, CommandSpec> = {
  ls,
  cd,
  pwd,
  cat,
  touch,
  mkdir,
  rm,
  rmdir,
  cp,
  patch,
  write,
  select,
  grep,
};

function toCommand(name: string, { help, minArgs = 0, needsBoard, run }: CommandSpec): Command {
  return (args, ctx) => {
    if (args.length < minArgs || args.includes('--help') || args.includes('-h')) {
      return succeed(help, { summary: `${name} help` });
    }
    if (needsBoard && !ctx.currentBoardId) {
      return fail(`${name}: not in a board`, '. Use cd <board> first.');
    }
    return run(args, ctx);
  };
}

export const commands: Record<string, Command> = Object.fromEntries(
  Object.entries(specs).map(([name, spec]) => [name, toCommand(name, spec)]),
);

export const COMMAND_LIST = `Available commands: ${Object.keys(specs).join(', ')}
Use <command> --help for usage.`;
