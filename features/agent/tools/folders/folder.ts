import type { CommandContext, CommandResult } from '../commands/command';

/**
 * Something other than boards that the commands can reach by path.
 * `path` holds what follows the folder's name. Throw an Error to refuse, with the reason as its message.
 */
export interface Folder {
  list: (path: string[], ctx: CommandContext) => Promise<CommandResult>;
  read: (path: string[], ctx: CommandContext) => Promise<CommandResult>;
  search: (path: string[], ctx: CommandContext, pattern: string) => Promise<CommandResult>;
  append: (path: string[], ctx: CommandContext, text: string) => Promise<CommandResult>;
  move: (from: string[], ctx: CommandContext, to: string[]) => Promise<CommandResult>;
}
