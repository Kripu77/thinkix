'use client';

import { useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  LogoMark,
  toast,
} from '@thinkix/ui';
import { MONTHLY_MESSAGES } from '@/features/usage';
import { loadSession, signIn, useAccountStore } from '../account-store';
import { SignInOptions } from './SignInOptions';

const MORE_MESSAGES = `Get about ${MONTHLY_MESSAGES.free} messages a month with the assistant instead of ${MONTHLY_MESSAGES.guest}. Your boards stay in this browser.`;
const VERIFY_EMAIL = 'Verify your email address with GitHub or Google, then try again.';
const REASONS = new Map([
  ['email_not_verified', VERIFY_EMAIL],
  ['account_not_linked', VERIFY_EMAIL],
  ['email_not_found', VERIFY_EMAIL],
  ['account_already_linked_to_different_user', 'That GitHub account has its own Thinkix account. Sign out, then continue with GitHub.'],
]);

function reportFailedSignIn(): void {
  const url = new URL(location.href);
  const error = url.searchParams.get('error');
  if (!error) return;

  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  history.replaceState(history.state, '', url);
  if (error === 'access_denied') return;
  toast.error('Sign-in did not finish', {
    description: REASONS.get(error) ?? 'Something went wrong on the way back. Try again.',
  });
}

export function SignInDialog() {
  const isOpen = useAccountStore((state) => state.isSignInOpen);
  const reason = useAccountStore((state) => state.signInReason);
  const close = useAccountStore((state) => state.closeSignIn);

  useEffect(() => {
    reportFailedSignIn();
    loadSession();
  }, []);

  return (
    <Dialog open={isOpen} onOpenChange={close}>
      <DialogContent className="max-w-sm gap-5">
        <LogoMark className="size-9" />
        <DialogHeader>
          <DialogTitle>Sign in to Thinkix</DialogTitle>
          <DialogDescription>{reason ?? MORE_MESSAGES}</DialogDescription>
        </DialogHeader>
        <SignInOptions onSignIn={signIn} />
      </DialogContent>
    </Dialog>
  );
}
