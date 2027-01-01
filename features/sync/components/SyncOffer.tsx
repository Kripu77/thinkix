'use client';

import { useEffect } from 'react';
import { declineSyncing, startSyncing } from '@thinkix/storage';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from '@thinkix/ui';
import { useProStore } from '@/features/pro/pro-store';
import { canSync } from '../open-boards';
import { prepareOffer } from '../prepare-offer';
import { useSyncStore, type Offer } from '../sync-store';
import { useSyncing } from '../use-syncing';
import { countBoards, listNames } from '../words';

const closeOffer = () => useSyncStore.setState({ offer: undefined });
const failToSave = () => toast.error('Your browser could not save your choice', { description: 'Try again.' });

function OfferText({ offer: { boardCount, cloudCount, unsentNames }, email }: { offer: Offer; email: string }) {
  const verb = boardCount === 1 ? 'is' : 'are';
  return (
    <DialogDescription asChild>
      <div className="flex flex-col gap-2">
        {boardCount > 0 && (
          <p>
            {countBoards(boardCount)} {verb} only in this browser. Synced to {email}, your boards open on every device you
            sign in to. They stay in this browser too.
          </p>
        )}
        {unsentNames.length > 0 && (
          <p>
            {listNames(unsentNames)} changed in this browser since the last sync. If someone else used it, check them
            first: those changes go to {email} too.
          </p>
        )}
        {boardCount === 0 && cloudCount > 0 && (
          <p>
            {email} has {countBoards(cloudCount)}. Sync this browser to open them here.
          </p>
        )}
        {boardCount + cloudCount === 0 && <p>Boards you make here will open on every device you sign in to.</p>}
        <p>Comments, chats and templates stay in this browser for now. You can also do this later in Plan and usage.</p>
      </div>
    </DialogDescription>
  );
}

export function SyncOffer() {
  const { account, isPro, isOn, local } = useSyncing();
  const offer = useSyncStore((state) => state.offer);
  const isWelcomeOpen = useProStore((state) => state.isWelcomeOpen);
  const accountId = account?.id;
  const isWaiting = isPro && canSync() && local !== undefined && !isOn && local.declinedId !== accountId;

  useEffect(() => {
    if (!accountId || !isWaiting) return;
    const leaving = new AbortController();
    void prepareOffer(accountId).then((prepared) => {
      const hasWork = prepared.boardCount + prepared.cloudCount + prepared.unsentNames.length > 0;
      if (hasWork && !leaving.signal.aborted) useSyncStore.setState({ offer: prepared });
    });
    return () => {
      leaving.abort();
      closeOffer();
    };
  }, [accountId, isWaiting]);

  if (!account || !offer || isWelcomeOpen) return null;
  const accept = () => void startSyncing(account.id).then(closeOffer, failToSave);
  const decline = () => void declineSyncing(account.id).then(closeOffer, failToSave);

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && decline()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Sync the boards in this browser?</DialogTitle>
          <OfferText email={account.email} offer={offer} />
        </DialogHeader>
        <DialogFooter>
          <Button onClick={decline} variant="outline">
            Not now
          </Button>
          <Button onClick={accept}>Sync boards</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
