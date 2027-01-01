import { useBoardStore } from '@thinkix/storage';
import { toast } from '@thinkix/ui';
import type { CloudBoard } from './sync-store';

export const sayNotSaved = () =>
  toast.error('Your last change is not saved yet', { description: 'Free up some space on this device, then try again.' });

export async function openBoard(board: Pick<CloudBoard, 'id' | 'name'>): Promise<void> {
  try {
    if (await useBoardStore.getState().switchBoard(board.id)) return;
  } catch {
    sayNotSaved();
    return;
  }
  const { openCloudBoard } = await import('./sync-boards');
  await openCloudBoard(board);
}
