import { getHitElementByPoint, PlaitBoard, toHostPoint, toViewBoxPoint } from '@plait/core';
import { BasicShapes, DrawTransforms, editText, type PlaitGeometry } from '@plait/draw';

export function withTextTyping(board: PlaitBoard): PlaitBoard {
  const { dblClick, globalPointerUp } = board;

  const editCreatedText = (index: number) => {
    const created = board.children[index];
    if (created) requestAnimationFrame(() => editText(board, created as PlaitGeometry));
  };

  board.globalPointerUp = (event) => {
    const isTextTool = board.pointer === BasicShapes.text;
    const countBefore = board.children.length;
    globalPointerUp(event);
    if (isTextTool) editCreatedText(countBefore);
  };

  board.dblClick = (event) => {
    dblClick(event);
    const point = toViewBoxPoint(board, toHostPoint(board, event.x, event.y));
    if (PlaitBoard.hasBeenTextEditing(board) || getHitElementByPoint(board, point)) return;
    const countBefore = board.children.length;
    DrawTransforms.insertText(board, point, 'Text');
    editCreatedText(countBefore);
  };

  return board;
}
