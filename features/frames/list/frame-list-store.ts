import { create } from 'zustand';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useFrames } from '../use-frames';

interface FrameListStore {
  isOpen: boolean | null;
}

export const useFrameListStore = create<FrameListStore>(() => ({ isOpen: null }));

export const FRAME_LIST_BUTTON_ID = 'frame-list-button';

export const setFrameListOpen = (isOpen: boolean) => useFrameListStore.setState({ isOpen });

export function useIsFrameListOpen(): boolean {
  const { isOpen } = useFrameListStore();
  const { isMobile } = useBoardState().state;
  const hasFrames = useFrames().length > 0;
  return isOpen ?? (!isMobile && hasFrames);
}
