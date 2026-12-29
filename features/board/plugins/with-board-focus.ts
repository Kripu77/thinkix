import { isKeyHotkey } from 'is-hotkey';
import { isResizing } from '@plait/common';
import { PlaitHistoryBoard, deleteTemporaryElements, getTemporaryRef, type PlaitBoard } from '@plait/core';

// Plait takes keys and the clipboard only while `selection` is set, and drawing never sets it.
export function withBoardFocus(board: PlaitBoard): PlaitBoard {
  const { pointerMove, pointerUp, keyDown, deleteFragment } = board;
  board.pointerUp = (event) => {
    pointerUp(event);
    board.selection ??= { anchor: [0, 0], focus: [0, 0] };
  };

  // Plait adds a resize to the step before it, so one undo would take back both.
  board.pointerMove = (event) => {
    const wasResizing = isResizing(board);
    pointerMove(event);
    if (!wasResizing && isResizing(board)) PlaitHistoryBoard.setSplittingOnce(board, true);
  };

  board.keyDown = (event) => {
    // A list outside the board already moved with this arrow key.
    if (event.defaultPrevented) return;
    // The browser would also undo what was last typed, and put it back on the board.
    if (isKeyHotkey(['mod+z', 'mod+shift+z'], event)) event.preventDefault();
    keyDown(event);
  };

  // Select all and paste apply their selection a moment later, which must not bring back deleted elements.
  board.deleteFragment = (elements) => {
    clearTimeout(getTemporaryRef(board)?.timeoutId);
    deleteTemporaryElements(board);
    deleteFragment(elements);
  };
  return board;
}
