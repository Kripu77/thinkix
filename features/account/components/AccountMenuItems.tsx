'use client';

import Link from 'next/link';
import {
  CurrencyCircleDollarIcon,
  HeartIcon,
  IdentificationCardIcon,
  PlugIcon,
  SignInIcon,
  SignOutIcon,
  UserCircleIcon,
} from '@phosphor-icons/react';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  toast,
  MenuSection,
} from '@thinkix/ui';
import { SPONSORS_URL } from '@/shared/constants';
import { signOut, useAccountStore, useSession } from '../account-store';
import { useReadyConnectors } from '@/features/connectors/ready-connectors';
import { useSyncStore } from '@/features/sync/sync-store';
import { useSyncing } from '@/features/sync/use-syncing';
import { SupporterBadge } from './SupporterBadge';

const handleSignOut = () =>
  signOut().catch(() =>
    toast.error('You are still signed in', { description: 'Check your connection, then try again.' }),
  );

export function AccountMenuItems() {
  const session = useSession();
  const hasConnectors = useReadyConnectors().length > 0;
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
      <MenuSection
        icon={<UserCircleIcon />}
        label={
          <>
            <span className="max-w-40 truncate">{accountName}</span>
            {session.status === 'signed-in' && <SupporterBadge />}
          </>
        }
        testId="app-menu-account-trigger"
      >
        <DropdownMenuItem asChild>
          <Link href={`/plan${location.search}`} prefetch={false}>
            <IdentificationCardIcon />
            Plan and usage
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/pricing${location.search}`} prefetch={false}>
            <CurrencyCircleDollarIcon />
            Pricing
          </Link>
        </DropdownMenuItem>
        {hasConnectors && (
          <DropdownMenuItem asChild>
            <Link href={`/connectors${location.search}`} prefetch={false}>
              <PlugIcon />
              Connectors
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <a href={SPONSORS_URL} rel="noreferrer" target="_blank">
            <HeartIcon />
            Support Thinkix
          </a>
        </DropdownMenuItem>
        {session.status === 'signed-in' && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={startSignOut}>
              <SignOutIcon />
              Sign out
            </DropdownMenuItem>
          </>
        )}
      </MenuSection>
    </>
  );
}
