import type { PlaitBoard } from '@plait/core';
import { BasicShapes, editText, type PlaitGeometry } from '@plait/draw';

export function withTextTyping(board: PlaitBoard): PlaitBoard {
  const { globalPointerUp } = board;

  board.globalPointerUp = (event) => {
    const isTextTool = board.pointer === BasicShapes.text;
    const countBefore = board.children.length;
    globalPointerUp(event);
    const created = isTextTool ? board.children[countBefore] : undefined;
    if (created) requestAnimationFrame(() => editText(board, created as PlaitGeometry));
  };

  return board;
}
