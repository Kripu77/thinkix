import { RectangleClient, Transforms, deleteTemporaryElements, getTemporaryRef, type PlaitBoard } from '@plait/core';
import { addFrameClipboard } from '@thinkix/board-tools/elements/frame-clipboard';
import { getFrameRect, getFrames } from '@thinkix/plait-utils';
import { focusBounds } from '@/features/board/utils';

export function withFrameClipboard(board: PlaitBoard): PlaitBoard {
  return addFrameClipboard(board, (frameIds, isInPlace) => {
    const added = getTemporaryRef(board);
    clearTimeout(added?.timeoutId);
    deleteTemporaryElements(board);
    const frames = getFrames(board).filter(({ id }) => frameIds.has(id));
    const loose = (added?.elements ?? []).filter(({ frameId }) => !frameIds.has(frameId));
    Transforms.addSelectionWithTemporaryElements(board, [...frames, ...loose]);
    if (isInPlace) focusBounds(board, RectangleClient.getBoundingRectangle(frames.map(getFrameRect)));
  });
}
