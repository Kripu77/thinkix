import { isKeyHotkey } from 'is-hotkey';
import { isResizing } from '@plait/common';
import { PlaitBoard, PlaitHistoryBoard, PlaitPointerType, deleteTemporaryElements, getTemporaryRef } from '@plait/core';
import { isForControl } from '../utils/keyboard';

export function dropPendingSelection(board: PlaitBoard): void {
  clearTimeout(getTemporaryRef(board)?.timeoutId);
  deleteTemporaryElements(board);
}

export function focusBoard(board: PlaitBoard): void {
  board.selection ??= { anchor: [0, 0], focus: [0, 0] };
}

export function blurBoard(board: PlaitBoard): void {
  board.selection = null;
}

export function withBoardFocus(board: PlaitBoard): PlaitBoard {
  const { pointerDown, pointerMove, pointerUp, keyDown, deleteFragment } = board;
  board.pointerDown = (event) => {
    const isDrawing = !PlaitBoard.isInPointer(board, [PlaitPointerType.selection, PlaitPointerType.hand]);
    // A mouse let go over a toolbar would lose the drawing.
    if (isDrawing && event.pointerType === 'mouse') PlaitBoard.getHost(board).setPointerCapture(event.pointerId);
    pointerDown(event);
  };

  board.pointerUp = (event) => {
    pointerUp(event);
    // A tap moves the focus only after this.
    const pressed = event.pointerType === 'mouse' ? document.activeElement : event.target;
    if (pressed instanceof Element && pressed.matches('input, textarea')) blurBoard(board);
    else focusBoard(board);
  };

  board.pointerMove = (event) => {
    const wasResizing = isResizing(board);
    pointerMove(event);
    if (!wasResizing && isResizing(board)) PlaitHistoryBoard.setSplittingOnce(board, true);
  };

  board.keyDown = (event) => {
    if (event.defaultPrevented || isForControl(event)) return;
    if (isKeyHotkey(['mod+z', 'mod+shift+z'], event)) event.preventDefault();
    keyDown(event);
  };

  board.deleteFragment = (elements) => {
    dropPendingSelection(board);
    deleteFragment(elements);
  };
  return board;
}
