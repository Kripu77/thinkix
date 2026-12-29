import { comments } from './comments';
import type { Folder } from './folder';

const FOLDERS: Record<string, Folder> = { comments };

export function findFolder(reference: string): { name: string; folder: Folder; path: string[] } | null {
  const [name = '', ...path] = reference.split('/').filter((part) => part && part !== '.');
  return Object.hasOwn(FOLDERS, name) ? { name, folder: FOLDERS[name], path } : null;
}
