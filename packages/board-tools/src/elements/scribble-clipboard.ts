import {
  ClipboardData,
  PlaitBoard,
  PlaitElement,
  Point,
  RectangleClient,
  WritableClipboardContext,
  WritableClipboardOperationType,
  WritableClipboardType,
  addOrCreateClipboardContext,
  getSelectedElements,
} from '@plait/core';
import {
  buildClipboardData,
  insertClipboardData,
} from '@plait/common';
import { ScribbleElement } from './scribble';

const getSelectedScribbles = (board: PlaitBoard) => getSelectedElements(board).filter(ScribbleElement.isScribble);

export const withScribbleClipboard = (board: PlaitBoard) => {
  const { getDeletedFragment, buildFragment, insertFragment } = board;

  board.getDeletedFragment = (data: PlaitElement[]) => {
    const selectedScribbles = getSelectedScribbles(board);
    if (selectedScribbles.length) {
      data.push(...selectedScribbles);
    }
    return getDeletedFragment(data);
  };

  board.buildFragment = (
    clipboardContext: WritableClipboardContext | null,
    rectangle: RectangleClient | null,
    operationType: WritableClipboardOperationType,
    originData?: PlaitElement[]
  ) => {
    const scribbles = originData?.length
      ? originData.filter(ScribbleElement.isScribble)
      : getSelectedScribbles(board);
    if (scribbles.length) {
      const elements = buildClipboardData(
        board,
        scribbles,
        rectangle ? [rectangle.x, rectangle.y] : [0, 0]
      );
      clipboardContext = addOrCreateClipboardContext(clipboardContext, {
        text: '',
        type: WritableClipboardType.elements,
        elements,
      });
    }
    return buildFragment(
      clipboardContext,
      rectangle,
      operationType,
      originData
    );
  };

  board.insertFragment = (
    clipboardData: ClipboardData | null,
    targetPoint: Point,
    operationType?: WritableClipboardOperationType
  ) => {
    insertFragment(clipboardData, targetPoint, operationType);
    const scribbleElements = clipboardData?.elements?.filter(ScribbleElement.isScribble);
    if (scribbleElements?.length) {
      insertClipboardData(board, scribbleElements, targetPoint);
    }
  };

  return board;
};
