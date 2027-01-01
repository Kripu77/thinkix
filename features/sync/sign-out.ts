import { readMarks, removeSentBoard, saveUnsavedEdits, useBoardStore } from '@thinkix/storage';
import { removeSentCollections } from '@thinkix/storage/collections';
import { toast } from '@thinkix/ui';
import { signOut, useAccountStore } from '@/features/account/account-store';
import { whileClosed } from './open-boards';
import { syncBoards } from './sync-boards';
import { countBoards } from './words';

async function leaveSyncedBoard(syncedIds: string[]): Promise<void> {
  const { boards, currentBoard, createBoard, switchBoard } = useBoardStore.getState();
  if (!currentBoard || !syncedIds.includes(currentBoard.id)) return;
  const other = boards.find(({ id }) => !syncedIds.includes(id));
  if (other) await switchBoard(other.id);
  else await createBoard('My Board');
  // The canvas saves its last changes before it lets go.
  await whileClosed(currentBoard.id, async () => true);
}

async function removeSyncedBoards(accountId: string): Promise<number> {
  await saveUnsavedEdits();
  await syncBoards({ isFull: false });
  const syncedIds = (await readMarks(accountId)).filter(({ isDeleted }) => !isDeleted).map(({ boardId }) => boardId);
  await leaveSyncedBoard(syncedIds);
  await syncBoards({ isFull: false });
  const keptIds: string[] = [];
  for (const boardId of syncedIds) {
    if (!(await whileClosed(boardId, () => removeSentBoard(boardId)))) keptIds.push(boardId);
  }
  await removeSentCollections(accountId);
  await useBoardStore.getState().refreshBoards();
  return keptIds.length;
}

export async function leaveAccount({ removesBoards }: { removesBoards: boolean }): Promise<void> {
  const { session } = useAccountStore.getState();
  if (session.status !== 'signed-in') return;
  try {
    const keptCount = removesBoards ? await removeSyncedBoards(session.id) : 0;
    await signOut();
    if (keptCount === 0) return;
    toast(`${countBoards(keptCount)} stayed in this browser`, {
      description: 'They have changes that are not synced, or are open in another tab.',
    });
  } catch {
    toast.error('You are still signed in', { description: 'Check your connection and free space, then try again.' });
  }
}
