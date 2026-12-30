'use client';

import Link from 'next/link';
import { SignInIcon, UserCircleIcon } from '@phosphor-icons/react';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  toast,
} from '@thinkix/ui';
import { MenuSection } from '@/features/toolbar/components/MenuSection';
import { SPONSORS_URL } from '@/shared/constants';
import { signOut, useAccountStore, useSession } from '../account-store';

const handleSignOut = () =>
  signOut().catch(() =>
    toast.error('You are still signed in', { description: 'Check your connection, then try again.' }),
  );

export function AccountMenuItems() {
  const session = useSession();
  const openSignIn = useAccountStore((state) => state.openSignIn);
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
        label={<span className="max-w-40 truncate">{accountName}</span>}
        testId="app-menu-account-trigger"
      >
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
            <DropdownMenuItem onSelect={() => void handleSignOut()}>Sign out</DropdownMenuItem>
          </>
        )}
      </MenuSection>
    </>
  );
}
