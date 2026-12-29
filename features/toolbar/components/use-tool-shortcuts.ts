import { useEffect } from 'react';
import { getSelectedElements, PlaitBoard } from '@plait/core';
import { MindElement } from '@plait/mind';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { DEFAULT_TOOL, TOOL_SHORTCUTS, pickTool } from '@/shared/constants';

const KEEPS_ITS_KEYS = 'form, input, textarea, [contenteditable="true"], [role="dialog"], [role="menu"], [role="slider"]';

export function useToolShortcuts(): void {
  const { board, state, setActiveTool } = useBoardState();
  const { activeTool } = state;

  useEffect(() => {
    if (!board) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.isComposing) return;
      if (event.target instanceof Element && event.target.closest(KEEPS_ITS_KEYS)) return;
      if (PlaitBoard.hasBeenTextEditing(board)) return;

      const isLeavingTool = event.key === 'Escape' && activeTool !== DEFAULT_TOOL;
      const tool = isLeavingTool ? DEFAULT_TOOL : TOOL_SHORTCUTS.get(event.key.toLowerCase());
      // Typing on a selected mind node writes in it, which keeps mapping on the keyboard quick.
      const isWritingInMind = getSelectedElements(board).some((element) => MindElement.isMindElement(board, element));
      if (!tool || (isWritingInMind && !isLeavingTool)) return;

      event.preventDefault();
      event.stopPropagation();
      setActiveTool(pickTool(tool, activeTool));
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [board, activeTool, setActiveTool]);
}
