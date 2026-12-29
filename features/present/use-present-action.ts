import { useBoard } from '@plait-board/react-board';
import { getSelectedElements } from '@plait/core';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { isFrame } from '@thinkix/frames';
import { useBoardItems } from '@/features/board/hooks/use-board-items';
import { startPresenting } from './present-store';

interface PresentAction {
  label: 'Present' | 'Follow';
  hint: string;
  isReady: boolean;
  run: () => void;
}

/** What Present does now: follows whoever presents already, or starts from the selected frame or the first one. */
export function usePresentAction(): PresentAction {
  const board = useBoard();
  const hasFrames = useBoardItems().some(isFrame);
  const { presenters = [], setFollowing } = useOptionalYjsCollaboration() ?? {};
  const [leader] = presenters;

  if (leader && setFollowing) {
    return {
      label: 'Follow',
      hint: `Follow ${leader.name}`,
      isReady: true,
      run: () => setFollowing(leader.presenting.startedAt),
    };
  }
  return {
    label: 'Present',
    hint: hasFrames ? 'Present' : 'Draw a frame first, with F',
    isReady: hasFrames,
    run: () => startPresenting(board, getSelectedElements(board).find(isFrame)?.id),
  };
}
