import { PlaitGroupElement, RectangleClient, type PlaitBoard, type PlaitElement, type PlaitOperation } from '@plait/core';
import { findFrameFor, getFrames, getItemRect, isFrame, updateElement, type Frame } from '@thinkix/plait-utils';
import { withBoundArrows } from './bound-arrows';

export function adjustToFrames(board: PlaitBoard, operation: PlaitOperation): PlaitOperation {
  const frames = getFrames(board);
  if (operation.type === 'insert_node' && operation.path.length === 1) {
    const node = operation.node as PlaitElement;
    const [index] = operation.path;
    if (isFrame(node)) return { ...operation, path: [Math.min(index, frames.length)] };
    const path = [Math.max(index, frames.length)];
    if (PlaitGroupElement.isGroup(node) || frames.some(({ id }) => id === node.frameId)) return { ...operation, path };
    const frame = findFrameFor(node, RectangleClient.getRectangleByPoints(node.points ?? []), frames);
    if (!frame) return { ...operation, path };
    // Drawing tools select what they added, so a copy loses the selection.
    const member = Object.isFrozen(node) ? { ...node } : node;
    return { ...operation, path, node: Object.assign(member, { frameId: frame.id }) };
  }
  if (operation.type === 'move_node' && operation.newPath.length === 1) {
    const [index] = operation.newPath;
    const isFrameMoved = operation.path.length === 1 && isFrame(board.children[operation.path[0]]);
    const newIndex = isFrameMoved ? Math.min(index, frames.length - 1) : Math.max(index, frames.length);
    return { ...operation, newPath: [newIndex] };
  }
  return operation;
}

export function findLandings(board: PlaitBoard, moved: PlaitElement[]): { item: PlaitElement; frame?: Frame }[] {
  const movedIds = new Set(moved.map(({ id }) => id));
  const frames = getFrames(board).filter(({ id }) => !movedIds.has(id));
  return board.children
    .filter((item) => movedIds.has(item.id) && !movedIds.has(item.frameId))
    .filter((item) => !isFrame(item) && !PlaitGroupElement.isGroup(item))
    .map((item) => ({ item, frame: findFrameFor(item, getItemRect(board, item), frames) }));
}

export function settleMoved(board: PlaitBoard, moved: PlaitElement[]): void {
  for (const { item, frame } of findLandings(board, withBoundArrows(board, moved))) {
    if (item.frameId !== frame?.id) updateElement(board, item.id, { frameId: frame?.id });
  }
}
