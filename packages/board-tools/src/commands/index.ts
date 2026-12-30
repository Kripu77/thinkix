import { arrange } from './arrange';
import type { CommandSpec } from './command';
import { cat, cp, grep, ls, rm, touch } from './elements';
import { frame } from './frame';
import { echo, mv, withFolders } from './folders';
import { patch } from './patch';

export const boardCommands = {
  ls: withFolders(ls, 'list'),
  cat: withFolders(cat, 'read'),
  touch,
  rm,
  cp: withFolders(cp, 'copy'),
  mv,
  echo,
  patch,
  arrange,
  frame,
  grep: withFolders(grep, 'search'),
} satisfies Record<string, CommandSpec>;
