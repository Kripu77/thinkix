import { useEffect, useMemo } from 'react';
import { readBoardPage, useBoardStore, useListVersion, type BoardCursor } from '@thinkix/storage';
import { useCollections } from '@thinkix/storage/collections';
import { NO_COLLECTIONS, type Collection, type CollectionsState } from '@thinkix/collections';
import { usePages, type Page } from '@thinkix/ui/lib/use-pages';
import { useSyncStore } from '@/features/sync/sync-store';
import { useSyncing } from '@/features/sync/use-syncing';
import { describeProblem } from '@/features/sync/words';
import { useLibrary } from './store';

const PAGE_SIZE = 24;
const NO_BOARDS: never[] = [];

export interface ListedBoard {
  id: string;
  name: string;
  updatedAt?: number;
}

export const useSavedCollections = () => useCollections() ?? NO_COLLECTIONS;

const toWords = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);

function createFilter({ collections, tags, collectionOf, tagsOf }: CollectionsState, view: string | undefined, query: string, tagIds: string[]) {
  const words = toWords(query);
  const names = new Map([...collections, ...tags].map(({ id, name }) => [id, name]));
  const wantedView = names.has(view ?? '') ? view : undefined;
  const wantedTagIds = tagIds.filter((id) => names.has(id));
  return ({ id, name }: ListedBoard) => {
    const collectionId = collectionOf.get(id);
    const ownTags = tagsOf.get(id) ?? [];
    if (words.length === 0 && wantedView && collectionId !== wantedView) return false;
    if (!wantedTagIds.every((tagId) => ownTags.includes(tagId))) return false;
    const text = [name, names.get(collectionId ?? ''), ...ownTags.map((tagId) => names.get(tagId))].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  };
}

export const useCloudBoards = (): ListedBoard[] => useSyncStore(({ isOn, cloudBoards }) => (isOn ? cloudBoards : NO_BOARDS));

export function useFindProblem() {
  const { isOn, marks } = useSyncing();
  return ({ id, name }: ListedBoard) => {
    const problem = isOn ? marks.find(({ boardId }) => boardId === id)?.problem : undefined;
    return problem && describeProblem(problem, name);
  };
}

export function useShownBoards(state: CollectionsState) {
  const view = useLibrary((library) => library.view);
  const query = useLibrary((library) => library.query);
  const tagIds = useLibrary((library) => library.tagIds);
  const cloudBoards = useCloudBoards();
  const version = useListVersion();
  const isWanted = useMemo(() => createFilter(state, view, query, tagIds), [state, view, query, tagIds]);

  useEffect(() => {
    if (version) void useBoardStore.getState().refreshBoards();
  }, [version]);

  const local = usePages<ListedBoard, BoardCursor>({
    key: ['boards', view, query, tagIds],
    readPage: (cursor) => readBoardPage(PAGE_SIZE, cursor, isWanted),
    version: useMemo(() => version && { version, isWanted }, [version, isWanted]),
  });
  const pages = useMemo(
    () => (local.hasMore ? local : { ...local, items: [...local.items, ...cloudBoards.filter(isWanted)] }),
    [local, cloudBoards, isWanted],
  );
  const readAllIds = async () => {
    const all = await readBoardPage(Number.MAX_SAFE_INTEGER, undefined, isWanted);
    return [...all.items, ...cloudBoards.filter(isWanted)].map(({ id }) => id);
  };
  return { pages, readAllIds, isWanted };
}

export function useCollectionPages(state: CollectionsState) {
  const { collections } = state;
  const readPage = async (after?: string): Promise<Page<Collection, string>> => {
    const from = collections.findIndex(({ id }) => id === after) + 1;
    const items = collections.slice(from, from + PAGE_SIZE);
    return { items, next: from + PAGE_SIZE < collections.length ? items.at(-1)?.id : undefined };
  };
  return usePages({ key: ['collections'], readPage, version: collections });
}

export function useBoardsByCollection({ collectionOf }: CollectionsState): Map<string, ListedBoard[]> {
  const boards = useBoardStore((store) => store.boards);
  const cloudBoards = useCloudBoards();
  return useMemo(() => {
    const newest = [...boards].sort((a, b) => b.updatedAt - a.updatedAt);
    const grouped = new Map<string, ListedBoard[]>();
    for (const board of [...newest, ...cloudBoards]) {
      const collectionId = collectionOf.get(board.id);
      if (collectionId) grouped.set(collectionId, [...(grouped.get(collectionId) ?? []), board]);
    }
    return grouped;
  }, [boards, cloudBoards, collectionOf]);
}
