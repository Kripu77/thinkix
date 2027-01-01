import type { CommandContext } from '../commands/command';
import { findPlace, placeFolders } from './collections';
import { comments } from './comments';
import { connectors } from './connectors';
import { splitPath, type Folder } from './folder';
import { templates } from './templates';

const FOLDERS: Record<string, Folder> = { comments, connectors, templates };

export function findFolder(reference: string): { name: string; folder: Folder; path: string[] } | null {
  const [name = '', ...path] = splitPath(reference);
  return Object.hasOwn(FOLDERS, name) ? { name, folder: FOLDERS[name], path } : null;
}

export function findAnyFolder(reference: string, ctx: CommandContext): { folder: Folder; path: string[] } | null {
  const place = findPlace(reference, ctx);
  return place ? { folder: placeFolders[place.kind], path: place.path } : findFolder(reference);
}
