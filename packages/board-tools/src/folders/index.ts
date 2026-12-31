import { comments } from './comments';
import { connectors } from './connectors';
import type { Folder } from './folder';
import { templates } from './templates';

const FOLDERS: Record<string, Folder> = { comments, connectors, templates };

export function findFolder(reference: string): { name: string; folder: Folder; path: string[] } | null {
  const [name = '', ...path] = reference.split('/').filter((part) => part && part !== '.');
  return Object.hasOwn(FOLDERS, name) ? { name, folder: FOLDERS[name], path } : null;
}
