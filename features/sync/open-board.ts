import { useBoardStore } from '@thinkix/storage';
import type { CloudBoard } from './sync-store';

export async function openBoard(board: Pick<CloudBoard, 'id' | 'name'>): Promise<void> {
  if (await useBoardStore.getState().switchBoard(board.id)) return;
  const { openCloudBoard } = await import('./sync-boards');
  await openCloudBoard(board);
}
