'use client';

import Link from 'next/link';
import { GaugeIcon, SignInIcon, SignOutIcon, TagIcon } from '@phosphor-icons/react';
import { DropdownMenuItem, DropdownMenuLabelItem, toast } from '@thinkix/ui';
import { signOut, useAccountStore, useSession } from '../account-store';
import { useSyncStore } from '@/features/sync/sync-store';
import { useSyncing } from '@/features/sync/use-syncing';
import { SupporterBadge } from './SupporterBadge';

const handleSignOut = () =>
  signOut().catch(() =>
    toast.error('You are still signed in', { description: 'Check your connection, then try again.' }),
  );

export function AccountMenuItems() {
  const session = useSession();
  const hasSyncedBoards = useSyncing().ownMarks.some(({ isDeleted }) => !isDeleted);
  const openSignIn = useAccountStore((state) => state.openSignIn);

  return (
    <>
      {session.status === 'signed-in' && (
        <DropdownMenuLabelItem className="flex max-w-56 items-center gap-2">
          <span className="truncate">{session.name || session.email}</span>
          <SupporterBadge />
        </DropdownMenuLabelItem>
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
        <DropdownMenuItem onSelect={() => (hasSyncedBoards ? useSyncStore.setState({ isSigningOut: true }) : void handleSignOut())}>
          <SignOutIcon />
          Sign out
        </DropdownMenuItem>
      )}
    </>
  );
}
