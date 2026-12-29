import { PlaitHistoryBoard, Transforms, type PlaitBoard } from '@plait/core';
import { isFrame } from '@thinkix/frames';

export function renameFrame(board: PlaitBoard, frameId: string, { value, defaultValue }: Pick<HTMLInputElement, 'value' | 'defaultValue'>): void {
  if (value === defaultValue) return;
  const index = board.children.findIndex((element) => element.id === frameId && isFrame(element));
  const newName = value.trim();
  if (index === -1 || !newName || newName === board.children[index].name) return;
  PlaitHistoryBoard.withNewBatch(board, () => Transforms.setNode(board, { name: newName }, [index]));
}
