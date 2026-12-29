import { PlaitHistoryBoard, type PlaitBoard } from '@plait/core';
import { getFrames, updateElement } from '@thinkix/plait-utils';

export function renameFrame(board: PlaitBoard, frameId: string, { value, defaultValue }: Pick<HTMLInputElement, 'value' | 'defaultValue'>): void {
  if (value === defaultValue) return;
  const newName = value.trim();
  if (!newName || getFrames(board).every(({ id, name }) => id !== frameId || name === newName)) return;
  PlaitHistoryBoard.withNewBatch(board, () => updateElement(board, frameId, { name: newName }));
}

export function handleNameKey(event: KeyboardEvent, leave: () => void): void {
  if (event.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
  const field = event.target as HTMLInputElement;
  if (event.key === 'Escape') field.value = field.defaultValue;
  event.stopPropagation();
  leave();
}
