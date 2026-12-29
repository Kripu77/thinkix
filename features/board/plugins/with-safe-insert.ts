import type { PlaitBoard } from '@plait/core';
import { hasUnsafeUrl } from '@thinkix/shared';
import { toast } from '@thinkix/ui';

// Any web page can fill the clipboard with shapes, so they are checked like an opened file.
export function withSafeInsert(board: PlaitBoard): PlaitBoard {
  const { insertFragment } = board;
  board.insertFragment = (clipboardData, targetPoint, operationType) => {
    if (hasUnsafeUrl([clipboardData?.elements, clipboardData?.medias])) {
      toast.error('Nothing was added', { description: 'It contains an unsafe link.' });
      return;
    }
    insertFragment(clipboardData, targetPoint, operationType);
  };
  return board;
}
