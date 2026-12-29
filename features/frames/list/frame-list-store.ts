import { isFrame } from '@thinkix/plait-utils';
import { create } from 'zustand';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useBoardItems } from '@/features/board/hooks/use-board-items';

interface FrameListStore {
  isOpen: boolean | null;
}

export const useFrameListStore = create<FrameListStore>(() => ({ isOpen: null }));

export const FRAME_LIST_BUTTON_ID = 'frame-list-button';

export const setFrameListOpen = (isOpen: boolean) => useFrameListStore.setState({ isOpen });

export function useIsFrameListOpen(): boolean {
  const { isOpen } = useFrameListStore();
  const { isMobile } = useBoardState().state;
  const items = useBoardItems();
  return isOpen ?? (!isMobile && items.some(isFrame));
}
