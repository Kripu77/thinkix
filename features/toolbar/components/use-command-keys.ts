import { useBoard } from '@plait-board/react-board';
import { getSelectedElements, PlaitBoard } from '@plait/core';
import { MindElement } from '@plait/mind';
import { useWindowKeys } from '@/features/board/hooks/use-window-keys';
import { isShortcut, keepsItsKeys } from '@/features/board/utils/keyboard';
import { useCommentStore } from '@/features/comments';
import { useIsBoardAway } from '@/features/board-3d';
import type { Command } from './use-commands';

function isTyping(board: PlaitBoard, event: KeyboardEvent): boolean {
  if (keepsItsKeys(event.target) || PlaitBoard.hasBeenTextEditing(board)) return true;
  const typesText = event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey;
  if (!typesText || useCommentStore.getState().isCommenting) return false;
  return getSelectedElements(board).some((element) => MindElement.isMindElement(board, element));
}

export function useCommandKeys(commands: Command[]): void {
  const board = useBoard();
  const isAway = useIsBoardAway();

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) return;
    const command = commands.find(({ keys }) => keys && isShortcut(keys, event));
    if (!command || (!command.worksWhileTyping && isTyping(board, event))) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) command.run();
  };
  useWindowKeys(handleKeyDown, { isOff: isAway, capture: true });
}
