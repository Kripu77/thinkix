import { isKeyHotkey } from 'is-hotkey';
import { isResizing } from '@plait/common';
import { PlaitHistoryBoard, deleteTemporaryElements, getTemporaryRef, type PlaitBoard } from '@plait/core';

// Plait takes keys only while `selection` is set, and drawing never sets it.
export function withBoardFocus(board: PlaitBoard): PlaitBoard {
  const { pointerMove, pointerUp, keyDown, deleteFragment } = board;
  board.pointerUp = (event) => {
    pointerUp(event);
    board.selection ??= { anchor: [0, 0], focus: [0, 0] };
  };

  // Plait merges a resize into the step before it.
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

  // Select all and paste apply their selection a moment later.
  board.deleteFragment = (elements) => {
    clearTimeout(getTemporaryRef(board)?.timeoutId);
    deleteTemporaryElements(board);
    deleteFragment(elements);
  };
  return board;
}
