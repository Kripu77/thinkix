import { listUnsentNames, listUnsyncedBoards } from '@thinkix/storage';
import { listCloudBoards } from './sync-api';
import type { Offer } from './sync-store';

export async function prepareOffer(accountId: string): Promise<Offer> {
  const [unsynced, unsentNames, cloudBoards] = await Promise.all([
    listUnsyncedBoards(accountId),
    listUnsentNames(accountId),
    listCloudBoards(accountId).catch(() => []),
  ]);
  const cloudCount = cloudBoards.filter(({ isDeleted }) => !isDeleted).length;
  return { boardCount: unsynced.length, cloudCount, unsentNames };
}
