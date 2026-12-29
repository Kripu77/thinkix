import type { CommentPlace } from '@thinkix/collaboration/comments';
import { useAgentStore } from '@/features/agent/agent-store';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { DEFAULT_TOOL } from '@/shared/constants';
import { useCommentStore } from './comment-store';

export function useCommentMode() {
  const { state, setActiveTool } = useBoardState();
  const isCommenting = useCommentStore((store) => store.isCommenting);
  const isPlacing = isCommenting && state.activeTool !== 'hand';

  const start = (place?: CommentPlace) => {
    useAgentStore.getState().close();
    // Picking a tool ends the mode, and React would not see it end and start again at once.
    if (!isPlacing) setActiveTool(DEFAULT_TOOL);
    useCommentStore.getState().startCommenting(place);
  };
  const toggle = () => (isPlacing ? useCommentStore.getState().stopCommenting() : start());

  return { isCommenting, isPlacing, start, toggle };
}
