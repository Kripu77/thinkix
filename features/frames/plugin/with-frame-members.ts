import {
  Path,
  PlaitBoard,
  PlaitElement,
  PlaitGroupElement,
  PlaitHistoryBoard,
  RectangleClient,
  getMovingElements,
  getSelectedElements,
  getSelectedTargetElements,
  hotkeys,
  isInPlaitBoard,
  type PlaitOperation,
} from '@plait/core';
import { findFrameFor, isFrame, type Frame } from '@thinkix/frames';
import { getFrames } from '@thinkix/plait-utils';
import { toast } from '@thinkix/ui';
import { findLandings, settleMoved } from './frame-members';

// Keeps frames behind everything else, and puts a new item in the frame it lands in.
function adjustToFrames(board: PlaitBoard, operation: PlaitOperation): PlaitOperation {
  const frames = getFrames(board);
  if (operation.type === 'insert_node' && operation.path.length === 1) {
    const node = operation.node as PlaitElement;
    const [index] = operation.path;
    if (isFrame(node)) return { ...operation, path: [Math.min(index, frames.length)] };
    const path = [Math.max(index, frames.length)];
    if (PlaitGroupElement.isGroup(node) || frames.some(({ id }) => id === node.frameId)) return { ...operation, path };
    // It is not drawn yet, and a mind map only has a size once it is: its corner decides.
    const frame = findFrameFor(node, RectangleClient.getRectangleByPoints(node.points ?? []), frames);
    if (!frame) return { ...operation, path };
    // Drawing tools select the very object they added, so a copy would lose the selection.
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

export function withFrameMembers(board: PlaitBoard): PlaitBoard {
  const { apply, onChange, afterChange, pointerDown, globalPointerMove, globalPointerUp, keyDown, keyUp } = board;
  let isNudging = false;
  let childrenAtPress = board.children;
  const regroupedIds = new Set<string>();

  const lightUp = (lit: (Frame | undefined)[]) => {
    for (const frame of getFrames(board)) {
      if (PlaitElement.hasMounted(frame)) {
        PlaitElement.getElementG(frame).toggleAttribute('data-lit', lit.some((other) => other?.id === frame.id));
      }
    }
  };

  // Plait keeps moving what it picked up at the press, also what someone else took out of the frame since.
  const isTakenOut = ({ id, frameId }: PlaitElement) => {
    const frameIdAtPress = childrenAtPress.find((element) => element.id === id)?.frameId;
    return (
      frameIdAtPress !== undefined &&
      frameIdAtPress !== frameId &&
      getMovingElements(board).some((element) => element.id === frameIdAtPress)
    );
  };

  board.apply = (operation) => {
    const isUndoing = PlaitHistoryBoard.isSaving(board) === false;
    if (operation.type === 'set_node' && operation.path.length === 1 && !isUndoing) {
      const element = board.children[operation.path[0]];
      if ('points' in operation.newProperties && isTakenOut(element)) return;
      if ('groupId' in { ...operation.properties, ...operation.newProperties }) regroupedIds.add(element.id);
    }
    const adjusted = isUndoing ? operation : adjustToFrames(board, operation);
    const isStill = adjusted.type === 'move_node' && Path.equals(adjusted.path, adjusted.newPath);
    if (!isStill) apply(adjusted);
  };

  board.onChange = () => {
    onChange();
    const deletedIds = board.operations.flatMap((operation) =>
      operation.type === 'remove_node' && isFrame(operation.node) ? [operation.node.id] : [],
    );
    if (board.children.some(({ frameId }) => deletedIds.includes(frameId))) {
      toast('Frame deleted', { id: 'frame-deleted', description: 'What was in it stays on the board.' });
    }
  };

  board.afterChange = () => {
    afterChange();
    const moving = getMovingElements(board);
    if (moving.length > 0) {
      lightUp(findLandings(board, moving).map(({ frame }) => frame));
      // Plait drops the operations of this change once it returns. The board can be saved before the pointer lifts.
      queueMicrotask(() => settleMoved(board, moving));
    }
    if (regroupedIds.size > 0) {
      const regrouped = board.children.filter(({ id }) => regroupedIds.has(id));
      regroupedIds.clear();
      queueMicrotask(() => PlaitHistoryBoard.withMerging(board, () => settleMoved(board, regrouped)));
    }
  };

  board.pointerDown = (event) => {
    childrenAtPress = board.children;
    pointerDown(event);
  };

  board.globalPointerMove = (event) => {
    if (!isInPlaitBoard(board, event.x, event.y)) lightUp([]);
    globalPointerMove(event);
  };

  board.globalPointerUp = (event) => {
    lightUp([]);
    globalPointerUp(event);
  };

  board.keyDown = (event) => {
    isNudging ||= getSelectedElements(board).length > 0 && (hotkeys.isArrow(event) || hotkeys.isExtendArrow(event));
    keyDown(event);
  };

  board.keyUp = (event) => {
    keyUp(event);
    if (!isNudging) return;
    isNudging = false;
    // Plait moves the elements in the next animation frame.
    requestAnimationFrame(() => {
      PlaitHistoryBoard.withMerging(board, () => settleMoved(board, getSelectedTargetElements(board)));
    });
  };

  return board;
}
