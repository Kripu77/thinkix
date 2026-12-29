import { deleteTemporaryElements, getTemporaryRef, type PlaitBoard } from '@plait/core';

// Plait takes keys and the clipboard only while `selection` is set, and drawing never sets it.
export function withBoardFocus(board: PlaitBoard): PlaitBoard {
  const { pointerUp, deleteFragment } = board;
  board.pointerUp = (event) => {
    pointerUp(event);
    board.selection ??= { anchor: [0, 0], focus: [0, 0] };
  };

  // Select all and paste apply their selection a moment later, which must not bring back deleted elements.
  board.deleteFragment = (elements) => {
    clearTimeout(getTemporaryRef(board)?.timeoutId);
    deleteTemporaryElements(board);
    deleteFragment(elements);
  };
  return board;
}
