'use client';

import { CloudIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import { canSync } from '../open-boards';
import { prepareOffer } from '../prepare-offer';
import { useSyncStore } from '../sync-store';
import { useSyncing } from '../use-syncing';
import { countBoards, describeProblem } from '../words';

const openOffer = async (accountId: string) => useSyncStore.setState({ offer: await prepareOffer(accountId) });

interface SyncState {
  isPro: boolean;
  isOn: boolean;
  progress?: { done: number; total: number };
  waitingCount: number;
  syncedCount: number;
}

function describeSync({ isPro, isOn, progress, waitingCount, syncedCount }: SyncState): string {
  if (!isPro) return 'Sync has stopped because Pro ended. Nothing was deleted.';
  if (!canSync()) return 'Nothing is synced from this browser. Update it to sync your boards.';
  if (!isOn) return 'Sync is off in this browser.';
  if (progress) return `Syncing ${progress.done + 1} of ${progress.total}`;
  if (waitingCount > 0) return `${countBoards(waitingCount)} waiting to sync. Saved in this browser.`;
  if (syncedCount === 0) return 'No boards are synced yet.';
  return `${countBoards(syncedCount)} synced to your account, on every device you sign in to.`;
}

export function SyncCard() {
  const { account, isPro, isOn, ownMarks, names } = useSyncing();
  const progress = useSyncStore((state) => state.progress);
  const boards = ownMarks.filter(({ isDeleted }) => !isDeleted);
  if (!account || !(isPro || boards.length > 0)) return null;

  const waitingCount = boards.filter(({ unsentId, problem }) => unsentId && !problem).length;
  const syncedCount = boards.filter(({ unsentId, problem }) => !unsentId && !problem).length;

  return (
    <section className="flex flex-wrap items-center gap-x-3 gap-y-4 rounded-xl border p-4">
      <CloudIcon className="size-5 shrink-0 self-start text-spark" />
      <div className="flex-1 basis-56">
        <h2 className="font-semibold">Synced boards</h2>
        <p className="text-sm text-muted-foreground" role="status">
          {describeSync({ isPro, isOn, progress, waitingCount, syncedCount })}
        </p>
        {boards.map(
          ({ boardId, problem }) =>
            problem && (
              <p className="mt-1 text-sm" key={boardId}>
                {describeProblem(problem, names.get(boardId) ?? 'A board')}
              </p>
            ),
        )}
        <p className="mt-1 text-sm text-muted-foreground">Comments, chats and templates stay in this browser for now.</p>
      </div>
      {isPro && !isOn && canSync() && (
        <Button onClick={() => void openOffer(account.id)} size="lg" variant="outline">
          Sync boards
        </Button>
      )}
    </section>
  );
}
