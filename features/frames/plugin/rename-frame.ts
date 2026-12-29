import { PlaitHistoryBoard, Transforms, type PlaitBoard } from '@plait/core';
import { isFrame } from '@thinkix/frames';

export function renameFrame(board: PlaitBoard, frameId: string, name: string): void {
  const index = board.children.findIndex((element) => element.id === frameId && isFrame(element));
  const newName = name.trim();
  if (index === -1 || !newName || newName === board.children[index].name) return;
  PlaitHistoryBoard.withNewBatch(board, () => Transforms.setNode(board, { name: newName }, [index]));
}
