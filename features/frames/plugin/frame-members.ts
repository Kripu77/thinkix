import { PlaitGroupElement, RectangleClient, Transforms, getHighestGroup, type PlaitBoard, type PlaitElement } from '@plait/core';
import { findFrameFor, isFrame, settleMembers, type Frame } from '@thinkix/frames';
import { withBoundArrows } from '@/features/board/utils/bound-arrows';

export const getFrames = (board: PlaitBoard): Frame[] => board.children.filter(isFrame);

/** A group joins and leaves a frame as a whole. */
function getItemRect(board: PlaitBoard, item: PlaitElement): RectangleClient {
  return (
    board.getRectangle(getHighestGroup(board, item) ?? item) ?? RectangleClient.getRectangleByPoints(item.points ?? [])
  );
}

function setFrame(board: PlaitBoard, itemId: string, frameId: string | undefined): void {
  const index = board.children.findIndex(({ id }) => id === itemId);
  Transforms.setNode(board, { frameId }, [index]);
}

/** Where moved items end up. What a moving frame carries is left out, and a moving frame never takes anything in. */
export function findLandings(board: PlaitBoard, moved: PlaitElement[]): { item: PlaitElement; frame?: Frame }[] {
  const movedIds = new Set(moved.map(({ id }) => id));
  const frames = getFrames(board).filter(({ id }) => !movedIds.has(id));
  return board.children
    .filter((item) => movedIds.has(item.id) && !movedIds.has(item.frameId))
    .filter((item) => !isFrame(item) && !PlaitGroupElement.isGroup(item))
    .map((item) => ({ item, frame: findFrameFor(item, getItemRect(board, item), frames) }));
}

/** Arrows bound to a moved shape were pulled along, so they settle as well. */
export function settleMoved(board: PlaitBoard, moved: PlaitElement[]): void {
  for (const { item, frame } of findLandings(board, withBoundArrows(board, moved))) {
    if (item.frameId !== frame?.id) setFrame(board, item.id, frame?.id);
  }
}

/** Call it after a frame was drawn or resized. */
export function settleFrame(board: PlaitBoard, frameId: string): void {
  const frame = getFrames(board).find(({ id }) => id === frameId);
  if (!frame) return;
  const items = board.children.filter((item) => !PlaitGroupElement.isGroup(item));
  for (const [id, newFrameId] of settleMembers(frame, items, (item) => getItemRect(board, item))) {
    setFrame(board, id, newFrameId);
  }
}
