'use client';

import { useState } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@thinkix/ui';
import { leaveAccount } from '../sign-out';
import { useSyncStore } from '../sync-store';
import { useSyncing } from '../use-syncing';
import { countBoards } from '../words';

const close = () => useSyncStore.setState({ isSigningOut: false });

export function SignOutDialog() {
  const isOpen = useSyncStore((state) => state.isSigningOut);
  const { ownMarks } = useSyncing();
  const [isBusy, setIsBusy] = useState(false);
  const unsentCount = ownMarks.filter(({ isDeleted, unsentId, problem }) => !isDeleted && (unsentId || problem)).length;

  const leave = async (removesBoards: boolean) => {
    setIsBusy(true);
    await leaveAccount({ removesBoards });
    setIsBusy(false);
    close();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isBusy && close()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Keep your synced boards in this browser?</DialogTitle>
          <DialogDescription>
            Synced boards are also in your account. On a shared computer, remove them from this browser. Their comments are
            only here and go with them. Chats and templates stay.
            {unsentCount > 0 && ` ${countBoards(unsentCount)} not synced yet will stay here unless the changes can be sent first.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button disabled={isBusy} onClick={() => void leave(true)} variant="outline">
            Remove and sign out
          </Button>
          <Button autoFocus disabled={isBusy} onClick={() => void leave(false)}>
            Keep and sign out
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
