import {
  PlaitBoard,
  PlaitElement,
  PlaitOptionsBoard,
  RectangleClient,
  WritableClipboardContext,
  WritableClipboardOperationType,
  WritableClipboardType,
  addOrCreateClipboardContext,
  getSelectedElements,
} from '@plait/core';
import { buildClipboardData } from '@plait/common';
import { WithDrawPluginKey, type WithDrawOptions } from '@plait/draw';
import { SCRIBBLE_ELEMENT_TYPE, ScribbleElement } from './scribble';

const getSelectedScribbles = (board: PlaitBoard) => getSelectedElements(board).filter(ScribbleElement.isScribble);

export const withScribbleClipboard = (board: PlaitBoard) => {
  const { getDeletedFragment, buildFragment } = board;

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

  // Plait then pastes strokes in their place between the shapes.
  (board as PlaitOptionsBoard).setPluginOptions<WithDrawOptions>(WithDrawPluginKey, {
    customGeometryTypes: [SCRIBBLE_ELEMENT_TYPE],
  });

  return board;
};
