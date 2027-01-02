import { getTextManages } from '@plait/common';
import { clearSelectedElement, getSelectedElements, Transforms, type PlaitBoard } from '@plait/core';

export function letGoOfSelection(board: PlaitBoard): void {
  getSelectedElements(board).flatMap(getTextManages).forEach((text) => text.exitCallback?.());
  clearSelectedElement(board);
  Transforms.setSelection(board, null);
}
