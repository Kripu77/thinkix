import { getSelectedElements, type PlaitBoard } from '@plait/core';
import { readAddress } from '@thinkix/plait-utils';
import { pasteLink } from '@/features/links/add-link';

export function addLinkPaste(board: PlaitBoard): PlaitBoard {
  const { insertFragment } = board;

  board.insertFragment = (clipboardData, targetPoint, operationType) => {
    const url = clipboardData?.elements?.length ? null : readAddress(clipboardData?.text ?? '');
    if (url && getSelectedElements(board).length <= 1) pasteLink(board, url, targetPoint);
    else insertFragment(clipboardData, targetPoint, operationType);
  };

  return board;
}
