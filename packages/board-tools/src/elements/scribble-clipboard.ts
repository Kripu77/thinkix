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
    const context = buildFragment(clipboardContext, rectangle, operationType, originData);
    if (!scribbles.length) return context;

    const { elements, ...copied } = addOrCreateClipboardContext(context, {
      text: '',
      type: WritableClipboardType.elements,
      elements: buildClipboardData(board, scribbles, rectangle ? [rectangle.x, rectangle.y] : [0, 0]),
    });
    const order = new Map(board.children.map(({ id }, index) => [id, index]));
    const getPlace = ({ id }: PlaitElement) => order.get(id) ?? -1;
    return { ...copied, elements: elements?.toSorted((a, b) => getPlace(a) - getPlace(b)) };
  };

  // Plait then pastes strokes in their place between the shapes.
  (board as PlaitOptionsBoard).setPluginOptions<WithDrawOptions>(WithDrawPluginKey, {
    customGeometryTypes: [SCRIBBLE_ELEMENT_TYPE],
  });

  return board;
};
