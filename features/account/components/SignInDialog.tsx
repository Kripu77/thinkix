'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GithubLogoIcon, GoogleLogoIcon } from '@phosphor-icons/react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  toast,
} from '@thinkix/ui';
import { MONTHLY_MESSAGES } from '@/features/usage';
import { loadSession, signIn, useAccountStore, type Provider } from '../account-store';

const PROVIDERS = [
  { id: 'github', name: 'GitHub', Icon: GithubLogoIcon },
  { id: 'google', name: 'Google', Icon: GoogleLogoIcon },
] as const;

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
  const signInTo = useAccountStore((state) => state.signInTo);
  const close = useAccountStore((state) => state.closeSignIn);
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    reportFailedSignIn();
    loadSession();
  }, []);

  const start = async (provider: Provider) => {
    setIsStarting(true);
    try {
      await signIn(provider);
    } catch {
      toast.error('Sign-in did not start', { description: 'Check your connection, then try again.' });
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={close}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Sign in to {signInTo ?? 'Thinkix'}</DialogTitle>
          <DialogDescription>
            {signInTo
              ? `First sign in to Thinkix. Next you ${signInTo}.`
              : `Send the assistant about ${MONTHLY_MESSAGES.free} messages a month instead of ${MONTHLY_MESSAGES.guest}. Everything else works without an account.`}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {PROVIDERS.map(({ id, name, Icon }) => (
            <Button disabled={isStarting} key={id} onClick={() => void start(id)} size="lg" variant="outline">
              <Icon />
              Continue with {name}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          No password to remember. Your boards stay in this browser.{' '}
          <Link className="text-foreground underline" href="/privacy" prefetch={false} target="_blank">
            How we handle your data
          </Link>
        </p>
      </DialogContent>
    </Dialog>
  );
}
