import { arrange } from './arrange';
import type { CommandSpec } from './command';
import { cat, cp, grep, ls, rm, touch } from './elements';
import { frame } from './frame';
import { echo, mv, withEditing, withFolders, withRemoving } from './folders';
import { patch } from './patch';

const LIST_HELP = `${ls.help}
  ls /templates    list the templates
  ls -a       list all boards`;

const READ_HELP = `${cat.help}
  cat --image <element-id> [element-id ...]    see the pictures too`;

const COPY_HELP = `cp — duplicate an element, or put a template on the open board
Usage: cp <element-id>
  cp /templates/<group>/<name> <id>="new words" ...`;

export const boardCommands = {
  ls: withFolders({ ...ls, help: LIST_HELP }, 'list'),
  cat: withFolders({ ...cat, help: READ_HELP }, 'read'),
  touch,
  rm: withRemoving(rm),
  cp: withFolders({ ...cp, help: COPY_HELP }, 'copy'),
  mv,
  echo,
  patch: withEditing(patch),
  arrange,
  frame,
  grep: withFolders(grep, 'search'),
} satisfies Record<string, CommandSpec>;
