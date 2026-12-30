import type { PlaitBoard } from '@plait/core';
import type { BoardDoc } from '@thinkix/collaboration/board-doc';
import { animateEdit, animateElements, IN_TURN } from '@/features/board/utils';

const LONGEST_WAIT_MS = 10_000;

export function playIn(board: PlaitBoard, doc: BoardDoc, added: string[]): void {
  const ids = new Set(added);
  const before = board.children;
  const stop = doc.onRemoteChange(() => {
    const drawn = board.children.filter(({ id }) => ids.has(id));
    if (drawn.length < ids.size) return;
    stop();
    animateEdit(board, before);
    requestAnimationFrame(() => animateElements(drawn, [], IN_TURN));
  });
  setTimeout(stop, LONGEST_WAIT_MS);
}
