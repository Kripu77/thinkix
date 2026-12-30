import { isKeyHotkey } from 'is-hotkey';
import { isResizing } from '@plait/common';
import { PlaitHistoryBoard, deleteTemporaryElements, getTemporaryRef, type PlaitBoard } from '@plait/core';

export function dropPendingSelection(board: PlaitBoard): void {
  clearTimeout(getTemporaryRef(board)?.timeoutId);
  deleteTemporaryElements(board);
}

export function withBoardFocus(board: PlaitBoard): PlaitBoard {
  const { pointerMove, pointerUp, keyDown, deleteFragment } = board;
  board.pointerUp = (event) => {
    pointerUp(event);
    board.selection ??= { anchor: [0, 0], focus: [0, 0] };
  };

  board.pointerMove = (event) => {
    const wasResizing = isResizing(board);
    pointerMove(event);
    if (!wasResizing && isResizing(board)) PlaitHistoryBoard.setSplittingOnce(board, true);
  };

  board.keyDown = (event) => {
    if (event.defaultPrevented) return;
    if (isKeyHotkey(['mod+z', 'mod+shift+z'], event)) event.preventDefault();
    keyDown(event);
  };

  board.deleteFragment = (elements) => {
    dropPendingSelection(board);
    deleteFragment(elements);
  };
  return board;
}
