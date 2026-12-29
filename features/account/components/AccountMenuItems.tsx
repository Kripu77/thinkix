'use client';

import Link from 'next/link';
import { GaugeIcon, SignInIcon, SignOutIcon, TagIcon } from '@phosphor-icons/react';
import { DropdownMenuItem, DropdownMenuLabelItem, toast } from '@thinkix/ui';
import { signOut, useAccountStore, useSession } from '../account-store';

const handleSignOut = () =>
  signOut().catch(() =>
    toast.error('You are still signed in', { description: 'Check your connection, then try again.' }),
  );

export function AccountMenuItems() {
  const session = useSession();
  const openSignIn = useAccountStore((state) => state.openSignIn);

  return (
    <>
      {session.status === 'signed-in' && (
        <DropdownMenuLabelItem className="max-w-56 truncate">{session.name || session.email}</DropdownMenuLabelItem>
      )}
      <DropdownMenuItem asChild>
        <Link href={`/plan${location.search}`} prefetch={false}>
          <GaugeIcon />
          Plan and usage
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href={`/pricing${location.search}`} prefetch={false}>
          <TagIcon />
          Pricing
        </Link>
      </DropdownMenuItem>
      {session.status === 'guest' && (
        <DropdownMenuItem onSelect={openSignIn}>
          <SignInIcon />
          Sign in
        </DropdownMenuItem>
      )}
      {session.status === 'signed-in' && (
        <DropdownMenuItem onSelect={() => void handleSignOut()}>
          <SignOutIcon />
          Sign out
        </DropdownMenuItem>
      )}
    </>
  );
}
