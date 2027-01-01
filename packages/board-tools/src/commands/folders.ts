import { findAnyFolder, findFolder } from '../folders';
import { findPlace, isTagging, loadPlaces } from '../folders/places';
import { formatBoardPath, resolveBoard, trimSlashes } from './boards';
import { fail, NOT_IN_BOARD, succeed, type CommandContext, type CommandResult, type CommandSpec } from './command';

export async function refuseWithReason(label: string, run: () => Promise<CommandResult>, summary?: string): Promise<CommandResult> {
  try {
    return await run();
  } catch (error) {
    return fail(`${label}: ${error instanceof Error ? error.message : String(error)}`, summary);
  }
}

export const organize = (label: string, run: () => Promise<CommandResult>) => refuseWithReason(label, run, 'Organising your boards didn’t work');

type IsForPlaces = (args: string[], ctx: CommandContext) => boolean;

function withPlaces(command: CommandSpec, isForPlaces: IsForPlaces, act: 'editPlace' | 'removePlace'): CommandSpec {
  return {
    ...command,
    needsBoard: false,
    run(args, ctx) {
      if (isForPlaces(args, ctx)) return organize(args[0], async () => (await loadPlaces())[act](args, ctx));
      return ctx.currentBoardId ? command.run(args, ctx) : NOT_IN_BOARD;
    },
  };
}

const startsInPlace: IsForPlaces = ([reference], ctx) => findPlace(reference, ctx) !== null;

export const withRemoving = (command: CommandSpec) => withPlaces(command, startsInPlace, 'removePlace');
export const withEditing = (command: CommandSpec) =>
  withPlaces(command, (args, ctx) => startsInPlace(args, ctx) || isTagging(args, ctx), 'editPlace');

export function withFolders(command: CommandSpec, action: 'list' | 'read' | 'search' | 'copy'): CommandSpec {
  return {
    ...command,
    needsBoard: false,
    async run(args, ctx) {
      const words = args.filter((arg) => !/^(-\w+|\.)$/.test(arg));
      const reference = (action === 'copy' ? words.shift() : words.pop()) ?? '';
      const target = await findAnyFolder(reference, ctx);
      const isWord = action === 'search' && (words.length === 0 || !reference.includes('/'));
      if (!target || isWord) return command.needsBoard && !ctx.currentBoardId ? NOT_IN_BOARD : command.run(args, ctx);
      if ((action === 'list' || action === 'read') && words.length > 0) return fail(`${reference}: one path at a time, with nothing before it`);

      const { folder, path } = target;
      return refuseWithReason(reference, () => folder[action](path, ctx, words));
    },
  };
}

export const echo: CommandSpec = {
  help: `echo — add text to the end of a file in a folder
Usage: echo "text" >> <path>
Example:
  echo "Done, I moved it." >> comments/<board-id>/<comment-id>`,
  minArgs: 1,
  run(args, ctx) {
    const line = args.join(' ');
    const end = line.lastIndexOf('>');
    const isAdding = line[end - 1] === '>';
    const reference = line.slice(end + 1).trim();
    const text = line.slice(0, isAdding ? end - 1 : Math.max(end, 0));
    const target = end >= 0 && findFolder(reference);
    if (!target) return fail('echo: say where the text goes: echo "text" >> comments/<board-id>/<comment-id>');
    if (!isAdding) return fail(`echo: ${reference}: use >> to add text, nothing here can be overwritten`);
    if (!text.trim()) return fail('echo: there is no text to add');
    return refuseWithReason(reference, () => target.folder.append(target.path, ctx, text.trim()));
  },
};

async function renameBoard([reference, newPath]: string[], ctx: CommandContext): Promise<CommandResult> {
  const resolution = resolveBoard('mv', [reference], ctx.boards);
  if ('error' in resolution) return resolution.error;
  const newName = trimSlashes(newPath);
  if (!newName) return fail('mv: the board needs a name');
  if (!ctx.onBoardRename) return fail('mv: rename a board in a call of its own');
  const { id, name } = resolution.board;
  await ctx.onBoardRename(id, newName);
  return succeed(`Renamed ${formatBoardPath(name)} to ${formatBoardPath(newName)}`, {
    summary: `Renamed the board “${name}” to “${newName}”`,
    renamedBoard: { id, name: newName },
  });
}

function isForPlaces(args: string[], ctx: CommandContext): boolean {
  const target = args.at(-1) ?? '';
  const isIntoPlace = Boolean(ctx.collections) && (target === '/' || findPlace(target, ctx) !== null);
  return isIntoPlace || args.some((reference) => findPlace(reference, ctx)?.path.length);
}

export const mv: CommandSpec = {
  help: `mv — rename a board, or move something between folders
Usage: mv "/Old name/" "/New name/"
  mv <path> <folder>
Examples:
  mv comments/<board-id>/<comment-id> comments/<board-id>/resolved/    resolve a comment
  mv comments/<board-id>/resolved/<comment-id> comments/<board-id>/    reopen it`,
  minArgs: 2,
  run(args, ctx) {
    const [from, to] = args.map(findFolder);
    if (!from && !to && isForPlaces(args, ctx)) return organize('mv', async () => (await loadPlaces()).movePlaces(args, ctx));
    if (args.length > 2) return fail('mv: move one thing at a time');
    if (!from && !to) return renameBoard(args, ctx);
    if (!from || !to || from.name !== to.name) return fail('mv: both paths must be in the same folder, like comments/');
    return refuseWithReason(args[0], () => from.folder.move(from.path, ctx, to.path));
  },
};
