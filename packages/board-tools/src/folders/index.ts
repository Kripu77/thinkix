import type { CommandContext } from '../commands/command';
import { comments } from './comments';
import { connectors } from './connectors';
import { splitPath, type Folder } from './folder';
import { findPlace, loadPlaces } from './places';
import { templates } from './templates';

const FOLDERS: Record<string, Folder> = { comments, connectors, templates };

export function findFolder(reference: string): { name: string; folder: Folder; path: string[] } | null {
  const [name = '', ...path] = splitPath(reference);
  return Object.hasOwn(FOLDERS, name) ? { name, folder: FOLDERS[name], path } : null;
}

export async function findAnyFolder(reference: string, ctx: CommandContext): Promise<{ folder: Folder; path: string[] } | null> {
  const place = findPlace(reference, ctx);
  if (!place) return findFolder(reference);
  const { placeFolders } = await loadPlaces();
  return { folder: placeFolders[place.kind], path: place.path };
}
