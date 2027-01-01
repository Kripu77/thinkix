'use client';

import { useState } from 'react';
import { SignInIcon, TrashIcon } from '@phosphor-icons/react';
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
import { useIsProOpen } from '@/features/pro/pro-open';
import { deleteAccount, signInFor, useAccountStore, useSession } from '../account-store';

export function DeleteAccount() {
  const session = useSession();
  const paysWithStripe = useAccountStore((state) => state.support?.pro?.source === 'stripe');
  const isProOpen = useIsProOpen();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  if (session.status !== 'signed-in') return null;

  const confirm = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteAccount();
      setIsOpen(false);
      if (result === 'deleted') {
        toast('Your account is deleted');
        await import('@thinkix/storage/collections').then(({ keepCollectionsOf }) => keepCollectionsOf(session.id)).catch(console.error);
        await import('@thinkix/storage').then(({ forgetAccount }) => forgetAccount(session.id)).catch(console.error);
      } else {
        toast('Sign in again to delete your account', {
          description: 'It has been a while since you signed in.',
          action: { label: <><SignInIcon /> Sign in</>, onClick: () => signInFor('Then you can delete your account.') },
        });
      }
    } catch {
      toast.error('Your account was not deleted', { description: 'Try again in a moment.' });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Button onClick={() => setIsOpen(true)} variant="outline">
        <TrashIcon />
        Delete my account
      </Button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              This removes {session.email} from Thinkix and signs you out everywhere. Your boards stay in this browser.
              {isProOpen && ' Boards synced to your account are deleted from it.'}
              {paysWithStripe && ' Pro stops today, without a refund for the time left.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setIsOpen(false)} variant="outline">
              Cancel
            </Button>
            <Button disabled={isDeleting} onClick={() => void confirm()} variant="destructive">
              <TrashIcon />
              Delete my account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
