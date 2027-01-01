import type { CollectionColor, CollectionIcon, CollectionsState } from '@thinkix/collections';
import type { Landing } from '@thinkix/storage/pictures';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Look {
  icon: CollectionIcon;
  color: CollectionColor;
}

export interface NewCollection extends Partial<Look> {
  place: 'tile' | 'pill';
  boardIds: string[];
}

interface Opener {
  opener: Element;
  point?: { x: number; y: number };
}

export interface PanelPlace extends Opener {
  onClose: () => unknown;
}

export type Panel = Opener &
  (
    | { kind: 'boards' }
    | { kind: 'new-board'; collectionId?: string }
    | { kind: 'board' | 'delete-board'; boardId: string }
    | { kind: 'collection'; collectionId: string }
    | { kind: 'move' | 'tag'; boardIds: string[] }
    | { kind: 'look'; collectionId?: string; look?: Look }
    | { kind: 'edit-tag'; tagId: string }
  );

export type Renaming = { boardId: string } | { collectionId: string; place: 'tile' | 'lead' };

export interface Flight {
  boardId: string;
  from?: Box;
  picture?: string;
  isToBoard?: boolean;
  isToFit?: boolean;
  landing?: Landing;
}

interface Library {
  isOpen: boolean;
  view?: string;
  query: string;
  tagIds: string[];
  pickedIds: string[];
  lastPickedId?: string;
  panel?: Panel;
  renaming?: Renaming;
  making?: NewCollection;
  flight?: Flight;
}

const AT_HOME = { view: undefined, query: '', tagIds: [] };
export const NONE_PICKED = { pickedIds: [], lastPickedId: undefined };

export const useLibrary = create<Library>()(
  persist((): Library => ({ isOpen: false, ...AT_HOME, ...NONE_PICKED }), {
    name: 'thinkix:boards-page',
    storage: createJSONStorage(() => sessionStorage),
    partialize: ({ isOpen, flight, view, query, tagIds }) => ({ isOpen: isOpen && !flight?.isToBoard, view, query, tagIds }),
    skipHydration: true,
  }),
);

export const setLibrary = useLibrary.setState;
export const openPanel = (panel: Panel) => setLibrary({ panel });
export const closePanel = () => setLibrary({ panel: undefined });
export const clearPicked = () => setLibrary(NONE_PICKED);
export const showView = (view?: string) => setLibrary({ ...AT_HOME, ...NONE_PICKED, view });
export const clearSearch = () => setLibrary({ query: '', tagIds: [] });

export const togglePicked = (id: string) =>
  setLibrary(({ pickedIds }) => ({
    pickedIds: pickedIds.includes(id) ? pickedIds.filter((picked) => picked !== id) : [...pickedIds, id],
    lastPickedId: id,
  }));

export const toggleTag = (id: string) =>
  setLibrary(({ tagIds }) => ({ tagIds: tagIds.includes(id) ? tagIds.filter((tagId) => tagId !== id) : [...tagIds, id] }));

function findSubject(panel: Panel): string | undefined {
  if (panel.kind === 'edit-tag') return panel.tagId;
  return panel.kind === 'collection' || panel.kind === 'look' ? panel.collectionId : undefined;
}

// Another tab or device may have deleted what is shown here.
export function forgetMissing({ collections, tags }: CollectionsState): void {
  const ids = new Set([...collections, ...tags].map(({ id }) => id));
  const isHere = (id?: string) => id === undefined || ids.has(id);
  setLibrary(({ view, tagIds, panel }) => ({
    view: isHere(view) ? view : undefined,
    tagIds: tagIds.every(isHere) ? tagIds : tagIds.filter(isHere),
    panel: panel && isHere(findSubject(panel)) ? panel : undefined,
  }));
}
