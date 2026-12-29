import { BoardTransforms, PlaitPointerType, type PlaitBoard, type PlaitPlugin } from '@plait/core';
import { CUSTOM_EVENTS } from '@/shared/constants';

let isPatched = false;

function patchUpdatePointerType() {
  if (isPatched) return;
  isPatched = true;
  const { updatePointerType } = BoardTransforms;

  BoardTransforms.updatePointerType = <T extends string>(board: PlaitBoard, pointer: T) => {
    const previousPointer = board.pointer;
    updatePointerType(board, pointer);

    if (previousPointer !== PlaitPointerType.selection && pointer === PlaitPointerType.selection) {
      window.dispatchEvent(new CustomEvent(CUSTOM_EVENTS.TOOL_CHANGE, { detail: { tool: 'select' } }));
    }
  };
}

export const withToolSync: PlaitPlugin = (board: PlaitBoard) => {
  patchUpdatePointerType();
  return board;
};
