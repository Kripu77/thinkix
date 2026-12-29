import type { Metadata } from 'next';
import { ConnectGitHub, DeleteAccount, SignInButton, SupporterBadge } from '@/features/account';
import { PlanPage } from '@/features/usage/PlanPage';
import { SitePage } from '../site-page';

export const metadata: Metadata = { title: 'Plan and usage · Thinkix' };

export default function Plan() {
  return (
    <SitePage>
      <PlanPage
        badge={<SupporterBadge />}
        account={
          <>
            <SignInButton />
            <ConnectGitHub />
            <DeleteAccount />
          </>
        }
      />
    </SitePage>
  );
}
