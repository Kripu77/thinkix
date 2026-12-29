import { PlaitBoard, cacheSelectedElements, getElementById, getSelectedElements, type PlaitElement } from '@plait/core';
import type { useListRender } from '@plait-board/react-board';
import { refreshGrid } from '../grid';

/** Replaces what is on the board from outside Plait, keeping the selection. */
export function redrawBoard(
  board: PlaitBoard,
  listRender: ReturnType<typeof useListRender>,
  elements: PlaitElement[],
): void {
  board.children = elements;
  const selected = getSelectedElements(board).map(({ id }) => getElementById(board, id));
  cacheSelectedElements(board, selected.filter((element) => element !== undefined));
  listRender.update(elements, { board, parent: board, parentG: PlaitBoard.getElementHost(board) });
  refreshGrid(board);
}
