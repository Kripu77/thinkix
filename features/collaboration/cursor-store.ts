import { create } from 'zustand';

export type CursorVisibility = 'names' | 'pointers' | 'hidden';

interface CursorStore {
  visibility: CursorVisibility;
  setVisibility: (visibility: CursorVisibility) => void;
  /** Hides the cursors, or brings them back. */
  toggle: () => void;
}

export const useCursorStore = create<CursorStore>((set) => ({
  visibility: 'names',
  setVisibility: (visibility) => set({ visibility }),
  toggle: () => set(({ visibility }) => ({ visibility: visibility === 'hidden' ? 'names' : 'hidden' })),
}));
