import type { CommandContext, CommandResult } from '../commands/command';

export const splitPath = (reference: string) => reference.split('/').filter((part) => part && part !== '.');

export interface Folder {
  list: (path: string[], ctx: CommandContext) => Promise<CommandResult>;
  read: (path: string[], ctx: CommandContext) => Promise<CommandResult>;
  search: (path: string[], ctx: CommandContext, words: string[]) => Promise<CommandResult>;
  append: (path: string[], ctx: CommandContext, text: string) => Promise<CommandResult>;
  move: (from: string[], ctx: CommandContext, to: string[]) => Promise<CommandResult>;
  copy: (path: string[], ctx: CommandContext, words: string[]) => Promise<CommandResult>;
}
