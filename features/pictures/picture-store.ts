import { create } from 'zustand';

interface PictureStore {
  shownIds: ReadonlySet<string>;
}

export const usePictureStore = create<PictureStore>(() => ({ shownIds: new Set() }));

export function showCard(id: string): () => void {
  usePictureStore.setState(({ shownIds }) => ({ shownIds: new Set([...shownIds, id]) }));
  return () => usePictureStore.setState(({ shownIds }) => ({ shownIds: new Set([...shownIds].filter((shown) => shown !== id)) }));
}
