'use client';

import { SignInIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import { useAccountStore, useSession } from '../account-store';

export function SignInButton() {
  const isGuest = useSession().status === 'guest';
  const openSignIn = useAccountStore((state) => state.openSignIn);
  if (!isGuest) return null;

  return (
    <Button onClick={openSignIn} size="lg" variant="outline">
      <SignInIcon />
      Sign in
    </Button>
  );
}
