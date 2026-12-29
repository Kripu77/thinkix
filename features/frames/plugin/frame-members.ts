import { PlaitGroupElement, type PlaitBoard, type PlaitElement } from '@plait/core';
import { findFrameFor, isFrame, type Frame } from '@thinkix/frames';
import { getFrames, getItemRect, setFrame } from '@thinkix/plait-utils';
import { withBoundArrows } from '@/features/board/utils/bound-arrows';

// Where moved items end up. What a moving frame carries is left out, and a moving frame never takes anything in.
export function findLandings(board: PlaitBoard, moved: PlaitElement[]): { item: PlaitElement; frame?: Frame }[] {
  const movedIds = new Set(moved.map(({ id }) => id));
  const frames = getFrames(board).filter(({ id }) => !movedIds.has(id));
  return board.children
    .filter((item) => movedIds.has(item.id) && !movedIds.has(item.frameId))
    .filter((item) => !isFrame(item) && !PlaitGroupElement.isGroup(item))
    .map((item) => ({ item, frame: findFrameFor(item, getItemRect(board, item), frames) }));
}

// Arrows bound to a moved shape were pulled along, so they settle as well.
export function settleMoved(board: PlaitBoard, moved: PlaitElement[]): void {
  for (const { item, frame } of findLandings(board, withBoundArrows(board, moved))) {
    if (item.frameId !== frame?.id) setFrame(board, item.id, frame?.id);
  }
}
