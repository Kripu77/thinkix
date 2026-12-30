import { boardCommands } from '@thinkix/board-tools/commands';
import type { CommandSpec } from '@thinkix/board-tools/commands/command';
import { cd, mkdir, pwd, rmdir } from './boards';
import { select } from './select';

const { ls, cat, touch, rm, cp, mv, echo, patch, arrange, frame, grep } = boardCommands;

export const commands: Record<string, CommandSpec> = {
  ls,
  cd,
  pwd,
  cat,
  touch,
  mkdir,
  rm,
  rmdir,
  cp,
  mv,
  echo,
  patch,
  arrange,
  select,
  frame,
  grep,
};
