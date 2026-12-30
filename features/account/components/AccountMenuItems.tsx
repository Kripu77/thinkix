'use client';

import Link from 'next/link';
import { SignInIcon, UserCircleIcon } from '@phosphor-icons/react';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  toast,
} from '@thinkix/ui';
import { SPONSORS_URL } from '@/shared/constants';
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
  const startSignOut = () => {
    if (hasSyncedBoards) useSyncStore.setState({ isSigningOut: true });
    else void handleSignOut();
  };
  const accountName = session.status === 'signed-in' ? session.name || session.email : 'Account';

  return (
    <>
      {session.status === 'guest' && (
        <DropdownMenuItem onSelect={openSignIn}>
          <SignInIcon />
          Sign in
        </DropdownMenuItem>
      )}
      <DropdownMenuSub>
        <DropdownMenuSubTrigger data-testid="app-menu-account-trigger">
          <UserCircleIcon />
          <span className="max-w-40 truncate max-sm:max-w-28">{accountName}</span>
          {session.status === 'signed-in' && (
            <span className="flex max-sm:hidden">
              <SupporterBadge />
            </span>
          )}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem asChild>
            <Link href={`/plan${location.search}`} prefetch={false}>
              Plan and usage
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/pricing${location.search}`} prefetch={false}>
              Pricing
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={SPONSORS_URL} rel="noreferrer" target="_blank">
              Support Thinkix
            </a>
          </DropdownMenuItem>
          {session.status === 'signed-in' && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={startSignOut}>Sign out</DropdownMenuItem>
            </>
          )}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </>
  );
}
