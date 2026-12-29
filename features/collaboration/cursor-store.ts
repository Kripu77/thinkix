import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEYS } from '@/shared/constants';

/** With more people than this online, names would cover the board. */
const MAX_NAMED_PEOPLE = 8;

export type CursorVisibility = 'names' | 'pointers' | 'hidden';

interface CursorStore {
  /** Null until the person picks one, so the size of the crowd decides. */
  shown: 'names' | 'pointers' | null;
  isHidden: boolean;
}

export const useCursorStore = create<CursorStore>()(
  persist((): CursorStore => ({ shown: null, isHidden: false }), { name: STORAGE_KEYS.CURSORS }),
);

export function chooseCursors(visibility: CursorVisibility): void {
  useCursorStore.setState(visibility === 'hidden' ? { isHidden: true } : { shown: visibility, isHidden: false });
}

export const toggleCursors = () => useCursorStore.setState(({ isHidden }) => ({ isHidden: !isHidden }));

/** How this person sees the others' cursors. Nobody else is told. */
export function useCursorVisibility(): CursorVisibility {
  const { shown, isHidden } = useCursorStore();
  const userCount = useOptionalYjsCollaboration()?.userCount ?? 1;
  if (isHidden) return 'hidden';
  return shown ?? (userCount > MAX_NAMED_PEOPLE ? 'pointers' : 'names');
}
