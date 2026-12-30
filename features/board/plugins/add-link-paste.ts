import { getSelectedElements, type PlaitBoard } from '@plait/core';
import { readAddress } from '@thinkix/plait-utils';
import { pasteAddress } from '@/features/links/paste-address';

export function addLinkPaste(board: PlaitBoard): PlaitBoard {
  const { insertFragment } = board;

  board.insertFragment = (clipboardData, targetPoint, operationType) => {
    const url = clipboardData?.elements?.length ? null : readAddress(clipboardData?.text ?? '');
    if (url && getSelectedElements(board).length <= 1) void pasteAddress(board, url, targetPoint);
    else insertFragment(clipboardData, targetPoint, operationType);
  };

  return board;
}
