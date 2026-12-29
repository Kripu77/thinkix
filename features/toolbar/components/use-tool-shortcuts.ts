import { useEffect, useEffectEvent } from 'react';
import { getSelectedElements, PlaitBoard } from '@plait/core';
import { MindElement } from '@plait/mind';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { toggleCursors } from '@/features/collaboration/cursor-store';
import { useCommentMode, useCommentStore } from '@/features/comments';
import { useIsInTalk } from '@/features/present';
import { DEFAULT_TOOL, TOOL_SHORTCUTS } from '@/shared/constants';

const KEEPS_ITS_KEYS = 'form, input, textarea, [contenteditable="true"], [role="dialog"], [role="menu"], [role="slider"]';

export function useToolShortcuts(): void {
  const { board, state, setActiveTool } = useBoardState();
  const { isCommenting, toggle: toggleCommenting } = useCommentMode();
  const { stopCommenting, toggleHidden } = useCommentStore.getState();
  const isInTalk = useIsInTalk();
  const isInRoom = useOptionalYjsCollaboration() !== null;

  const findAction = (board: PlaitBoard, { key, shiftKey }: KeyboardEvent) => {
    if (key === 'Escape') {
      if (isCommenting) return stopCommenting;
      return state.activeTool === DEFAULT_TOOL ? undefined : () => setActiveTool(DEFAULT_TOOL);
    }
    const isMindSelected = getSelectedElements(board).some((element) => MindElement.isMindElement(board, element));
    if (isMindSelected && !isCommenting) return;

    const letter = key.toLowerCase();
    if (letter === 'c') return shiftKey ? toggleHidden : toggleCommenting;
    if (letter === 'v' && shiftKey) return isInRoom ? toggleCursors : undefined;
    const tool = TOOL_SHORTCUTS.get(letter);
    return tool && !shiftKey ? () => setActiveTool(tool) : undefined;
  };

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!board || event.metaKey || event.ctrlKey || event.altKey || event.isComposing || event.repeat) return;
    if (event.target instanceof Element && event.target.closest(KEEPS_ITS_KEYS)) return;
    if (PlaitBoard.hasBeenTextEditing(board)) return;

    const act = findAction(board, event);
    if (!act) return;
    event.preventDefault();
    event.stopPropagation();
    act();
  });

  useEffect(() => {
    if (isInTalk) return;
    const listener = (event: KeyboardEvent) => handleKeyDown(event);
    window.addEventListener('keydown', listener, { capture: true });
    return () => window.removeEventListener('keydown', listener, { capture: true });
  }, [isInTalk]);
}
