import { getFirstTextManage } from '@plait/common';
import { getHitElementByPoint, PlaitBoard, Transforms } from '@plait/core';
import { BasicShapes, DrawTransforms, editText, type PlaitGeometry } from '@plait/draw';
import { toBoardPoint } from '@thinkix/plait-utils';
import { Transforms as SlateTransforms } from 'slate';

export function withTextTyping(board: PlaitBoard): PlaitBoard {
  const { dblClick, globalPointerUp } = board;

  const editCreatedText = (index: number) => {
    requestAnimationFrame(() => {
      const created = board.children[index];
      if (!created) return;
      editText(board, created as PlaitGeometry);
      // On touch screens Plait puts the caret last, so typing would follow "Text".
      setTimeout(() => {
        const editor = getFirstTextManage(created)?.editor;
        if (editor) SlateTransforms.select(editor, [0]);
      });
    });
  };

  board.globalPointerUp = (event) => {
    const isTextTool = board.pointer === BasicShapes.text;
    const countBefore = board.children.length;
    globalPointerUp(event);
    if (isTextTool) editCreatedText(countBefore);
  };

  board.dblClick = (event) => {
    const point = toBoardPoint(board, event.x, event.y);
    const isTaken = Boolean(getHitElementByPoint(board, point));
    dblClick(event);
    if (PlaitBoard.hasBeenTextEditing(board)) {
      const edited = getHitElementByPoint(board, point, undefined, false);
      if (edited) Transforms.addSelectionWithTemporaryElements(board, [edited]);
      return;
    }
    if (isTaken) return;
    const countBefore = board.children.length;
    DrawTransforms.insertText(board, point, 'Text');
    editCreatedText(countBefore);
  };

  return board;
}
