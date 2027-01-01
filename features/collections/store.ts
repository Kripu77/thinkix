import type { CollectionColor, CollectionIcon } from '@thinkix/collections';
import { create } from 'zustand';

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

export const useLibrary = create<Library>(() => ({ isOpen: false, ...AT_HOME, ...NONE_PICKED }));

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
