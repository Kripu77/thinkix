import { COLLECTION_WORDS, type CollectionsDoc, type CollectionsState } from '@thinkix/collections';
import type { CommandContext } from '../commands/command';
import { splitPath } from './folder';

export interface CollectionsSource {
  read: () => Promise<CollectionsState>;
  change: <Result>(words: string, apply: (doc: CollectionsDoc) => Result) => Promise<Result | undefined>;
}

export type Kind = 'collections' | 'tags';

export interface Place {
  kind: Kind;
  path: string[];
}

export const NOUNS = { collections: COLLECTION_WORDS.one, tags: 'tag' };

const isKind = (name: string): name is Kind => Object.hasOwn(NOUNS, name);

export function findPlace(reference: string, { collections }: CommandContext): Place | null {
  const [kind = '', ...path] = splitPath(reference);
  return collections && isKind(kind) ? { kind, path } : null;
}

export const isPlacePath = (reference: string) => isKind(splitPath(reference)[0] ?? '');

export function organises(name: string, args: string[]): boolean {
  const isInPlace = (arg = '') => isPlacePath(arg) && (/^[^/]+\/$/.test(arg) || splitPath(arg).length > 1);
  if (name === 'patch') return isInPlace(args[0]) || args.some((arg) => arg.startsWith('tags='));
  if (name === 'rm') return isInPlace(args[0]);
  return (name === 'mkdir' || name === 'mv') && (args.some(isInPlace) || (name === 'mv' && args.at(-1) === '/'));
}

export const isTagging = ([reference, ...assignments]: string[], ctx: CommandContext) =>
  Boolean(ctx.collections) && (reference.startsWith('/') || assignments.some((assignment) => assignment.startsWith('tags=')));

export const loadPlaces = () => import('./collections');
